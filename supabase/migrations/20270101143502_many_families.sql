-- Any family can use the app. Each has its own code and board, and sees nothing of the others.
create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  join_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  created_at timestamptz not null default now()
);
-- Readable only through the functions below.
alter table public.families enable row level security;
revoke all on public.families from anon, authenticated;

-- The first family keeps its code, and everyone so far belongs to it.
insert into public.families (name, join_code) select 'Roeder family', join_code from public.family_settings;
alter table public.profiles add column family_id uuid references public.families (id);
update public.profiles set family_id = (select id from public.families);
alter table public.profiles alter column family_id set not null;
create index on public.profiles (family_id);

-- Shared by joining and starting a family. Not callable by clients.
create function public.add_member(
  p_family uuid, p_first_name text, p_last_name text, p_weight_lb numeric, p_today date
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_today is null or abs(p_today - (now() at time zone 'UTC')::date) > 1 then
    raise exception 'Check the date on your device.' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_first_name), '') = '' or coalesce(btrim(p_last_name), '') = '' then
    raise exception 'Enter your first and last name.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid()) then
    raise exception 'You’re already in a family.' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, family_id, first_name, last_name, start_date)
  values (auth.uid(), p_family, btrim(p_first_name), btrim(p_last_name), p_today);
  insert into public.check_ins (user_id, check_date, weight_lb)
  values (auth.uid(), p_today, p_weight_lb);
end $$;

create or replace function public.join_family(
  p_code text, p_first_name text, p_last_name text, p_weight_lb numeric, p_today date
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  family uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  select f.id into family from public.families f where f.join_code = upper(btrim(p_code));
  if family is null then
    raise exception 'That family code isn''t right.' using errcode = 'P0001';
  end if;
  perform public.add_member(family, p_first_name, p_last_name, p_weight_lb, p_today);
end $$;

create function public.create_family(
  p_family_name text, p_first_name text, p_last_name text, p_weight_lb numeric, p_today date
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  family uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_family_name, ''))) not between 1 and 40 then
    raise exception 'Enter a family name, up to 40 characters.' using errcode = 'P0001';
  end if;
  insert into public.families (name) values (btrim(p_family_name)) returning id into family;
  perform public.add_member(family, p_first_name, p_last_name, p_weight_lb, p_today);
end $$;

create or replace function public.family_code() returns text
language sql stable security definer set search_path = ''
as $$
  select f.join_code from public.families f
  join public.profiles p on p.family_id = f.id where p.id = auth.uid()
$$;

create function public.family_name() returns text
language sql stable security definer set search_path = ''
as $$
  select f.name from public.families f
  join public.profiles p on p.family_id = f.id where p.id = auth.uid()
$$;

drop table public.family_settings;

-- Same as before, limited to the caller's own family.
create or replace function public.family_progress(p_today date)
returns table (
  first_name text,
  last_name text,
  is_me boolean,
  pct_lost numeric, -- null until the first weigh-in that counts
  pct_lost_january numeric, -- null until weighed in that month
  pct_lost_february numeric,
  weighed_in_this_week boolean
)
language sql stable security definer set search_path = ''
as $$
  with w as (
    select x.user_id, x.check_date, x.weight_lb from public.check_ins x
    where x.weight_lb is not null and x.check_date >= date '2027-01-01'
  )
  select
    p.first_name,
    p.last_name,
    p.id = auth.uid(),
    round((s.weight_lb - c.weight_lb) / s.weight_lb * 100, 1),
    round((s.weight_lb - jan.weight_lb) / s.weight_lb * 100, 1),
    round((coalesce(jan.weight_lb, s.weight_lb) - feb.weight_lb) / s.weight_lb * 100, 1),
    coalesce(c.check_date >= public.latest_friday(today.d), false)
  from public.profiles p
  -- Only the caller's timezone is negotiable, not the date.
  cross join lateral (
    select least(greatest(p_today, (now() at time zone 'UTC')::date - 1),
                 (now() at time zone 'UTC')::date + 1) as d
  ) today
  left join lateral (
    select w.weight_lb from w where w.user_id = p.id order by w.check_date limit 1
  ) s on true
  left join lateral (
    select w.weight_lb, w.check_date from w where w.user_id = p.id order by w.check_date desc limit 1
  ) c on true
  left join lateral (
    select w.weight_lb from w where w.user_id = p.id and w.check_date < date '2027-02-01'
    order by w.check_date desc limit 1
  ) jan on true
  left join lateral (
    select w.weight_lb from w
    where w.user_id = p.id and w.check_date >= date '2027-02-01' and w.check_date < date '2027-03-01'
    order by w.check_date desc limit 1
  ) feb on true
  where p.family_id = (select me.family_id from public.profiles me where me.id = auth.uid())
  order by 4 desc nulls last, 1, 2
$$;

revoke execute on function
  public.add_member(uuid, text, text, numeric, date),
  public.create_family(text, text, text, numeric, date), public.family_name()
from public, anon, authenticated;
grant execute on function
  public.create_family(text, text, text, numeric, date), public.family_name()
to authenticated;
