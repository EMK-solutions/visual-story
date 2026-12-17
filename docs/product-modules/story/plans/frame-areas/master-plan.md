# Frame areas (spec v3): master plan

Plan folder: `docs/product-modules/story/plans/frame-areas/` (this file is `master-plan.md`)
Status: in progress
Auto-merge: yes from P3 on (product owner, 2026-12-17): merge after green CI on a branch synced with `dev`. P0 to P2 were confirmed one by one

## Goal

Build [frame areas](../../frame-areas/README.md) ([ADR-008](../../../../technical-architecture/adr-008-frame-areas.md)). A picture splits its view into named areas, nested up to 3 levels. Each area has a role (`header`, `main`, `aside`, `nav`, `footer`, `section`) that the engine acts on. A leaf area holds an arrangement, a diagram or free boxes. Pictures without areas stay free. One authoring format, spec v3, takes over from spec v2 and the separate free answer. Every compiled project keeps playing.

## Scope

- **In scope:**
  - the concept, terms and names;
  - the rename of the map element kind `region` to `map-region`;
  - the free helpers moved into story-core, with their v3 names (`reveal`, `slots`);
  - the areas engine: types, parser, resolver, roles, contents, derived moves per area, view anchor;
  - a reference set of stories written by hand;
  - diagrams and move presets;
  - the spec v3 guide, route, runner and model drafts.
- **Out of scope:**
  - retiring the stories and gallery versions marked in [migration.md](../../frame-areas/migration.md): this waits for the product owner's marks (P7);
  - areas in the slide editor (M5);
  - playback modes (roadmap PB).

## Execution

- Base: `dev`
- Branch: `feat/frame-areas` (P0), then `feat/frame-areas-p<n>` per phase from the updated `dev`. P1 and P2 are independent of P0 and of each other, so each has its own branch and worktree and runs in parallel.
- Worktree: yes. `../VisualStory-frame-areas` (plan), `../VisualStory-map-region` (P1), `../VisualStory-free-core` (P2)
- Check: `pnpm check` (lint, typecheck, test across the workspace)
- Commits: Conventional Commits, `type(story): <what> (FA P<n>.<step>)`, body says why. Attribution lines as the session requires
- Pull requests: title from the phase name; body: summary, changes, test plan; `gh pr create --base dev`
- Merge: squash, after green CI on a branch synced with the latest `origin/dev` and (from P3 on) no confirmation; stop only for blocking questions. Delete the branch, sync `dev`
- Checkpoints: blocking findings, and every merge
- Release: `dev` to `main` is a separate request

## Phases

### P0 — Concept, terms and names

