-- The stories of the storyboard studio (ADR-023). A story belongs to a workspace: everybody in it reads, its admins and
-- members also create, change and delete. The rules are those of the presentations (ADR-020).
--
-- The app checks every document when it reads and before it writes. Here a document is one value, because the studio
-- always reads and saves it as a whole. `json` and not `jsonb`: it keeps the order of the keys, which a picture can use.

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- The id in the address of the studio, made from the first name.
  slug text not null check (slug ~ '^[a-z0-9-]{1,80}$'),
  name text not null check (char_length(name) between 1 and 120),
  -- Script, look, variants, notes, approvals and the list of versions: `StoredStoryboard` in apps/story.
  document json not null check (octet_length(document::text) <= 8000000),
  -- One higher with each change. A change names the one it has read, so two servers never write over each other.
  revision integer not null default 1,
  created_by_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, slug)
);
create index stories_workspace_updated_idx on public.stories (workspace_id, updated_at desc);
create index stories_created_by_user_id_idx on public.stories (created_by_user_id);

-- What a version was made of. It is written once, together with the document that lists it, and never changed.
create table public.story_versions (
  story_id uuid not null references public.stories (id) on delete cascade,
  version_id text not null check (version_id ~ '^v[1-9][0-9]{0,5}$'),
  -- The answer of the model as it came.
  answer text not null check (octet_length(answer) <= 8000000),
  -- The story that plays; null when the answer gave none.
  project json check (octet_length(project::text) <= 16000000),
  prompt json check (octet_length(prompt::text) <= 8000000),
  created_at timestamptz not null default now(),
  primary key (story_id, version_id)
);

-- The recordings of a story, and which parts of them each scene uses (ADR-018). The sound is in the storage.
create table public.story_voices (
  story_id uuid primary key references public.stories (id) on delete cascade,
  document json not null check (octet_length(document::text) <= 8000000),
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);

-- The words of a recording with their times, from the transcription.
create table public.story_recording_words (
  story_id uuid not null references public.stories (id) on delete cascade,
  recording_id text not null check (recording_id ~ '^r[1-9][0-9]{0,4}$'),
  words json not null check (octet_length(words::text) <= 8000000),
  created_at timestamptz not null default now(),
  primary key (story_id, recording_id)
);

create trigger set_stories_updated_at before update on public.stories
  for each row execute function public.update_updated_at_column();
create trigger set_story_voices_updated_at before update on public.story_voices
  for each row execute function public.update_updated_at_column();

-- Whether the person may read or edit the story of a row. Security invoker: they see `stories` with the rights of the person.
create function public.can_read_story(check_story_id uuid) returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.stories s where s.id = check_story_id and public.is_workspace_member(s.workspace_id)
  );
$$;
create function public.can_edit_story(check_story_id uuid) returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.stories s where s.id = check_story_id and public.can_edit_workspace_content(s.workspace_id)
  );
$$;
revoke all on function public.can_read_story(uuid), public.can_edit_story(uuid) from public, anon;
grant execute on function public.can_read_story(uuid), public.can_edit_story(uuid) to authenticated, service_role;

alter table public.stories enable row level security;
alter table public.story_versions enable row level security;
alter table public.story_voices enable row level security;
alter table public.story_recording_words enable row level security;

create policy "Workspace members read stories" on public.stories
  for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Workspace editors create stories" on public.stories
  for insert to authenticated
  with check (public.can_edit_workspace_content(workspace_id) and created_by_user_id = (select auth.uid()));
create policy "Workspace editors change stories" on public.stories
  for update to authenticated using (public.can_edit_workspace_content(workspace_id));
create policy "Workspace editors delete stories" on public.stories
  for delete to authenticated using (public.can_edit_workspace_content(workspace_id));

create policy "Workspace members read versions" on public.story_versions
  for select to authenticated using (public.can_read_story(story_id));
create policy "Workspace editors add versions" on public.story_versions
  for insert to authenticated with check (public.can_edit_story(story_id));
