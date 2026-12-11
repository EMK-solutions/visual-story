# Key-snapshot layouts (KL): master plan

Plan folder: `docs/product-modules/story/plans/key-snapshot-layouts/` (this file is `master-plan.md`)
Status: in progress
Auto-merge: all automatically (each PR squash-merged into `dev` when CI is green; user answer 2026-12-11)

## Context

The storyboard spec (KS3–KS6) lets a model pick one of 10 **patterns** per key snapshot. KS6 round 1 ([report](../../test-plans/ks6-openai-round1.md)) showed that most failures are not about the model: the spec can't express what people ask for. Examples: no title on/off, no 3+ columns, no column widths, no arrows, no big numbers, elements from earlier pictures overlapping the new one. On top of that, each pattern bundles three separate decisions into one name:

1. **where** things go (the layout),
2. **how we get there** from the previous picture (camera, what stays and what leaves),
3. **how it builds** (reveal, lines).

The goal: a model can turn a user's plain-language description (or a note on a frame) into a key snapshot by combining a few **atomic choices**. Code still computes all geometry and motion (KS Direction 1). The engine already has most of the pieces (`layout.ts` grid/flex with `fr` tracks, `explain` layouts, camera verbs, stat/list/chip/card kinds, arrows, elbow lines). The spec just doesn't expose them.

## Assessment of the questions

| # | Statement | Verdict | Proposal |
|---|-----------|---------|----------|
| 1 | Patterns are too custom; make them atomic | **True.** `rail-detail` = icon to a rail + list on the right + reveal. `regroup-circle` = look change + ring + new hub. `text-to-containers` = look change + columns. `zoom-into` = camera + one arrangement. None can be combined. | A key snapshot describes **the picture**: regions, each with a layout and items. Code works out the motion by comparing it with the previous picture: listed elements already on screen **move** (and change look), new ones **enter**, unlisted ones **leave** (or `others: keep / dim`). Camera moves are a separate `via:` atom. Sequence = successive key snapshots; in parallel = several regions in one picture. Old pattern names stay as **presets** that expand into atoms. |
| 2 | Title row as a configurable layout parameter | **True.** Today a title exists only in title-and-columns (main moves up) and box patterns (hidden `header`). | Regions `title` and `body` (`footer` later, same mechanism). `title:` is `none`, new text, an element on screen (kept, keeps its size), or several items with `title-layout: row/columns/grid`. The body layout is the same with or without a title. |
| 3 | zoom-into has fixed after-zoom behaviour | **True** | `via: zoom into X` only moves the camera. What follows is the snapshot's normal layout in the zoomed view: details inside, X as the title of a new layout, X alone (emphasis), X moves to a sidebar (today's rail-detail), or `via: back` to the overview (engine `zoom.return`). |
| 4 | Names should be clearer for a model | **Partly true.** intro, hub-and-spoke and title-and-columns read well; rail-detail, grid-catalogue and text-to-containers don't. | Layout names describe geometry in plain words (`center`, `row`, `columns`, `grid`, `sidebar`, `ring`, `sequence`, `timeline`, `tree`, `compare`). Each catalogue entry adds **"brief words that map here"** ("side by side", "list", "steps", "org chart"…), which matter more to the model than the name. Old names are parsed as aliases. |
| 5 | Column, row and grid sizes (20% / 80%) | **Engine yes, spec no.** `LayoutTrack = number \| { fr }` in `types.ts`, measured by `measureLayout` (`layout.ts`). | `widths: 20%, 80%` (and `heights:` for rows), mapped to `fr` tracks; `grid: 3 columns`; `at: top-left` (named cells) for "put X top-left" requests (c02). The checker clamps tiny tracks. |
| 6 | The model picks layouts from the description and from notes | Goal | Every field is a plain word a note can target ("drop the title", "make the left column narrower", "three columns"). The revision loop edits fields, and `notApplied` keeps reporting the rest. Measured with plain-language briefs per item (below). |
| 7 | A custom free-placement layout | **None in the spec.** The model-written script (`story-agent`) is the escape hatch. Rare in business briefs; "positions" requests are almost always grid cells. | Cover positions with `at:` cells (KL2). Free coordinates go on the **roadmap** (KL7). |
| 8 | Keep / adjust / add | — | **Keep:** reveal model (one say line per item, interim snapshots derived), looks, size tokens, intro, hub-and-spoke (as `ring`), boxes, the checker, the revision loop with `notApplied`. **Adjust:** title becomes a region; columns become N with widths; grid-catalogue becomes `grid`/`row`; zoom-into and rail-detail split into `via` + layout; leftovers leave by default. **Add (by frequency):** stat/KPI, caption (second line), sequence with arrows, highlight one, back to overview, status bullets; then timeline, tree, compare, inputs→system→outputs, cycle. |

