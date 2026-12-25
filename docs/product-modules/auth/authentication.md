# Feature: Authentication

> **Status:** `InProgress`: works with the local Supabase project. Google and GitHub are not tested, because they need keys. Nothing is hosted.

## What a person can do

- **Log in or sign up**: type an email address, get a code of 8 digits, type the code. It works once, for 10 minutes. A new address gets an account. Its workspace is created when the person opens the studio or the dashboard for the first time.
- **Come back to the same page**: a page that needs an account leads to the log-in page and back. A return address on another site is ignored.
- **Log out**: in the bar or the left panel of the story app, or in the account menu of the deck app.

## What needs an account

| App | Open | Needs an account |
|---|---|---|
| `apps/story` | The player, what it reads, the sign-in pages | Everything else: the studio, the lab, reviewing, and all other API routes |
| `apps/web` | All pages except the next column | `/dashboard`, `/projects`. The API routes are placeholders without a check |

In `apps/story` the list of open addresses is in `src/lib/auth/access.ts`. **An address that is not in it is locked**, so a new page is never open by accident. A test lists every page and route.

- In a production build the lock is always on. Without Supabase settings nobody can log in, and the locked part stays locked.
- On the dev server the lock is off, so daily work and scripts need no account. `STORY_REQUIRE_LOGIN=on` turns it on.
- In `apps/web` the proxy skips addresses with a dot, except the data files of the pages (`/en/dashboard.rsc`), which need the same check as the page.
- In `apps/story` one route is not seen by `src/proxy.ts`: the upload of an original recording, up to 4 GB, because Next.js keeps the body of each request in memory for a proxy. That route checks the account itself.
- When the Supabase project does not answer within 3 seconds, a request goes on as without an account.

Most API routes of `apps/story` also answer 404 outside development (`devOnly()`). So a hosted story app can only play stories today, with or without an account.

## Organization and workspace

Every person has an organization and a workspace in it. Both are hidden while there is one of each: no page mentions them.

- **Content belongs to the workspace.** Its admins and members create, change and delete. A guest only reads. An owner of the organization who is not in the workspace sees nothing of it.
- The organization is for the bill later.
- The profile holds the name and the picture.
- The first page that needs the workspace creates it, together with the profile. Today these are the studio of the story app (`/create`), when the lock is on, and `/dashboard` of the deck app. Every later call finds the same one.

When the workspace cannot be opened, the page says "Your workspace could not be opened. Try again in a moment.", with the link *Try again*. The person stays logged in. The reason is only in the log of the server. A person whose account was deleted gets the log-in page.

Why it is built like this, and who may do what in each table: [ADR-020](../../technical-architecture/adr-020-shared-accounts.md).

## Credits

Each request that costs money takes credits from the organization of the current workspace: an answer of a model, a generated voice and a transcription. One credit is 0.001 US dollars of model cost. A model that runs on the own computer, words that are saved already and everything without a paid service cost nothing.

- Every organization gets **3,000 credits a month**. The month is the calendar month in UTC.
- **At the limit nothing new starts.** The page says how many credits the request can take, how many are left and when new ones come. What is finished stays. The credits that a request can take at most are reserved while it runs, so a request can be refused before the last credit is used.
- **The page `/usage`** shows what is used and left, what is reserved, and prepaid credits. The name of the account, in the bar and in the left panel, leads to it. A panel that shows only icons has an icon for it. Only members of the organization see it. A guest of a workspace cannot start a paid request.
- On a dev server without the lock nothing is counted.

**Give an organization more credits by hand**, in the SQL editor of the Supabase project. Prepaid credits are used after the monthly ones. The key makes the grant safe to repeat: the same key adds nothing the second time.

```sql
-- The organization of a person
select tenant_id, role from public.tenant_members
where user_id = (select id from auth.users where email = 'ann@example.com');

-- 5,000 credits until the end of March. null instead of the date: they never expire
select public.grant_credits(
  '00000000-0000-0000-0000-000000000000', 'gift-2027-01-ann', 5000, '2027-04-01T00:00:00Z', 'Trial of a long story');
```

Why it is built like this: [ADR-021](../../technical-architecture/adr-021-usage-limits.md).

## Try it locally

You need Docker.

