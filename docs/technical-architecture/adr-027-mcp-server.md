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

## Alternatives

- **An npm package over stdio.** It would have to be installed, released and updated, and would need its own way to the data.
- **Own access tokens.** A second sign-in to build and keep safe. The row rules work with the session of a person.
- **One long tool call for a run.** Harnesses stop a tool that takes too long.
- **Tools that write to the tables directly.** The checks, the credits and the saving would exist twice.
- **Dynamic client registration.** Then any client could register itself on the hosted site.
- **Refuse every save that is out of date** (by `updatedAt` or a revision). A person who types in one scene while the harness changes another would be refused, two open tabs would refuse each other, and a save when the page is closed cannot be tried again, so its words would be lost. The page would need the same merge anyway to keep the typed words.
- **One stamp over all fields that a save replaces.** It says rightly whether something changed, but refuses in the same cases.

## Consequences

- The OAuth server of Supabase is in beta. A trial comes before the sign-in is built. The tools on the dev server are useful without it.
- A token that was revoked works until it runs out, at most one hour.
- How good the pictures of the harness's own model are is not known. The same checks as in the studio apply, and a trial measures it.
- A run of more than 300 seconds is cut off on the hosted site, as in the studio today.
- The branches `feat/freestyle` and `feat/variant-types` are not in `dev`. They hold ADR-025 and ADR-026, so this decision is 027. They change the route of the agent, the styles and the retry notes. When they come in, the rounds with the harness's own model need a second look, because corrections then send changes only.