### Spec v2 key snapshot (target shape, refined in KL0)

```
### Key snapshot: capabilities
- title: AI Media Library                       # none | text | element on screen | items + title-layout
- layout: columns                               # center row column columns grid sidebar ring sequence timeline tree compare sides cycle
- columns: Face detection (scan-face), Search | Analysis (chart-bar), Data extraction (database)
- widths: 50%, 50%
- via: in place                                 # in place | zoom into X | move on | back
- others: leave                                 # leave | keep | dim
- look: icon-top · reveal: one by one · lines: no
- say:
  - …one line per item
```

`pattern: <old name>` still parses and expands into these fields.

## Part 2: what the engine has that the spec doesn't expose, by frequency

Frequency comes from the use-case catalogue (`docs/product-modules/story/use-cases/`, `Frequency: High`) and the KS6 failures.

| Tier | Item | Use cases | Engine pieces | Phase |
|------|------|-----------|---------------|-------|
| 1 | Title on/off, N columns, widths, rows, grid cells, leftovers leave | COMP-001, LIST-001/002, NAV-002, c01, c02 | `layout.ts`, `travel.drop`, `grow.clear` | KL1–KL2 |
| 1 | Zoom in / move on / back to overview | DRILL-001/002/004, NAV-003/004 | `zoom` (+`return`), `travel`, `focus` | KL3 |
| 1 | Big number and KPI row (count-up) | DATA-001/002, c05, c09 | `stat` kind, `count` verb | KL4 |
| 1 | Caption (second line) and status bullets | LIST-003, c10, c08, c06 | card `title`/`body`, `status`, `flag`, `chip` | KL4 |
| 1 | Steps with arrows / numbered steps | FLOW-001, LIST-006, c03 | connector `arrow`, `flow`, `connect` | KL4 |
| 1 | Highlight one, dim others; one takeaway | EMPH-001/003 | `focus`, opacity (planner checks the dim support) | KL4 |
| 2 | Timeline / now-next-later | TIME-001/003/004, c08 | connector line + captions | KL5 |
| 2 | Tree / org chart | STRUCT-001, c02 | `explain below` + `route: elbow` | KL5 |
| 2 | Compare / before–after | COMP-002, c04 | columns + headers + divider | KL5 |
| 2 | Inputs → system → outputs | REL-005 | `explain sides` | KL5 |
| 2 | Sub-bullets, cycle | LIST-004 | `list` kind, `reshape cycle` | KL5 |
| 3 | Enter/exit styles, pacing (`seconds`, `ease`), footer, free placement, bars, funnel | DATA-003 | partly | KL7 roadmap |

### Test cases per item (plain language, OpenAI)

- Every item gets **3 briefs** written the way a user talks (no spec words), plus **1 revision note** on a frame. They go in `apps/story/scripts/briefs/kl<n>.json`, with expected checks in the phase's test file.
- Each phase runs its briefs **before** implementing (baseline: expected `vocabulary` failures) and **after** (acceptance). It also reruns the 12 KS6 briefs as a regression set, with `run-briefs.ts --cases … --set kl<n>-…` on `openai` / `gpt-6-luna`.
- Judged with the KS6 checklist (scenes, key snapshots, pattern/layout, content, say lines, look/size/reveal, placement; for revisions: applied, contained, approvals, no-op), plus a failure type (model / guide / vocabulary / engine). Findings feed the guide or a fix step in the same phase.
- Cost and seconds per draft come from the run files (`costUsd`). Each report records them.

## Scope

