-- @emk/billing 0001_billing.sql
-- Released SQL: do not edit it. `emk-billing check` compares this copy with the package.
--
-- Usage and limits of an organization: a monthly allowance of credits, prepaid credits, reservations and a ledger.
-- Needs the tables of @emk/accounts, so its copy comes after the copy of 0001_accounts.sql.
-- The file changes no table that exists. It must run in one transaction, as the Supabase CLI does.
--
-- After it, a migration of the product sets the defaults: select public.set_billing_defaults(<credits>, 'stop' or 'warn');

select set_config('emk_billing.transaction', 'open', true);

do $start$
begin
  if coalesce(current_setting('emk_billing.transaction', true), '') <> 'open' then
    raise exception 'Run this file in one transaction.';
  end if;
  if to_regclass('public.tenants') is null or to_regclass('public.workspaces') is null
    or to_regprocedure('public.is_tenant_member(uuid)') is null then
    raise exception 'The account tables are missing. Run the SQL of @emk/accounts first.';
  end if;
end;
$start$;

-- No amount is above 1000000000000: the credits of one operation, one grant or one allowance, and the cost of one
-- operation in micros. The sums of an organization are bigint, so they hold more than 9 million rows of that size.
-- Without this limit, one wrong amount could make every later sum fail.

-- One row: what an organization gets when it has no values of its own.
create table public.billing_defaults (
  is_only_row boolean primary key default true,
  monthly_credits bigint not null,
  on_limit text not null,
  constraint billing_defaults_is_only_row_check check (is_only_row),
  constraint billing_defaults_monthly_credits_check check (monthly_credits between 0 and 1000000000000),
  constraint billing_defaults_on_limit_check check (on_limit in ('stop', 'warn'))
);

-- Null means the default. The row is also the lock of the organization.
create table public.billing_accounts (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  monthly_credits bigint,
  on_limit text,
  constraint billing_accounts_monthly_credits_check check (monthly_credits between 0 and 1000000000000),
  constraint billing_accounts_on_limit_check check (on_limit in ('stop', 'warn'))
);

-- Prepaid credits. credits_used only grows, and only while the organization is locked.
create table public.credit_grants (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  grant_key text not null,
  credits bigint not null,
  credits_used bigint not null default 0,
  expires_at timestamptz,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint credit_grants_tenant_id_grant_key_key unique (tenant_id, grant_key),
  constraint credit_grants_credits_check check (credits between 1 and 1000000000000),
  constraint credit_grants_credits_used_check check (credits_used between 0 and credits)
);

