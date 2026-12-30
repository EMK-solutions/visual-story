# P4 — Hosted, with sign-in

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

After this phase a person connects Claude Code or Codex to `https://app.animastory.app/api/mcp`. The harness opens the browser, the person logs in with the usual email code and presses *Allow*. From then on the tools work on the storyboards of that person's workspace, and on nothing else. The page `/connect` shows what to type and which apps are connected, with *Disconnect*.

Follow these:

- The spec [mcp-server.md](../../mcp-server.md), section *Signing in (P4)* and US-MCP-006, and [ADR-027](../../../../technical-architecture/adr-027-mcp-server.md).
- [P2-generation.md](./P2-generation.md) and [P3-review.md](./P3-review.md), *What later phases take from here*.
- ADR-019 (email codes, no passwords), ADR-020 (workspaces, row rules), ADR-021 (credits), ADR-023 (stories in the database, several servers).
- `AGENTS.md` of the repository, `apps/web/src/components/AGENTS.md`, `apps/web/src/app/api/AGENTS.md`, `apps/web/src/lib/supabase/AGENTS.md`. The story app has no next-intl: its words stand in the components.
- [authentication.md](../../../auth/authentication.md).

Paths are relative to `apps/story/src/` unless they start with `docs/`, `apps/`, `packages/` or `supabase/`.

### Rules for this phase

- **No paid call.** No model key is set for any run of this phase. The generator default stays the harness's own model, and the hosted site has no model keys on purpose.
- **The user's local Supabase (`visual-story`, ports 56320 to 56324) and the one of the other product (`supabase_*_emk-website`) are never stopped, reset, migrated or written to.** Everything runs on an instance of its own, see *Design 1*. Never run `supabase stop` without `--project-id visual-story-oauth`, never `--all`, never `db reset`.
- The user enters all hosted settings and secrets in their own terminal (P4.6b). Nothing is deployed or pushed to `main` by us.
- No token, code, password or key goes into a log, a test snapshot, this file or a commit.

### What is known, and from where

`Read`: read in the documentation or the source named. `Trial`: only P4.1 can answer. `P5`: only the real client with the user can answer.

| # | Statement | Source |
|---|---|---|
| 1 | Supabase Auth has an OAuth 2.1 server, in beta. `config.toml`: `[auth.oauth_server]` with `enabled`, `authorization_url_path`, `allow_dynamic_registration`. The pinned CLI 2.122.1 knows the three keys and `config push` sends them | Read: Supabase docs, CLI source at v2.122.1 |
| 2 | Clients are entered by hand in the dashboard or with `auth.admin.oauth.createClient({ client_name, redirect_uris, token_endpoint_auth_method: 'none', … })`. `none` means a public client without a secret | Read: docs, types of auth-js 2.121.0 (installed; the types say `client_name`, the docs say `name`) |
| 3 | The callback address is compared as a whole, with host, port and path. There is no exception for local ports | Read: source of the auth server v2.197.0, the version of the local image |
| 4 | PKCE is required. A code works once, for 10 minutes. The 10 minutes also cover the log-in on the way to the consent page | Read: docs, source |
| 5 | The token has `client_id` and `session_id`, with `role` and `aud` `authenticated`. Row rules see the person | Read: docs, source. Confirm in the trial |
| 6 | Scopes are `openid`, `email`, `profile`, `phone`. They do not limit what the token may do | Read: docs |
| 7 | `listGrants()` and `revokeGrant({ clientId })` exist. The docs call the first one `getUserGrants()`; the types win | Read: types |
| 8 | After a revoke the sessions of the client are deleted. `getUser()` then fails at once. The data API checks only the signature and the end of the token, at most one hour | Read: source. Confirm in the trial |
| 9 | **The token opens the account too.** `PUT /auth/v1/user` does not look at `client_id`: with the token a program can set a password. A password gives a log-in that outlives *Disconnect*. Row rules cannot stop this | Read: source. Confirm in the trial |
| 10 | People who sign up with a code get a random password of 33 characters. The setting that asks for the current password exists in the auth server, but the pinned CLI has no key for it | Read: source of both |
| 11 | Opening the consent address when the person allowed the client before gives a new code at once, without a question | Read: source |
| 12 | Claude Code: `claude mcp add --transport http --client-id <id> --callback-port <port> <name> <url>`, callback `http://localhost:<port>/callback`. On a 401 it renews the token once and tries again | Read: Claude Code docs |
| 13 | Some versions of Claude Code failed with a fixed client id, at the log-in or at the renewal | Read: reports of users, not checked. P5 |
| 14 | Codex: client id and port stand in `~/.codex/config.toml`. Its callback is `http://127.0.0.1:<port>/callback/<id>`, not `localhost`. `<id>` comes from the full address of the MCP server: the first 9 bytes of its SHA-256 as base64url. Codex adds it because Supabase does not announce the `iss` answer parameter | Read: Codex source on its main branch. P5 |
| 15 | Codex renews once after a 401 and sends the request again, also when its own clock says that the token is still good | Read: source of the library Codex uses (rmcp) |
| 16 | Whether the hosted project signs with asymmetric keys. The local one does (ES256) | P4.6b checks it |

`claude -p` has no log-in on this computer and `codex` is not installed, so a script plays the client here. The real clients come in P5 with the user.

## Design

### 1. The trial instance

A second local Supabase, started with the pinned CLI from a folder outside the repository.

- Folder: `<temp of the system>/visual-story-oauth/supabase`, a copy of `supabase/` of this worktree.
- Changes in the copy of `config.toml`: `project_id = "visual-story-oauth"`; `[api] port = 57321`; `[db] port = 57322`, `shadow_port = 57320`; `[local_smtp] port = 57324`; `site_url = "http://localhost:3101"`; the whole `[remotes.production]` part removed; and

  ```toml
  [auth.oauth_server]
  enabled = true
  authorization_url_path = "/oauth/consent"
  allow_dynamic_registration = false
  ```

- Start: `pnpm --allow-build=supabase dlx supabase@2.122.1 --workdir <folder> start`. Its containers end in `_visual-story-oauth`. Check with `docker ps` that no name or port meets those of the other two instances, before and after.
- Stop at the end of the phase: `… supabase@2.122.1 stop --project-id visual-story-oauth --no-backup`.
- The app against it (from P4.2 on): `next dev -p 3101 --webpack` in `apps/story`, with these values set in the shell only, never in a file: `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:57321`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (both printed by the start), `STORY_REQUIRE_LOGIN=on`, and `STORY_ENV_FILE` set to an empty file in the same folder, so that no model key is found.

### 2. The clients

| Client | Name in Supabase | Port | Callback address |
|---|---|---|---|
| Claude Code | `Claude Code` | 21418 | `http://localhost:21418/callback` |
| Codex | `Codex` | 21419 | `http://127.0.0.1:21419/callback/<id of the server address>` |