create policy "Workspace editors delete versions" on public.story_versions
  for delete to authenticated using (public.can_edit_story(story_id));

create policy "Workspace members read voices" on public.story_voices
  for select to authenticated using (public.can_read_story(story_id));
create policy "Workspace editors add voices" on public.story_voices
  for insert to authenticated with check (public.can_edit_story(story_id));
create policy "Workspace editors change voices" on public.story_voices
  for update to authenticated using (public.can_edit_story(story_id));

create policy "Workspace members read words" on public.story_recording_words
  for select to authenticated using (public.can_read_story(story_id));
create policy "Workspace editors manage words" on public.story_recording_words
  for all to authenticated using (public.can_edit_story(story_id));

-- Supabase may give every new table all rights for everybody, also `truncate`, which no policy stops.
revoke all on public.stories, public.story_versions, public.story_voices, public.story_recording_words
  from public, anon, authenticated;
grant select, insert, update, delete
  on public.stories, public.story_versions, public.story_voices, public.story_recording_words to service_role;
-- Without the columns that say where a row belongs and who made it, so nobody moves a story into another workspace.
grant select, insert, delete on public.stories to authenticated;
grant update (name, document, revision) on public.stories to authenticated;
grant select, insert, delete on public.story_versions to authenticated;
grant select, insert on public.story_voices to authenticated;
grant update (document, revision) on public.story_voices to authenticated;
grant select, insert, delete on public.story_recording_words to authenticated;
grant update (words) on public.story_recording_words to authenticated;

-- Saves a document together with the versions it newly lists, or nothing at all. False: somebody else changed the story
-- since `p_revision`, or it is gone, or the person may not change it. Security invoker, so the policies above decide.
create function public.save_story(p_story_id uuid, p_revision integer, p_name text, p_document json, p_versions json default '[]')
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.stories
    set name = p_name, document = p_document, revision = revision + 1
    where id = p_story_id and revision = p_revision;
  if not found then
    return false;
  end if;
  insert into public.story_versions (story_id, version_id, answer, project, prompt)
    select p_story_id, added ->> 'version_id', added ->> 'answer',
      -- A JSON null is no value here.
      case when json_typeof(added -> 'project') <> 'null' then added -> 'project' end,
      case when json_typeof(added -> 'prompt') <> 'null' then added -> 'prompt' end
    from json_array_elements(p_versions) added;
  return true;
end;
$$;
revoke all on function public.save_story(uuid, integer, text, json, json) from public, anon;
grant execute on function public.save_story(uuid, integer, text, json, json) to authenticated, service_role;

-- A run that makes the generated voice of several scenes. It lives in one server, and any server can answer how far it is.
create table public.story_voice_runs (
  story_id uuid primary key references public.stories (id) on delete cascade,
  -- `VoiceRunState` in apps/story.
  state json not null check (octet_length(state::text) <= 200000),
  is_running boolean not null,
  stop_requested boolean not null default false,
  -- A run writes this every few seconds. One that is silent for long has died with its server.
  updated_at timestamptz not null default now()
);
create trigger set_story_voice_runs_updated_at before update on public.story_voice_runs
  for each row execute function public.update_updated_at_column();
alter table public.story_voice_runs enable row level security;
create policy "Workspace members read voice runs" on public.story_voice_runs
  for select to authenticated using (public.can_read_story(story_id));
create policy "Workspace editors add voice runs" on public.story_voice_runs
  for insert to authenticated with check (public.can_edit_story(story_id));
create policy "Workspace editors change voice runs" on public.story_voice_runs
  for update to authenticated using (public.can_edit_story(story_id));
revoke all on public.story_voice_runs from public, anon, authenticated;
grant select, insert, update, delete on public.story_voice_runs to service_role;
grant select, insert on public.story_voice_runs to authenticated;
grant update (state, is_running, stop_requested) on public.story_voice_runs to authenticated;
