-- What the MCP server keeps between two calls of a tool, so that any server can answer the next one (ADR-027).

-- The run that makes the storyboard or the draft of a story: one at a time. It lives in one server.
create table public.story_generation_runs (
  story_id uuid primary key references public.stories (id) on delete cascade,
  run_id text not null check (run_id ~ '^run-[0-9a-f]{12}$'),
  -- `GenerationRun` in apps/story.
  state json not null check (octet_length(state::text) <= 200000),
  is_running boolean not null,
  -- A run writes this every few seconds. One that is silent for long has died with its server.
  updated_at timestamptz not null default now()
);

-- The answers that a harness has given to one request, until one of them is good enough to become a version.
create table public.story_own_rounds (
  story_id uuid not null references public.stories (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- SHA-256 of `roundsKey`.
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  -- `OwnRounds` in apps/story: at most two answers of 400,000 characters.
  state json not null check (octet_length(state::text) <= 8000000),
  -- One higher with each change. A change names the one it has read, so two servers never write over each other.
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (story_id, user_id, key_hash)
);
create index story_own_rounds_user_id_idx on public.story_own_rounds (user_id);

create trigger set_story_generation_runs_updated_at before update on public.story_generation_runs
  for each row execute function public.update_updated_at_column();
create trigger set_story_own_rounds_updated_at before update on public.story_own_rounds
  for each row execute function public.update_updated_at_column();

alter table public.story_generation_runs enable row level security;
alter table public.story_own_rounds enable row level security;

create policy "Workspace members read generation runs" on public.story_generation_runs
  for select to authenticated using (public.can_read_story(story_id));
create policy "Workspace editors add generation runs" on public.story_generation_runs
  for insert to authenticated with check (public.can_edit_story(story_id));
create policy "Workspace editors change generation runs" on public.story_generation_runs
  for update to authenticated using (public.can_edit_story(story_id));
-- A start that is refused gives its place back.
create policy "Workspace editors delete generation runs" on public.story_generation_runs
  for delete to authenticated using (public.can_edit_story(story_id));

-- Also a guest: reading the request begins the rounds, and the app refuses the answer.
create policy "People manage their rounds" on public.story_own_rounds
  for all to authenticated using (user_id = (select auth.uid()) and public.can_read_story(story_id));

-- Supabase may give every new table all rights for everybody, also `truncate`, which no policy stops.
revoke all on public.story_generation_runs, public.story_own_rounds from public, anon, authenticated;
grant select, insert, update, delete on public.story_generation_runs, public.story_own_rounds to service_role;
-- Without the columns that say where a row belongs.
grant select, insert, delete on public.story_generation_runs, public.story_own_rounds to authenticated;
grant update (run_id, state, is_running) on public.story_generation_runs to authenticated;
grant update (state, revision) on public.story_own_rounds to authenticated;