- In scope: spec v2 (regions, atomic layouts, `via`, `others`, widths, cells), the engine `place` verb, presets/aliases for old patterns, tier 1 and tier 2 capabilities, guide and catalogue, revision-loop support, test briefs and reports on OpenAI.
- Out of scope: free placement, footer region, bars, funnel, pacing, other providers' comparison runs (roadmap, KL7); the deck (parked); the player UI.

## Execution

- Base: `dev`
- Branch: `feat/story-ks-layouts` (KL0); each later phase gets `feat/story-ks-layouts-p<n>`, cut from the updated `dev` in the same worktree
- Worktree: yes, `C:\EMK-Dev\VisualStory-ks-layouts` (`git worktree add -b feat/story-ks-layouts ../VisualStory-ks-layouts origin/dev`). Copy `apps/story/.env.local` (gitignored, holds `OPENAI_API_KEY`) into it, run `pnpm install`, and run the story app from the worktree for brief runs.
- Check: `pnpm check` (story-core alone: `pnpm --filter @visual-flow/story-core test`)
- Commits: Conventional Commits, `feat(story): <what> (KL<n>.<m>)`, `docs(story): …`, `test(story): …`; the body says why, then the session's attribution lines
- Pull requests: title `feat(story): <phase name> (KL<n>)`, body: summary, changes, test plan (incl. brief run results), attribution. Procedure as in `.claude/skills/ship-to-dev/SKILL.md` steps 3–6 (`gh pr create --base dev`, `gh pr checks --watch`, `gh pr merge --squash --delete-branch`, remote branch check, sync `dev`)
- Merge: squash into `dev` as the auto-merge answer says; never into `main`
- Checkpoints: blocking findings only; plus a short user trial of the storyboard after KL2 and KL4 (as in KS)
- Release: `dev` → `main` is a separate request
- Docs per phase: the `feature-docs` skill rules (status in `docs/product-modules/story/`, roll-up to `roadmap.md`, Feature map in `AGENTS.md`)

### Agents and models

| Work | Agent | Model |
|------|-------|-------|
| Orchestration, plan status | lead (this session) | Opus, low effort |
| Phase files (Detail: needed) | `phase-planner` | Opus |
| Design-heavy steps (place verb, spec v2 grammar and compiler) | `phase-implementer` | Opus |
| Well-specified steps (a look, a layout preset, guide sections, docs) | `phase-implementer` | Sonnet |
| Writing plain-language briefs from the lead's item list; judging runs against the checklist | general-purpose | Sonnet |
| Running `run-briefs`, collecting result tables, status and progress-log lines, mechanical alias renames in fixtures and docs | general-purpose | Haiku |
| Phase review | `phase-reviewer` | Opus |
| Push, PR, CI, merge | `pr-runner` | Haiku |

### Satellite files

```
docs/product-modules/story/plans/key-snapshot-layouts/
  master-plan.md            overview, status, progress log (stays short)
  P0-vocabulary.md … P7-roadmap.md   one per phase (design, steps, review rounds)
  vocabulary.md             spec v2 reference: regions, layouts, via, others, presets, brief words
  tests/
    kl<n>-briefs.md         per phase: items, briefs, expected checks
    kl<n>-report.md         per phase: baseline vs after, failure types, fixes
apps/story/scripts/briefs/kl<n>.json   brief texts (runner input)
apps/story/test-runs/kl<n>-*/           run files (lab Test runs panel)
```

## Phases

### KL0: Vocabulary decision and baseline

- Status: in review
- Phase file: `P0-vocabulary.md` (written when the phase starts)
- Delivery: branch `feat/story-ks-layouts`, plan worktree, PR "docs(story): key-snapshot layout vocabulary and baseline (KL0)" into `dev`, one commit per step
- Detail: needed · Review: verify-only · Implementer: opus (KL0.1–0.2), sonnet/haiku (KL0.3–0.5)
- Blocking questions: none

