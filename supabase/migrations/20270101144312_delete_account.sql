-- Lets people erase themselves. Deleting the login cascades to the profile and check-ins.
-- The last person out also removes the family.
create function public.delete_account() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  family uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  select p.family_id into family from public.profiles p where p.id = auth.uid();
  delete from auth.users where id = auth.uid();
  delete from public.families f
  where f.id = family and not exists (select 1 from public.profiles p where p.family_id = f.id);
end $$;
revoke execute on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;