- Status: done (#56)
- Phase file: none (docs only)
- Delivery: branch `feat/frame-areas`, plan worktree, PR "docs(story): frame areas concept (FA P0)"
- Detail: ready · Review: verify-only · Implementer: lead
- Blocking questions: none

Steps:
- P0.1 Concept, terms with the names reviewed, migration marks, six diagrams, ADR-008 (Proposed), roadmap FA, PS and PB, this plan

### P1 — Map region rename

- Status: done (#57)
- Phase file: `P1-map-region.md`
- Delivery: branch `feat/map-region-kind`, worktree `../VisualStory-map-region`, PR "refactor(story): map region kind is map-region (FA P1)"; parallel to P0 and P2
- Detail: needed · Review: verify-only · Implementer: sonnet
- Blocking questions: none

Steps:
- P1.1 Element kind `region` → `map-region` in types, kinds, schema and validation; `region` still read and turned into `map-region` on load
- P1.2 Code names: `RegionFace` → `MapRegionFace` and the like in story-core and `apps/story`; map verbs and tests
- P1.3 Fixtures, scripts and docs that write the kind

### P2 — Free helpers into story-core, with v3 names

- Status: done (#58)
- Phase file: `P2-free-core.md`
- Delivery: branch `feat/frame-areas-p2`, worktree `../VisualStory-free-core`, PR "refactor(story): free-scene helpers in story-core (FA P2)"; parallel to P0 and P1
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P2.1 Move `arrange`, `build`, `fill`, `stagger`, templates and the panel helpers from `apps/story/src/lib/server/free-*.ts` to `packages/story-core/src/free/`, with their tests; the app imports them
- P2.2 v3 names `reveal` and `slots`, the old names `build` and `fill` accepted
- P2.3 Guides and docs name the new names

### P3 — Areas engine

- Status: done
- Phase file: `P3-areas.md`
- Delivery: branch `feat/frame-areas-p3` from `dev` after P2, plan worktree
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

Steps (refined by the planner):
- P3.1 `packages/story-core/src/areas/`: types and Zod schema (template, columns, rows, gap, split, roles, contents, show)
- P3.2 Template parser (names to rectangles, checks) and resolver to `FrameLayout`, measured with `measureLayout`; `auto` tracks; area templates by name
- P3.3 Role registry; contents per leaf (arrangements from P2, free boxes as shares); explicit boxes win
- P3.4 Keep-or-replace by role between pictures, derived moves per area; `Snapshot.areas`
- P3.5 Free assembly accepts pictures with areas; checks per area

### P4 — Reference set, part 1

- Status: done
- Phase file: `P4-reference-set.md`
- Delivery: branch `feat/frame-areas-p4`
- Detail: needed · Review: opus · Implementer: sonnet (authoring), opus review
- Blocking questions: none

Steps:
- P4.1 `assembleFreeStory`: a free answer with several scenes as one project
- P4.1b Engine gaps G1, G4, G8 of the reference set (`reveal` only in `main` and section leaves, a text alone fills its leaf, `align` for `row` and `column`)
- P4.2 The reference set in the app (story files, script, player section *Frame areas*, gallery versions, test harness); Agenda and Quarterly results
- P4.3 `inset` for `row` and `column` (gap G3); Now, next, later and Four-corner assessment
- P4.4 Old way and new way
- P4.5 Monthly planning board
- P4.6 Docs

### P5 — Diagrams, move presets, view anchor; reference set, part 2

- Status: done
- Delivery: branch `feat/frame-areas-p5`
- Phase file: `P5-diagrams-moves.md`
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P5.1 Diagrams `flow`, `timeline`, `tree`, `hub`, `cycle`, `in-out` in a leaf area, lines as options
- P5.2 `Element.anchor: "view"` in the timeline
- P5.3 Move presets `walkthrough`, `pin`, `dim`; the compact look in `aside` and `nav`, the lit `nav` entry
- P5.4 The other six reference stories (rows 5, 6, 8, 9, 10, 12)
- P5.5 Open gaps of P4 ([P4-reference-set.md](./P4-reference-set.md#gaps-for-p5)): G2 a backdrop (`<area>--area`) exempt from the panel shape check, so an area whose shape changes keeps its backdrop; G5 named columns for `columns` and `header-columns` (or the P6 guide says to write the grid); G6 `dim` (with P5.3), then stories 7 and 11 drop their hand-written `opacity`; G7 the title morph in a header (with P5.3), then story 11 drops its two title elements; G9 a test that a figure counts once across `reveal` steps; G10 packed items of one template share one size in a picture (or a list takes `size`); G11 a nested header steps its text height down; G12 stats in one row or slots share one type size (Quarterly results p3: the churn number about 33% larger than its neighbours); afterwards re-run `scripts/frame-areas.ts` and commit the projects

### P6 — Spec v3 guide and model drafts

- Status: done
- Delivery: branch `feat/frame-areas-p6`
- Phase file: `P6-guide-drafts.md`
- Detail: ready, [P6-guide-drafts.md](./P6-guide-drafts.md) · Review: opus · Implementer: opus
- Blocking questions: none. Model and budget answered (product owner, 2026-12-17): ten stories, five per model (GPT-6.2 Sol and Opus 5.5); while there is no Anthropic key, the Opus drafts are written by an agent ([P6-guide-drafts.md](./P6-guide-drafts.md#context), decisions 1, 3 and 5)

Steps (refined by the planner):
- P6.1 The spec v3 guide, from the L0 guide and the concept
- P6.2a Keys from the main checkout (a worktree's server reads the main checkout's `apps/story/.env.local`)
- P6.2b The v3 route (`/api/v3-agent`: model, prompt and answers modes)
- P6.2c The v3 runner (`mixed-run --format v3`, answers from files), v3 gallery versions
- P6.2d The report helper
- P6.3a Drafts by GPT-6.2 Sol (five stories)
- P6.3b Drafts by Opus 5.5 (five stories; by the API with a key, else by an agent)
- P6.3c Judge and report beside the hand-made versions
- P6.4 Docs and status

### P7 — Retire

- Status: blocked: waits for the product owner's marks in [migration.md](../../frame-areas/migration.md)

## Open questions

None.

## Progress log

- 2026-12-17 · P0 · done · concept, terms, names, plan (#56)
- 2026-12-17 · P1 · done · map kind `map-region`, old `region` still loads (#57)
- 2026-12-17 · P2 · done · free helpers in `story-core/src/free/`, `reveal` and `slots` with old names read (#58)
- 2026-12-17 · P3 · done · areas engine in `story-core/src/areas/`, two review rounds
- 2026-12-17 · P3 · in review · areas engine in `story-core/src/areas/` (grid, roles, tracks with `auto`, contents, keep or replace, backdrops, dividers, `Snapshot.areas`, checks); free scenes take pictures with areas; box demos unchanged
- 2026-12-17 · P4 · done · six reference stories in spec v3, player section *Frame areas*; review round 1 fixed
- 2026-12-17 · P5 · in review · diagrams with their lines, the view anchor in the timeline, `dim` and `lit`, the compact look, `walkthrough`, `pin`, the title morph, gaps G2, G6, G7, G9 to G12 (G5 left to the guide), the title card, role tracks that ignore spanning cells, content under an anchored header in the motion check; the other six reference stories (rows 5, 6, 8, 9, 10, 12)
- 2026-12-17 · P5 · done · diagrams, view anchor, move presets, gaps, six more reference stories; review round 1 fixed
- 2026-12-17 · P6 · done · spec v3 guide, v3 route and runner, ten drafts (five by GPT-6.2 Sol, five by Opus 5.5 as an agent), judged against the hand versions; report in test-plans/frame-areas-v3-drafts.md