Steps:
- KL0.1 ADR-003 "Key snapshot as a picture: regions, layouts, derived motion" in `docs/technical-architecture/` (+ index in `architecture-decisions.md`)
- KL0.2 `vocabulary.md`: spec v2 grammar, layout list with brief words, `via` / `others` / `widths` / `at`, preset table old → new, what stays roadmap
- KL0.3 Plain-language briefs for every tier 1 and tier 2 item (3 briefs + 1 note each) in `briefs/kl2…kl5.json` and `tests/kl<n>-briefs.md` (Sonnet, from the lead's item list)
- KL0.4 Baseline run of all new briefs and the 12 KS6 briefs (drafts) on today's spec (OpenAI); `tests/baseline-report.md` (Haiku runs, Sonnet judges, lead summarises)
- KL0.5 Link the plan from `roadmap.md`, the KS plan (KS6 items 6–10, KS7) and the Feature map

### KL1: Engine: `place` verb (picture → motion)

- Status: todo
- Phase file: `P1-place-verb.md`
- Delivery: branch `feat/story-ks-layouts-p1`, PR "feat(story): place verb, regions and derived motion (KL1)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions:
  1. Default for on-screen elements the next picture doesn't list. Options: A leave, B stay. Recommended: A, because a key snapshot is the whole picture, and it fixes the c02 overlap; `others: keep` covers B.
  2. Depth of the title region now. Options: A one level (title items in a row, columns or grid), B nested regions inside the title. Recommended: A; the engine's nested `FrameLayout` keeps B open.

Steps:
- KL1.1 `PlaceStep` type + zod schema in `verbs/script.ts`; regions title/body → one `FrameLayout` (`fr` tracks from percentages), measured with `measureLayout` (`layout.ts`)
- KL1.2 `verbs/place.ts`: kept elements move, new ones enter, the rest leave/keep/dim; reuses `commitStill`, `stageIn`, enter/exit fields (`verbs/common.ts`), `withTyping`
- KL1.3 Reveal one by one / together as beats with interim snapshots; the title keeps its size
- KL1.4 Look change on kept elements (icon-label → icon, text → box container) via the composite and decompose machinery (`cards.ts`, `decompose.ts`)
- KL1.5 Overlap lint (`lint.ts`) in the compile loop; tests in `__tests__/place.test.ts`; lab demo script

### KL2: Spec v2: title region and universal layouts

- Status: todo
- Phase file: `P2-spec-v2.md`
- Delivery: branch `feat/story-ks-layouts-p2`, PR "feat(story): spec v2 with title region and atomic layouts (KL2)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions:
  1. Old specs (test runs, fixtures). Options: A parse `pattern:` as a preset alias, B drop it. Recommended: A, cheap and keeps KS6 runs replayable.

Steps:
- KL2.1 Parser, formatter (round trip) and draft JSON schema: `title`, `title-layout`, `layout`, `columns` (N), `widths`, `rows`, `heights`, `grid`, `at`, `others` (`storyboard-spec.ts`, `generate-spec.ts`)
- KL2.2 Layout registry replacing the pattern registry (`patterns/` → layouts + presets): center, row, column, columns, grid, sidebar, ring; old names as presets
- KL2.3 Compiler (`verbs/from-spec.ts`) emits `place` steps; the checker gets plain messages per field
- KL2.4 Catalogue text with brief words; guide rewrite (`storyboard-spec-guide.md`: layouts, title, widths, "cannot express")
- KL2.5 Revision loop: notes on title, columns, widths and cells (`revise-spec.ts`, guide section)
- Baseline findings to fix on the way ([report](./tests/baseline-report.md#findings-that-new-layouts-alone-dont-fix)): the opening rule, repeated labels, commas in labels, checker messages, revision rules, stored attempt issues
- KL2.6 Run `kl2` briefs + KS6 regression on OpenAI; `tests/kl2-report.md`; fix step if needed; user trial in `/lab`

### KL3: Transitions as atoms (`via`)

- Status: todo
- Phase file: `P3-via.md`
- Delivery: branch `feat/story-ks-layouts-p3`, PR "feat(story): via zoom, move on and back to overview (KL3)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- KL3.1 `via: zoom into X` → camera step (`zoom`), then the snapshot's layout placed in the zoomed view; after-zoom variants tested (details inside, X as the title, X alone, X to the sidebar)
- KL3.2 `via: move on` (`travel`) and `via: back` (overview recall, `zoom.return`)
- KL3.3 Presets `zoom-into` and `rail-detail` re-expressed as `via` + layout; guide and catalogue
- KL3.4 Run `kl3` briefs + regression; report

### KL4: Tier 1 capabilities in the spec

- Status: todo
- Phase file: `P4-tier1.md`
- Delivery: branch `feat/story-ks-layouts-p4`, PR "feat(story): numbers, captions, steps with arrows, highlight (KL4)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps (each with its briefs run and judged before the next):
- KL4.1 `look: stat` (value + caption, count-up via `count`); KPI row = `layout: row` + stat
- KL4.2 Item caption (second line: `Anna (user) — CEO`) and status (`done`, `in progress`, `warning`) → card body, `status`, `flag`
- KL4.3 `layout: sequence` (row or column with arrows, optional numbers) via connector `arrow` / `flow`
- KL4.4 Highlight one: `others: dim` + `focus` on an element on screen; "one takeaway" as a center text preset
- KL4.5 Report `tests/kl4-report.md`; user trial

### KL5: Tier 2 capabilities

- Status: todo
- Phase file: `P5-tier2.md`
- Delivery: branch `feat/story-ks-layouts-p5`, PR "feat(story): timeline, tree, compare, inputs-outputs (KL5)"
- Detail: needed · Review: opus · Implementer: sonnet (opus for timeline if it needs new geometry)
- Blocking questions: none

Steps:
- KL5.1 `layout: timeline` (line with captions above/below, now/next/later)
- KL5.2 `layout: tree` (`explain below`, `route: elbow`)
- KL5.3 `layout: compare` (two headed columns, divider; before/after)
- KL5.4 `layout: sides` (inputs → system → outputs, `explain sides`) and `layout: cycle` (`reshape cycle`)
- KL5.5 Sub-bullets (`list` kind); report `tests/kl5-report.md`

### KL6: Full test round and tuning

- Status: todo
- Phase file: `P6-test-round.md`
- Delivery: branch `feat/story-ks-layouts-p6`, PR "docs(story): KL test round and guide tuning (KL6)"
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions: none

Steps:
- KL6.1 Run all `kl*` brief sets + KS6 set with revisions on OpenAI (Haiku)
- KL6.2 Judge (Sonnet, checklist) and summarise (Opus); `tests/kl6-report.md` with first-try validity, notes applied, cost and seconds
- KL6.3 Guide and catalogue tuning; commit a replay set (brief + expected checks)

### KL7: Roadmap entries (no code)

- Status: todo
- Phase file: `P7-roadmap.md`
- Delivery: same PR as KL6 (small, docs only)
- Detail: ready · Review: verify-only · Implementer: haiku
- Blocking questions: none

Steps:
- KL7.1 `roadmap.md`: footer region, free placement (anchors and coordinates), nested title regions, enter/exit styles and pacing in the spec, bars, funnel, cross-provider comparison

## Open questions

None that block the whole plan. OpenAI runs cost money; each report records the actual cost.

## Verification

- `pnpm check` green on every step; story-core tests for `place`, the parser round trip, each layout and preset, and the `via` variants.
- Each layout and `via` variant has a lab script, checked in the browser pane (`/lab`, story app on :3001) with a screenshot.
- Brief runs: baseline vs after per phase in `tests/kl<n>-report.md`; the KS6 regression set doesn't get worse.

## Progress log

<!-- date, phase, status, commits, PR, review result -->
- 2026-12-11 · plan approved, auto-merge: all automatically · worktree `../VisualStory-ks-layouts`, branch `feat/story-ks-layouts`
- 2026-12-11 · KL0 in progress (phase-planner)
- 2026-12-11 · KL0 phase file written; blocked on 5 deviations (user approval)
- 2026-12-11 · KL0 deviations 1–5 approved by the user (sides and cycle layouts, 4 zoom briefs, KS6 baseline, fuller v2 grammar, KS6 report line); KL0 in progress
- 2026-12-11 · KL0.1–KL0.5 done (98c9580, a6c420b, 6068618, e508a6e, baseline commit); baseline: 67 of 70 drafts valid, 9 with overlapping or cut-off elements; in review (verify-only)
