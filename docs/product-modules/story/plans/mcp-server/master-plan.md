# Animastory MCP server: master plan

Plan folder: `docs/product-modules/story/plans/mcp-server/` (this file is `master-plan.md`)
Status: done
Auto-merge: all automatically (answered 2026-12-28): each pull request is merged when the merge check passes

## Context and goal

Today a storyboard can only be made on the pages of the Storyboard studio (`/create`). The goal is an MCP server, so that a person can do the same steps from Claude Code, Codex or another harness: create a storyboard, set the brief, write the script scene by scene, make key frames or an animated draft, and get a link to look at the result in *Review*.

The studio already has what the server needs: documents, checks, runs, credits, and workspaces with row rules. The server is a thin layer over them. A storyboard made through MCP is the same one the studio shows.

## Scope

- In scope:
  - One MCP endpoint in the story app, `/api/mcp`. It works on the dev server (`localhost:3001`, no log-in) and on `app.animastory.app` (log-in through OAuth).
  - Brief, script, key frames, animated draft, single scenes, notes, updates, approvals, restore.
  - Two ways to generate: **our server asks a model** (costs credits), or **the harness's own model writes the answer** and our server checks and keeps it (no credits). The second one also works on the hosted site today, where no model keys are set.
- Out of scope, for later: voice and recordings, variants (creating them), video export, pictures of key frames inside the chat (the link to *Review* replaces them), an npm package or a stdio server, organization settings and billing, deleting storyboards.

## Main decisions (go into ADR-027)

1. **Remote server over HTTP, inside `apps/story`.** Claude Code and Codex both take a URL. No package to install or release. Built with `mcp-handler` 2 and `@modelcontextprotocol/server` 2 (both need Node 20 or later, zod 4 is already here).
2. **One code path with the studio.** Tools for documents call `lib/server/storyboards.ts`. Tools for runs call the handler of `/api/storyboard-agent` inside the same process, so its checks, credits (ADR-021) and saving stay the only ones. One read-only field is added to that route (approved 2026-12-28): the answer of run `prompt` holds the whole request as our own model gets it, with the pictures an update builds on.
3. **The person comes from the token, not from the tool.** `createServerAuthClient()` and `currentPerson()` get a second source beside the cookie: the bearer token of the request, held in an `AsyncLocalStorage`. All code behind them (`storyOwner`, `refusedStudio`, `usageMeter`) stays as it is, and the row rules hold.
4. **A run is started, then asked about.** A run takes about 3 minutes and Codex stops a tool after 60 seconds by default. `start_generation` answers at once with a run id, `get_generation` waits at most 40 seconds and says how far it is. The hosted voice runs already work this way (`voice-run-hosted.ts`).
5. **Sign-in: the OAuth 2.1 server of Supabase Auth.** The harness opens the browser, the person logs in as usual and allows access. The token is a normal token of that person. This server is in beta, so P4 starts with a trial.

## Tools

| Tool | Does | Phase |
|---|---|---|
| `list_options` | Styles, paces, colours, fonts, formats and layouts, with titles and descriptions | P1 |
| `list_storyboards`, `get_storyboard` | Names and dates; one storyboard with brief, scenes, state per scene, versions, link | P1 |
| `create_storyboard` | Name, and optionally the brief and scenes in the same call | P1 |
| `set_brief` | Changes only the fields it is given: name, goal, style, pace, colours, font, format | P1 |
| `add_scenes`, `update_scene`, `delete_scenes` | Title, what it shows, spoken words, layout, position | P1 |
| `estimate_generation` | Credits and time per action, or why it cannot run | P2 |
| `start_generation`, `get_generation` | `key-frames`, `animated`; all scenes or chosen ones; on a base version | P2 |
| `get_own_model_request`, `submit_own_model_answer` | The guide and request in parts; then the answer, with the faults to correct (3 rounds) | P2 |
| `get_version` | Key frames per scene in words, key visuals, hints, warnings, link to *Review* | P2 |
| `add_notes`, `delete_notes`, `approve_frames`, `restore_version` | The *Review* step; `start_generation` with mode `update` carries the notes out | P3 |

