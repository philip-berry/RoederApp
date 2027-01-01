begin;
select plan(45);

update public.families set join_code = 'TESTCODE01' where name = 'Roeder family';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.com'),
  ('00000000-0000-0000-0000-00000000000d', 'd@example.com');

select is(public.latest_friday('2027-01-01'), '2027-01-01'::date, 'Jan 1 2027 is a Friday');
select is(public.latest_friday('2027-01-07'), '2027-01-01'::date, 'Thursday looks back');
select is(public.latest_friday('2027-01-08'), '2027-01-08'::date, 'next Friday');

create function pg_temp.act_as(u text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-00000000000' || u, 'role', 'authenticated')::text, true)
$$;

set local role authenticated;
select pg_temp.act_as('a');
select throws_ok($$select public.join_family('nope', 'Ann', 'Roeder', 190, (now() at time zone 'UTC')::date)$$,
  'P0001', 'That family code isn''t right.', 'wrong code rejected');
select lives_ok($$select public.join_family(' testcode01 ', 'Ann', 'Roeder', 190, (now() at time zone 'UTC')::date)$$, 'A joins');
select pg_temp.act_as('b');
select throws_ok($$select public.join_family('TESTCODE01', 'Bob', ' ', 200, (now() at time zone 'UTC')::date)$$,
  'P0001', 'Enter your first and last name.', 'last name required');
select lives_ok($$select public.join_family('TESTCODE01', 'Bob', 'Roeder', 200, (now() at time zone 'UTC')::date)$$, 'B joins');

-- Privacy
select is((select count(*)::int from public.check_ins), 1, 'B sees only own check-ins');
select is((select count(*)::int from public.profiles), 1, 'B sees only own profile');
select throws_ok('select * from public.families', '42501', null, 'families table is closed');
select throws_ok($$insert into public.check_ins (user_id, check_date, weight_lb)
  values ('00000000-0000-0000-0000-00000000000a', (now() at time zone 'UTC')::date - 1, 100)$$,
  null, null, 'B cannot write as A');
update public.check_ins set weight_lb = 100 where user_id = '00000000-0000-0000-0000-00000000000a';
select throws_ok('update public.profiles set start_date = start_date - 9', '42501', null, 'start date is fixed');
select is((select count(*)::int from public.family_progress(current_date)), 2, 'members see the board');
select is(
  (select array_agg(k order by k) from (
    select jsonb_object_keys(to_jsonb(f)) k from public.family_progress(current_date) f where f.is_me) x),
  array['first_name','is_me','last_name','pct_lost','pct_lost_february','pct_lost_january','weighed_in_this_week'],
  'board exposes percentages only');

select pg_temp.act_as('c');
select is((select count(*)::int from public.family_progress(current_date)), 0, 'non-member sees no board');
select is(public.family_code(), null, 'non-member gets no code');

-- Another family
select pg_temp.act_as('d');
select throws_ok($$select public.create_family(' ', 'Dee', 'Smith', 150, (now() at time zone 'UTC')::date)$$,
  'P0001', 'Enter a family name, up to 40 characters.', 'family name required');
select throws_ok($$select public.add_member(gen_random_uuid(), 'Dee', 'Smith', 150, current_date)$$,
  '42501', null, 'cannot add yourself to a family directly');
select lives_ok($$select public.create_family('The Smiths', 'Dee', 'Smith', 150, (now() at time zone 'UTC')::date)$$, 'D starts a family');
select is(public.family_name(), 'The Smiths', 'D sees own family name');
select isnt(public.family_code(), 'TESTCODE01', 'new family has its own code');
select results_eq('select first_name from public.family_progress(current_date)', $$values ('Dee')$$, 'D sees only own family');
select throws_ok($$select public.join_family('TESTCODE01', 'Dee', 'Smith', 150, (now() at time zone 'UTC')::date)$$,
  'P0001', null, 'cannot join a second family');
select throws_ok('update public.profiles set family_id = gen_random_uuid()', '42501', null, 'cannot switch family');
select pg_temp.act_as('a');
select is((select count(*)::int from public.family_progress(current_date) where first_name = 'Dee'), 0, 'A does not see D');
set local role anon;
select throws_ok($$select public.create_family('X', 'X', 'X', 150, current_date)$$, '42501', null, 'anon cannot start a family');
select throws_ok('select public.delete_account()', '42501', null, 'anon cannot delete');
set local role authenticated;
select pg_temp.act_as('d');
select lives_ok('select public.delete_account()', 'D deletes own account');
reset role;
select is((select count(*)::int from auth.users where id = '00000000-0000-0000-0000-00000000000d')
  + (select count(*)::int from public.check_ins where user_id = '00000000-0000-0000-0000-00000000000d')
  + (select count(*)::int from public.profiles where first_name = 'Dee'), 0, 'login, profile and weights are gone');
select is((select count(*)::int from public.families where name = 'The Smiths'), 0, 'empty family is gone');
select is((select count(*)::int from public.profiles where first_name in ('Ann', 'Bob')), 2, 'everyone else is untouched');
set local role anon;
select throws_ok('select * from public.family_progress(current_date)', '42501', null, 'anon is blocked');
select throws_ok('select * from public.check_ins', '42501', null, 'anon cannot read check-ins');
reset role;

select is((select weight_lb from public.check_ins where user_id = '00000000-0000-0000-0000-00000000000a'),
  190.0, 'B''s attempted edit of A''s weight did nothing');

insert into public.check_ins (user_id, check_date, weight_lb, weighed_at)
values ('00000000-0000-0000-0000-00000000000b', (now() at time zone 'UTC')::date, 199, '07:30')
on conflict (user_id, check_date) do update set weight_lb = 199, weighed_at = '07:30';
select is((select weighed_at from public.check_ins where weight_lb = 199), '07:30'::time, 'time is stored');
select throws_ok($$update public.check_ins set weight_lb = null where weight_lb = 199$$,
  null, null, 'time without weight rejected');

-- Friday rule, on a fixed calendar. The not-in-the-future guard is moved
-- to a fixed date so these pass whenever they run.
do $$ begin
  execute replace(pg_get_functiondef('public.enforce_check_in()'::regprocedure),
    '(now() at time zone ''Pacific/Kiritimati'')::date', 'date ''2027-02-28''');
end $$;
delete from public.check_ins;
update public.profiles set start_date = '2026-12-30';
insert into public.check_ins values ('00000000-0000-0000-0000-00000000000a', '2026-12-30', 190);
create function pg_temp.add(d date, w numeric) returns void language sql as $$
  insert into public.check_ins values ('00000000-0000-0000-0000-00000000000a', d, w) $$;
select lives_ok($$select pg_temp.add('2026-12-31', null)$$, 'weight optional on a weekday');
select throws_ok($$select pg_temp.add('2027-01-01', null)$$, 'P0001', null, 'Friday requires weight');
select throws_ok($$select pg_temp.add('2027-01-04', null)$$, 'P0001', null, 'missed Friday carries over');
select pg_temp.add('2027-01-04', 180);
select lives_ok($$select pg_temp.add('2027-01-05', null)$$, 'optional again once weighed');
select throws_ok($$update public.check_ins set weight_lb = null where check_date = '2027-01-04'$$,
  'P0001', null, 'cannot blank the required weigh-in');

-- Competition: December never counts, and January plus February make the total.
delete from public.check_ins;
select pg_temp.add('2026-12-30', 210);
select pg_temp.act_as('a');
select is((select pct_lost from public.family_progress(current_date) where is_me), null, 'December does not count');
select pg_temp.add('2027-01-01', 190);
select pg_temp.add('2027-01-29', 186);
select is((select pct_lost_february from public.family_progress(current_date) where is_me), null,
  'February is blank until weighed in');
select pg_temp.add('2027-02-12', 180);
select results_eq(
  'select pct_lost, pct_lost_january, pct_lost_february from public.family_progress(current_date) where is_me',
  'values (5.3, 2.1, 3.2)', '190 to 180 shows 5.3%, split by month');
select is((select count(*)::int from public.family_progress(current_date)), 2, 'members without a weigh-in still show');

select * from finish();
rollback;
