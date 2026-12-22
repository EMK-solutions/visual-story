# P0 — Decisions

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

Records the decisions of the plan before any code: a new ADR, the criteria the later phases are tested against, and the roadmap. Docs only. The facts and numbers are in the master plan (*Context*, *Assessment of the ideas*, *Design*); take them from there, invent none.

## Design

No code. Criteria keep the style of the tables they join (id, criterion, check, tested by). New criteria start as **Open**, with the phase that brings them.

## Steps

### [x] P0.1 ADR-013 and the plan

- Files:
  - `docs/product-modules/story/plans/storyboard-updates/master-plan.md`, `P0-decisions.md` (exist, commit them)
  - `docs/technical-architecture/adr-013-updates-answer-with-changes.md` (create): status Accepted (product owner, 2026-12-22), same form as ADR-012. Context with the measured numbers; options A to D; decision = design 1 to 7 of the master plan, plus: the whole storyboard is still sent as input, and why; consequences
  - `docs/technical-architecture/architecture-decisions.md` (change): the line of ADR-013; ADR-012 becomes *Accepted*
  - `docs/technical-architecture/adr-012-notes-on-parts-of-a-frame.md` (change): *Status* becomes *Accepted*
  - `docs/technical-architecture/adr-010-key-frames-first.md` (change): in Decision 4, one sentence that ADR-013 changes what an update answers with; the checks stay
- Tests: none
- Acceptance: links resolve; ADR numbers in the index are right
- Parallel: no

### [ ] P0.2 Criteria and roadmap

- Files:
  - `docs/product-modules/story/storyboard-studio.md` (change), US-SB-005, new criteria after AC-SB-005-4: an update answers with the changed entries only and the kept version is the whole storyboard (P1); earlier notes that were applied go along with a new update, those of an abandoned branch do not (P2). US-SB-003 and US-SB-005: while the model works, the page shows each finished answer, the correction under way and the time (P3). US-SB-005 becomes `InProgress`; correct prose that says an update returns the whole storyboard
  - `docs/product-modules/story/storyboard-review.md` (change), section *6. Update and check*: the summary names the earlier notes that go along; the progress shows the steps in the top bar. AC-SR-003-4 points to this plan's trial (P4)
  - `docs/product-modules/story/roadmap.md` (change): the row *Updates that send only what changed* is in progress and links the plan; two new rows in *Storyboard studio, later*: long storyboards do not fit one answer (16,000 tokens; 13 segments took 9,759, so creating one should stop fitting somewhere above 20 segments); copy notes that were not applied to the new version
- Tests: none
- Acceptance: `pnpm --filter @visual-flow/story-core lint` passes; statuses roll up to the parent README when it lists them
- Parallel: no

## Risks and edge cases

The main checkout has the two ADR-012 edits uncommitted. They are the user's: leave that checkout alone.

## Deviations from the master plan

None.

## Review
