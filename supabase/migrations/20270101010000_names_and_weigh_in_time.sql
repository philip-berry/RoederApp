-- First and last names instead of one display name, and an optional time of weigh-in.

alter table public.profiles add column first_name text, add column last_name text;
update public.profiles set
  first_name = split_part(display_name, ' ', 1),
  last_name = btrim(substr(display_name, char_length(split_part(display_name, ' ', 1)) + 1));
alter table public.profiles
  alter column first_name set not null,
  alter column last_name set not null,
  add check (first_name = btrim(first_name) and char_length(first_name) between 1 and 40),
  -- Blank only for people who joined before last names were asked for.
  add check (last_name = btrim(last_name) and char_length(last_name) <= 40);

drop function public.family_progress(date);
drop function public.join_family(text, text, numeric, date);
alter table public.profiles drop column display_name;
grant update (first_name, last_name) on public.profiles to authenticated;

-- Local wall-clock time, as the person entered it.
alter table public.check_ins
  add column weighed_at time(0),
  add constraint time_needs_weight check (weighed_at is null or weight_lb is not null);
grant insert (weighed_at), update (weighed_at) on public.check_ins to authenticated;

create function public.join_family(
  p_code text, p_first_name text, p_last_name text, p_weight_lb numeric, p_today date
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
  if coalesce(btrim(p_first_name), '') = '' or coalesce(btrim(p_last_name), '') = '' then
    raise exception 'Enter your first and last name.' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, first_name, last_name, start_date)
  values (auth.uid(), btrim(p_first_name), btrim(p_last_name), p_today);
  insert into public.check_ins (user_id, check_date, weight_lb)
  values (auth.uid(), p_today, p_weight_lb);
end $$;

-- Percentages only, as before. See the privacy rule in the first migration.
create function public.family_progress(p_today date)
returns table (
  first_name text,
  last_name text,
  is_me boolean,
  pct_lost numeric,
  pct_lost_month numeric,
  weighed_in_this_week boolean
)
language sql stable security definer set search_path = ''
as $$
  select
    p.first_name,
    p.last_name,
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
  order by 4 desc, 1, 2
$$;

revoke execute on function
  public.join_family(text, text, text, numeric, date), public.family_progress(date)
from public, anon, authenticated;
grant execute on function
  public.join_family(text, text, text, numeric, date), public.family_progress(date)
to authenticated;
