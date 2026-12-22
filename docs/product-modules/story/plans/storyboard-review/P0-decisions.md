# P0 — Docs and decisions

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

Puts the spec, the plan and the decisions on the branch before any code. No code changes. Decisions 1 to 5 of the master plan are the source for the ADR.

## Steps

### [x] P0.1 The spec and the plan on the branch
- Files: `docs/product-modules/story/storyboard-review.md`, `storyboard-studio.md`, `README.md` (from the main checkout), `plans/storyboard-review/master-plan.md`, this file
- Acceptance: the four choices in the spec are under *Decisions* with no "to be confirmed" left

### [ ] P0.2 ADR-012 and the lines that point to it
- Files:
  - `docs/technical-architecture/adr-012-notes-on-parts-of-a-frame.md` (create): the shape of ADR-010 and ADR-011 (status, context, decisions, options considered, consequences). Decisions 1 to 5 of the master plan. Options to weigh: a new note scope `part` (refused: it would mix a note's reach with its example), asking the model for the parts (refused: the stored project has them), a fault instead of *Check* for an ignored note (refused: false faults and paid resends)
  - `docs/technical-architecture/architecture-decisions.md` (change): its index line, as the lines before it
  - `docs/product-modules/story/storyboard-review.md` (change): 6.3 names *Check: this part looks the same* beside the other states and says what it means; the ADR under *Related*
  - `docs/product-modules/story/roadmap.md` (change), in the *Storyboard studio, later* table: *Direct edits* says that the selection of the review page will carry them; a new row *Updates that send only what changed*: the model answers an update with the changed frames and elements instead of the whole storyboard, and code merges them into the base answer; meant to make updates cheaper and quicker (the update of a seven-frame story took 195 s and USD 0.33 on 2026-12-21); a separate plan (product owner, 2026-12-22), which also tests AC-SR-003-4
- Acceptance: links resolve; no code changed
- Parallel: no

### [ ] P0.3 Draft pull request
- By `pr-runner`, as the Execution block says

## Deviations from the master plan

The paid run of P5 is dropped, and *updates that send only what changed* goes to the roadmap (user, 2026-12-22).

## Review