Both ports lie below the ranges that Windows, macOS and Linux give out on their own. The id for `https://app.animastory.app/api/mcp` is `7y9S-hOFD4bU`, for `http://localhost:3101/api/mcp` it is `2Al7EjAhuqBf` (worked out with the rule of row 14; use both as test values).

One module knows this, `lib/server/mcp-clients.ts`, used by the script that enters the clients, by the page `/connect` and by the trial script:

```ts
export type McpClientKey = 'claude-code' | 'codex';
export interface McpClientSpec { key: McpClientKey; name: string; port: number; /** Name of the env variable with the id Supabase gave it. */ idVariable: string }
export const MCP_CLIENTS: readonly McpClientSpec[];
export function callbackAddress(key: McpClientKey, serverUrl: string): string;
/** Null when the variable is empty. */
export function clientIdOf(spec: McpClientSpec, env?: Readonly<Record<string, string | undefined>>): string | null;
```

The ids are public. They come from `MCP_CLAUDE_CODE_CLIENT_ID` and `MCP_CODEX_CLIENT_ID`, read on the server at the time of the request.

### 3. The token at `/api/mcp`

`lib/auth/client-token.ts` (new) is the only file that reads a bearer token.

```ts
/** A person whose request came from an app they allowed. */
export interface AppPerson { token: string; clientId: string; userId: string; account: string }
export type TokenAnswer = { kind: 'person'; person: AppPerson } | { kind: 'refused' } | { kind: 'failed' };

export const LEAST_TOKEN_SECONDS = 360;
export function checkClientToken(request: Request, now?: number): Promise<TokenAnswer>;
export function withAppPerson<T>(person: AppPerson, work: () => T): T;   // AsyncLocalStorage
export function appPerson(): AppPerson | null;
/** The claim `client_id` of a token, not verified. Null: a session of the browser, or no token. */
export function clientIdIn(token: string): string | null;
```

`checkClientToken`, in this order:

1. No `Authorization: Bearer <token>`: `refused`. A cookie is never read here.
2. The payload is decoded without trust. No `client_id`: `refused` (a session token of the browser does not work here). No `exp`, or less than 360 seconds left: `refused`.
3. `getUser(token)` of a client without a session, inside `withinWait`. A user: `person`. No answer in time, a network error, 429 or 5xx: `failed`. Anything else: `refused`. Because the auth server checks this same token, the decoded claims are true after it.

**Why 360 seconds, and why for every request:** a run goes on for up to 300 seconds after the answer and saves with this token. A tool cannot answer 401 by itself, and both clients renew after a 401 and send the request again (rows 12 and 15). So one rule for the whole endpoint is simpler and safe. The trial and P5 confirm it.

**Changed in P5:** Codex does not renew after an early 401, so only `start_generation` asks for the 360 seconds. See [P5.4](./P5-trial.md).

**Asking `getUser()` on each request** makes *Disconnect* count at once for our server.

`lib/auth/server.ts` changes:

- `createServerAuthClient()`: with an `appPerson()` it returns `createClient(url, publishableKey, { accessToken: async () => token })` from `@supabase/supabase-js`, and reads no cookies. Such a client throws when `.auth` is used, which is wanted.
- `currentPerson()` and `currentAccount()`: with an `appPerson()` they answer from it, without a request.
- **A cookie that holds a token with `client_id` counts as signed out**, in `currentPerson()`, `currentAccount()` and `refreshSession()`. Otherwise a program could put its token into the cookie and open every route of the studio. In `server.ts` the token is read with `client.auth.getSession()` of the same client, after `getUser()` said yes; in `refresh-session.ts` the claims are already there. As built (P4.fix-a) a token with a second factor counts as signed out too, because this site has none.

The context is set only by the route of `/api/mcp`. All other routes keep the cookie as their only source, so `/api/storyboards` stays closed to tokens of apps. The route `/api/storyboard-agent` is called in process and inherits the context, as today.

### 4. What the endpoint answers

`refusedMcpRequest(request)` stays for the dev server without a lock: host and origin checks as today. Where a log-in is required, a new function takes over:

```ts
/** Answers a request to the MCP endpoint: checks who asks, then runs `work` as this person. */
export function answerMcpRequest(request: Request, work: (request: Request) => Promise<Response>): Promise<Response>;
```

| Case, log-in required | Answer |
|---|---|
| An `Origin` header of another host | 403, from `originValidationResponse(request, [own host name])` |
| `refused` | 401 `{ "error": "Log in to do this." }` with `WWW-Authenticate: Bearer error="invalid_token", scope="email", resource_metadata="<origin>/.well-known/oauth-protected-resource/api/mcp"`. Without a token the part `error=…` is left out |
| `failed` | 503 `{ "error": "Your account could not be checked. Try again in a moment." }`, without the header |
| `person` | `withAppPerson(person, () => work(request))` |

`withMcpAuth` of `mcp-handler` is not used: it knows no 503 and turns every fault into a 401, so a short outage would log people out. `<origin>` is `getPublicOrigin(request)` of `mcp-handler`.

The metadata, at `/.well-known/oauth-protected-resource` and at `/.well-known/oauth-protected-resource/api/mcp`, both the same, `Cache-Control: max-age=3600`:

```json
{ "resource": "<origin>/api/mcp", "authorization_servers": ["<project url>/auth/v1"], "scopes_supported": ["email"], "bearer_methods_supported": ["header"], "resource_name": "Animastory" }
```

`scopes_supported` holds only `email`, so no client asks for `openid`, which fails on a project without asymmetric keys. Without a lock or without a project the address answers 404.

### 5. The consent page

`/oauth/consent?authorization_id=…`. It is locked like every page that is not in the list of `access.ts`, so the proxy sends a visitor without a session to the log-in page and back. Without a lock (dev server) the page does the same itself.

| Case | Page |
|---|---|
| `authorization_id` missing, not `^[A-Za-z0-9_-]{8,200}$`, unknown, too old, or opened by another account first | "This request to connect has run out. Start again from your app." |
| The auth server does not answer | "This request could not be loaded. Try again in a moment.", with *Try again* |
| Allowed before (row 11) | Goes on to the app at once |
| A new request | The question below |

The question: heading "Connect <name of the client> to Animastory?". Then "You are logged in as <email>." A list, *It may*: "See the storyboards of your workspace", "Create and change storyboards, scenes and notes", "Start runs that use your credits, and see how many are left". *It may not*: "Delete storyboards", "See your presentations or your sound files". Then "Allow this only if you started it yourself, a moment ago, in <name>. You can disconnect it at any time under Connect." Buttons *Allow* and *Don't allow*, and a link *Use another account* to the log-in page with the way back, followed by ", then start again from <name>." (the auth server ties a request to the first account that opens it).