1. `pnpm supabase:start`. It prints the address of the project and a publishable key. `pnpm supabase:status` shows them again.
2. Put both in `apps/story/.env.local` and `apps/web/.env.local`:
   `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:56321` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...`
3. For the lock in the story app, also set `STORY_REQUIRE_LOGIN=on` there.
4. To try paid requests with the lock on, also set `SUPABASE_SECRET_KEY` in `apps/story/.env.local`, to the secret key that step 1 prints. Without it they answer "Your credits could not be checked".
5. Restart the app and log in with any address. The emails do not leave your computer: read them at http://127.0.0.1:56324.

After an update of the repository, run `pnpm supabase:update`. It brings the new migrations into your local database and keeps the accounts.

`pnpm supabase:stop` stops it and keeps the accounts. On one computer, one log-in works in both apps.

In a second worktree of the repository, put these values in that worktree's own `.env.local`. An own `.env.local` in `apps/story` replaces the shared one, so also set `STORY_ENV_FILE` to the main checkout's file to keep its model keys.

## Before the site is hosted

Steps for the owner of the accounts:

1. Create a Supabase project, and apply `supabase/migrations/`.
2. Copy the settings of `supabase/config.toml`: sign-up on, *Confirm email* on, codes of 8 digits for 600 seconds, and `supabase/templates/code.html` for both the *Confirm signup* and the *Magic link* email. The standard emails hold a link, and no page here confirms a link. Do not copy the local email limits (`max_frequency`, `[auth.rate_limit]`): they are loose on purpose.
3. Set up an email sender. The built-in one of Supabase is only for tests.
4. Add the address of the site and `<site>/auth/callback` to the allowed redirect addresses.
5. For Google and GitHub: create the keys, add them in Supabase, and set `NEXT_PUBLIC_AUTH_PROVIDERS=google,github`.
6. Set the two `NEXT_PUBLIC_SUPABASE_*` values, and `NEXT_PUBLIC_AUTH_PROVIDERS` if you use it, in the hosting service **before** the build, because the build copies them into the pages.
7. Set `SUPABASE_SECRET_KEY` in the hosting service of the story app, for the server only and never with `NEXT_PUBLIC_` in its name. Without it no paid request starts. Step 1 has made the tables of the credits.
8. Set a monthly spending limit at each model provider and at Google for the voice. It holds also when the count of the credits is wrong.
9. Check that Next.js has no published security holes: `pnpm audit --prod` must show none for `next`. Older versions had ways around the proxy that locks the pages, so update again when it names one. On 2026-12-24 both apps moved from 16.1.6 to 16.5.3, which had none. Do not go below 16.5.2: it closed more holes, one of them in the proxy.

Work in this repository before making stories works on a hosted site:

- Stories are files without an owner. Everybody with an account would see and change all of them. The workspace that will own them exists. Still missing: a database table with a `workspace_id` whose rules use `can_edit_workspace_content`, and storage for pictures and sound.
- `devOnly()` must go, one route at a time. Each route then asks `currentWorkspace()` for the workspace, and never takes its id from the request.
- Anybody can get an account, and the model calls cost money. The limit for each organization is done ([Credits](#credits)). Still missing: [bot protection](./README.md#before-the-site-is-hosted). Each new account has its own 3,000 credits, about 3 US dollars, so many accounts cost much.
- Before a route that costs money is opened: show credits instead of dollars in the studio, take `costUsd` out of its answers, and count its requests with `usageMeter()`. A test fails for a route that does not (`paid-calls.test.ts`).

## Code

| What | `apps/story/src` | `apps/web/src` |
|---|---|---|
| Settings of the sign-in | `lib/auth/site-config.ts`, `settings.ts` | `lib/auth/site-config.ts`, `lib/supabase/settings.ts` |
| Rules about what needs an account | `lib/auth/access.ts` | `lib/supabase/middleware.ts` |
| Session refresh and lock | `proxy.ts` | `proxy.ts` |
| Current workspace | `lib/accounts/current-workspace.ts` | `lib/accounts/current-workspace.ts` |
| Credits: count and refuse a paid request | `lib/server/usage/` | - |
| Credits: the page | `app/usage/`, `components/usage/` | - |
| Pages | `app/auth/` | `app/[locale]/auth/`, `app/auth/callback/` |
| Screens and account control | `components/auth/` (`WorkspaceFailed`: the workspace did not open) | `components/auth/`, `components/app-nav/user-menu.tsx` |

Database: the function `ensure_personal_access` in `supabase/migrations/` (`..._personal_access.sql`) gives the workspace and creates it at the first use. `ensurePersonalAccess` of `packages/db` calls it for both apps. The account tables are in `..._emk_accounts_0001_accounts.sql`, a copy from `@emk/accounts`, and the rights on content in `..._workspace_access.sql`.

Tests: `access.test.ts`, `settings.test.ts`, `session.test.ts`, `shared-copies.test.ts`, `proxy.test.ts`, `callback.test.ts`, `current-workspace.test.ts` and the `page.test.ts` of the studio and of the credits in the story app; `site-config.test.ts`, `shared-copies.test.ts`, `middleware.test.ts`, `proxy.test.ts`, `callback.test.ts`, `current-workspace.test.ts` and the `page.test.tsx` of the dashboard in the deck app; `personal-access.test.ts` in `packages/db/src`, and the database tests in `packages/db/test-database/` (`pnpm test:db`).

To update the package, change its address in the `catalog` of `pnpm-workspace.yaml` and run `pnpm install`. Both apps use the same version.

## Related

- [ADR-019](../../technical-architecture/adr-019-shared-sign-in.md): why a shared package, and codes without passwords
- [ADR-020](../../technical-architecture/adr-020-shared-accounts.md): organizations and workspaces
- [ADR-021](../../technical-architecture/adr-021-usage-limits.md): credits, and a limit for paid requests
- [Presentations library](../user-profile/presentations-library.md)
- [Subscription billing](../user-profile/subscription-billing.md)