Every tool that changes something answers with the new state in short and the studio link. Read tools carry `readOnlyHint`, `delete_scenes` and `delete_notes` carry `destructiveHint`. The harness's own model writes the pictures unless the person asks for our server's model. The text of `start_generation` says so, and tells the model to show the estimate and ask the person first.

## Execution

- Base: `dev`
- Branch: `feat/mcp-server` (later phases `feat/mcp-server-p<n>`)
- Worktree: yes, `../VisualStory-mcp-server`
- Check: `pnpm check`; `pnpm test:db` after a change in `supabase/migrations/`
- Commits: Conventional Commits, `feat(story): …`, one per step
- Pull requests: as in `.claude/skills/ship-to-dev/SKILL.md`, one per phase into `dev`
- Merge check: bring in the latest `origin/dev`, full test run on this computer on the final commit, then green CI
- Merge: squash
- Checkpoints: blocking findings only, and the two steps that need the user (P3.4 preview, P4.6 hosted settings)
- Release: to `main` and to Vercel is a separate request

## Phases

### P0 — Decisions and docs

- Status: done
- Phase file: `P0-decisions.md`
- Delivery: branch `feat/mcp-server`, plan worktree, PR "docs(story): plan and decisions for the MCP server"
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions: none

Steps:
- P0.1 Plan folder with this file; `adr-027-mcp-server.md` (024 is taken, 025 and 026 are on `feat/freestyle`); line in `architecture-decisions.md`.
- P0.2 Spec `docs/product-modules/story/mcp-server.md`: tools with fields, limits and errors, user stories, status `ToDo`; links from the story `README.md` and `storyboard-studio.md`; row in the Feature map of `AGENTS.md`.

### P1 — Server on the dev machine: brief and script

- Status: done
- Phase file: `P1-brief-and-script.md`
- Delivery: branch `feat/mcp-server-p1`, plan worktree, PR "feat(story): MCP server with brief and script tools"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P1.1 Packages, endpoint `app/api/mcp/route.ts` with the guard against foreign `Origin` and `Host` and the 401 while a log-in is required, the common form of a tool, `instructions`, `list_options`, test helper with an MCP client.
- P1.2 `list_storyboards` and `get_storyboard`: variants, state per scene, link, long scripts in parts.
- P1.3 `editStoryboard(id, change, now, editionId)` in `storyboards.ts`, so an edit of one field never writes back old values of the others; `createStoryboard` with content.
- P1.4 `add_scenes`, `update_scene`, `delete_scenes`.
- P1.5 `create_storyboard`, `set_brief`.
- P1.6 Test of the whole way through the route, docs and status; by hand with Claude Code: a storyboard with three scenes that the studio shows.

### P2 — Generation

- Status: done
- Phase file: `P2-generation.md`
- Delivery: branch `feat/mcp-server-p2`, plan worktree, PR "feat(story): key frames and animated drafts through MCP"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions:
  1. Who writes the pictures when the person does not say? **Answered 2026-12-28: the harness's own model, always.** Our server's model runs only when the person asks for it. `instructions` and the tool texts say so.

Steps:
- P2.1 The field `messages` in the answer of run `prompt`; `agent-call.ts` calls the handler of `/api/storyboard-agent` and reads its lines; faults in words for a harness.
- P2.2 `generation-runs.ts`: a run per storyboard with state, sign of life and end, behind an interface that P4 fills with the database.
- P2.3 `get_version` in words and in parts.
- P2.4 `estimate_generation`, `start_generation`, `get_generation` (waits up to 40 seconds).
- P2.5 `get_own_model_request`: the request in parts of at most 30,000 characters, because Codex seems to cut a longer answer.
- P2.6 `submit_own_model_answer`: faults to correct or the kept version, at most three rounds; new `instructions`.
- P2.7 Test of the whole way with recorded answers, docs, check by hand. No paid run before P5.

