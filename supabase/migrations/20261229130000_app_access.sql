-- What an app that a person has connected (Claude Code, Codex) reaches with its token (ADR-027). The token has the rights
-- of the person, and the claim `client_id`, which no session of the browser has. The policies here are restrictive: they
-- only take away, and the ones that allow something stay as they are.
--
-- An app reads, adds and changes stories, and deletes none. Everything else is closed to it, except what is named below.
-- A table that comes later needs its own rule: packages/db/test-database/app-access.test.ts fails until it is sorted.

create function public.is_app_request() returns boolean
language sql
stable
set search_path = ''
as $$
  select (auth.jwt() ->> 'client_id') is not null;
$$;
revoke all on function public.is_app_request() from public, anon;
grant execute on function public.is_app_request() to authenticated, service_role;
comment on function public.is_app_request() is
  'Whether the request comes from an app that the person has connected, and not from the browser.';

-- Not here: the tables of @emk/billing, on which nobody signed in has a right, and the four of @emk/accounts. That
-- package allows no further policy on its tables (`accounts_schema_differences`), so an app reads what the person reads
-- there: the names of the organization and the workspace, and the ids and roles of the members. It changes nothing.
do $closed$
declare
  closed text;
begin
  foreach closed in array array[
    'profiles', 'presentations', 'slides', 'smart_list_sources', 'voice_configs', 'exports', 'published_presentations',
    'presentation_views', 'story_voice_runs'
  ] loop
    execute format('create policy "Apps have no access" on public.%I as restrictive for all to authenticated
      using (not (select public.is_app_request()))', closed);
  end loop;
end;
$closed$;

create policy "Apps delete no stories" on public.stories as restrictive
  for delete to authenticated using (not (select public.is_app_request()));
create policy "Apps delete no versions" on public.story_versions as restrictive
  for delete to authenticated using (not (select public.is_app_request()));

-- The recordings are read, for their times.
create policy "Apps add no voices" on public.story_voices as restrictive
  for insert to authenticated with check (not (select public.is_app_request()));
create policy "Apps change no voices" on public.story_voices as restrictive
  for update to authenticated using (not (select public.is_app_request()));
create policy "Apps delete no voices" on public.story_voices as restrictive
  for delete to authenticated using (not (select public.is_app_request()));
create policy "Apps add no words" on public.story_recording_words as restrictive
  for insert to authenticated with check (not (select public.is_app_request()));
create policy "Apps change no words" on public.story_recording_words as restrictive
  for update to authenticated using (not (select public.is_app_request()));
create policy "Apps delete no words" on public.story_recording_words as restrictive
  for delete to authenticated using (not (select public.is_app_request()));

-- The storage service makes its tables. The database tests and a local Supabase without storage do not have them.
do $storage$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'There is no storage here, so there are no files to close.';
    return;
  end if;
  create policy "Apps have no access" on storage.objects as restrictive
    for all to authenticated using (not (select public.is_app_request()));
end;
$storage$;