Both buttons are server actions with the id as their only input. They call `approveAuthorization(id, { skipBrowserRedirect: true })` or `denyAuthorization(…)` with the client of the cookie, and redirect to the address they get. Before every redirect, also in the case "allowed before", the address is checked: protocol `http:`, host `localhost` or `127.0.0.1`, else the error text. We enter no other clients.

`next.config.ts` gets `headers()` for `/oauth/:path*` and `/connect`: `Content-Security-Policy: frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`. So no other site can put the button into a frame, and the id does not leak.

### 6. What a token reaches in the database

One function says whether a request comes from an app, and restrictive policies use it. A restrictive policy only takes away.

```sql
create function public.is_app_request() returns boolean language sql stable set search_path = ''
  as $$ select (auth.jwt() ->> 'client_id') is not null $$;
-- as built (P4.fix-a): security definer, and also true when the session of the token belongs to an app or has ended
-- for example
create policy "Apps have no access" on public.presentations as restrictive for all to authenticated
  using (not (select public.is_app_request()));
```

| Tables | An app may |
|---|---|
| `stories` | read, add, change; not delete |
| `story_versions` | read, add; not delete |
| `story_voices`, `story_recording_words` | read |
| `story_generation_runs`, `story_own_rounds` (new) | everything the person may |
| `tenants`, `tenant_members`, `workspaces`, `workspace_members` | read what the person reads: the names of the organization and the workspace, the ids and roles of the members. No email address and no name of a person stands there. It cannot write: nobody signed in has the right |
| All others in `public`, with `story_voice_runs`, and `storage.objects` | nothing |

The four account tables get no policy of ours. `@emk/accounts` allows no other policy on them, and `accounts_schema_differences()` would report it: our database tests would fail, and a later file of the package could refuse to run. The tables of `@emk/billing` get none either: nobody signed in has a right on them.

Functions that run with the rights of their owner are not covered by policies. `ensure_personal_access` is needed. `usage_summary` stays open: a person's own credits, read only. A database test goes through the catalog, so **a table that somebody adds later fails the test until it is sorted: open, closed or an account table**.

### 7. No password can be set

> **Decided by the user on 2026-12-29, after the trial:** the database refuses every password, and this goes into `dev` as a fix of its own before this phase. It covers more than the text below: an insert with a password is emptied too, because `/auth/v1/signup` stores the password that a stranger chose, and passwords that are already stored are emptied. P4.4a therefore has no password part. The page `/connect` and ADR-027 may say that no password can be set.

Animastory has no passwords (ADR-019), but every account can get one through the auth server (row 9). A trigger in the same migration closes this, for apps and for browsers alike:

- `before update of encrypted_password on auth.users`, when the new value is not empty and is different from the old one: `raise exception` with the text "This site has no passwords.". A change to null or `''` passes, because the auth server clears passwords when it merges log-ins.
- Inserts pass: the auth server gives a new account a random password that nobody knows.
- The function has a fixed `search_path`, and nobody may call it.

This is the recommended answer to the open question below. Email change: the auth server asks both the old and the new mailbox (`double_confirm_changes`, on by default), so a token alone cannot move an account. The trial checks it.

What stays open with a stolen token, for at most as long as the grant lasts: changing the display name, logging the person out everywhere, and allowing the other one of our two clients. The person sees both in `/connect`. This is written into ADR-027.

### 8. Runs and rounds in the database

```sql
create table public.story_generation_runs (
  story_id uuid primary key references public.stories (id) on delete cascade,
  run_id text not null check (run_id ~ '^run-[0-9a-f]{12}$'),
  -- `GenerationRun` in apps/story.
  state json not null check (octet_length(state::text) <= 200000),
  is_running boolean not null,
  updated_at timestamptz not null default now()
);
create table public.story_own_rounds (
  story_id uuid not null references public.stories (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- SHA-256 of `roundsKey`.
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  -- `OwnRounds` in apps/story: at most two answers of 400,000 characters.
  state json not null check (octet_length(state::text) <= 8000000),
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (story_id, user_id, key_hash)
);
```

- `story_generation_runs`: the rules and grants of `story_voice_runs`, plus `delete` for editors (a refused start gives its place back). Column update: `run_id, state, is_running`.
- `story_own_rounds`: each person sees and changes only their own rows (`user_id = (select auth.uid())`) of stories they can read. A guest may read the request, so `can_read_story` is right here; the answer is refused by the tool. Column update: `state, revision`.
- Both with the trigger `update_updated_at_column()`, row security, and `revoke all` first.

`runStore()` and `ownRoundStore()` choose the database when `storiesInDatabase()`. The database stores find the row through `storyRowId(owner, storyboardId)`, so a run of a storyboard that the person cannot open is "No such run.". A store object lives for one call of a tool and asks for the owner and the row id once.

`OwnRoundStore` gets a guard for two servers:

```ts
export interface HeldRounds { rounds: OwnRounds; revision: number }
export interface OwnRoundStore {
  read(key: OwnRoundKey): Promise<HeldRounds | null>;
  /** `held`: what was read, null for nothing. False: another server was faster, and nothing was written. */
  write(key: OwnRoundKey, rounds: OwnRounds, held: HeldRounds | null): Promise<boolean>;
}
/** `text`: what `roundsKey` returns. */
export interface OwnRoundKey { storyboardId: string; text: string }
```

False while a request is read or an answer is not done yet: a `ToolError` "Another call with the same fields was just being handled. Send it again.". **When a version was kept, a write that fails or answers false is only logged, and the reply goes out**: the version exists, and an error would make the harness send the answer again.

Runs: the signs of life start right after `claim`, before `begin`. The last write is tried up to 4 times, with 1, 2 and 4 seconds between. `start_generation` hands `started.ended` to `after()`, and the route has `maxDuration = 300`. The token stays in the async context, so the run saves as the person without `withStoryOwner`.

A run that the host cuts off after 300 seconds is silent after that. `get_generation` says after 30 seconds: "The run stopped before its end. …", as today.

### 9. The look of an open page

`GET /api/storyboards/<id>?since=…` reads the whole document every 15 seconds per visible page (P3). `StoryStore` gets `readTime(id): Promise<string | null>`: in the database `document->>updatedAt` alone, for files the document as today. The route asks it first, and only when `since` is given; `unchanged` when it is the same.

### 10. The page `/connect`

In the left panel under *Make*, label *Connect*. Server component, with the sections:

- **Claude Code**: the command, with *Copy*, then "Then type /mcp in Claude Code, choose animastory and log in."
  `claude mcp add --transport http --client-id <id> --callback-port 21418 animastory <origin>/api/mcp`
