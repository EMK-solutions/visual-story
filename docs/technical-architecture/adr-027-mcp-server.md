# ADR-027: An MCP server for the Storyboard studio

**Status:** Accepted
**Date:** 2026-12-28

## Context

A storyboard can only be made on the pages of the Storyboard studio (`/create`). People who work in Claude Code, Codex or another harness should be able to do the same steps from there: create a storyboard, set the brief, write the script scene by scene, make key frames or an animated draft, and get a link to look at the result in *Review*.

The studio already has what this needs: documents, checks, runs, credits ([ADR-021](./adr-021-usage-limits.md)) and workspaces with row rules ([ADR-020](./adr-020-shared-accounts.md), [ADR-023](./adr-023-hosted-stories.md)). The server is a thin layer over them. A storyboard made through MCP is the same one the studio shows.

The tools are in the [spec](../product-modules/story/mcp-server.md). The work is planned in the [master plan](../product-modules/story/plans/mcp-server/master-plan.md).

## Decision

1. **A remote server over HTTP, inside `apps/story`.** One endpoint, `/api/mcp`, on the dev server and on `app.animastory.app`. Claude Code and Codex both take a URL, so there is no package to install or release. It is built with `mcp-handler` 2 and `@modelcontextprotocol/server` 2.
2. **One code path with the studio.** Tools for documents call `lib/server/storyboards.ts`. Tools for runs call the handler of `/api/storyboard-agent` inside the same process, so its checks, credits and saving stay the only ones. That route gets one read-only field: the answer of run `prompt` holds the whole request as our own model gets it, with the pictures that an update builds on.
3. **The person comes from the token, not from a tool.** `createServerAuthClient()` and `currentPerson()` get a second source beside the cookie: the bearer token of the request, held in an `AsyncLocalStorage`. The code behind them stays as it is, and the row rules hold.
4. **A run is started, then asked about.** A run takes about 3 minutes, and Codex stops a tool after 60 seconds by default. `start_generation` answers at once with a run id. `get_generation` waits at most 40 seconds and says how far the run is.
5. **Sign-in is the OAuth 2.1 server of Supabase Auth.** The harness opens the browser, the person logs in as usual and allows access. The token is a normal token of that person.
6. **The studio does not write over the tools.** A save of the studio names, for each part it changed, the value it started from. The server merges parts that only one side changed and refuses the save when both changed the same part. The tools do not compare: a harness that rewrites a scene from an older reading replaces what the person wrote there since. That is accepted; the instructions ask it to read the scene again first.

Three more points were decided by the owner of the product:

- **The model of the harness writes the pictures by default.** It writes the answer, and our server checks and keeps it. Our server's model runs only when the person asks for it.
- **Only clients we enter by hand may connect.** Dynamic client registration stays off. Claude Code and Codex each get a public client with a fixed callback address.
- **Only our server's model costs credits.** Work with the model of the harness costs none. It also works on the hosted site today, where no model keys are set.

### The sign-in as built (2026-12-29)

A [trial](../product-modules/story/plans/mcp-server/P4-hosted.md) with a script in the place of the harness came first. It showed that a token of an app has all rights of the person, in the database and in the account. So these rules came with it:

1. **Restrictive policies take rights away from apps.** The token of an app has the claim `client_id`, a session of the browser does not. The auth server does not repeat the claim in every token it renews, so `is_app_request()` reads both: the claim, and whether the session of the token belongs to an app. A session that has ended counts as one of an app, because nobody can say any more whose it was. So a voice that is being made ends when the person logs out. An app reads, adds and changes stories and deletes none, reads the times and the words of a recorded voice, and keeps its runs and rounds. All other content and the sound files are closed. A database test fails for each new table until somebody decides whether apps may use it.
2. **An app reads the four account tables as the person does.** They hold the names of the organization and the workspace and the ids and roles of the members, no email address and no name of a person. Nobody who is logged in can write there. We add no policy, because `@emk/accounts` allows no other one on its tables, and its own check would report it.
3. **No password can be set, by an app or by anybody else.** With a password the way in would outlive *Disconnect*. The database refuses it for every account: [ADR-019](./adr-019-shared-sign-in.md).
4. **The token opens `/api/mcp` and nothing else of the site.** Other routes read no `Authorization` header. The auth server also takes the token of an app in the place of a browser session, so a session cookie that holds one counts as logged out. So does a cookie whose token says that a second factor was used: this site has none, so no page of it made that token. The deck app (`apps/web`) has no such rule and still takes the token of an app in its cookie as a session. The policies close its tables, and it is parked and not hosted.
5. **Our server asks Supabase about the token at each request.** So *Disconnect* counts at once. Without an answer it says 503 and not 401, because after a 401 the harness would log the person out.
6. **A token works until it ends, and only a run needs 6 more minutes.** A run saves up to 300 seconds after the answer with the same token, so `start_generation` refuses in words when less is left. At first the endpoint refused such a token with 401 for every request. The trial with Codex showed that it renews a token only at its end: after an early 401 it started without any tool.
7. **Runs and the answers of the harness's own model are in the database** on a hosted site, because the next call can reach another server.
8. **The site has one way to log in, a code by email, as long as apps can connect.** A second factor, passkeys, the linking of accounts, and a log-in by phone, wallet, Google or GitHub are off. The auth server does not ask whether such a request comes from an app, and the token or the session that comes out no longer says so. For a second factor rules 1 and 4 hold without the setting too (tried). For a session of its own they cannot, because nothing in it names the app. So whoever wants to switch one of these on must first answer this here. `supabase/config.toml` declares what the CLI can send; passkeys are looked at by hand.

What stays open:

- **A stolen token**, for as long as the app is connected: whoever has it can read and change the stories of the person, change the display name, log the person out everywhere, and let in the other one of our two apps. The person sees both apps on `/connect`. The email address does not change without a yes in the old mailbox. If the person gives that yes, the new address can log in.
- **After *Disconnect*** the data API of Supabase, asked directly, takes the token until it ends, at most one hour, with the rights of an app. Closing this would need a query of the sessions for each statement of an app.
- **A run under way.** A run of our server's model that is under way when the app is disconnected goes on to its end, at most 300 seconds: it uses its credits and saves its version.
- **The client ids are public.** Any program on the person's computer can ask under the name of Claude Code or Codex. The code goes only to the person's own computer, and the consent page says when to press *Allow*.

## Alternatives

- **An npm package over stdio.** It would have to be installed, released and updated, and would need its own way to the data.
- **Own access tokens.** A second sign-in to build and keep safe. The row rules work with the session of a person.
- **One long tool call for a run.** Harnesses stop a tool that takes too long.
- **Tools that write to the tables directly.** The checks, the credits and the saving would exist twice.
- **Dynamic client registration.** Then any client could register itself on the hosted site.
- **Scopes of OAuth for the rights of an app.** Supabase knows only `openid`, `email`, `profile` and `phone`, and they do not limit what a token may do.
- **`withMcpAuth` of `mcp-handler`.** It turns every fault into a 401, so a short outage would log people out.
- **Refuse every save that is out of date** (by `updatedAt` or a revision). A person who types in one scene while the harness changes another would be refused, two open tabs would refuse each other, and a save when the page is closed cannot be tried again, so its words would be lost. The page would need the same merge anyway to keep the typed words.
- **One stamp over all fields that a save replaces.** It says rightly whether something changed, but refuses in the same cases.

## Consequences

- The OAuth server of Supabase is in beta. A change there can break the log-in of the apps. The site itself does not depend on it, and the tools on the dev server work without it.
- *Disconnect* counts at once at our endpoint. Only the data API of Supabase takes the old token until it ends, at most one hour.
- Each request of a harness asks the auth server once, as a page of the studio does.
- The port of each app is fixed. When it is in use on the person's computer, the app cannot log in until it is free.
- How good the pictures of the harness's own model are is not known. The same checks as in the studio apply, and a trial measures it.
- A run of more than 300 seconds is cut off on the hosted site, as in the studio today.
- The branches `feat/freestyle` and `feat/variant-types` are not in `dev`. They hold ADR-025 and ADR-026, so this decision is 027. They change the route of the agent, the styles and the retry notes. When they come in, the rounds with the harness's own model need a second look, because corrections then send changes only.
