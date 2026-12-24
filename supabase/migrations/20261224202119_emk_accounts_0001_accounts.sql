-- @emk/accounts 0001_accounts.sql
-- Released SQL: do not edit it. `emk-accounts check` compares this copy with the package.
--
-- Organizations (tenants), workspaces, their members, who may read them, and the creation of a personal workspace.
--   * No account table yet: creates the four tables, their policies, triggers and functions.
--   * All four tables: creates and changes none of them. It compares them with the definition at the end of this file.
--   * Some of the four tables: stops.
-- In both cases it sets the grants, and creates ensure_personal_workspace and accounts_schema_differences.
-- At the end, a difference stops the file and undoes everything it did. So it must run in one transaction, as the
-- Supabase CLI does.

select set_config('emk_accounts.transaction', 'open', true);

do $transaction$
begin
  if coalesce(current_setting('emk_accounts.transaction', true), '') <> 'open' then
    raise exception 'Run this file in one transaction.';
  end if;
end;
$transaction$;

do $tables$
declare
  v_found text[] := array(
    select name from unnest(array['tenants', 'tenant_members', 'workspaces', 'workspace_members']) name
    where to_regclass('public.' || name) is not null
  );
begin
  if cardinality(v_found) = 4 then
    raise notice 'The account tables exist. They are compared, not changed.';
    return;
  end if;
  if cardinality(v_found) > 0 then
    raise exception 'Only some account tables exist: %. Remove or rename them first.', array_to_string(v_found, ', ');
  end if;

  if to_regprocedure('public.update_updated_at_column()') is null then
    create function public.update_updated_at_column() returns trigger
    language plpgsql
    set search_path = ''
    as $body$
    begin
      new.updated_at = now();
      return new;
    end;
    $body$;
  end if;

  create table public.tenants (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );

  create table public.tenant_members (
    tenant_id uuid not null references public.tenants (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    role text not null,
    created_at timestamptz not null default now(),
    primary key (tenant_id, user_id),
    constraint tenant_members_role_check check (role in ('owner', 'admin', 'member'))
  );

  create table public.workspaces (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenants (id) on delete cascade,
    name text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );

  create table public.workspace_members (
    workspace_id uuid not null references public.workspaces (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    role text not null,
    created_at timestamptz not null default now(),
    primary key (workspace_id, user_id),
    constraint workspace_members_role_check check (role in ('admin', 'member', 'guest'))
  );

  create index tenant_members_user_id_idx on public.tenant_members (user_id);
  create index workspace_members_user_id_idx on public.workspace_members (user_id);

  create trigger set_tenants_updated_at before update on public.tenants
    for each row execute function public.update_updated_at_column();
  create trigger set_workspaces_updated_at before update on public.workspaces
    for each row execute function public.update_updated_at_column();

  -- Security definer, so the lookup does not go through the policies that call it.
  create function public.is_tenant_member(check_tenant_id uuid) returns boolean
  language sql
  stable
  security definer
  set search_path = public
  as $body$
    select exists (
      select 1
      from public.tenant_members
      where tenant_id = check_tenant_id
        and user_id = auth.uid()
    );
  $body$;

  create function public.is_workspace_member(check_workspace_id uuid) returns boolean
  language sql
  stable
  security definer
  set search_path = public
  as $body$
    select exists (
      select 1
      from public.workspace_members
      where workspace_id = check_workspace_id
        and user_id = auth.uid()
    );
  $body$;

  alter table public.tenants enable row level security;
  alter table public.tenant_members enable row level security;
  alter table public.workspaces enable row level security;
  alter table public.workspace_members enable row level security;

  -- Reading only. No policy allows a write.
  create policy "Tenant members read tenants" on public.tenants
    for select to authenticated using (public.is_tenant_member(id));
  create policy "Tenant members read tenant members" on public.tenant_members
    for select to authenticated using (public.is_tenant_member(tenant_id));
  create policy "Workspace members read workspaces" on public.workspaces
    for select to authenticated using (public.is_workspace_member(id));
  create policy "Workspace members read workspace members" on public.workspace_members
    for select to authenticated using (public.is_workspace_member(workspace_id));
end;
$tables$;

-- Reading goes through the policies. Writing goes through functions and the server.
revoke all on public.tenants, public.tenant_members, public.workspaces, public.workspace_members
  from public, anon, authenticated;
grant select on public.tenants, public.tenant_members, public.workspaces, public.workspace_members to authenticated;
grant select, insert, update, delete
  on public.tenants, public.tenant_members, public.workspaces, public.workspace_members to service_role;

-- An existing database can lack one of them. The end of this file then lists it with all other differences.
do $helper_grants$
declare
  v_helper regprocedure;
begin
  foreach v_helper in array array_remove(array[
    to_regprocedure('public.is_tenant_member(uuid)'), to_regprocedure('public.is_workspace_member(uuid)')
  ], null) loop
    execute format('revoke all on function %s from public, anon', v_helper);
    execute format('grant execute on function %s to authenticated, service_role', v_helper);
  end loop;
end;
$helper_grants$;

create function public.ensure_personal_workspace(p_user_id uuid)
returns table (workspace_id uuid, tenant_id uuid, is_new boolean)
language plpgsql
set search_path = ''
as $body$
#variable_conflict use_column
declare
  v_workspace_id uuid;
  v_tenant_id uuid;
begin
  if p_user_id is null then
    raise exception 'A user id is needed.' using errcode = 'null_value_not_allowed';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_user_id::text));

  select workspace.id, workspace.tenant_id
    into v_workspace_id, v_tenant_id
  from public.workspace_members membership
  join public.workspaces workspace on workspace.id = membership.workspace_id
  where membership.user_id = p_user_id
  order by workspace.created_at, workspace.id
  limit 1;
  if found then
    return query select v_workspace_id, v_tenant_id, false;
    return;
  end if;

  insert into public.tenants (name) values ('Personal') returning id into v_tenant_id;
  insert into public.tenant_members (tenant_id, user_id, role) values (v_tenant_id, p_user_id, 'owner');
  insert into public.workspaces (tenant_id, name) values (v_tenant_id, 'Workspace') returning id into v_workspace_id;
  insert into public.workspace_members (workspace_id, user_id, role) values (v_workspace_id, p_user_id, 'admin');
  return query select v_workspace_id, v_tenant_id, true;
