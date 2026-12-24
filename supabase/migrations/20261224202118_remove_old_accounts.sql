-- The account tables now come from the shared package @emk/accounts (ADR-020). Its file creates them, and it stops when
-- an older `tenants` table is there. So this file removes the old ones first, with everything that used them.
-- Nothing is hosted, so the rows go too. The accounts in auth.users stay.

-- `cascade` also removes the trigger on auth.users, which belongs to another role. An error in it blocked the sign-up.
drop function public.handle_new_user() cascade;

drop policy "Members can view presentations" on public.presentations;
drop policy "Members can create presentations" on public.presentations;
drop policy "Members can update presentations" on public.presentations;
drop policy "Members can delete presentations" on public.presentations;
drop policy "Members can manage slides" on public.slides;
drop policy "Members can view smart list sources" on public.smart_list_sources;
drop policy "Members can create smart list sources" on public.smart_list_sources;
drop policy "Members can update smart list sources" on public.smart_list_sources;
drop policy "Members can delete smart list sources" on public.smart_list_sources;
drop policy "Members can manage voice configs" on public.voice_configs;
drop policy "Presentation owners can manage publishing" on public.published_presentations;
drop policy "Owners can view analytics" on public.presentation_views;

-- Their slides, voices, lists and published versions go with them.
delete from public.presentations;
delete from public.smart_list_sources;
alter table public.presentations drop column tenant_id;
alter table public.smart_list_sources drop column tenant_id;

-- Together, because a policy of each table reads the other one.
drop table public.tenant_memberships, public.tenants;
drop type public.member_role;
