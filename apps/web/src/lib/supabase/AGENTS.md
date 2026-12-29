# Supabase Patterns

> Scoped rules for this folder (moved from `.cursor/rules/supabase.md`). Project-wide rules: root `AGENTS.md`. Also applies to `apps/web/src/lib/db/`.

## Client Types

Three Supabase client variants exist in `lib/supabase/`. Use the correct one for the context:

| Client | File | Use When |
|--------|------|----------|
| **Server client** | `server.ts` | Server Components, Route Handlers, Server Actions |
| **Browser client** | `client.ts` | Client Components (`'use client'`) |
| **Admin client** | `admin.ts` | Bypasses RLS — webhooks, migrations, admin tasks only |

```typescript
// Server Component or API Route
import { createClient } from '@/lib/supabase/server';
const supabase = await createClient();

// Client Component
import { createClient } from '@/lib/supabase/client';
const supabase = createClient();
```

**Never use the admin client** for user-facing operations. It bypasses Row-Level Security.

## Authentication

Auth is handled by Supabase Auth. The clients, forms and actions come from the shared package `@emk/auth`; do not copy them here:

```typescript
// Get the authenticated user
const { data: { user }, error } = await supabase.auth.getUser();

// Sign out, on this device only
import { signOut } from '@emk/auth/actions/sign-out';
await signOut(supabase);
```

- Auth middleware in `lib/supabase/middleware.ts` refreshes sessions on every request.
- People log in with an email code. There are no passwords, and the database refuses them (ADR-019). Google and GitHub are options (`docs/product-modules/auth/authentication.md`).
- Always check `user` before data operations — never assume auth state.

## Workspace Data

Content belongs to a workspace (ADR-020). The database decides who may do what, with row security. Use these functions in a policy:

| Function | True for | Use for |
|---|---|---|
| `is_workspace_member(workspace_id)` | Workspace admin, member and guest | Reading |
| `can_edit_workspace_content(workspace_id)` | Workspace admin and member | Creating, changing, deleting |

- Do not mix them up: a guest is a workspace member for the first function.
- An owner of the organization has no right to the content of a workspace.
- A policy with one of them needs `to authenticated`, because `anon` may not execute it.
- Application code also filters by workspace, as defence in depth:

```typescript
const { data: presentations, error } = await supabase
  .from('presentations')
  .select('id, name, updated_at')
  .eq('workspace_id', workspaceId)
  .order('updated_at', { ascending: false });
```

## Query Patterns

- Always use `.select()` to specify columns — avoid `select('*')` in production for performance.
- Use `.single()` when expecting exactly one row (throws if 0 or 2+ rows).
- Handle errors from every Supabase call — check both `error` and `data`:

```typescript
const { data, error } = await supabase.from('projects').select('id, name');
if (error) {
  throw new Error(`Failed to fetch projects: ${error.message}`);
}
```

- Use `.eq()`, `.in()`, `.gte()` etc. for filtering — never concatenate user input into queries.

## Database Schema

| Tables | Belong to |
|---|---|
| `tenants` (organizations), `tenant_members`, `workspaces`, `workspace_members` | `@emk/accounts`. A signed-in person only reads them |
| `billing_defaults`, `billing_accounts`, `credit_grants`, `usage_reservations`, `usage_ledger` | `@emk/billing` (ADR-021). Nobody writes them directly: usage is written only through the functions of the package, with the service role. A signed-in person calls `usage_summary`, which leaves out the real cost |
| `presentations`, `smart_list_sources` | The workspace, column `workspace_id` |
| `slides`, `voice_configs`, `published_presentations` | Their presentation |
| `presentation_views` | Their published presentation. Only the server adds rows |
| `exports`, `profiles` | The person. Of a profile, a person changes only `name` and `avatar_url` |

See `docs/technical-architecture/overview.md` section 4 for the full ERD.

## Migrations

Migrations are in `supabase/migrations/`. For a schema change:

1. Write a new file, with the present UTC time in its name. Never change a file that is merged.
2. Put row security, the policies **and the grants** of a table into the same file. Supabase may give a new table all rights for everybody, also `truncate`, which no policy stops. So first take all rights away from `public`, `anon` and `authenticated`, then give back what is needed.
3. A content table has a `workspace_id` and uses `can_edit_workspace_content`.
4. Never edit a file with `_emk_accounts_` or `_emk_billing_` in its name. It is a copy from the package. After an update of the package, run `pnpm --filter @visual-flow/db exec emk-accounts copy --dir ../../supabase/migrations`, or the same with `emk-billing`.
5. A column that you add to an account table allows null or has a default. Otherwise no new workspace can be created.
6. Run `pnpm test:db`, and add tests for the new rules in `packages/db/test-database/`.
7. Add the TypeScript types in `types/`.

`pnpm supabase:update` runs the new files on your local database and keeps its rows.