-- Operations that run now. Settling or releasing one deletes its row. A row that is left after expires_at belongs to a
-- process that died: it holds no credits any more, and it can still be settled.
create table public.usage_reservations (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  operation_key text not null,
  workspace_id uuid references public.workspaces (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  feature text not null,
  credits bigint not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (tenant_id, operation_key),
  constraint usage_reservations_credits_check check (credits between 1 and 1000000000000)
);

-- One row for each paid operation. Rows are only added.
create table public.usage_ledger (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  operation_key text not null,
  workspace_id uuid references public.workspaces (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  feature text not null,
  month date not null,
  credits bigint not null,
  prepaid_credits bigint not null,
  cost_micros bigint,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  primary key (tenant_id, operation_key),
  constraint usage_ledger_credits_check check (credits between 0 and 1000000000000),
  constraint usage_ledger_prepaid_credits_check check (prepaid_credits between 0 and credits),
  constraint usage_ledger_cost_micros_check check (cost_micros between 0 and 1000000000000),
  constraint usage_ledger_month_check check (extract(day from month) = 1)
);
comment on column public.usage_ledger.prepaid_credits is 'The part of credits that came from credit_grants. The rest counts against the allowance of the month, also when it is above it.';
comment on column public.usage_ledger.cost_micros is 'What the operation cost the product, in millionths of a US dollar. Internal: never show it to a customer. Null when it is not known.';

create index usage_ledger_tenant_id_month_idx on public.usage_ledger (tenant_id, month);
create index usage_ledger_workspace_id_idx on public.usage_ledger (workspace_id);
create index usage_ledger_user_id_idx on public.usage_ledger (user_id);
create index usage_reservations_workspace_id_idx on public.usage_reservations (workspace_id);
create index usage_reservations_user_id_idx on public.usage_reservations (user_id);

-- No policy: a member reads through usage_summary, the server writes through the functions.
alter table public.billing_defaults enable row level security;
alter table public.billing_accounts enable row level security;
alter table public.credit_grants enable row level security;
alter table public.usage_reservations enable row level security;
alter table public.usage_ledger enable row level security;
revoke all on public.billing_defaults, public.billing_accounts, public.credit_grants, public.usage_reservations,
  public.usage_ledger from public, anon, authenticated, service_role;
grant select on public.billing_defaults, public.billing_accounts, public.credit_grants, public.usage_reservations,
  public.usage_ledger to service_role;

-- The first day of the month in UTC. Every limit uses this month.
create function public.billing_month(p_time timestamptz) returns date
language sql
immutable
set search_path = ''
as $body$
  select date_trunc('month', p_time at time zone 'UTC')::date;
$body$;

-- What an organization has now. No row without defaults.
create function public.billing_balance(p_tenant_id uuid)
returns table (
  on_limit text, monthly_credits bigint, used_credits bigint, used_prepaid_credits bigint,
  reserved_credits bigint, prepaid_credits_left bigint, credits_left bigint
)
language sql
stable
set search_path = ''
as $body$
  select b.on_limit, b.monthly_credits, b.used, b.used_prepaid, b.reserved, b.prepaid_left,
    greatest(0, greatest(0, b.monthly_credits - (b.used - b.used_prepaid)) + b.prepaid_left - b.reserved)
  from (
    select coalesce(a.on_limit, d.on_limit) as on_limit, coalesce(a.monthly_credits, d.monthly_credits) as monthly_credits,
      u.used, u.used_prepaid, r.reserved, g.prepaid_left
    from public.billing_defaults d
    left join public.billing_accounts a on a.tenant_id = p_tenant_id
    cross join lateral (
      select coalesce(sum(l.credits), 0)::bigint as used, coalesce(sum(l.prepaid_credits), 0)::bigint as used_prepaid
      from public.usage_ledger l
      where l.tenant_id = p_tenant_id and l.month = public.billing_month(now())
    ) u
    cross join lateral (
      select coalesce(sum(o.credits), 0)::bigint as reserved
      from public.usage_reservations o
      where o.tenant_id = p_tenant_id and o.expires_at > now()
    ) r
    cross join lateral (
      select coalesce(sum(c.credits - c.credits_used), 0)::bigint as prepaid_left
      from public.credit_grants c
      where c.tenant_id = p_tenant_id and (c.expires_at is null or c.expires_at > now())
    ) g
  ) b;
$body$;

-- Every change of credits takes this lock first, so the changes of one organization run one after the other.
create function public.lock_billing_account(p_tenant_id uuid, p_user_id uuid) returns void
language plpgsql
set search_path = ''
as $body$
begin
  -- With another level, the sums after the lock would not see what other transactions booked before it.
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Usage needs the isolation level read committed, not %.', current_setting('transaction_isolation')
      using errcode = 'active_sql_transaction';
  end if;
  if not exists (select 1 from public.billing_defaults) then
    raise exception 'The billing defaults are missing. Call set_billing_defaults in a migration.'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  -- The person, then the organization, as the deletion of an account does. The other order would be a deadlock.
  perform 1 from auth.users person where person.id = p_user_id for key share;
  perform 1 from public.tenants t where t.id = p_tenant_id for key share;
  if not found then
    raise exception 'There is no organization with this id.' using errcode = 'foreign_key_violation';
  end if;
  insert into public.billing_accounts (tenant_id) values (p_tenant_id) on conflict (tenant_id) do nothing;
  perform 1 from public.billing_accounts a where a.tenant_id = p_tenant_id for update;
end;
$body$;

-- Adds the ledger row and takes prepaid credits for what the allowance of the month does not cover. The caller holds
-- the lock. p_time: the start of the operation. It says which month and which prepaid credits count.
create function public.book_usage(
  p_tenant_id uuid, p_operation_key text, p_workspace_id uuid, p_user_id uuid, p_feature text,
  p_credits bigint, p_cost_micros bigint, p_details jsonb, p_time timestamptz
) returns void
language plpgsql
set search_path = ''
as $body$
declare
  v_month date := public.billing_month(p_time);
  v_prepaid bigint;
  v_open bigint;
  v_part bigint;
  v_grant record;
begin
  if p_credits is null or p_credits < 0 then
    raise exception 'Credits must be 0 or more.' using errcode = 'invalid_parameter_value';
  end if;
  perform public.require_billing_amounts(p_credits, p_cost_micros);

  select greatest(0, p_credits - greatest(0, coalesce(a.monthly_credits, d.monthly_credits) - (
      select coalesce(sum(l.credits - l.prepaid_credits), 0)
      from public.usage_ledger l
      where l.tenant_id = p_tenant_id and l.month = v_month
    )))
    into v_open
  from public.billing_defaults d
  left join public.billing_accounts a on a.tenant_id = p_tenant_id;

  select least(v_open, coalesce(sum(c.credits - c.credits_used), 0))
    into v_prepaid
  from public.credit_grants c
  where c.tenant_id = p_tenant_id and (c.expires_at is null or c.expires_at > p_time);

  insert into public.usage_ledger
    (tenant_id, operation_key, workspace_id, user_id, feature, month, credits, prepaid_credits, cost_micros, details)
  values (p_tenant_id, p_operation_key, p_workspace_id, p_user_id, p_feature, v_month, p_credits, v_prepaid,
    p_cost_micros, coalesce(p_details, '{}'));

  v_open := v_prepaid;
  for v_grant in
    select c.id, c.credits - c.credits_used as credits_left
    from public.credit_grants c
    where c.tenant_id = p_tenant_id and c.credits_used < c.credits and (c.expires_at is null or c.expires_at > p_time)
    order by c.expires_at nulls last, c.created_at, c.id
  loop
    exit when v_open = 0;
    v_part := least(v_open, v_grant.credits_left);
    update public.credit_grants c set credits_used = c.credits_used + v_part where c.id = v_grant.id;
    v_open := v_open - v_part;
  end loop;
end;
$body$;

create function public.require_tenant_workspace(p_tenant_id uuid, p_workspace_id uuid) returns void
language plpgsql
set search_path = ''
as $body$
begin
  if p_workspace_id is not null
    and not exists (select 1 from public.workspaces w where w.id = p_workspace_id and w.tenant_id = p_tenant_id) then
    raise exception 'The workspace is not in this organization.' using errcode = 'foreign_key_violation';
  end if;
end;
$body$;

-- The checks of the tables hold the same limit. This one says what is wrong.
create function public.require_billing_amounts(p_credits bigint, p_cost_micros bigint) returns void
language plpgsql
set search_path = ''
as $body$
begin
  if p_credits > 1000000000000 then
    raise exception 'Credits must be at most 1000000000000.' using errcode = 'invalid_parameter_value';
  end if;
  if p_cost_micros > 1000000000000 then
    raise exception 'The cost must be at most 1000000000000 micros.' using errcode = 'invalid_parameter_value';
  end if;
end;
$body$;

create function public.set_billing_defaults(p_monthly_credits bigint, p_on_limit text) returns void
language sql
security definer
set search_path = ''
as $body$
  select public.require_billing_amounts(p_monthly_credits, null);
  insert into public.billing_defaults (monthly_credits, on_limit) values (p_monthly_credits, p_on_limit)
  on conflict (is_only_row) do update set monthly_credits = excluded.monthly_credits, on_limit = excluded.on_limit;
$body$;

create function public.set_billing_account(p_tenant_id uuid, p_monthly_credits bigint, p_on_limit text) returns void
language plpgsql
security definer
set search_path = ''
as $body$
begin
  perform public.require_billing_amounts(p_monthly_credits, null);
  perform public.lock_billing_account(p_tenant_id, null);
  update public.billing_accounts a set monthly_credits = p_monthly_credits, on_limit = p_on_limit
  where a.tenant_id = p_tenant_id;
end;
$body$;

create function public.grant_credits(
  p_tenant_id uuid, p_grant_key text, p_credits bigint, p_expires_at timestamptz, p_reason text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $body$
begin
  perform public.require_billing_amounts(p_credits, null);
  if not isfinite(p_expires_at) then
    raise exception 'The end of the credits must be a date, or null for never.' using errcode = 'invalid_parameter_value';
  end if;
  perform public.lock_billing_account(p_tenant_id, null);
  insert into public.credit_grants (tenant_id, grant_key, credits, expires_at, reason)
  values (p_tenant_id, p_grant_key, p_credits, p_expires_at, p_reason)
  on conflict (tenant_id, grant_key) do nothing;
  return found;
end;
$body$;

create function public.reserve_usage(
  p_tenant_id uuid, p_operation_key text, p_workspace_id uuid, p_user_id uuid, p_feature text,
  p_credits bigint, p_valid_seconds integer
) returns table (is_reserved boolean, credits_left bigint)
language plpgsql
security definer
set search_path = ''
as $body$
#variable_conflict use_column
declare
  v_balance record;
begin
  if p_valid_seconds is null or p_valid_seconds not between 1 and 86400 then
    raise exception 'A reservation is valid for 1 second to 1 day.' using errcode = 'invalid_parameter_value';
  end if;
  perform public.lock_billing_account(p_tenant_id, p_user_id);
  -- A known key comes before every other answer, so a repeated call never looks like a reached limit.
  if exists (select 1 from public.usage_reservations o where o.tenant_id = p_tenant_id and o.operation_key = p_operation_key) then
    raise exception 'This operation is reserved already.' using errcode = 'unique_violation';
  end if;
  if exists (select 1 from public.usage_ledger l where l.tenant_id = p_tenant_id and l.operation_key = p_operation_key) then
    raise exception 'This operation is in the ledger already.' using errcode = 'unique_violation';
  end if;
  perform public.require_billing_amounts(p_credits, null);
  perform public.require_tenant_workspace(p_tenant_id, p_workspace_id);

  select * into strict v_balance from public.billing_balance(p_tenant_id);
  if v_balance.on_limit = 'stop' and p_credits > v_balance.credits_left then
    return query select false, v_balance.credits_left;
    return;
  end if;

  insert into public.usage_reservations
    (tenant_id, operation_key, workspace_id, user_id, feature, credits, expires_at)
  values (p_tenant_id, p_operation_key, p_workspace_id, p_user_id, p_feature, p_credits,
    now() + make_interval(secs => p_valid_seconds));
  return query select true, greatest(0, v_balance.credits_left - p_credits);
end;
$body$;

create function public.settle_usage(
  p_tenant_id uuid, p_operation_key text, p_credits bigint, p_cost_micros bigint, p_details jsonb
) returns bigint
language plpgsql
security definer
set search_path = ''
as $body$
declare
  v_operation public.usage_reservations;
begin
  perform public.lock_billing_account(p_tenant_id, (
    select o.user_id from public.usage_reservations o
    where o.tenant_id = p_tenant_id and o.operation_key = p_operation_key
  ));
  if not exists (select 1 from public.usage_ledger l where l.tenant_id = p_tenant_id and l.operation_key = p_operation_key) then
    select * into v_operation from public.usage_reservations o
    where o.tenant_id = p_tenant_id and o.operation_key = p_operation_key;
    if not found then
      raise exception 'There is no reservation for this operation.' using errcode = 'no_data_found';
    end if;
    perform public.book_usage(p_tenant_id, p_operation_key, v_operation.workspace_id, v_operation.user_id,
      v_operation.feature, p_credits, p_cost_micros, p_details, v_operation.created_at);
  end if;
  -- Also when the key was in the ledger already, so that an operation never counts twice.
  delete from public.usage_reservations o where o.tenant_id = p_tenant_id and o.operation_key = p_operation_key;
  return (select b.credits_left from public.billing_balance(p_tenant_id) b);
end;
$body$;

create function public.release_usage(p_tenant_id uuid, p_operation_key text) returns void
language plpgsql
security definer
set search_path = ''
as $body$
begin
  -- Waits for a call that reserves this key now, also when it is the first one of the organization and makes the
  -- billing row. The order of lock_billing_account, but without its errors: there may be nothing to release.
  perform 1 from public.tenants t where t.id = p_tenant_id for key share;
  if not found then
    return;
  end if;
  insert into public.billing_accounts (tenant_id) values (p_tenant_id) on conflict (tenant_id) do nothing;
  perform 1 from public.billing_accounts a where a.tenant_id = p_tenant_id for update;
  delete from public.usage_reservations o where o.tenant_id = p_tenant_id and o.operation_key = p_operation_key;
end;
$body$;

create function public.record_usage(
  p_tenant_id uuid, p_operation_key text, p_workspace_id uuid, p_user_id uuid, p_feature text,
  p_credits bigint, p_cost_micros bigint, p_details jsonb
) returns bigint
language plpgsql
security definer
set search_path = ''
as $body$
begin
  perform public.lock_billing_account(p_tenant_id, p_user_id);
  perform public.require_tenant_workspace(p_tenant_id, p_workspace_id);
  if not exists (select 1 from public.usage_ledger l where l.tenant_id = p_tenant_id and l.operation_key = p_operation_key) then
    perform public.book_usage(p_tenant_id, p_operation_key, p_workspace_id, p_user_id, p_feature, p_credits,
      p_cost_micros, p_details, now());
  end if;
  -- An operation that is booked holds no credits any more.
  delete from public.usage_reservations o where o.tenant_id = p_tenant_id and o.operation_key = p_operation_key;
  return (select b.credits_left from public.billing_balance(p_tenant_id) b);
end;
$body$;

create function public.usage_summary(p_tenant_id uuid)
returns table (
  on_limit text, monthly_credits bigint, used_credits bigint, used_prepaid_credits bigint, reserved_credits bigint,
  prepaid_credits_left bigint, credits_left bigint, resets_at timestamptz, prepaid_expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $body$
  select b.on_limit, b.monthly_credits, b.used_credits, b.used_prepaid_credits, b.reserved_credits,
    b.prepaid_credits_left, b.credits_left,
    (public.billing_month(now()) + interval '1 month') at time zone 'UTC',
    (select min(c.expires_at) from public.credit_grants c
      where c.tenant_id = p_tenant_id and c.expires_at > now() and c.credits_used < c.credits)
  from public.billing_balance(p_tenant_id) b
  where public.is_tenant_member(p_tenant_id);
$body$;

-- Compares the billing tables and functions with the definition of the package. Everything in the tables belongs to it.
create function public.billing_schema_differences()
returns table (item text, expected text, actual text)
language sql
stable
set search_path = ''
as $body$
  with billing_tables (name, id) as (
    select name, to_regclass('public.' || name)
    from unnest(array['billing_defaults', 'billing_accounts', 'credit_grants', 'usage_reservations', 'usage_ledger']) name
  ),
  billing_functions (name, id) as (
    select name, to_regprocedure('public.' || name)
    from unnest(array[
      'billing_month(timestamptz)', 'billing_balance(uuid)', 'lock_billing_account(uuid,uuid)',
      'book_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb,timestamptz)', 'require_tenant_workspace(uuid,uuid)',
      'require_billing_amounts(bigint,bigint)',
      'set_billing_defaults(bigint,text)', 'set_billing_account(uuid,bigint,text)',
      'grant_credits(uuid,text,bigint,timestamptz,text)', 'reserve_usage(uuid,text,uuid,uuid,text,bigint,integer)',
      'settle_usage(uuid,text,bigint,bigint,jsonb)', 'release_usage(uuid,text)',
      'record_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb)', 'usage_summary(uuid)'
    ]) name
  ),
  expected (item, definition) as (
    values
      ('column billing_defaults.is_only_row', 'boolean not null default true'),
      ('column billing_defaults.monthly_credits', 'bigint not null'),
      ('column billing_defaults.on_limit', 'text not null'),
      ('column billing_accounts.tenant_id', 'uuid not null'),
      ('column billing_accounts.monthly_credits', 'bigint'),
      ('column billing_accounts.on_limit', 'text'),
      ('column credit_grants.id', 'uuid not null default gen_random_uuid()'),
      ('column credit_grants.tenant_id', 'uuid not null'),
      ('column credit_grants.grant_key', 'text not null'),
      ('column credit_grants.credits', 'bigint not null'),
      ('column credit_grants.credits_used', 'bigint not null default 0'),
      ('column credit_grants.expires_at', 'timestamp with time zone'),
      ('column credit_grants.reason', 'text not null'),
      ('column credit_grants.created_at', 'timestamp with time zone not null default now()'),
      ('column usage_reservations.tenant_id', 'uuid not null'),
      ('column usage_reservations.operation_key', 'text not null'),
      ('column usage_reservations.workspace_id', 'uuid'),
      ('column usage_reservations.user_id', 'uuid'),
      ('column usage_reservations.feature', 'text not null'),
      ('column usage_reservations.credits', 'bigint not null'),
      ('column usage_reservations.created_at', 'timestamp with time zone not null default now()'),
      ('column usage_reservations.expires_at', 'timestamp with time zone not null'),
      ('column usage_ledger.tenant_id', 'uuid not null'),
      ('column usage_ledger.operation_key', 'text not null'),
      ('column usage_ledger.workspace_id', 'uuid'),
      ('column usage_ledger.user_id', 'uuid'),
      ('column usage_ledger.feature', 'text not null'),
      ('column usage_ledger.month', 'date not null'),
      ('column usage_ledger.credits', 'bigint not null'),
      ('column usage_ledger.prepaid_credits', 'bigint not null'),
      ('column usage_ledger.cost_micros', 'bigint'),
      ('column usage_ledger.details', 'jsonb not null default ''{}''::jsonb'),
      ('column usage_ledger.created_at', 'timestamp with time zone not null default now()'),
      ('constraint billing_defaults_is_only_row_check on billing_defaults', 'CHECK (is_only_row)'),
      ('constraint billing_defaults_monthly_credits_check on billing_defaults', 'CHECK (((monthly_credits >= 0) AND (monthly_credits <= ''1000000000000''::bigint)))'),
      ('constraint billing_defaults_on_limit_check on billing_defaults', 'CHECK ((on_limit = ANY (ARRAY[''stop''::text, ''warn''::text])))'),
      ('constraint billing_defaults_pkey on billing_defaults', 'PRIMARY KEY (is_only_row)'),
      ('constraint billing_accounts_monthly_credits_check on billing_accounts', 'CHECK (((monthly_credits >= 0) AND (monthly_credits <= ''1000000000000''::bigint)))'),
      ('constraint billing_accounts_on_limit_check on billing_accounts', 'CHECK ((on_limit = ANY (ARRAY[''stop''::text, ''warn''::text])))'),
      ('constraint billing_accounts_pkey on billing_accounts', 'PRIMARY KEY (tenant_id)'),
      ('constraint billing_accounts_tenant_id_fkey on billing_accounts', 'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint credit_grants_credits_check on credit_grants', 'CHECK (((credits >= 1) AND (credits <= ''1000000000000''::bigint)))'),
      ('constraint credit_grants_credits_used_check on credit_grants', 'CHECK (((credits_used >= 0) AND (credits_used <= credits)))'),
      ('constraint credit_grants_pkey on credit_grants', 'PRIMARY KEY (id)'),
      ('constraint credit_grants_tenant_id_grant_key_key on credit_grants', 'UNIQUE (tenant_id, grant_key)'),
      ('constraint credit_grants_tenant_id_fkey on credit_grants', 'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint usage_reservations_credits_check on usage_reservations', 'CHECK (((credits >= 1) AND (credits <= ''1000000000000''::bigint)))'),
      ('constraint usage_reservations_pkey on usage_reservations', 'PRIMARY KEY (tenant_id, operation_key)'),
      ('constraint usage_reservations_tenant_id_fkey on usage_reservations', 'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint usage_reservations_workspace_id_fkey on usage_reservations', 'FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE SET NULL'),
      ('constraint usage_reservations_user_id_fkey on usage_reservations', 'FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL'),
      ('constraint usage_ledger_credits_check on usage_ledger', 'CHECK (((credits >= 0) AND (credits <= ''1000000000000''::bigint)))'),
      ('constraint usage_ledger_prepaid_credits_check on usage_ledger', 'CHECK (((prepaid_credits >= 0) AND (prepaid_credits <= credits)))'),
      ('constraint usage_ledger_cost_micros_check on usage_ledger', 'CHECK (((cost_micros >= 0) AND (cost_micros <= ''1000000000000''::bigint)))'),
      ('constraint usage_ledger_month_check on usage_ledger', 'CHECK ((EXTRACT(day FROM month) = (1)::numeric))'),
      ('constraint usage_ledger_pkey on usage_ledger', 'PRIMARY KEY (tenant_id, operation_key)'),
      ('constraint usage_ledger_tenant_id_fkey on usage_ledger', 'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint usage_ledger_workspace_id_fkey on usage_ledger', 'FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE SET NULL'),
      ('constraint usage_ledger_user_id_fkey on usage_ledger', 'FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL'),
      ('index usage_ledger_workspace_id_idx on usage_ledger', 'CREATE INDEX usage_ledger_workspace_id_idx ON public.usage_ledger USING btree (workspace_id)'),
      ('index usage_reservations_user_id_idx on usage_reservations', 'CREATE INDEX usage_reservations_user_id_idx ON public.usage_reservations USING btree (user_id)'),
      ('index usage_reservations_workspace_id_idx on usage_reservations', 'CREATE INDEX usage_reservations_workspace_id_idx ON public.usage_reservations USING btree (workspace_id)'),
      ('index usage_ledger_user_id_idx on usage_ledger', 'CREATE INDEX usage_ledger_user_id_idx ON public.usage_ledger USING btree (user_id)'),
      ('index usage_ledger_tenant_id_month_idx on usage_ledger', 'CREATE INDEX usage_ledger_tenant_id_month_idx ON public.usage_ledger USING btree (tenant_id, month)'),
      ('table billing_defaults', 'logged'),
      ('table billing_accounts', 'logged'),
      ('table credit_grants', 'logged'),
      ('table usage_reservations', 'logged'),
      ('table usage_ledger', 'logged'),
      ('row security of billing_defaults', 'on'),
      ('row security of billing_accounts', 'on'),
      ('row security of credit_grants', 'on'),
      ('row security of usage_reservations', 'on'),
      ('row security of usage_ledger', 'on'),
      ('function billing_month(timestamptz)', '(p_time timestamp with time zone) date sql immutable search_path="": md5 61851478f69be291d951e21405a8969b'),
      ('function billing_balance(uuid)', '(p_tenant_id uuid) TABLE(on_limit text, monthly_credits bigint, used_credits bigint, used_prepaid_credits bigint, reserved_credits bigint, prepaid_credits_left bigint, credits_left bigint) sql stable search_path="": md5 65986ada9aa821fef5c17fda7d02343d'),
      ('function lock_billing_account(uuid,uuid)', '(p_tenant_id uuid, p_user_id uuid) void plpgsql volatile search_path="": md5 778a36ecee40690b13cd96378343cccc'),
      ('function book_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb,timestamptz)', '(p_tenant_id uuid, p_operation_key text, p_workspace_id uuid, p_user_id uuid, p_feature text, p_credits bigint, p_cost_micros bigint, p_details jsonb, p_time timestamp with time zone) void plpgsql volatile search_path="": md5 96fe40bbdf902826f42b7381f0fd285f'),
      ('function require_tenant_workspace(uuid,uuid)', '(p_tenant_id uuid, p_workspace_id uuid) void plpgsql volatile search_path="": md5 dc0fd8a1b865820fa21cfe9f6758b52b'),
      ('function require_billing_amounts(bigint,bigint)', '(p_credits bigint, p_cost_micros bigint) void plpgsql volatile search_path="": md5 523cba2ea7b9399d4d827bad51ffa798'),
      ('function set_billing_defaults(bigint,text)', '(p_monthly_credits bigint, p_on_limit text) void sql volatile security definer search_path="": md5 474a988800313a94eacab0403faf2eb9'),
      ('function set_billing_account(uuid,bigint,text)', '(p_tenant_id uuid, p_monthly_credits bigint, p_on_limit text) void plpgsql volatile security definer search_path="": md5 41b9bf00408be46564c6547ecf358f02'),
      ('function grant_credits(uuid,text,bigint,timestamptz,text)', '(p_tenant_id uuid, p_grant_key text, p_credits bigint, p_expires_at timestamp with time zone, p_reason text) boolean plpgsql volatile security definer search_path="": md5 7935f4178a264edc1c6e17456bd0bd19'),
      ('function reserve_usage(uuid,text,uuid,uuid,text,bigint,integer)', '(p_tenant_id uuid, p_operation_key text, p_workspace_id uuid, p_user_id uuid, p_feature text, p_credits bigint, p_valid_seconds integer) TABLE(is_reserved boolean, credits_left bigint) plpgsql volatile security definer search_path="": md5 649ec82da1eaeb0e6fbe85d283497ab2'),
      ('function settle_usage(uuid,text,bigint,bigint,jsonb)', '(p_tenant_id uuid, p_operation_key text, p_credits bigint, p_cost_micros bigint, p_details jsonb) bigint plpgsql volatile security definer search_path="": md5 cb769d89c467712029aa83ec194eac3c'),
      ('function release_usage(uuid,text)', '(p_tenant_id uuid, p_operation_key text) void plpgsql volatile security definer search_path="": md5 4acf3e038234542b4327ad052a14b173'),
      ('function record_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb)', '(p_tenant_id uuid, p_operation_key text, p_workspace_id uuid, p_user_id uuid, p_feature text, p_credits bigint, p_cost_micros bigint, p_details jsonb) bigint plpgsql volatile security definer search_path="": md5 824c5f065cc4eb398307fecf0ab1578f'),
      ('function usage_summary(uuid)', '(p_tenant_id uuid) TABLE(on_limit text, monthly_credits bigint, used_credits bigint, used_prepaid_credits bigint, reserved_credits bigint, prepaid_credits_left bigint, credits_left bigint, resets_at timestamp with time zone, prepaid_expires_at timestamp with time zone) sql stable security definer search_path="": md5 44ac950e7a0205c7d7bdaf9f5e4b515b'),
      ('execute of billing_month(timestamptz)', 'none'),
      ('execute of billing_balance(uuid)', 'none'),
      ('execute of lock_billing_account(uuid,uuid)', 'none'),
      ('execute of book_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb,timestamptz)', 'none'),
      ('execute of require_tenant_workspace(uuid,uuid)', 'none'),
      ('execute of require_billing_amounts(bigint,bigint)', 'none'),
      ('execute of set_billing_defaults(bigint,text)', 'service_role'),
      ('execute of set_billing_account(uuid,bigint,text)', 'service_role'),
      ('execute of grant_credits(uuid,text,bigint,timestamptz,text)', 'service_role'),
      ('execute of reserve_usage(uuid,text,uuid,uuid,text,bigint,integer)', 'service_role'),
      ('execute of settle_usage(uuid,text,bigint,bigint,jsonb)', 'service_role'),
      ('execute of release_usage(uuid,text)', 'service_role'),
      ('execute of record_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb)', 'service_role'),
      ('execute of usage_summary(uuid)', 'authenticated'),
      ('execute of billing_schema_differences()', 'service_role'),
      ('owner of the tables and functions', 'the same role'),
      ('grants of billing_defaults to anon', 'none'),
      ('grants of billing_accounts to anon', 'none'),
      ('grants of credit_grants to anon', 'none'),
      ('grants of usage_reservations to anon', 'none'),
      ('grants of usage_ledger to anon', 'none'),
      ('grants of billing_defaults to authenticated', 'none'),
      ('grants of billing_accounts to authenticated', 'none'),
      ('grants of credit_grants to authenticated', 'none'),
      ('grants of usage_reservations to authenticated', 'none'),
      ('grants of usage_ledger to authenticated', 'none'),
      ('grants of billing_defaults to service_role', 'SELECT'),
      ('grants of billing_accounts to service_role', 'SELECT'),
      ('grants of credit_grants to service_role', 'SELECT'),
      ('grants of usage_reservations to service_role', 'SELECT'),
      ('grants of usage_ledger to service_role', 'SELECT')
  ),
  found (item, definition) as (
    select format('column %s.%s', t.name, a.attname),
      format_type(a.atttypid, a.atttypmod) || case when a.attnotnull then ' not null' else '' end
        || coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), '')
    from billing_tables t
    join pg_catalog.pg_attribute a on a.attrelid = t.id and a.attnum > 0 and not a.attisdropped
    left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    union all
    select format('constraint %s on %s', k.conname, t.name),
      pg_get_constraintdef(k.oid) || case when k.convalidated then '' else ' (not validated)' end
        -- A foreign key works through triggers on both tables.
        || case when exists (select 1 from pg_catalog.pg_trigger g where g.tgconstraint = k.oid and g.tgenabled in ('D', 'R'))
          then ' (disabled)' else '' end
    from billing_tables t
    join pg_catalog.pg_constraint k on k.conrelid = t.id and k.contype in ('p', 'u', 'f', 'c', 'x')
    union all
    -- An index of the product is allowed when it is not unique, because it refuses no row.
    select i.item, pg_get_indexdef(i.id) || case when i.is_valid then '' else ' (invalid)' end
    from (
      select format('index %s on %s', c.relname, t.name) as item, x.indexrelid as id, x.indisunique as is_unique,
        x.indisvalid as is_valid
      from billing_tables t
      join pg_catalog.pg_index x on x.indrelid = t.id
      join pg_catalog.pg_class c on c.oid = x.indexrelid
      where not exists (select 1 from pg_catalog.pg_constraint k where k.conindid = x.indexrelid and k.conrelid = t.id)
    ) i
    where i.is_unique or i.item in (select e.item from expected e)
    union all
    select format('trigger %s on %s', g.tgname, t.name), pg_get_triggerdef(g.oid)
    from billing_tables t
    join pg_catalog.pg_trigger g on g.tgrelid = t.id and not g.tgisinternal
    union all
    -- A rule can turn an insert into nothing, without an error.
    select format('rule %s on %s', w.rulename, t.name), pg_get_ruledef(w.oid)
    from billing_tables t
    join pg_catalog.pg_rewrite w on w.ev_class = t.id
    union all
    select format('table %s', t.name), case c.relpersistence when 'p' then 'logged' else 'unlogged' end
    from billing_tables t
    join pg_catalog.pg_class c on c.oid = t.id
    union all
    -- A query of a table also reads the rows of the tables that inherit from it.
    select format('table %s inherits from %s', h.inhrelid::regclass, t.name), 'yes'
    from billing_tables t
    join pg_catalog.pg_inherits h on h.inhparent = t.id
    union all
    select format('row security of %s', t.name),
      case when c.relrowsecurity then 'on' else 'off' end || case when c.relforcerowsecurity then ' (forced)' else '' end
    from billing_tables t
    join pg_catalog.pg_class c on c.oid = t.id
    union all
    select format('policy %I on %s', p.policyname, t.name), lower(p.permissive) || ' for ' || lower(p.cmd)
    from billing_tables t
    join pg_catalog.pg_policies p on p.schemaname = 'public' and p.tablename = t.name
    union all
    select format('function %s', f.name),
      '(' || pg_get_function_arguments(p.oid) || ') ' || pg_get_function_result(p.oid) || ' ' || l.lanname
        || case p.provolatile when 's' then ' stable' when 'i' then ' immutable' else ' volatile' end
        || case when p.proisstrict then ' strict' else '' end
        || case when p.prosecdef then ' security definer' else '' end
        || coalesce(' ' || array_to_string(p.proconfig, ' '), '')
        || ': md5 ' || md5(btrim(regexp_replace(p.prosrc, '\s+', ' ', 'g')))
    from billing_functions f
    join pg_catalog.pg_proc p on p.oid = f.id
    join pg_catalog.pg_language l on l.oid = p.prolang
    union all
    -- The API and a call with fewer parameters could choose a second function with the same name.
    select format('function %s(%s)', p.proname, replace(oidvectortypes(p.proargtypes), ', ', ',')),
      '(' || pg_get_function_arguments(p.oid) || ')'
    from pg_catalog.pg_proc p
    where p.pronamespace = to_regnamespace('public')
      and p.proname in (select split_part(f.name, '(', 1) from billing_functions f union all select 'billing_schema_differences')
      and p.oid not in (select f.id from billing_functions f where f.id is not null)
      and p.oid <> to_regprocedure('public.billing_schema_differences()')
    union all
    -- One role runs the whole file, so one role owns everything. Which one does not matter.
    select 'owner of the tables and functions',
      case when count(distinct o.owner) = 1 then 'the same role'
        else string_agg(distinct pg_get_userbyid(o.owner)::text, ', ') end
    from (
      select c.relowner as owner from billing_tables t join pg_catalog.pg_class c on c.oid = t.id
      union all
      select p.proowner from billing_functions f join pg_catalog.pg_proc p on p.oid = f.id
      union all
      select p.proowner from pg_catalog.pg_proc p where p.oid = to_regprocedure('public.billing_schema_differences()')
    ) o
    union all
    select format('execute of %s', f.name),
      coalesce((
        select string_agg(r, ', ' order by r) from unnest(array['anon', 'authenticated', 'service_role']) r
        where has_function_privilege(r, f.id, 'EXECUTE')
      ), 'none')
    from (
      select name, id from billing_functions
      union all
      select 'billing_schema_differences()', to_regprocedure('public.billing_schema_differences()')
    ) f
    where f.id is not null
    union all
    select format('grants of %s to %s', t.name, r.name),
      coalesce((
        select string_agg(g.privilege, ', ' order by g.position)
        from unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES', 'DELETE', 'TRUNCATE', 'TRIGGER']
            -- Postgres 16 and older do not know this right and would stop.
            || case when current_setting('server_version_num')::integer >= 170000 then array['MAINTAIN'] else '{}' end)
          with ordinality g (privilege, position)
        where case when g.privilege in ('DELETE', 'TRUNCATE', 'TRIGGER', 'MAINTAIN')
          then has_table_privilege(r.name, t.id, g.privilege)
          else has_any_column_privilege(r.name, t.id, g.privilege)
        end
      ), 'none')
    from billing_tables t
    cross join unnest(array['anon', 'authenticated', 'service_role']) r (name)
    where t.id is not null
  )
  select coalesce(e.item, f.item), e.definition, f.definition
  from expected e
  full join found f on f.item = e.item
  where e.definition is distinct from f.definition
  order by 1;
$body$;

revoke all on function public.billing_month(timestamptz), public.billing_balance(uuid),
  public.lock_billing_account(uuid, uuid), public.require_tenant_workspace(uuid, uuid),
  public.require_billing_amounts(bigint, bigint),
  public.book_usage(uuid, text, uuid, uuid, text, bigint, bigint, jsonb, timestamptz),
  public.set_billing_defaults(bigint, text), public.set_billing_account(uuid, bigint, text),
  public.grant_credits(uuid, text, bigint, timestamptz, text),
  public.reserve_usage(uuid, text, uuid, uuid, text, bigint, integer),
  public.settle_usage(uuid, text, bigint, bigint, jsonb), public.release_usage(uuid, text),
  public.record_usage(uuid, text, uuid, uuid, text, bigint, bigint, jsonb), public.usage_summary(uuid),
  public.billing_schema_differences()
  from public, anon, authenticated, service_role;
grant execute on function public.set_billing_defaults(bigint, text), public.set_billing_account(uuid, bigint, text),
  public.grant_credits(uuid, text, bigint, timestamptz, text),
  public.reserve_usage(uuid, text, uuid, uuid, text, bigint, integer),
  public.settle_usage(uuid, text, bigint, bigint, jsonb), public.release_usage(uuid, text),
  public.record_usage(uuid, text, uuid, uuid, text, bigint, bigint, jsonb), public.billing_schema_differences()
  to service_role;
grant execute on function public.usage_summary(uuid) to authenticated;

comment on function public.set_billing_defaults(bigint, text) is
  'The allowance of a month and what happens at the limit (stop or warn), for every organization without values of its own. Works at once.';
comment on function public.set_billing_account(uuid, bigint, text) is
  'The values of one organization, for example after a change of its plan. Null means the default. Works at once: what was used this month still counts.';
comment on function public.grant_credits(uuid, text, bigint, timestamptz, text) is
  'Adds prepaid credits. False when this key was granted before; nothing changes then. expires_at null: never. It cannot be infinity.';
comment on function public.reserve_usage(uuid, text, uuid, uuid, text, bigint, integer) is
  'Before a paid operation: holds the most that it can cost. is_reserved false: the limit is reached, do not start it. credits_left is what is left after the answer. Fails with 23505 when the key was used, also when too few credits are left.';
comment on function public.settle_usage(uuid, text, bigint, bigint, jsonb) is
  'After the operation: replaces the reservation by a ledger row with the real credits, which can be more or less, also after the reservation expired. A repeated call changes nothing. Returns the credits left.';
comment on function public.release_usage(uuid, text) is
  'Gives the reserved credits back, when the operation cost nothing. A repeated call changes nothing.';
comment on function public.record_usage(uuid, text, uuid, uuid, text, bigint, bigint, jsonb) is
  'Adds a ledger row without a reservation, for a product that only warns. A reservation with the same key ends. A repeated call changes nothing. Returns the credits left.';
comment on function public.usage_summary(uuid) is
  'The usage of an organization for its members. No row for everybody else, and none before the defaults are set.';
comment on function public.billing_schema_differences() is
  'What differs from the definition of @emk/billing. No row means that nothing does.';

do $verify$
declare
  v_differences text;
begin
  select string_agg(format(E'\n- %s\n  expected: %s\n  actual: %s', item, coalesce(expected, 'nothing'), coalesce(actual, 'nothing')), '')
    into v_differences
  from public.billing_schema_differences();
  if v_differences is not null then
    raise exception 'The billing tables differ from @emk/billing. Nothing was changed.%', v_differences;
  end if;
end;
$verify$;
