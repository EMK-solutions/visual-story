/**
 * The database rules of *Design 6* and *7* (P4) as the trial tries them, before they become a migration. Everything is
 * called `trial_…`, and hangs on two functions, so `REMOVE_RULES` takes all of it away.
 */

/** An app may do something with these. */
export const STORY_TABLES: readonly string[] = [
  'stories', 'story_versions', 'story_voices', 'story_recording_words', 'story_generation_runs', 'story_own_rounds',
];
/** An app reads these as the person does, and writes nothing: `@emk/accounts` allows no further policy on them. */
export const ACCOUNT_TABLES: readonly string[] = ['tenants', 'tenant_members', 'workspaces', 'workspace_members'];
/** All other tables are closed to an app. */
export const isClosed = (table: string): boolean => !STORY_TABLES.includes(table) && !ACCOUNT_TABLES.includes(table);

export const REMOVE_RULES = `
set client_min_messages = warning;
drop function if exists public.trial_is_app_request() cascade;
drop function if exists public.trial_refuse_password() cascade;
`;

export const MAKE_RULES = `
begin;
create function public.trial_is_app_request() returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := auth.jwt();
  caller_session uuid := nullif(claims ->> 'session_id', '')::uuid;
  session_row jsonb;
begin
  if claims ->> 'client_id' is not null then return true; end if;
  if caller_session is null then return false; end if;
  select to_jsonb(s) into session_row from auth.sessions s where s.id = caller_session;
  return session_row is null or session_row ->> 'oauth_client_id' is not null;
end;
$$;
revoke all on function public.trial_is_app_request() from public, anon;
grant execute on function public.trial_is_app_request() to authenticated, service_role;

do $$
declare
  closed text;
begin
  for closed in
    select tablename from pg_tables
    where schemaname = 'public' and tablename not in (${[...STORY_TABLES, ...ACCOUNT_TABLES].map((name) => `'${name}'`).join(', ')})
  loop
    execute format('create policy "trial_no_access" on public.%I as restrictive for all to authenticated
      using (not (select public.trial_is_app_request()))', closed);
  end loop;
end;
$$;
create policy "trial_no_access" on storage.objects as restrictive for all to authenticated
  using (not (select public.trial_is_app_request()));
create policy "trial_no_delete" on public.stories as restrictive for delete to authenticated
  using (not (select public.trial_is_app_request()));
create policy "trial_no_delete" on public.story_versions as restrictive for delete to authenticated
  using (not (select public.trial_is_app_request()));

do $$
declare
  read_only text;
begin
  foreach read_only in array array['story_voices', 'story_recording_words'] loop
    execute format('create policy "trial_no_insert" on public.%I as restrictive for insert to authenticated
      with check (not (select public.trial_is_app_request()))', read_only);
    execute format('create policy "trial_no_update" on public.%I as restrictive for update to authenticated
      using (not (select public.trial_is_app_request()))', read_only);
    execute format('create policy "trial_no_delete" on public.%I as restrictive for delete to authenticated
      using (not (select public.trial_is_app_request()))', read_only);
  end loop;
end;
$$;

create function public.trial_refuse_password() returns trigger language plpgsql set search_path = ''
  as $$ begin raise exception 'This site has no passwords.'; end; $$;
revoke all on function public.trial_refuse_password() from public, anon, authenticated;
create trigger trial_no_passwords before update of encrypted_password on auth.users
  for each row when (new.encrypted_password <> '' and new.encrypted_password is distinct from old.encrypted_password)
  execute function public.trial_refuse_password();
commit;
`;