- **Codex**: "Add this to `~/.codex/config.toml`", then `codex mcp login animastory`, each with *Copy*. No `codex mcp add`: it has no option for the port, and may start the log-in before the port is set.

  ```toml
  [mcp_servers.animastory]
  url = "<origin>/api/mcp"

  [mcp_servers.animastory.oauth]
  client_id = "<id>"
  callback_port = 21419
  ```

- **Connected apps**: for each entry of `listGrants()` its name, "Connected on 4 January 2027", and *Disconnect*. None: "No app is connected yet.". Not loaded: "Your connected apps could not be loaded. Try again in a moment."

On the dev server without a lock the commands have no client id and no port, and the third section is not there. Where a client id is missing: "Not set up on this site yet." in place of the command.

## Steps

Order: P4.1 alone. Then P4.2, P4.4a and P4.4c beside each other. Then P4.3 and P4.4b beside each other. Then P4.5, P4.6a. P4.6b is the user's. Steps that run beside each other share the worktree: each stages only its own files, and the lead commits one after the other.

### [x] P4.1 Trial: a script plays the client
- Implementer: opus. **Stops the phase when a criterion marked *stop* fails.** Nothing of the app is built before.
- Files:
  - `apps/story/scripts/mcp-oauth/oauth-client.ts` (create): an OAuth client for the terminal without a browser. Exports `discover(serverOrProjectUrl)`, `startAuthorization({ clientId, redirectUri, scope, resource? }): Promise<{ authorizationId, verifier, state }>` (follows no redirect, reads `authorization_id` from the address), `exchangeCode(…)`, `renew(…)`, `claimsOf(token)`. Plain `fetch`, no new package.
  - `apps/story/scripts/mcp-oauth/people.ts` (create): `logInByCode(client, email)`: `signInWithOtp`, reads the code of 8 digits from the inbox of the trial instance (its web API on port 57324), `verifyOtp`.
  - `apps/story/scripts/mcp-oauth/trial.ts` (create): runs the table below and prints one line per question: letter, `holds` or `does not hold`, and what was seen, never a token. Refuses to start unless the project URL is exactly `http://127.0.0.1:57321`. Reads both keys from the environment. Ends with exit code 1 when a *stop* row fails.
  - `apps/story/package.json` (change): script `"mcp-oauth-trial": "tsx scripts/mcp-oauth/trial.ts"`.
  - This file: the column *Result*.
- The person's part of the consent is played with supabase-js: `getAuthorizationDetails`, `approveAuthorization(id, { skipBrowserRedirect: true })` in the session of the person.
- The rules of *Design 6* and *7* are tried as plain SQL on the trial database (`127.0.0.1:57322`, through `docker exec` into `supabase_db_visual-story-oauth`), before they become a migration.

| | Question | Holds when | Result |
|---|---|---|---|
| a | Entering two public clients by script; registering without the secret key | Two ids; the second is refused. *stop* | Holds. Two ids, no secret. Registering: 403 `oauth_dynamic_client_registration_disabled` |
| b | Callback address | The exact address passes, for Claude Code and for Codex with its id. Another port, `127.0.0.1` for `localhost`, or another path is refused. *stop* | Holds. Both exact addresses pass. Seven others are refused with 400, also one more slash and Codex without its id. Another address at the exchange of the code: 400 |
| c | PKCE and code | A wrong verifier and a second use of the code are refused | Holds. Both 400 `invalid_grant`. After a wrong verifier the code still works with the right one. After a second use the first token goes on. Without PKCE there is no authorization |
| d | Claims | `client_id` is the client, `sub` the person, `role` is `authenticated`, `exp` is 3600 seconds away. *stop* | Holds, for both clients. `aud` is `authenticated`, `session_id` is there, signed with ES256 |
| e | Scope `email` without `openid`, and the parameter `resource` | A token comes; there is no error for `resource`. *stop* | Holds. `resource` is ignored: it is not in the token. No id token. `openid` works here too. An unknown scope is refused |
| f | Renewal | A new token for the same person with `client_id`; the old renewal token fails after 10 seconds; with the other client's id it fails. Two renewals at the same time within 10 seconds both work. *stop* | Holds. Two renewals at once both work. Old token after 10 seconds: 400 `refresh_token_already_used`; the newest one goes on. Other client: 400. The address for browser sessions refuses the renewal token (400), so no token without `client_id` comes out |
| g | Row rules | Ann's token reads Ann's story, not Ben's, and cannot write into Ben's workspace. *stop* | Holds. One story, Ann's. Adding to Ben's workspace: `42501`. Changing Ben's story: 0 rows |
| h | The policies of *Design 6* | With the token `presentations`, `profiles` and a file of `story-sounds` give nothing; the same with Ann's browser session works; the four account tables can be read, only for the own workspace, and every way to write there is refused; `ensure_personal_access` and `save_story` work with the token. *stop* | Holds. Without the policies the token saw 7 tables and could read and add sounds. With the migration: nothing in the 9 closed tables and in the sounds, the browser session as before. The four account tables: only the own workspace, each insert, update and delete refused with `42501`. Both functions work. Deleting a story or version: 0 rows. (The first trial closed the account tables too, see *Deviations* 10) |
| i | The account | Seen before the trigger: `PUT /user` with a new password, a new email, a new name; `/factors`; `/logout`; `/user/oauth/grants`. With the trigger: no password can be set, also not with a browser session, and log-in by code still works for a new and a known address. An email change does nothing without the old mailbox. *stop* for the password and the email | Holds, with `20261229120000_no_passwords.sql`. A password with the token or in the browser: 500. A password sent to `/signup` before the first log-in does not work after it, and no account has a stored one. Log-in by code works for a new and a known address. Email: does not change without the old mailbox. Seen without the rule: the token sets a password (200), this ends the browser session, and the log-in with it still works after *Disconnect*; the first trigger of *Design 7* left the password from `/signup`. Still open with a token: a new name (200), `/logout` ends all sessions, it can list the grants and allow Codex. `/factors`, passkeys and linking were off here only because the CLI switches them off for a local project. A hosted project has `/factors` with TOTP on. Now `supabase/config.toml` says it, see row m |
| j | Revoke | After `revokeGrant`: `getUser()` refuses the old token at once, the renewal fails, the browser session of the person goes on. The data API takes the token until it ends: note it. *stop* for the first two | Holds. `getUser()` refuses at once (403 `session_not_found`; supabase-js makes `AuthSessionMissingError` of it). Renewal: 400. The browser session and the other app go on. The data API still took the token |
| k | Allowed before | A second connect of the same client gives a code without a question | Holds. With one more scope it asks again, and after a revoke too |
| l | A token in the place of a browser session | Whether `getClaims()` accepts it in the cookie. If so, *Design 3* is needed as written | `getClaims()` and `getUser()` both accept it, and the claims show `client_id`. *Design 3* is needed. A renewal from the cookie is refused |
| m | A second factor, and the other ways to a token (P4.fix-a) | No way gives a token or a session that no longer names the app. With the second factor switched on for the trial, the token that comes out reaches no more than an app. *stop* | Holds, with our settings: `/factors` 422 `mfa_totp_enroll_not_enabled`, and phone, key, recovery codes, passkey, linking, wallet and anonymous are refused too. With TOTP on: the new token has no `client_id`, but `aal2`. With the first form of `is_app_request()` it reached all that the person reaches. With the new one: no row in the closed tables, no sound, no delete, also after the session has ended; its renewal without the client is refused (400); in the cookie of the studio and at `/api/mcp` 401. Not tried: a confirmed phone number, which needs an SMS provider |

