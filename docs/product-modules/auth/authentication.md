# Feature: Authentication

> **Status:** `InProgress`: works with the local Supabase project and, since 2026-12-26, on app.animastory.app ([ADR-023](../../technical-architecture/adr-023-hosted-stories.md)), with Resend as the email sender and the bot check on. Google and GitHub are not tested, because they need keys.

## What a person can do

- **Log in or sign up**: type an email address, get a code of 8 digits, type the code. It works once, for 10 minutes. A new address gets an account. Its workspace is created when the person opens the studio or the dashboard for the first time.
- **Pass the bot check**: on the hosted site, Cloudflare Turnstile checks before each code that a person asks for it. Most people see nothing of it. Some have to click a box.
- **Connect an app**: let Claude Code or Codex work on the storyboards, and disconnect it again, on the page `/connect`. See [What an app reaches](../story/mcp-server.md#what-an-app-reaches).
- **Come back to the same page**: a page that needs an account leads to the log-in page and back. A return address on another site is ignored.
- **Log out**: in the bar or the left panel of the story app, or in the account menu of the deck app.

There are no passwords. The database deletes a password that comes with a new account and refuses one for an account in use, so nobody can log in with one. Why: [ADR-019](../../technical-architecture/adr-019-shared-sign-in.md#addition-of-2026-12-29-the-database-stores-no-passwords).

## What needs an account

| App | Open | Needs an account |
|---|---|---|
| `apps/story` | The player, what it reads, the sign-in pages | Everything else: the studio, the lab, reviewing, and all other API routes |
| `apps/story`, for outside apps | `/.well-known/oauth-protected-resource`, where an app finds the log-in | `/oauth/consent`, where a person lets an app in, and `/connect`. `/api/mcp` needs the token of an app, no session, and checks it itself |
| `apps/web` | All pages except the next column | `/dashboard`, `/projects`. The API routes are placeholders without a check |

In `apps/story` the list of open addresses is in `src/lib/auth/access.ts`. **An address that is not in it is locked**, so a new page is never open by accident. A test lists every page and route.

- In a production build the lock is always on. Without Supabase settings nobody can log in, and the locked part stays locked.
- On the dev server the lock is off, so daily work and scripts need no account. `STORY_REQUIRE_LOGIN=on` turns it on.
- In `apps/web` the proxy skips addresses with a dot, except the data files of the pages (`/en/dashboard.rsc`), which need the same check as the page.
- In `apps/story` one route is not seen by `src/proxy.ts`: the upload of an original recording, up to 4 GB, because Next.js keeps the body of each request in memory for a proxy. That route checks the account itself.
- When the Supabase project does not answer within 3 seconds, a request goes on as without an account.

The API routes of the studio (`/create`) ask `refusedStudio()`: 401 without an account, 403 for a guest who wants to change something. The routes and pages of the lab and the review answer 404 outside development.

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
3. Set up an email sender. The built-in one of Supabase is only for tests. On the free plan Supabase also refuses our email template until an own sender is set (seen on 2026-12-25). Its standard email holds a link and no code, so nobody can log in on a hosted site before this step. We use Resend: the domain `animastory.app` with its DNS records in Vercel, and a key that may only send. The free plan sends 100 emails a day.
   With it goes the bot check: a Turnstile widget for `app.animastory.app`. **The order matters.** First set its site key as `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in the hosting service and release the app. Then run `supabase config push`, which switches on the sender and the bot check together. In the other order, no code goes out. See [Change the hosted settings](#change-the-hosted-settings).
4. Add the address of the site and `<site>/auth/callback` to the allowed redirect addresses.
5. For Google and GitHub: create the keys, add them in Supabase, and set `NEXT_PUBLIC_AUTH_PROVIDERS=google,github`. Not while outside apps can connect: first decide how an app is kept from linking an account of its own to the person ([ADR-027](../../technical-architecture/adr-027-mcp-server.md)).
6. Set the two `NEXT_PUBLIC_SUPABASE_*` values, and `NEXT_PUBLIC_AUTH_PROVIDERS` if you use it, in the hosting service **before** the build, because the build copies them into the pages.
7. Set `SUPABASE_SECRET_KEY` in the hosting service of the story app, for the server only and never with `NEXT_PUBLIC_` in its name. Without it no paid request starts. Step 1 has made the tables of the credits.
8. Set a monthly spending limit at each model provider and at Google for the voice. It holds also when the count of the credits is wrong.
9. Check that Next.js has no published security holes: `pnpm audit --prod` must show none for `next`. Older versions had ways around the proxy that locks the pages, so update again when it names one. On 2026-12-24 both apps moved from 16.1.6 to 16.5.3, which had none. Do not go below 16.5.2: it closed more holes, one of them in the proxy.

The hosted project is `animastory-db`. Steps 1, 2 and 4 are kept in this repository: `supabase db push` applies the migrations, and `supabase config push` the settings under `[remotes.production]` of `supabase/config.toml`.

Work in this repository before model keys are set on the hosted site and anybody can log in:

- Show credits instead of dollars in the studio, and take `costUsd` out of its answers.
- The rest of the [bot protection](./README.md#before-the-site-is-hosted): no throw-away addresses, and fewer credits at the start. Each new account has its own 3,000 credits, about 3 US dollars, so many accounts cost much.

## Connect Claude Code and Codex: hosted settings

Once, for the release that brings the [MCP server](../story/mcp-server.md#signing-in-p4) to app.animastory.app. The owner of the accounts does it in a PowerShell window, in the main folder of the repository, on a branch that holds this release (`dev`), after `pnpm install`. Do the steps in this order. Nobody can connect before step 6, and the site works on during all of them.

Keep one window for all steps. This line makes a short name for the pinned version of the Supabase CLI in it:

```powershell
function sb { pnpm --allow-build=supabase dlx supabase@2.122.1 @args }
```

When a command says that you are not logged in to Supabase, run `sb login`. It opens the browser.

### 1. Check the signing keys

Changes nothing.

```powershell
(Invoke-RestMethod https://kxonplratpgfkmibwmlh.supabase.co/auth/v1/.well-known/jwks.json).keys | Select-Object alg, kid
```

It must show a line with `ES256` or `RS256`. If it shows nothing, stop here: the log-in of apps was never tried without such a key.

### 2. Migrations

```powershell
sb db push --project-ref kxonplratpgfkmibwmlh --dry-run
```

It changes nothing and lists what is new. That must be only these files; those that are on the project already are missing in the list:

- `20261229120000_no_passwords.sql`: no account can have a password. When it is in the list, also do the checks for it on this page afterwards.
- `20261229130000_app_access.sql`: what an app reaches.
- `20261229130100_generation_runs.sql`: two new, empty tables for runs and answers.

With any other file in the list, stop. Else:

```powershell
sb db push --project-ref kxonplratpgfkmibwmlh
```

When it asks for the password of the database, type it at the question, not in the command.

Then open a story with a voice on the site and play it. The new policies take rights only from apps, but the database asks for each request whether it comes from one. If the voice does not play any more, stop here and look into it first.

*Way back:* not needed when the voice plays, and the released app does not know the new tables. Do not remove the policies while an app can connect: it would then reach everything the person reaches.

### 3. Settings of the log-in

Paste one line at a time. The questions for the two secrets show nothing, so a line that is pasted together with them would be taken as the secret.

```powershell
function Read-Secret($what) { [Net.NetworkCredential]::new('', (Read-Host $what -AsSecureString)).Password }
$env:RESEND_API_KEY = Read-Secret "Resend API key"
$env:TURNSTILE_SECRET_KEY = Read-Secret "Turnstile secret key"
sb config push --project-ref kxonplratpgfkmibwmlh
Remove-Item Env:RESEND_API_KEY, Env:TURNSTILE_SECRET_KEY
```

The command shows each difference and asks. A setting that already has our value on the project does not appear. Only these may:

- the OAuth server is on (`oauth_server`, `enabled = true`);
- its page is `/oauth/consent` (`authorization_url_path`);
- `allow_dynamic_registration` is `false`;
- `auth.mfa.totp`: `enroll_enabled` and `verify_enabled` go from `true` to `false`. A hosted project has this second factor on by default, so expect these two;
- `auth.mfa.phone` and `auth.mfa.web_authn`: the same two keys to `false`;
- `auth.email`: `double_confirm_changes` to `true`;
- `auth.sms`: `enable_signup` to `false`;
- `auth.web3.solana` and `auth.web3.ethereum`: `enabled` to `false`.

The command can also say that some settings of the project "are not declared" and stay as they are. That is a note and no difference. With any other difference answer `n` and stop. It switches the OAuth server on, and no app is entered yet. The site offers no second factor and no log-in by phone, passkey or wallet, and while apps can connect it must stay so ([ADR-027](../../technical-architecture/adr-027-mcp-server.md)).

Passkeys are not in the list: this version of the CLI does not send that setting. Step 7 looks at it.

*Way back:* set `enabled = false` in `[auth.oauth_server]` of `supabase/config.toml` and run this step again. The log-in of people is not touched. Leave the other settings as they are.

### 4. Enter the two apps

The secret key is in the dashboard of the project, *Settings*, *API Keys*. The script never prints it.

```powershell
$env:SUPABASE_URL = "https://kxonplratpgfkmibwmlh.supabase.co"
$env:SUPABASE_SECRET_KEY = Read-Secret "Supabase secret key"
pnpm --filter "@visual-flow/story" mcp-clients --server https://app.animastory.app/api/mcp
Remove-Item Env:SUPABASE_SECRET_KEY, Env:SUPABASE_URL
```

It shows both apps as new and asks. Before you type `yes`, compare the addresses:

- Claude Code: `http://localhost:21418/callback`
- Codex: `http://127.0.0.1:21419/callback/7y9S-hOFD4bU`

Then it prints two lines, `MCP_CLAUDE_CODE_CLIENT_ID=…` and `MCP_CODEX_CLIENT_ID=…`. Both ids are public. A second run changes nothing and prints them again.

*Way back:* delete the two apps in the dashboard, *Authentication*, *OAuth Apps*. From then on nobody can connect or renew. A token that is out works until it ends, at most one hour. Apps that are entered again get new ids, so repeat steps 5 and 6.

### 5. The ids in Vercel

In the Vercel project `animastory-app`, *Settings*, *Environment Variables*: add both names with their values, for *Production*. It changes nothing until the next deployment.

*Way back:* delete them and deploy again. `/connect` then says "Not set up on this site yet." An app that is connected goes on.

### 6. Release the app

Merge the release into `main`, as for each release. The new deployment must be made after step 5, because a deployment takes the values that are there when it is made. When the app was released before, press *Redeploy* on the latest production deployment.

*Way back:* *Instant Rollback* to the deployment before, in Vercel. No app gets in then, and the stories stay as they are. After a rollback Vercel no longer puts new production deployments live by itself. To end that, press *Manage* on the tile of the production deployment, choose the deployment that should be live, and *Confirm* ([Vercel](https://vercel.com/docs/instant-rollback#undo-a-rollback)).

### 7. Check

The first four need no account and change nothing:

```powershell
curl.exe -s -i -X POST https://app.animastory.app/api/mcp
curl.exe -s https://app.animastory.app/.well-known/oauth-protected-resource/api/mcp
curl.exe -s -I https://app.animastory.app/connect
curl.exe -s -i -X POST https://kxonplratpgfkmibwmlh.supabase.co/auth/v1/oauth/clients/register -H "content-type: application/json" -d "{}"
```

1. `401`, with a line `www-authenticate: Bearer scope="email", resource_metadata="https://app.animastory.app/.well-known/…"`.
2. `"resource":"https://app.animastory.app/api/mcp"`, and the address of the Supabase project in `authorization_servers`.
3. `307` to `/auth/login?next=%2Fconnect`, and `x-frame-options: DENY`.
4. `403` with `oauth_dynamic_client_registration_disabled`: no app can register itself.

Then look at the settings that no app may find open. The first command only reads. It is the log-in of the CLI that opens the project, so no secret is typed:

```powershell
sb config diff --project-ref kxonplratpgfkmibwmlh
```

5. No line with `auth.mfa`, `auth.sms`, `auth.web3`, `double_confirm_changes` or `enable_manual_linking`. The two secrets of step 3 may appear, because they are not set in the terminal now.
6. In the dashboard of the project, *Authentication*, *Passkeys*: *Enable Passkey authentication* is off. The second factor has a [page of its own](https://supabase.com/dashboard/project/kxonplratpgfkmibwmlh/auth/mfa): the authenticator app (TOTP) and the phone are off.
7. In the dashboard, the log-in providers: only *Email* is on, and no SMS provider is set.

Then log in on the site and open *Connect* in the left panel. Both apps show what to type, with a client id. Connect one, press *Allow*, and let it list your storyboards. Then press *Disconnect* on the page: the next call of the app must fail.

**When something is wrong with the apps**, the fastest way back is the rollback of step 6, then deleting the apps (step 4).

### Try it on this computer

The log-in of apps also works with the local Supabase project, whose settings have it on. After an update of the repository run `pnpm supabase:stop` and `pnpm supabase:start` once, so that it reads the new settings, and `pnpm supabase:update`. Then enter the apps as in step 4, with `$env:SUPABASE_URL = "http://127.0.0.1:56321"`, `$env:SUPABASE_SECRET_KEY` set to the secret key that `pnpm supabase:status` shows, and `--server http://localhost:3001/api/mcp`, put the two printed lines into `apps/story/.env.local` beside `STORY_REQUIRE_LOGIN=on`, and restart the app.

## Change the hosted settings

`supabase config push` needs both secrets in the terminal, each time. Type them there. They never go into a file of the repository.

```powershell
$env:RESEND_API_KEY = Read-Host "Resend API key"
$env:TURNSTILE_SECRET_KEY = Read-Host "Turnstile secret key"
pnpm --allow-build=supabase dlx supabase@2.122.1 config push --project-ref kxonplratpgfkmibwmlh
```

It shows each difference and asks before it changes something.

To try the bot check locally, set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` to a [test key of Turnstile](https://developers.cloudflare.com/turnstile/troubleshooting/testing/). The local Supabase project takes codes with and without a token.

## After the release of the rule against passwords

Once, after `supabase db push` has brought `20261229120000_no_passwords.sql` to the hosted project. No setting changes. In the SQL editor:

```sql
-- Stored passwords. It must be 0
select count(*) from auth.users where encrypted_password <> '';

-- Sessions that were opened with a password. No row is expected, because the site has never offered passwords
select s.id, s.user_id, s.created_at from auth.sessions s
join auth.mfa_amr_claims a on a.session_id = s.id
where a.authentication_method = 'password';
```

The migration logs nobody out. When the second query shows a session, look at it, and end it with `delete from auth.sessions where id = '...'`. A page that is open can go on for up to an hour.

Then log in by code on the site, with a new address and with a known one. When a log-in fails, see [ADR-019](../../technical-architecture/adr-019-shared-sign-in.md#addition-of-2026-12-29-the-database-stores-no-passwords).

## Code

| What | `apps/story/src` | `apps/web/src` |
|---|---|---|
| Settings of the sign-in | `lib/auth/site-config.ts`, `settings.ts` | `lib/auth/site-config.ts`, `lib/supabase/settings.ts` |
| Rules about what needs an account | `lib/auth/access.ts` | `lib/supabase/middleware.ts` |
| Session refresh and lock | `proxy.ts` | `proxy.ts` |
| Outside apps: their token, the page that lets them in, the page `/connect` | `lib/auth/client-token.ts`, `app/oauth/consent/`, `lib/server/oauth-consent.ts`, `app/connect/`, `lib/server/connected-apps.ts`, `lib/server/mcp-clients.ts` | - |
| Current workspace | `lib/accounts/current-workspace.ts` | `lib/accounts/current-workspace.ts` |
| Credits: count and refuse a paid request | `lib/server/usage/` | - |
| Credits: the page | `app/usage/`, `components/usage/` | - |
| Pages | `app/auth/` | `app/[locale]/auth/`, `app/auth/callback/` |
| Screens and account control | `components/auth/` (`WorkspaceFailed`: the workspace did not open) | `components/auth/`, `components/app-nav/user-menu.tsx` |

Database: the function `ensure_personal_access` in `supabase/migrations/` (`..._personal_access.sql`) gives the workspace and creates it at the first use. `ensurePersonalAccess` of `packages/db` calls it for both apps. The account tables are in `..._emk_accounts_0001_accounts.sql`, a copy from `@emk/accounts`, and the rights on content in `..._workspace_access.sql`. The triggers in `..._no_passwords.sql` keep `auth.users` without passwords.

Tests: `access.test.ts`, `settings.test.ts`, `session.test.ts`, `shared-copies.test.ts`, `proxy.test.ts`, `callback.test.ts`, `current-workspace.test.ts` and the `page.test.ts` of the studio and of the credits in the story app; `site-config.test.ts`, `shared-copies.test.ts`, `middleware.test.ts`, `proxy.test.ts`, `callback.test.ts`, `current-workspace.test.ts` and the `page.test.tsx` of the dashboard in the deck app; `personal-access.test.ts` in `packages/db/src`, and the database tests in `packages/db/test-database/` (`pnpm test:db`).

Outside apps: what they reach in the database is in `..._app_access.sql`. Tests: `client-token.test.ts`, `app-token.test.ts`, `mcp-clients.test.ts`, `oauth-consent.test.ts`, `connected-apps.test.ts`, `consent-view.test.ts` and the `page.test.ts` of both pages in the story app, and `app-access.test.ts` in `packages/db/test-database/`. The script `mcp-oauth-trial` of the story app plays an app against a Supabase project of its own. All files: [MCP server](../story/mcp-server.md#code).

To update the package, change its address in the `catalog` of `pnpm-workspace.yaml` and run `pnpm install`. Both apps use the same version.

## Related

- [ADR-019](../../technical-architecture/adr-019-shared-sign-in.md): why a shared package, and codes without passwords
- [ADR-020](../../technical-architecture/adr-020-shared-accounts.md): organizations and workspaces
- [ADR-021](../../technical-architecture/adr-021-usage-limits.md): credits, and a limit for paid requests
- [ADR-027](../../technical-architecture/adr-027-mcp-server.md): outside apps, and what they may do
- [Presentations library](../user-profile/presentations-library.md)
- [Subscription billing](../user-profile/subscription-billing.md)