### P3 — Review steps, and the studio beside the harness

- Status: done
- Phase file: `P3-review.md`
- Delivery: branch `feat/mcp-server-p3`, plan worktree, PR "feat(story): notes, updates and approvals through MCP"
- Detail: ready · Review: opus · Implementer: sonnet (P3.3 and P3.4: opus)
- Blocking questions: none
- Decided 2026-12-29: an outdated save is merged part by part, and refused only when both sides changed the same part. Review stays on its version when a new one is made outside, and a bar offers it.

Steps:
- P3.1 `add_notes` and `delete_notes` (story, scene, key frame, building block), `approve_frames`, `restore_version`.
- P3.2 Mode `update` in `start_generation` and in the own-model tools; the answer names the notes that were not carried out.
- P3.3 Two writers: an open studio page saves its whole copy today, so it could write over a change from the harness. The save names, for each part it changed, the value it started from. The server merges it. When both sides changed the same part it is refused, and nothing is lost silently.
- P3.4 The studio page takes over outside changes when it has nothing unsaved (on focus, and every 15 seconds while it is visible). A refused save shows a notice with *Reload*, a new version one with *Show it*. Preview for the user before the commit.
- P3.5 Tests for both orders of writing against the real routes, the instructions, the docs, a check by hand.

### P4 — Hosted, with sign-in

- Status: done
- Phase file: `P4-hosted.md`
- Delivery: branch `feat/mcp-server-p4`, plan worktree, PR "feat(auth): connect Claude Code and Codex to Animastory"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions:
  1. May any MCP client register itself (dynamic client registration)? **Answered 2026-12-28: no, only clients we enter by hand.** So `allow_dynamic_registration` stays off. Claude Code and Codex each get a public client with a fixed callback address, because Supabase compares the whole address with its port. The person gives the client id and the port at the set-up.

Steps:
- P4.1 Trial with local Supabase, before anything is built: a client entered by hand with a fixed callback port, log-in and renewal with Claude Code and Codex (whether each takes a client id and a port); whether RLS holds; what else the token opens (change of the account, account tables); revoking. Stop and ask when it does not hold.
- P4.2 The bearer token as a second source in `lib/auth/server.ts`. Only tokens with a `client_id` are taken at `/api/mcp`, and only there. A token with less than 6 minutes left cannot start a run (first it could enter nothing; changed in P5.4). `proxy.ts` lets `/api/mcp` and `/.well-known/oauth-protected-resource` through, and the route checks the token itself.
- P4.3 Page `/oauth/consent` (log-in first, then who asks, for what, *Allow* and *Deny*) and the metadata route. `config.toml`: `[auth.oauth_server]` without dynamic registration, and a script or written steps that enter the two clients.
- P4.4 Migration: table `story_generation_runs` with the rules of `story_voice_runs`, and a place for the earlier answers of the harness's own model; the work goes on with `after()`, within the 300 seconds of the host. Restrictive policies so that a token of an outside client reaches only stories and what they need. Tests in `packages/db/test-database/`.
- P4.5 Page `/connect` in the left panel: commands for Claude Code and Codex to copy, with client id and port, connected apps with *Disconnect* (`listGrants`, `revokeGrant`). Preview for the user before the commit.
- P4.6 Hosted settings, by the user in their own terminal (`supabase config push` needs their secrets), then the deploy on request.

### P5 — Trial and guide

- Status: done
- Phase file: `P5-trial.md`
- Delivery: branch `feat/mcp-server-p5`, plan worktree, PR "fix(story): MCP server after the trial with Codex, and a guide"
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions:
  1. Budget for the trial with paid model calls? **Answered 2026-12-28: up to USD 3**: one storyboard, one update and one animated draft by the server's model, the rest by the harness's own model.