- Tests: none in `pnpm check`. `oauth-client.ts` and `people.ts` are used again in P4.2 to P4.6a.
- Docs: the table above; one line in the progress log of the master plan is written by the lead.
- Acceptance: the script runs twice in a row with the same result. All *stop* rows hold. `docker ps` shows the containers of `visual-story` and `emk-website` with an unchanged start time. When a *stop* row fails: no commit beyond the script and the table, report to the lead, who asks the user.
- Parallel: no

### [x] P4.2 The token opens `/api/mcp`, and only that
- Implementer: opus
- Files:
  - `lib/auth/client-token.ts` (create): *Design 3*.
  - `lib/auth/server.ts`, `lib/auth/refresh-session.ts` (change): *Design 3*.
  - `lib/auth/access.ts` (change): `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/api/mcp` into `OPEN_READS`. New `checksItself(pathname: string): boolean`: true only for `/api/mcp`, exactly.
  - `proxy.ts` (change): for `checksItself(pathname)` it returns `NextResponse.next()` first, before it looks at the session, so a cookie is neither read nor renewed there.
  - `lib/server/mcp/resource-metadata.ts` (create): `MCP_PATH = '/api/mcp'`, `resourceMetadata(request: Request): Response`, `loginChallenge(request: Request, hasToken: boolean): Response`.
  - `app/.well-known/oauth-protected-resource/route.ts` and `app/.well-known/oauth-protected-resource/api/mcp/route.ts` (create): only `GET`, both `resourceMetadata`.
  - `apps/story/tsconfig.json` (change): add `"src/app/.well-known/**/*.ts"` to `include`, because `**` leaves out folders with a dot.
  - `lib/server/mcp/request-guard.ts` (change): `answerMcpRequest` of *Design 4*; `refusedMcpRequest` keeps only the checks of the dev server and is no longer exported.
  - `app/api/mcp/route.ts` (change): `const handle = (request) => answerMcpRequest(request, mcpHandler)`. `export const maxDuration = 300`.
- Tests:
  - `lib/auth/__tests__/client-token.test.ts` (create): no header; `Basic`; `bearer` in small letters works; three parts that are not JSON; without `client_id`; `client_id` that is empty or a number; 359 and 360 seconds left (time given); `getUser` says yes, `session_not_found`, 429, 500, network error, no answer in time; two requests at the same time each see their own person; after `withAppPerson` there is none.
  - `lib/auth/__tests__/server.test.ts` (create or extend): with an app person no cookie is read and no `getUser` is sent; a cookie whose token has `client_id` is signed out in `currentPerson` and `currentAccount`; a normal cookie works as before.
  - `lib/auth/__tests__/session.test.ts` (extend): claims with `client_id` mean not signed in.
  - `lib/auth/__tests__/access.test.ts` (extend): the two new addresses in the list of open ones; `/api/mcp` is in `checksItself`, and `/api/mcp/`, `/api/mcp/x`, `/API/mcp`, `/api/storyboards` are not; still nothing is open for POST.
  - `__tests__/proxy.test.ts` (extend): POST and GET of `/api/mcp` go on without a session and without a call of `refreshSession`; `/api/storyboards` with an `Authorization` header is refused as before.
  - `lib/server/mcp/__tests__/request-guard.test.ts` (extend): every row of the table in *Design 4*, with the exact header; without a lock as before; the 503 has no challenge.
  - `lib/server/mcp/__tests__/resource-metadata.test.ts` (create): both addresses, the body, behind a proxy with `X-Forwarded-Host` and `X-Forwarded-Proto`, 404 without a lock and without a project.
  - `lib/server/mcp/__tests__/token-way.test.ts` (create): a real MCP client (`mcp-client.ts` gets an optional `headers` in `connectMcp`) with a token, `getUser` and the workspace mocked: `list_storyboards` works as this person, and the in-process call of `/api/storyboard-agent` sees the same person.
- Docs: none here (P4.6a).
- Acceptance: `pnpm check`. By hand on the trial instance, app on port 3101: `trial.ts --server http://localhost:3101/api/mcp` (new option: discovery from the 401 of the app, then `initialize`, `list_options`, `create_storyboard`, `list_storyboards`) works for Ann, and Ben does not see her story. The same token as bearer and as cookie at `GET /api/storyboards` gives 401. After a revoke the next call gives 401.
- Parallel: yes (with P4.4a and P4.4c)

### [x] P4.3 The consent page and the two clients
- Implementer: opus
- Files:
  - `lib/server/mcp-clients.ts` (create): *Design 2*.
  - `lib/server/oauth-consent.ts` (create): `AUTHORIZATION_ID`, `readConsent(id: unknown): Promise<ConsentAnswer>` with `ConsentAnswer = { kind: 'ask'; clientName: string; account: string } | { kind: 'go-on'; address: string } | { kind: 'expired' } | { kind: 'failed' }`, `decideConsent(id: unknown, decision: 'allow' | 'deny'): Promise<{ kind: 'go-on'; address: string } | { kind: 'expired' } | { kind: 'failed' }>`, `isAppAddress(address: string): boolean`. Uses `createServerAuthClient()` and `withinWait`.
  - `app/oauth/consent/page.tsx`, `app/oauth/consent/actions.ts` (`'use server'`: `allow(id)`, `deny(id)`), `app/oauth/layout.tsx` (the frame of `app/auth/layout.tsx`, without `AuthTexts`) (create). Metadata: title "Connect an app", `robots: { index: false }`.
  - `components/auth/ConsentView.tsx` (create): the question and the texts of *Design 5*. The buttons are disabled while an action runs. *Allow* is not focused by itself.
  - `components/site-areas.ts` (change): `/oauth` into `BARE`.
  - `next.config.ts` (change): `headers()` of *Design 5*, for both addresses.
  - `supabase/config.toml` (change): the block `[auth.oauth_server]` of *Design 1* after `[auth.email]`, with a comment: the page is `/oauth/consent` of the story app, and only clients that we enter may connect. `[remotes.production]` takes it over, so nothing is added there.
  - `apps/story/scripts/mcp-oauth/enter-clients.ts` (create) and script `"mcp-clients"` in `apps/story/package.json`: `--server <address of the MCP server>`. Reads `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from the environment. For each of `MCP_CLIENTS`: found by its name: updates the callback address when it differs; else creates it as a public client (`token_endpoint_auth_method: 'none'`, grant types `authorization_code` and `refresh_token`, scope `email`). Two with the same name: stops and says so. Prints name, callback address and the line `MCP_…_CLIENT_ID=<id>`, and never the key. Asks for a typed `yes` before it changes a project that is not on this computer.
- Tests:
  - `lib/server/__tests__/mcp-clients.test.ts` (create): both test values of *Design 2*; a fragment in the address does not count; Claude Code has `localhost`, Codex `127.0.0.1`; an empty variable is null.
  - `lib/server/__tests__/oauth-consent.test.ts` (create): each kind; ids that are missing, a list, too long or hold `/`; an address on another host, with `https:`, or `http://localhost.evil.example` is not followed; no answer in time.
  - `app/oauth/consent/__tests__/page.test.ts` (create): without a person it redirects to the log-in page with the whole way back; the question with name and account; a client name with `<b>` is shown as text; the two error texts; `go-on` redirects.
  - `components/auth/__tests__/consent-view.test.ts` (create, jsdom): *Allow* and *Don't allow* call their action with the id, once also after a double click.
  - `components/__tests__/site-areas.test.ts` (extend): `/oauth/consent` is bare.
