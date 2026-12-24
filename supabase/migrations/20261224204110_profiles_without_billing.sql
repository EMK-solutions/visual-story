-- Plans and payments belong to the organization, not to a person, and nothing reads these columns any more (ADR-020).
drop table public.subscriptions;
alter table public.profiles drop column plan, drop column stripe_customer_id;
drop type public.plan_type;

-- Before, a person could change every column of the own profile.
drop policy "Users can view own profile" on public.profiles;
drop policy "Users can update own profile" on public.profiles;
create policy "People read their profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "People change their profile" on public.profiles
  for update to authenticated using (id = (select auth.uid()));

revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, avatar_url) on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;
