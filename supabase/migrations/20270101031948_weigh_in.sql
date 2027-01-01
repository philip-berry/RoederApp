-- Family weigh-in schema.
--
-- Privacy rule: a weight never leaves the row owner's session. Other members
-- only ever see ratios, through family_progress(). Do NOT add pounds lost to
-- that function: pounds lost / percent lost = starting weight.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null unique check (
    display_name = btrim(display_name) and char_length(display_name) between 1 and 40
  ),
  start_date date not null,
  created_at timestamptz not null default now()
);

create table public.check_ins (
  user_id uuid not null references public.profiles (id) on delete cascade,
  check_date date not null,
  weight_lb numeric(5, 1) check (weight_lb between 50 and 999),
  note text check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, check_date)
);

-- Single row, readable only through the functions below.
create table public.family_settings (
  id boolean primary key default true check (id),
  join_code text not null
);
insert into public.family_settings (join_code)
values (upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)));

alter table public.profiles enable row level security;
alter table public.check_ins enable row level security;
alter table public.family_settings enable row level security;

-- Supabase grants broad defaults; start from nothing and add back what is used.
revoke all on public.profiles, public.check_ins, public.family_settings from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select on public.check_ins to authenticated;
grant insert (user_id, check_date, weight_lb, note) on public.check_ins to authenticated;
grant update (weight_lb, note) on public.check_ins to authenticated;

create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "rename self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "read own check-ins" on public.check_ins
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own check-ins" on public.check_ins
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "edit own check-ins" on public.check_ins
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Most recent Friday on or before d (ISO Friday = 5).
create function public.latest_friday(d date) returns date
language sql immutable set search_path = ''
as $$ select d - ((extract(isodow from d)::int + 2) % 7) $$;

-- Weight is optional day to day, but required:
--   * on the first check-in (it is the starting weight), and
--   * whenever nothing has been weighed since the latest Friday, from
--     2027-01-01 on. So Friday always needs one, and a missed Friday carries
--     over to the next check-in.
create function public.enforce_check_in() returns trigger
language plpgsql set search_path = ''
as $$
declare
  started date;
  friday date := public.latest_friday(new.check_date);
begin
  select p.start_date into started from public.profiles p where p.id = new.user_id;

  if new.check_date < started then
    raise exception 'Check-ins can''t be earlier than your start date.' using errcode = 'P0001';
  end if;
  -- Latest "today" anywhere on earth, since the server can't know the local date.
  if new.check_date > (now() at time zone 'Pacific/Kiritimati')::date then
    raise exception 'Check-ins can''t be in the future.' using errcode = 'P0001';
  end if;

  if new.weight_lb is null then
    if new.check_date = started then
      raise exception 'Your first check-in needs a weight.' using errcode = 'P0001';
    end if;
    if friday >= date '2027-01-01' and friday >= started and not exists (
      select 1 from public.check_ins c
      where c.user_id = new.user_id
        and c.check_date between friday and new.check_date - 1
        and c.weight_lb is not null
    ) then
      raise exception 'Your Friday weigh-in is due, so this check-in needs a weight.'
        using errcode = 'P0001';
    end if;
  end if;

  new.updated_at := now();
  return new;
end $$;

create trigger enforce_check_in before insert or update on public.check_ins
  for each row execute function public.enforce_check_in();

-- Joins the family and records the starting weight in one transaction.
create function public.join_family(
  p_code text, p_display_name text, p_weight_lb numeric, p_today date
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.family_settings s where s.join_code = upper(btrim(p_code))
  ) then
    raise exception 'That family code isn''t right.' using errcode = 'P0001';
  end if;
  if p_today is null or abs(p_today - (now() at time zone 'UTC')::date) > 1 then
    raise exception 'Check the date on your device.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.profiles p
    where lower(p.display_name) = lower(btrim(p_display_name)) and p.id <> auth.uid()
  ) then
    raise exception 'Someone already uses that name.' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, display_name, start_date)
  values (auth.uid(), btrim(p_display_name), p_today);
  insert into public.check_ins (user_id, check_date, weight_lb)
  values (auth.uid(), p_today, p_weight_lb);
end $$;

-- Members can look up the code to invite someone else.
create function public.family_code() returns text
language sql stable security definer set search_path = ''
as $$
  select s.join_code from public.family_settings s
  where exists (select 1 from public.profiles p where p.id = auth.uid())
$$;

-- The family board. Returns percentages only, rounded to 0.1, and only to members.
-- Both percentages are of starting weight, so months add up to the total.
create function public.family_progress(p_today date)
returns table (
  display_name text,
  is_me boolean,
  pct_lost numeric,
  pct_lost_month numeric,
  weighed_in_this_week boolean
)
language sql stable security definer set search_path = ''
as $$
  select
    p.display_name,
    p.id = auth.uid(),
    round((s.weight_lb - c.weight_lb) / s.weight_lb * 100, 1),
    round((coalesce(m.weight_lb, s.weight_lb) - c.weight_lb) / s.weight_lb * 100, 1),
    c.check_date >= public.latest_friday(today.d)
  from public.profiles p
  -- Only the caller's timezone is negotiable, not the date.
  cross join lateral (
    select least(greatest(p_today, (now() at time zone 'UTC')::date - 1),
                 (now() at time zone 'UTC')::date + 1) as d
  ) today
  join public.check_ins s on s.user_id = p.id and s.check_date = p.start_date
  cross join lateral (
    select x.weight_lb, x.check_date from public.check_ins x
    where x.user_id = p.id and x.weight_lb is not null
    order by x.check_date desc limit 1
  ) c
  left join lateral (
    select x.weight_lb from public.check_ins x
    where x.user_id = p.id and x.weight_lb is not null
      and x.check_date < date_trunc('month', today.d)::date
    order by x.check_date desc limit 1
  ) m on true
  where exists (select 1 from public.profiles me where me.id = auth.uid())
  order by 3 desc, 1
$$;

revoke execute on function
  public.join_family(text, text, numeric, date), public.family_code(),
  public.family_progress(date), public.enforce_check_in(), public.latest_friday(date)
from public, anon, authenticated;
grant execute on function
  public.join_family(text, text, numeric, date), public.family_code(),
  public.family_progress(date), public.latest_friday(date)
to authenticated;