- Docs: none here (P4.6a).
- Acceptance: `pnpm check`. By hand on the trial instance: enter the clients with the script, twice (the second time nothing changes); start a connect with `trial.ts --open` (prints the address, listens on port 21418 and shows whether a code came, not the code), log in in the browser as a new person, press *Allow*, and see the code arrive; *Don't allow* arrives as `access_denied`; a second connect goes through without a question; the page does not open in a frame. The way back survives the log-in.
- Parallel: yes (with P4.4b, after P4.2)

### [x] P4.4a Migration: what apps reach, no passwords, runs and rounds
- Implementer: opus
- Files:
  - `supabase/migrations/<time>_app_access.sql` (create): *Design 6* and *7*. `is_app_request()` with `revoke all … from public, anon` and `grant execute … to authenticated, service_role`. The part for `storage.objects` in a `do` block that ends when there is no storage, as in `20261225210100_story_sounds.sql`.
  - `supabase/migrations/<time + 1 minute>_generation_runs.sql` (create): *Design 8*.
  - The time is later than `20261225210100` and not in the future of the commit.
  - `packages/db/test-database/database.ts` (change): `actingAs(client, role, userId, work, clientId?: string)`: adds `client_id` to the claims. All other callers stay as they are.
  - `packages/db/test-database/app-access.test.ts` (create), `packages/db/test-database/generation-runs.test.ts` (create).
- Tests:
  - `app-access.test.ts`: three lists in the test, `STORY_TABLES`, `CLOSED_TABLES` and `ACCOUNT_TABLES` (read, never written); together they are exactly the tables of `public` on which `authenticated` has a right (a new table fails here, with a message that says what to do). With a `client_id`, every closed table gives 0 rows although the same person sees rows without it (`addContent`, `addPersonWithWorkspace`), and inserts fail with `42501`. Stories: read, insert, update and `save_story` with a new version work; delete gives 0 rows, for `story_versions` too. Voices and words: read works, insert fails, update gives 0 rows. `ensure_personal_access()` works. A stranger with a `client_id` sees nothing. Without a `client_id` everything is as before.
  - Passwords in the same file: an update of `auth.users` to another non-empty password fails, as `postgres` and as `supabase_auth_admin`; the same value, null and `''` pass; other columns pass; an insert with a password passes.
  - `generation-runs.test.ts`: the pattern of `stories.test.ts`: member, guest, stranger, for read, insert, update, delete; `story_id` cannot be changed; a wrong `run_id` or `key_hash` is refused; two persons have rounds with the same key hash and do not see each other's; a guest writes the own rounds; rows go with their story; `updated_at` moves on update.
  - `grants.test.ts`, `stories.test.ts` stay unchanged and pass.
- Docs: none here (P4.6a).
- Acceptance: `pnpm test:db` and `pnpm check`. Then on the trial instance only: copy the two files into its folder, `… supabase@2.122.1 --workdir <folder> migration up --local`, and `mcp-oauth-trial` holds rows g, h and i with them. The user's `visual-story` is not migrated.
- Parallel: yes (with P4.2 and P4.4c)

### [x] P4.4b Runs and rounds on several servers
- Implementer: opus
- Files:
  - `lib/server/mcp/hosted-runs.ts` (create): `hostedRunStore(): RunStore`. `claim` as in `voice-run-hosted.ts` (insert; on `23505` an update where `is_running` is false or `updated_at` is older than `RUN_TIMES.silentMs`). `write` and `drop` only where `run_id` is that of the run; `write` throws on an error. `read` takes `seenAt` from `updated_at`, and checks the state with `generationRunSchema`. No row of the story: `claim` throws, `read` is null.
  - `lib/server/mcp/generation-runs.ts` (change): `runStore()` chooses; the signs of life start after `claim` and stop when `begin` throws; the last write is repeated (*Design 8*), with the pauses in `RUN_TIMES.lastWriteMs: [1_000, 2_000, 4_000]`.
  - `lib/server/mcp/hosted-rounds.ts` (create): `hostedRoundStore(): OwnRoundStore`. `read` leaves out rows older than `OWN_ROUND_LIMITS.keptMs`. `write` first deletes the person's rows of this story that are too old, then inserts (`held` null; `23505` is false) or updates where `revision` is that of `held` (no row: false).
  - `lib/server/mcp/own-rounds.ts` (change): the interface of *Design 8*, `ownRoundStore()` chooses, the memory store counts revisions, `roundsKey` returns an `OwnRoundKey`.
  - `lib/server/mcp/own-model-tools.ts` (change): reads the entry for part 1 too (only to replace it), the new error sentence, and the rule for the write after a kept version.
  - `lib/server/mcp/generation-tools.ts` (change): `after(started.ended)` in place of `void started.ended`. `after` is imported from `next/server`. On the dev server too: `after` works there. In tests without a request `after` throws, so the tests mock it.