Steps:
- P5.1 The same task in Claude Code and in Codex: from an idea to key frames, one note, an update, an animated draft. Report in `test-plans/mcp-server-trial.md`: time, cost, rounds, where the model used a tool wrongly.
- P5.2 Better tool texts and `instructions` from what the trial shows.
- P5.3 Guide for users in `mcp-server.md` (set-up, an example conversation, limits), status `Done`, roadmap entries for the later items.

## Verification, end to end

1. `pnpm check` and `pnpm test:db` pass.
2. Dev server: `claude mcp add --transport http animastory http://localhost:3001/api/mcp`, then "make a storyboard about … with four scenes". The studio shows the same brief, scenes and version.
3. The same in Codex with its default timeout of 60 seconds.
4. Hosted: `claude mcp login`, consent page, a storyboard by the harness's own model; a second account cannot read it; after *Disconnect* the next renewal of the token fails.

## Risks

- **Supabase's OAuth server is in beta.** P4.1 tries it first. P1 to P3 are useful without it.
- **A revoked token works until it runs out**, at most one hour.
- **Quality of the harness's own model** is unknown. The same checks as in the studio apply, and P5 measures it.
- **`feat/freestyle` and `feat/variant-types` are not in `dev`.** They change the agent route, the styles and the retry notes. The server reads styles from the shared list and adds one field to that route (a trial merge gave no conflict), so either order of merging works. When they come in, the own-model rounds need a second look, because corrections then send changes only.
- **Runs over 300 seconds** are cut off on the hosted site, as in the studio today.

## Open questions

None that block the whole plan.

## Progress log

<!-- one line per phase event: date, phase, status, commits, PR, review result -->
- 2026-12-28: plan approved; merges automatic; the questions of P2, P4 and P5 answered. P0 in progress.
- 2026-12-28: P0 done, #126 merged. P1 in progress; its steps were cut again with the same scope (six instead of five).
- 2026-12-28: P1 done, #127 merged; review by Opus without blocking findings, 6 nits fixed. The check with the real Claude Code client is open: it has no log-in on this computer outside the desktop app.
- 2026-12-28: P2 in progress. The user approved one read-only field in the agent route.
- 2026-12-29 · P2 · in review · #128 · two Opus rounds: one blocking and twelve nits, all fixed · full run green on 8b6f0b27
- 2026-12-29 · P3 · in progress · detail plan done, the user chose the merge of saves by part and the bar for a new version
- 2026-12-29 · P2 · done · #128 merged (26188d03), CI green on the first run
- 2026-12-29 · P3 · done · #129 merged (7bbe4c33), CI green on the first run; one blocking finding of the review fixed (unsaved words on the way back to the list)
- 2026-12-29 · P4 · in progress · phase file written; the trial P4.1 runs
- 2026-12-29 · P4.1 · done · the sign-in for outside apps holds in all points but the password (row i). The user decided: the database refuses all passwords, as a fix of its own first; the other deviations of the phase file are technical
- 2026-12-29 · P4 · in review · two Opus rounds: one blocking finding (a second factor gave an app a token without its mark) and the nits, all fixed; the user approved the page *Connect*. P4.6b (hosted settings) stays with the user
- 2026-12-29 · P4 · done · #131 merged (dded6812). CI failed once: the Node 20 of CI has no WebSocket, the tests got a stand-in
- 2026-12-29 · P5 · in progress · Claude Code 2.1.358 and Codex 0.167 are on the computer
- 2026-12-29 · P5 · Codex tried in full with its own model and with the log-in. Found: no tools in the last 6 minutes of an hour, fixed (P5.4, a step added by the lead). Because of it the phase got a review by Opus: two blocking findings, fixed. Open: Claude Code (no log-in), the paid run (OpenAI refused it)
- 2026-12-30 · P5 · in review · the user finishes without Claude Code and the paid run; both are in the roadmap
- 2026-12-30 · P5 · done with #132 · the plan is done. Left: the hosted settings and the release (P4.6b), and in the roadmap the trial with Claude Code and a run of our server's model
