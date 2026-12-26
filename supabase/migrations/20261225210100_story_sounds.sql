-- The sounds of the recordings (ADR-023), in a private bucket: <workspace id>/<story id>/<recording id>.wav

-- The workspace that the first folder names; null for any other name, so such a file belongs to nobody.
create function public.workspace_of_sound(file_name text) returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(file_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(file_name, '/', 1)::uuid
  end;
$$;
revoke all on function public.workspace_of_sound(text) from public, anon;
grant execute on function public.workspace_of_sound(text) to authenticated, service_role;

-- The storage service makes its tables. The database tests and a local Supabase without storage do not have them.
do $storage$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'There is no storage here, so sounds cannot be kept.';
    return;
  end if;

  -- 31 MB: a WAV of 15 minutes, the longest recording (`MAX_RECORDING_SECONDS`), has 29 MB.
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('story-sounds', 'story-sounds', false, 32505856, array['audio/wav'])
  on conflict (id) do nothing;

  create policy "Workspace members read story sounds" on storage.objects
    for select to authenticated
    using (bucket_id = 'story-sounds' and public.is_workspace_member(public.workspace_of_sound(name)));
  create policy "Workspace editors add story sounds" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'story-sounds' and public.can_edit_workspace_content(public.workspace_of_sound(name)));
  create policy "Workspace editors change story sounds" on storage.objects
    for update to authenticated
    using (bucket_id = 'story-sounds' and public.can_edit_workspace_content(public.workspace_of_sound(name)))
    with check (bucket_id = 'story-sounds' and public.can_edit_workspace_content(public.workspace_of_sound(name)));
  create policy "Workspace editors delete story sounds" on storage.objects
    for delete to authenticated
    using (bucket_id = 'story-sounds' and public.can_edit_workspace_content(public.workspace_of_sound(name)));
end;
$storage$;