- Tests:
  - `lib/server/mcp/__tests__/fake-tables.ts` (create): a small client for the calls these two stores make (`from().insert/update/delete/select().eq().or()…`) on arrays, with an option to fail the next n calls.
  - `hosted-runs.test.ts`, `hosted-rounds.test.ts` (create): two stores on the same tables, as two servers: only one claims; a silent run is taken over after 30 seconds, and the old run then neither writes nor drops; a story that the person cannot open; a broken state in the row; two writes on the same revision, one is false; an entry of 6 hours is gone and its place can be taken.
  - `generation-runs.test.ts` (extend): `begin` that takes 40 seconds does not count as dead (fake timers); `begin` that throws leaves no timer; the last write fails three times and arrives; it fails four times: logged, and `ended` does not reject.
  - `own-model-answer.test.ts`, `own-model-request.test.ts`, `own-rounds.test.ts` (extend): the sentence when another server was faster; the reply goes out when the last write fails; part 1 replaces an entry.
  - `generation-tools.test.ts`, `generation-way.test.ts`, `update-way.test.ts` (change): `after` is called once with a promise that ends after the outcome is written; a foreign storyboard id gives "No such run.".
- Docs: none here (P4.6a).
- Acceptance: `pnpm check`. By hand on the trial instance with the MCP client of the script: read a request in parts, restart the app between part 1 and 2, send a faulty answer, restart, send a corrected one: the rounds go on and the version is kept (use a stored answer of the tests, no model). `start_generation` is refused in words because there is no model key. The way of `after()` with a real run is not tried here, because it needs a model; it is written down for P5.
- Parallel: yes (with P4.3, after P4.2 and P4.4a)

### [x] P4.4c The look reads only the time
- Implementer: sonnet
- Files:
  - `lib/server/story-store/types.ts`, `database-store.ts`, `file-store.ts` (change): `readTime(id: string): Promise<string | null>` (*Design 9*). Database: `.select('at:document->>updatedAt')`. File: from `read`.
  - `lib/server/storyboards.ts` (change): `storyboardTime(id: string): Promise<string | null>`; null for a bad id or none.
  - `app/api/storyboards/[id]/route.ts` (change): with `since` it asks `storyboardTime` first and answers `{ unchanged: true }` when it is equal. In every other case, also when it cannot be read, it goes on as today.
- Tests: `app/api/storyboards/__tests__/` (extend the test of `since`): equal time does not read the document; another time gives the document; without `since` the time is not read; a missing storyboard is 404; a wrong edition is refused as before when the time differs. `file-store` and `storyboards` tests: the time of a stored story, none for an unknown one.
- Docs: none.
- Acceptance: `pnpm check`. On the trial instance: the network list of an open studio page shows `unchanged` answers, and a change through a tool still appears within 15 seconds.
- Parallel: yes (with P4.2 and P4.4a)

### [x] P4.5 The page `/connect`
- Implementer: opus. **Preview for the user before the commit.** The step ends uncommitted; the lead shows it, then commits.
- Files:
  - `lib/server/connected-apps.ts` (create): `connectedApps(): Promise<{ kind: 'ready'; apps: ConnectedApp[] } | { kind: 'failed' }>` with `ConnectedApp { clientId: string; name: string; connectedAt: string }`, newest first; `disconnectApp(clientId: unknown): Promise<boolean>` (a uuid, else false). `listGrants` and `revokeGrant` with the client of the cookie.
  - `lib/connect-commands.ts` (create, pure): `claudeCodeCommand(url, client | null)`, `codexSettings(url, client | null)`, `CODEX_LOGIN`. `client: { id: string; port: number }`.
  - `app/connect/page.tsx`, `app/connect/actions.ts` (create): needs a person where the lock is on, as `app/usage/page.tsx`; `disconnect(clientId)`, then `revalidatePath('/connect')`. The address of the server is worked out from the request headers with `getPublicOrigin` semantics of P4.2; one helper in `resource-metadata.ts`.
  - `components/connect/ConnectPage.tsx`, `CommandBox.tsx` (text and *Copy*, "Copied" for 2 seconds, announced to screen readers), `ConnectedApps.tsx` (create).
  - `components/site-areas.ts` (change): `{ href: '/connect', label: 'Connect' }` in *Make*, after the studio. `components/panel-profile.ts` (change): its icon, `Plug` of `lucide-react`.
- After *Disconnect* the row goes away and the text says "<name> is disconnected.". When it fails: "<name> could not be disconnected. Try again.", and the row stays. No question before it: connecting again takes a minute.
- Tests:
  - `lib/__tests__/connect-commands.test.ts`: the exact texts with and without a client; the address stands in quotes in the TOML.
  - `lib/server/__tests__/connected-apps.test.ts`: order, a fault, no answer in time, a client id that is no uuid.
  - `app/connect/__tests__/page.test.ts`: signed out goes to the log-in page; without a lock no section with apps; a missing client id.
  - `components/connect/__tests__/`: copy, the message after *Disconnect* and when it fails, a second click while it runs does nothing.
  - `components/__tests__/site-areas.test.ts`, `panel-profile.test.ts` (extend): the new page, also on a hosted site.
- Docs: none here (P4.6a).
- Acceptance: `pnpm check`. By hand on the trial instance: connect with the script, see it in the list, *Disconnect*, and the next call of the script gives 401 and the renewal fails. At 375 px the commands scroll inside their box and the page does not. Preview for the user, light and dark if the app has both.
- Parallel: no

### [x] P4.6a The whole way, the docs, the steps for the hosted site
- Implementer: opus
- Files:
  - `apps/story/scripts/mcp-oauth/trial.ts` (change): option `--way`: the whole way against an app: Ann and Ben log in by code, allow, both clients in turn; Ann makes a storyboard with three scenes, writes a note, reads a request, sends a stored answer; Ben reads none of it by id, neither with `get_storyboard` nor `get_generation`; a renewal in between; revoke; refused. It says per line what it saw.
  - `apps/story/.env.example` (change): `MCP_CLAUDE_CODE_CLIENT_ID=`, `MCP_CODEX_CLIENT_ID=` with two lines of comment: public, printed by `mcp-clients`, needed only where the log-in is required.
  - `docs/product-modules/story/mcp-server.md`: *Signing in* as built: who may connect, the 401 and the metadata, what a token reaches, the 360 seconds, *Disconnect* counts at once for our server; US-MCP-006 `InProgress` (done after P5); runs and rounds on the hosted site.
  - `docs/technical-architecture/adr-027-mcp-server.md`: the consequence about revoked tokens corrected; new points: restrictive policies, an app reads the four account tables as the person does and why (*Design 6*), no passwords by trigger, a token in a cookie is no session, what stays open (*Design 7*).
  - `docs/technical-architecture/adr-019-shared-sign-in.md`: one line: the database refuses a password.
  - `docs/product-modules/auth/authentication.md`: the row `/oauth/consent`, `/connect`, `/api/mcp` in *What needs an account*; a new section *Connect Claude Code and Codex: hosted settings* with the steps of P4.6b, word for word; *Code* and *Tests*.
  - `docs/product-modules/story/storyboard-studio.md`: a link to `/connect`. `AGENTS.md`: the row of the MCP server in the Feature map, and *Auth*.
