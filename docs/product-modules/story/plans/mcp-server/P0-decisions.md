# P0 — Decisions and docs

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

Docs only. The later phases build from the decision record and the spec, so tool names, fields and limits are settled here. The master plan holds the decisions, the tool table and the answers of the user. No code changes.

## Design

- Writing: plain English in short sentences, like ADR-023 and `storyboard-studio.md`. Names of the UI in *italics*. The public name is Animastory.
- Limits and enumerations come from the code, never from memory: `apps/story/src/lib/storyboard-doc.ts`, `lib/version-record.ts` (`SCENE_LIMITS`), `lib/guide-presets.ts`, `lib/story-format.ts`, `lib/server/storyboard-run.ts` (`RUN_LIMITS`), `lib/server/agent-rounds.ts` (`MAX_ROUNDS`), and in `packages/story-core/src`: `theme-presets.ts`, `fonts.ts`.
- Tools that are not built yet are marked with their phase.

## Steps

### [x] P0.1 Plan folder and decision record
- Files: `docs/product-modules/story/plans/mcp-server/` (exists, commit it); `docs/technical-architecture/adr-027-mcp-server.md` (create): Status Accepted, date 2026-12-28, Context, Decision (the five main decisions of the master plan, and the three answers of the user: own model is the default, clients entered by hand, credits only through our server's model), Alternatives (npm package over stdio; own access tokens; long tool calls instead of start and ask; tools that write to the tables directly; dynamic client registration), Consequences (from the master plan's Risks); `docs/technical-architecture/architecture-decisions.md` (change): a line for 027 in the form of the others.
- Tests: none
- Acceptance: links resolve; the ADR agrees with the master plan; numbers 025 and 026 are named as taken by the open branch `feat/freestyle`.
- Parallel: no

### [x] P0.2 Feature spec
- Files: `docs/product-modules/story/mcp-server.md` (create): from the template in `docs/product-modules/_templates/`, status `ToDo`; the way of a storyboard through the tools; for each tool of the master plan its fields with type and limit, what it answers, and its errors in words; how generation by the harness's own model goes (request in parts, answer, faults, at most three rounds); user stories `US-MCP-001` onwards with status in the heading, one per phase result at least; out of scope. `docs/product-modules/story/README.md` and `storyboard-studio.md` (change): a link and a row with status. `AGENTS.md` (change): a row in the Feature map with docs only, saying that code follows in P1.
- Tests: none
- Acceptance: every limit and enumeration matches the code; every tool of the master plan's table is there once.
- Parallel: no

## Risks and edge cases

- `feat/freestyle` adds a fifth style. The spec points at the list in the code for styles and does not promise a number.

## Deviations from the master plan

None.

## Review

Verify-only, by the lead: links resolve, limits match the code, each of the 18 tools is there once.

Found while writing, for later phases:
- P2: a run `prompt` does not return the base answer of an update or of chosen scenes. P2 decides how the own-model request gets it.
- P2: the estimate is in US dollars, and there is none for an update.
- P3: the studio writes notes on building blocks (`block`) and no longer on key visuals. P3 settles the scopes of `add_notes`.
- P4: `currentPerson()` must give the token to `getUser()`, and the client must send it too.