end;
$body$;

create function public.accounts_schema_differences()
returns table (item text, expected text, actual text)
language sql
stable
set search_path = ''
as $body$
  with account_tables (name, id) as (
    select name, to_regclass('public.' || name)
    from unnest(array['tenants', 'tenant_members', 'workspaces', 'workspace_members']) name
  ),
  account_functions (name, id) as (
    select name, to_regprocedure('public.' || name)
    from unnest(array[
      'is_tenant_member(uuid)', 'is_workspace_member(uuid)', 'ensure_personal_workspace(uuid)', 'update_updated_at_column()'
    ]) name
  ),
  expected (item, definition) as (
    values
      ('column tenants.id', 'uuid not null default gen_random_uuid()'),
      ('column tenants.name', 'text not null'),
      ('column tenants.created_at', 'timestamp with time zone not null default now()'),
      ('column tenants.updated_at', 'timestamp with time zone not null default now()'),
      ('column tenant_members.tenant_id', 'uuid not null'),
      ('column tenant_members.user_id', 'uuid not null'),
      ('column tenant_members.role', 'text not null'),
      ('column tenant_members.created_at', 'timestamp with time zone not null default now()'),
      ('column workspaces.id', 'uuid not null default gen_random_uuid()'),
      ('column workspaces.tenant_id', 'uuid not null'),
      ('column workspaces.name', 'text not null'),
      ('column workspaces.created_at', 'timestamp with time zone not null default now()'),
      ('column workspaces.updated_at', 'timestamp with time zone not null default now()'),
      ('column workspace_members.workspace_id', 'uuid not null'),
      ('column workspace_members.user_id', 'uuid not null'),
      ('column workspace_members.role', 'text not null'),
      ('column workspace_members.created_at', 'timestamp with time zone not null default now()'),
      ('constraint tenants_pkey on tenants', 'PRIMARY KEY (id)'),
      ('constraint tenant_members_pkey on tenant_members', 'PRIMARY KEY (tenant_id, user_id)'),
      ('constraint tenant_members_role_check on tenant_members',
        'CHECK ((role = ANY (ARRAY[''owner''::text, ''admin''::text, ''member''::text])))'),
      ('constraint tenant_members_tenant_id_fkey on tenant_members',
        'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint tenant_members_user_id_fkey on tenant_members',
        'FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE'),
      ('constraint workspaces_pkey on workspaces', 'PRIMARY KEY (id)'),
      ('constraint workspaces_tenant_id_fkey on workspaces',
        'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint workspace_members_pkey on workspace_members', 'PRIMARY KEY (workspace_id, user_id)'),
      ('constraint workspace_members_role_check on workspace_members',
        'CHECK ((role = ANY (ARRAY[''admin''::text, ''member''::text, ''guest''::text])))'),
      ('constraint workspace_members_user_id_fkey on workspace_members',
        'FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE'),
      ('constraint workspace_members_workspace_id_fkey on workspace_members',
        'FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE'),
      ('index tenant_members_user_id_idx on tenant_members',
        'CREATE INDEX tenant_members_user_id_idx ON public.tenant_members USING btree (user_id)'),
      ('index workspace_members_user_id_idx on workspace_members',
        'CREATE INDEX workspace_members_user_id_idx ON public.workspace_members USING btree (user_id)'),
      ('trigger set_tenants_updated_at on tenants',
        'on: CREATE TRIGGER set_tenants_updated_at BEFORE UPDATE ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()'),
      ('trigger set_workspaces_updated_at on workspaces',
        'on: CREATE TRIGGER set_workspaces_updated_at BEFORE UPDATE ON public.workspaces FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()'),
      ('row security of tenants', 'on'),
      ('row security of tenant_members', 'on'),
      ('row security of workspaces', 'on'),
      ('row security of workspace_members', 'on'),
      ('policy "Tenant members read tenants" on tenants',
        'permissive for select to authenticated using (public.is_tenant_member(id))'),
      ('policy "Tenant members read tenant members" on tenant_members',
        'permissive for select to authenticated using (public.is_tenant_member(tenant_id))'),
      ('policy "Workspace members read workspaces" on workspaces',
        'permissive for select to authenticated using (public.is_workspace_member(id))'),
      ('policy "Workspace members read workspace members" on workspace_members',
        'permissive for select to authenticated using (public.is_workspace_member(workspace_id))'),
      ('function update_updated_at_column()', 'trigger plpgsql: begin new.updated_at = now(); return new; end;'),
      ('function is_tenant_member(uuid)',
        'boolean sql stable security definer search_path=public: select exists ( select 1 from public.tenant_members where tenant_id = check_tenant_id and user_id = auth.uid() );'),
      ('function is_workspace_member(uuid)',
        'boolean sql stable security definer search_path=public: select exists ( select 1 from public.workspace_members where workspace_id = check_workspace_id and user_id = auth.uid() );'),
      ('function ensure_personal_workspace(uuid)', 'record plpgsql volatile search_path="": md5 99e5ecc965bc8f0543bf3abfe2e72df1'),
      ('execute of is_tenant_member(uuid)', 'authenticated, service_role'),
      ('execute of is_workspace_member(uuid)', 'authenticated, service_role'),
      ('execute of ensure_personal_workspace(uuid)', 'service_role'),
      ('grants of tenants to anon', 'none'),
      ('grants of tenant_members to anon', 'none'),
      ('grants of workspaces to anon', 'none'),
      ('grants of workspace_members to anon', 'none'),
      ('grants of tenants to authenticated', 'SELECT'),
      ('grants of tenant_members to authenticated', 'SELECT'),
      ('grants of workspaces to authenticated', 'SELECT'),
      ('grants of workspace_members to authenticated', 'SELECT'),
      ('grants of tenants to service_role', 'SELECT, INSERT, UPDATE, DELETE'),
      ('grants of tenant_members to service_role', 'SELECT, INSERT, UPDATE, DELETE'),
      ('grants of workspaces to service_role', 'SELECT, INSERT, UPDATE, DELETE'),
      ('grants of workspace_members to service_role', 'SELECT, INSERT, UPDATE, DELETE')
  ),
  columns as (
    select t.id as table_id, a.attnum, format('column %s.%s', t.name, a.attname) as item,
      format_type(a.atttypid, a.atttypmod)
        || case when a.attnotnull then ' not null' else '' end
        || coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), '') as definition,
      a.attnotnull and d.adbin is null and a.attidentity = '' as needs_a_value
    from account_tables t
    join pg_catalog.pg_attribute a on a.attrelid = t.id and a.attnum > 0 and not a.attisdropped
    left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  ),
  own_columns as (
    select c.table_id, array_agg(c.attnum) as numbers
    from columns c
    where c.item in (select e.item from expected e)
    group by c.table_id
  ),
  -- Unique rules and exclusions of a product. is_on_own: a column of the package decides which rows it refuses, as a
  -- key, in an expression or in the condition. An included column decides nothing. The stored
  -- expression names its columns by number, and 0 is the whole row.
  -- has_key: a unique rule with the primary key as a part of its key cannot refuse a row, so it is fine.
  indexes as (
    select t.id as table_id, i.indexrelid, i.indisunique, i.indisvalid,
      format('index %s on %s', c.relname, t.name) as item, pg_get_indexdef(i.indexrelid) as definition,
      o.numbers && k.numbers
        or concat(i.indexprs, i.indpred) ~ format(':varattno (0|%s) ', array_to_string(o.numbers, '|')) as is_on_own,
      exists (
        select 1 from pg_catalog.pg_index p
        where p.indrelid = t.id and p.indisprimary and p.indkey::int2[] <@ k.numbers
      ) as has_key,
      -- A foreign key names the index that it uses too, but does not own it.
      exists (
        select 1 from pg_catalog.pg_constraint k
        where k.conindid = i.indexrelid and k.conrelid = t.id and k.contype in ('p', 'u', 'x')
      ) as is_constraint
    from account_tables t
    join pg_catalog.pg_index i on i.indrelid = t.id
    join pg_catalog.pg_class c on c.oid = i.indexrelid
    cross join lateral (select (i.indkey::int2[])[0:i.indnkeyatts - 1] as numbers) k
    left join own_columns o on o.table_id = t.id
  ),
  found (item, definition) as (
    select c.item, case when c.item in (select e.item from expected e) then c.definition else c.definition || ', and no default' end
    from columns c
    where c.item in (select e.item from expected e) or c.needs_a_value
    union all
    select k.item, k.definition
    from (
      select format('constraint %s on %s', k.conname, t.name) as item, pg_get_constraintdef(k.oid) as definition,
        case k.contype
          when 'p' then true
          when 'u' then i.is_on_own and not i.has_key
          when 'x' then i.is_on_own
          -- Column 0 is the whole row.
          when 'c' then o.numbers && k.conkey or 0 = any (k.conkey)
          -- With a column of the product in it, the product decides whether the key applies. Not with "match full":
          -- it refuses a row in which only some of the columns are null.
          when 'f' then k.conkey <@ o.numbers or (k.confmatchtype = 'f' and k.conkey && o.numbers)
        end as is_not_allowed
      from account_tables t
      join pg_catalog.pg_constraint k on k.conrelid = t.id and k.contype in ('p', 'u', 'f', 'c', 'x')
      left join own_columns o on o.table_id = t.id
      left join indexes i on i.indexrelid = k.conindid and i.table_id = t.id
    ) k
    where k.item in (select e.item from expected e) or k.is_not_allowed
    union all
    select i.item, i.definition || case when i.indisvalid then '' else ' (invalid)' end
    from indexes i
    where i.item in (select e.item from expected e)
      or (i.indisunique and not i.is_constraint and not i.has_key and i.is_on_own)
    union all
    select format('trigger %s on %s', g.tgname, t.name),
      case g.tgenabled when 'O' then 'on: ' else 'not always on: ' end || pg_get_triggerdef(g.oid)
    from account_tables t
    join pg_catalog.pg_trigger g on g.tgrelid = t.id and not g.tgisinternal
    where format('trigger %s on %s', g.tgname, t.name) in (select e.item from expected e)
    union all
    select format('row security of %s', t.name), case when c.relrowsecurity then 'on' else 'off' end
    from account_tables t
    join pg_catalog.pg_class c on c.oid = t.id
    union all
    select format('policy %I on %s', p.policyname, t.name),
      lower(p.permissive) || ' for ' || lower(p.cmd) || ' to ' || array_to_string(p.roles, ', ')
        || coalesce(' using (' || p.qual || ')', '') || coalesce(' with check (' || p.with_check || ')', '')
    from account_tables t
    join pg_catalog.pg_policies p on p.schemaname = 'public' and p.tablename = t.name
    union all
    select format('function %s', f.name),
      case when p.prorettype = 'trigger'::regtype
        -- Shared with the tables of the product, which may have its own settings for it.
        then 'trigger ' || l.lanname || ': ' || lower(b.body)
        else format_type(p.prorettype, null) || ' ' || l.lanname
          || case p.provolatile when 's' then ' stable' when 'i' then ' immutable' else ' volatile' end
          || case when p.prosecdef then ' security definer' else '' end
          || coalesce(' ' || array_to_string(p.proconfig, ' '), '')
          || ': ' || case when length(b.body) > 300 then 'md5 ' || md5(b.body) else b.body end
      end
    from account_functions f
    join pg_catalog.pg_proc p on p.oid = f.id
    join pg_catalog.pg_language l on l.oid = p.prolang
    cross join lateral (select btrim(regexp_replace(p.prosrc, '\s+', ' ', 'g')) as body) b
    union all
    select format('execute of %s', f.name),
      coalesce((
        select string_agg(r, ', ' order by r) from unnest(array['anon', 'authenticated', 'service_role']) r
        where has_function_privilege(r, f.id, 'EXECUTE')
      ), 'none')
    from account_functions f
    where f.id is not null and f.name <> 'update_updated_at_column()'
    union all
    select format('grants of %s to %s', t.name, r.name),
      coalesce((
        select string_agg(g.privilege, ', ' order by g.position)
        from unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES', 'DELETE', 'TRUNCATE', 'TRIGGER'])
          with ordinality g (privilege, position)
        where (r.name <> 'service_role' or g.privilege in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'))
          and case when g.privilege in ('DELETE', 'TRUNCATE', 'TRIGGER')
            then has_table_privilege(r.name, t.id, g.privilege)
            else has_any_column_privilege(r.name, t.id, g.privilege)
          end
      ), 'none')
    from account_tables t
    cross join unnest(array['anon', 'authenticated', 'service_role']) r (name)
    where t.id is not null
  )
  select coalesce(e.item, f.item), e.definition, f.definition
  from expected e
  full join found f on f.item = e.item
  where e.definition is distinct from f.definition
  order by 1;
$body$;

revoke all on function public.ensure_personal_workspace(uuid), public.accounts_schema_differences()
  from public, anon, authenticated;
grant execute on function public.ensure_personal_workspace(uuid), public.accounts_schema_differences() to service_role;

comment on function public.ensure_personal_workspace(uuid) is
  'The oldest workspace of this person, or a new organization with one workspace. is_new tells a wrapper to add the setup of the product, in the same transaction. Holds an advisory lock on the person until the end of the transaction.';
comment on function public.accounts_schema_differences() is
  'What differs from the definition of @emk/accounts. No row means that nothing does. actual is null when something is missing, expected is null when something is there that the package does not allow.';

do $verify$
declare
  v_differences text;
begin
  select string_agg(format(E'\n- %s\n  expected: %s\n  actual: %s', item, coalesce(expected, 'nothing'), coalesce(actual, 'nothing')), '')
    into v_differences
  from public.accounts_schema_differences();
  if v_differences is not null then
    raise exception 'The account tables differ from @emk/accounts. %',
      case when current_setting('emk_accounts.transaction', true) = 'open' then 'Nothing was changed.'
        else 'The file did not run in one transaction, so what it changed stays.' end || v_differences;
  end if;
end;
$verify$;
