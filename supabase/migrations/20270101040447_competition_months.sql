-- The competition starts January 1, 2027. Starting weight is the first weigh-in on or
-- after that day; anything earlier stays private to its owner and doesn't count.
-- Percentages only, as before. See the privacy rule in the first migration.
drop function public.family_progress(date);
create function public.family_progress(p_today date)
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
  where exists (select 1 from public.profiles me where me.id = auth.uid())
  order by 4 desc nulls last, 1, 2
$$;
revoke execute on function public.family_progress(date) from public, anon, authenticated;
grant execute on function public.family_progress(date) to authenticated;
