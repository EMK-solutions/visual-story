# P5 — Trial and guide

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

P1 to P4 were tried with scripts and with agents that knew only the tools. Here the real programs do the work: Claude Code and Codex. What they get wrong is corrected in the tool texts, and people get a guide.

Decided: up to USD 3 for runs of our server's model. The two programs use the accounts of the user.

## Design

- **Where:** the dev server of the worktree (`http://localhost:3001/api/mcp`, no log-in). The log-in is tried on the local trial instance of P4.1 (port 3101), which stays on until this phase is done. The hosted site is not used.
- **Codex** gets the server through `-c` options for one run, so `~/.codex/config.toml` stays as it is. Claude Code gets it through `--mcp-config` in the same way.
- **Both start in an empty folder**, without this repository, so they know only what the tools tell them.
- **The task**, the same words for both: an idea in two sentences, four scenes, key frames; then one note and an update; then an animated draft.
- **Who writes:** the own model of the program. Paid: one storyboard, one update, one animated draft by the server's model.

## Steps

### [x] P5.1 The same task in Claude Code and in Codex
- Done with Codex. Claude Code and the paid runs were not tried: decided by the user on 2026-12-30.
- Files: `docs/product-modules/story/test-plans/mcp-server-trial.md` (create): per program and step the time, calls, rounds, cost, and where a tool was used wrongly.
- Also: the log-in of both with a client id and a port, the callback address of Codex, the renewal, *Disconnect*.
- Acceptance: the studio shows each result; the sum of the paid runs is under USD 3.

### [x] P5.2 Better texts of the tools

From the trial with the real Codex (2026-12-29), `A`, and from P2 and P3, `B`. All of it is in `apps/story/src/lib/server/mcp/` unless a file is named.

1. `A` **Two ids for a scene.** `add_notes` with the id of the script scene is refused, though `get_storyboard` gives only that one. A target of scope `scene` takes the id of the script scene too and is kept as the id of the version. The same in `delete_notes` and `approve_frames` where they take a scene.
2. `A` **`mode` in `estimate_generation`** is refused. Take it, optional: only that estimate comes back.
3. `A` **`versionId` where `baseVersionId` is meant** (`submit_own_model_answer`, `start_generation`, `get_own_model_request`): the error names the right field.
4. `A` **An animated draft does not start from the key frames.** It is drawn anew from the script. Codex told the person it was "of the new version". Say it in the texts of `start_generation` and `get_own_model_request`, and in the error `baseVersionId goes with sceneIds.`
5. `A` **The same fault twelve times** (`…opacity: Invalid input`), once per element. Faults that differ only in the id become one line with all ids. Check whether the guide says that each state needs `opacity`; when it does not, say so where states are explained, in one sentence. The checks of the studio stay as they are.
6. `A` **"OpenAI rate limit or quota reached."** does not say which. `lib/server/models/openai.ts`: the code `insufficient_quota` gets a sentence of its own. A failed run of our server's model also says that the own model costs no credits.
7. `B` An update that carried out all notes says so.
8. `B` An update keeps the old words of a scene whose script changed. Its answer and `get_version` name these scenes, and how new words get in (`sceneIds` draws them anew).
9. `B` The guide asks for the whole corrected JSON, the end of an update request for the changes only: one rule per request.
10. `B` Parts of a request break at the end of a line, not inside a word or an object where a line end is near.
11. `B` `approve_frames`: only when the person says that a frame is approved or finished. "Leave it as it is" is no approval.

Not taken: `answer` as an object (Codex wrote the JSON text without an error); a picture of the result for the model; the guide only once per conversation. They go into the roadmap.

- Tests: one per item, in the tests of the tool it belongs to.
- Docs: `docs/product-modules/story/mcp-server.md`, where a field, an answer or an error changes.
- Acceptance: typecheck, lint and the tests of `apps/story/src/lib/server/mcp`, `models` and `app/api/mcp`.

### [x] P5.3 Guide for people
- Files: `docs/product-modules/story/mcp-server.md`: set-up, an example conversation, limits. The commands are those of `lib/connect-commands.ts`, word for word. Status `Done` where the trial has shown it. Roadmap entries for the later items.

## Risks and edge cases

- The program may use other tools that the user has set up. It is told to use only this server.
- A story made in the trial is visible in the studio of this computer.
- `submit_own_model_answer`: when the token ends in the moment between the save of the version and the write of the end, and the reply is lost too, the same answer sent again can be kept twice. Left as it is: the moment is very short.

## Deviations from the master plan

- Claude Code and the runs by our server's model are not tried (the user, 2026-12-30). They are in the roadmap.
- Step P5.4 and a review by Opus were added, because the trial found a fault in the log-in.
- The hosted check (verification 4) waits for the hosted settings, which the user makes for the release. The trial instance stands in for it.

## Review

### [x] P5.4 An app may work until its access runs out (found in the trial)

**Found:** Codex starts without any tool when its token has less than 360 seconds left. It got the 401, read the metadata and gave up. 6 minutes later, with the token run out, it renewed by itself. So it renews by the end time it knows, not after a 401. P4 had assumed the 401 for every client.

**Change:** `/api/mcp` takes a token until it ends. Only what needs the time asks for it: `start_generation` refuses in words when less than `LEAST_TOKEN_SECONDS` are left, before it reserves credits or makes a run, and says in how many minutes to call again (the token has then run out and the app renews it). No 401 there.

**Found while building it:** `get_generation` reads with the token for up to 40 seconds, so a token that ended meanwhile would have made it fail. Its wait now ends 5 seconds before the token does, and it answers `working`.

- Files: `apps/story/src/lib/auth/client-token.ts` (the end of the token stays known to the request; the least time is no longer part of who may enter), `apps/story/src/lib/server/mcp/generation-tools.ts`, and what else reads the rule. The browser session and the dev server without a log-in have no such limit.
- Tests: a token with 5 minutes left opens the tools; one that has ended gets 401; `start_generation` with 5 minutes left is refused in words and calls neither the route nor the meter; with more it starts.
- Docs: `mcp-server.md` (*Signing in*, *Errors*), ADR-027, `authentication.md` where they name the 360 seconds. P4-hosted.md stays as the record, with one line that points here.
- Acceptance: typecheck, the tests of `lib/auth`, `lib/server/mcp`, `app/api/mcp`. The lead tries it with the real Codex.

### Review round (after P5.2)

All fixed in the commit `fix(story): findings of the review of the MCP texts and answers`.

1. Blocking: an update said "All notes were carried out." while notes were to check. The run now carries `toCheck`; the answers name `notesToCheck` and leave `carriedOut` out.
2. Blocking: the instructions of the server still told to approve frames that must stay. Now only what the person says is approved or finished; they also say that a draft is drawn from the script.
3. The guide did not say that the hosted site has no model key now.
4. The table of fields did not say that a note on a scene takes the id of the script scene.
5. `fold-faults.ts` and `script-behind.ts` were missing in the Code table and the Feature map; the guide now says how Codex looks after *Disconnect*.
6. The test of a draft of chosen scenes could pass its 5 seconds on a busy computer: it has 20.

Round 2, only the fix: nothing blocking. One nit, fixed: `notesToCheck` also gives the words of the note.
