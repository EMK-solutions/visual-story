-- Presentations and lists belong to a workspace. Everybody in it reads them. Its admins and members also create, change
-- and delete them. A guest only reads. The tables of a presentation follow the presentation.

-- The package answers who is in a workspace, with guests. This is the rule of this product about its own data.
-- Security definer, as the lookup functions of the package, so a policy needs no second policy.
create function public.can_edit_workspace_content(check_workspace_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members
    where workspace_id = check_workspace_id
      and user_id = auth.uid()
      and role in ('admin', 'member')
  );
$$;
revoke all on function public.can_edit_workspace_content(uuid) from public, anon;
grant execute on function public.can_edit_workspace_content(uuid) to authenticated, service_role;

alter table public.presentations
  add column workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- Only for the key below: a list and its presentation are in the same workspace.
  add constraint presentations_id_workspace_id_key unique (id, workspace_id);
create index presentations_workspace_id_idx on public.presentations (workspace_id);

alter table public.smart_list_sources
  add column workspace_id uuid not null references public.workspaces (id) on delete cascade,
  drop constraint smart_list_sources_presentation_id_fkey,
  add constraint smart_list_sources_presentation_fkey
    foreign key (presentation_id, workspace_id) references public.presentations (id, workspace_id) on delete cascade;
create index smart_list_sources_workspace_id_idx on public.smart_list_sources (workspace_id);

create policy "Workspace members read presentations" on public.presentations
  for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Workspace editors create presentations" on public.presentations
  for insert to authenticated
  with check (public.can_edit_workspace_content(workspace_id) and created_by_user_id = (select auth.uid()));
create policy "Workspace editors change presentations" on public.presentations
  for update to authenticated using (public.can_edit_workspace_content(workspace_id));
create policy "Workspace editors delete presentations" on public.presentations
  for delete to authenticated using (public.can_edit_workspace_content(workspace_id));

create policy "Workspace members read lists" on public.smart_list_sources
  for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Workspace editors manage lists" on public.smart_list_sources
  for all to authenticated using (public.can_edit_workspace_content(workspace_id));

create policy "Workspace members read slides" on public.slides
  for select to authenticated using (exists (
    select 1 from public.presentations p where p.id = presentation_id and public.is_workspace_member(p.workspace_id)
  ));
create policy "Workspace editors manage slides" on public.slides
  for all to authenticated using (exists (
    select 1 from public.presentations p where p.id = presentation_id and public.can_edit_workspace_content(p.workspace_id)
  ));

create policy "Workspace members read voice configs" on public.voice_configs
  for select to authenticated using (exists (
    select 1 from public.presentations p where p.id = presentation_id and public.is_workspace_member(p.workspace_id)
  ));
create policy "Workspace editors manage voice configs" on public.voice_configs
  for all to authenticated using (exists (
    select 1 from public.presentations p where p.id = presentation_id and public.can_edit_workspace_content(p.workspace_id)
  ));

-- A row holds the password of a shared presentation. The old rule showed every row to everybody, so it goes. The public
-- page, once it is built, reads through the server.
drop policy "Anyone can view published presentations" on public.published_presentations;
create policy "Workspace editors manage publishing" on public.published_presentations
  for all to authenticated using (exists (
    select 1 from public.presentations p where p.id = presentation_id and public.can_edit_workspace_content(p.workspace_id)
  ));

-- The server will count views. Before, everybody could add rows.
drop policy "Anyone can record views" on public.presentation_views;
-- Security definer, because a guest reads the views but not the published presentation, which holds the password.
create function public.can_read_presentation_views(check_published_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.published_presentations published
    join public.presentations p on p.id = published.presentation_id
    where published.id = check_published_id and public.is_workspace_member(p.workspace_id)
  );
$$;
revoke all on function public.can_read_presentation_views(uuid) from public, anon;
grant execute on function public.can_read_presentation_views(uuid) to authenticated, service_role;
create policy "Workspace members read views" on public.presentation_views
  for select to authenticated using (public.can_read_presentation_views(published_id));

-- Supabase may give every new table all rights for everybody, also `truncate`, which no policy stops.
revoke all on public.presentations, public.slides, public.smart_list_sources, public.voice_configs, public.exports,
  public.published_presentations, public.presentation_views
  from public, anon, authenticated;
grant select, insert, update, delete on public.presentations, public.slides, public.smart_list_sources, public.voice_configs,
  public.exports, public.published_presentations, public.presentation_views to service_role;

-- Without the columns that say where a row belongs and who made it: nobody moves a row into another workspace, also not
-- through another presentation. A list may change its presentation, because its key keeps it in the workspace.
grant select, insert, delete on public.presentations, public.smart_list_sources to authenticated;
grant update (name, description, intent, script, settings, status, thumbnail_url, is_published, published_at)
  on public.presentations to authenticated;
grant update (presentation_id, name, description, icon_set_id, secondary_icon_set_id, data, share_token)
  on public.smart_list_sources to authenticated;
grant select, insert, delete on public.slides, public.voice_configs, public.published_presentations to authenticated;
grant update ("order", content, animation_template, elements, duration, transition) on public.slides to authenticated;
grant update (voice_id, global_audio_url, slide_configs) on public.voice_configs to authenticated;
grant update (share_id, visibility, password, allow_embed, allow_download, expires_at, published_at, view_count, thumbnail_url,
  og_image_url) on public.published_presentations to authenticated;
grant select on public.presentation_views to authenticated;
grant select, insert on public.exports to authenticated;
