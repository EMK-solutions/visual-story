-- The workspace and the profile of a person are created at the first use, not by a trigger at the sign-up, where an error
-- would block the sign-up.

-- The address is in auth.users. A copy gets old, and it was required, although not every account has one.
alter table public.profiles drop column email;

create function public.ensure_personal_access()
returns table (workspace_id uuid, tenant_id uuid, workspace_role text, organization_role text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user_id uuid := auth.uid();
  v_access record;
begin
  if v_user_id is null then
    raise exception 'Not signed in.' using errcode = 'invalid_authorization_specification';
  end if;

  -- Holds a lock on the person until the end of the transaction.
  select * into strict v_access from public.ensure_personal_workspace(v_user_id);

  -- Google and GitHub send the name as `full_name`.
  insert into public.profiles (id, name, avatar_url)
  select person.id,
    coalesce(person.raw_user_meta_data ->> 'name', person.raw_user_meta_data ->> 'full_name'),
    person.raw_user_meta_data ->> 'avatar_url'
  from auth.users person
  where person.id = v_user_id
  on conflict (id) do nothing;

  return query
  select v_access.workspace_id, v_access.tenant_id,
    (select member.role from public.workspace_members member
      where member.workspace_id = v_access.workspace_id and member.user_id = v_user_id),
    (select member.role from public.tenant_members member
      where member.tenant_id = v_access.tenant_id and member.user_id = v_user_id);
end;
$$;
revoke all on function public.ensure_personal_access() from public, anon;
grant execute on function public.ensure_personal_access() to authenticated, service_role;

comment on function public.ensure_personal_access() is
  'The current workspace of the person who calls, with both roles. Creates the workspace and the profile when they are missing. organization_role is null for a person who is only in the workspace.';