- Tests: none new; the full run.
- Acceptance: `pnpm check` and `pnpm test:db` on the final commit. `mcp-oauth-trial --way` passes on the trial instance with an app that was built (`next build`, `next start -p 3101`), because `loginRequired()` is always on there and `after()` and the headers behave as on the host. Then the trial instance is stopped with its own id, and the user's two instances still run with an unchanged start time.
- Parallel: no

### [ ] P4.6b Hosted settings, by the user
- **Checkpoint.** After the merge into `dev` and after the user asked for the release. The lead gives the steps one by one; the user types them in their own terminal. No secret is pasted into the chat.
- The steps stand word for word in [authentication.md](../../../auth/authentication.md#connect-claude-code-and-codex-hosted-settings), with what each one changes and its way back. In this order: signing keys, migrations, settings of the log-in, the two clients, their ids in Vercel, the release, checks. The release comes after the ids, so that one deployment is enough. Until then nobody can connect, because the released app has no page for the consent.
- What to look at: the dry run lists only the new files (with the one against passwords, if it is not there yet); the difference of `config push` is only what step 3 there lists; the callback of Codex ends in `7y9S-hOFD4bU`.
- Check by hand, by the lead without an account: `POST /api/mcp` gives 401 with the header; the metadata names the project; registering a client is refused; `/connect` leads to the log-in page.
- With the user's account, in P5: verification 4 of the master plan.
- Way back: at each step in authentication.md. The fastest one is the rollback of the deployment in Vercel. Deleting the two clients stops new log-ins and renewals; a token that is out works for up to an hour (tried).
- Parallel: no

## What later phases take from here

- **P5:** the real Claude Code and Codex with client id and port, their renewal after an hour, whether an older Claude Code loses the fixed client id at the renewal, whether Codex builds the callback address as in *Design 2*. If Codex does not, only its address in `mcp-clients.ts` changes, and `mcp-clients` is run again.
- **P5:** a run of our server's model on the hosted site has never been seen: `after()`, the cut at 300 seconds and the last write. It needs a model key, which the hosted site does not have on purpose. A free run with a local Ollama against `next start` is enough for the first two.
- **P5:** the guide of the skill takes the commands from `lib/connect-commands.ts`, or copies them word for word.
- **Any new table in `public`** must be sorted in `app-access.test.ts`. `feat/variant-types` and `feat/freestyle` add none as far as known.

## Risks and edge cases

- **The OAuth server is in beta.** A change on the hosted side can break the log-in of the apps. The site itself does not depend on it. P4.1 runs on version 2.197.0 of the auth server; the hosted version can be newer.
- **A program that got the token** (malware on the person's computer) can do what the token can: read and change the stories, not delete them, for as long as the grant lasts. See also the end of *Design 7*.
- **The client ids are public.** Any program on the person's computer can use the id of Claude Code and its port. That is so for every public client; the text of the consent page says when to press *Allow*. The code only ever goes to the person's own computer.
- **After *Disconnect*** the data API of Supabase takes an old token until it ends, at most one hour. Our server refuses it at once. Closing this needs a query to the sessions on each row check; not done.
- **The log-in takes longer than 10 minutes** (a slow email): the request has run out, and the page says so.
- **The port is in use** on the person's computer: the harness says so. The ports are fixed, because the whole address is compared. `/connect` cannot offer another one.
- **Two answers at the same moment on two servers** can keep two versions. The rounds are guarded after the check, not before it. It needs a harness that sends the same answer twice at once; the person sees both versions.
- **The trigger on `auth.users`** is on a table that Supabase owns. An update of the auth server could write that column in a new way, and a log-in would then fail with a 500. The trial covers log-in by code. Google and GitHub are off; try them again before they are switched on. An invitation by email from the dashboard would also set a password and be refused; we do not use it.
- **`supabase config push`** pushes everything in the file, so each difference is read before the *yes*.
- **More requests to the auth server:** each request of a harness asks `getUser()` once. That is as much as a page of the studio does today.

## Deviations from the master plan

1. **The account is not protected by row rules.** The master plan expects the restrictive policies to be enough. A token of an app can also set a password through the auth server, which outlives *Disconnect*. New: a trigger that refuses passwords (*Design 7*). Needs the user's yes, see below.
2. **A token in the session cookie.** New rule: a cookie with a token of an app counts as signed out (*Design 3*). Without it "only at `/api/mcp`" would not hold.
3. **Codex has another callback address** than assumed: `127.0.0.1`, and a part that depends on the address of the server. So its client is entered per site, by a script that works it out.
4. **A revoked token** is refused by our server at once, not after up to an hour. The hour is true only for direct calls of the data API.
5. **6 minutes:** the master plan refuses "before a run". Here every request to `/api/mcp` is refused, because only the endpoint can answer 401.
6. **P4.4 is split** in P4.4a (migration and its tests), P4.4b (stores and `after()`) and P4.4c (the look every 15 seconds reads only the time; left over from P3, not in the master plan). **P4.6** is split in P4.6a (the whole way and the docs, by us) and P4.6b (by the user).
7. **The metadata route** moves from P4.3 to P4.2, because the 401 names it.
8. **`withMcpAuth`** of the package is not used, see *Design 4*.
9. **Apps cannot delete** stories or versions, although the person can. No tool does it.
10. **Apps can read the four account tables**, as the person does. The first plan closed them. The README of `@emk/accounts` allows no other policy on these tables, and its check would report one. They hold no email address and no name of a person.
11. **The claim `client_id` alone is not enough** (P4.fix-a, found in the review). The session of the token counts too, a token with a second factor is no browser session, and the other ways to log in are declared off.

Open question, before the commit of P4.4a:

- **May the database refuse every password?** (a) Yes, by the trigger of *Design 7*. Recommended: the product has no passwords, and the rule is tested in `pnpm test:db`. (b) The setting "require the current password" in the dashboard: no code, but it is not in this repository, the pinned CLI cannot push it, and it protects only accounts that have a password. (c) Accept it and write it into ADR-027: a stolen token can then become a lasting log-in.

## Review

**Round 1** (whole phase, with the uncommitted page `/connect`):

- Blocking: with a second factor an app's token could lose its mark, and with it all limits. The trial server had the factor off, hosted projects have it on by default. Fixed in three places: settings, session in the database, cookie. Tried on the trial instance with the factor on and off (row m).
- Nits, all fixed: parts of a request read at once, a hanging write of a run, a made-up `X-Forwarded-Proto`, links behind a proxy, a run under way after *Disconnect* (docs), three hosted steps. The deck app keeps its rule (ADR-027): parked and not hosted.
- The full check found one outdated test (`request-meter.test.ts`).

**Round 2** (only the fixes): nothing blocking. Four nits, all fixed: a voice run ends when the person logs out, a state of a run that was overtaken is left out, two sentences in the hosted steps.
