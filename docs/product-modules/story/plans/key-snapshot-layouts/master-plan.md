# Key-snapshot layouts (KL): master plan

Plan folder: `docs/product-modules/story/plans/key-snapshot-layouts/` (this file is `master-plan.md`)
Status: done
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
| 1 | Patterns are too custom; make them atomic | **True.** `rail-detail` = icon to a rail + list on the right + reveal. `regroup-circle` = look change + ring + new hub. `text-to-containers` = look change + columns. `zoom-into` = camera + one arrangement. None can be combined. | A key snapshot describes **the picture**: regions, each with a layout and items. Code works out the motion by comparing it with the previous picture: listed elements already on screen **move** (and change look), new ones **enter**, unlisted ones **leave** (or `others: keep / dim`). Camera moves are a separate `via:` atom. Sequence = successive key snapshots; in parallel = several regions in one picture. Old pattern names are dropped; the atoms replace them. |
| 2 | Title row as a configurable layout parameter | **True.** Today a title exists only in title-and-columns (main moves up) and box patterns (hidden `header`). | Regions `title` and `body` (`footer` later, same mechanism). `title:` is `none`, new text, an element on screen (kept, keeps its size), or several items with `title-layout: row/columns/grid`. The body layout is the same with or without a title. |
| 3 | zoom-into has fixed after-zoom behaviour | **True** | `via: zoom into X` only moves the camera. What follows is the snapshot's normal layout in the zoomed view: details inside, X as the title of a new layout, X alone (emphasis), X moves to a sidebar (today's rail-detail), or `via: back` to the overview (engine `zoom.return`). |
| 4 | Names should be clearer for a model | **Partly true.** intro, hub-and-spoke and title-and-columns read well; rail-detail, grid-catalogue and text-to-containers don't. | Layout names describe geometry in plain words (`center`, `row`, `columns`, `grid`, `sidebar`, `ring`, `sequence`, `timeline`, `tree`, `compare`). Each catalogue entry adds **"brief words that map here"** ("side by side", "list", "steps", "org chart"…), which matter more to the model than the name. Old names are dropped. |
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

`pattern:` is dropped: the checker names the layout that replaces it.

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

- In scope: spec v2 (regions, atomic layouts, `via`, `others`, widths, cells), the engine `place` verb, removal of the old patterns and rewriting the committed specs, tier 1 and tier 2 capabilities, guide and catalogue, revision-loop support, test briefs and reports on OpenAI.
- Out of scope: free placement, footer region, bars, funnel, pacing, other providers' comparison runs (roadmap, KL7); the deck (parked); the player UI.

## Execution

- Base: `dev`
- Branch: `feat/story-ks-layouts` (KL0); each later phase gets `feat/story-ks-layouts-p<n>`, cut from the updated `dev` in the same worktree
- Worktree: yes, `C:\EMK-Dev\VisualStory-ks-layouts` (`git worktree add -b feat/story-ks-layouts ../VisualStory-ks-layouts origin/dev`). Copy `apps/story/.env.local` (gitignored, holds `OPENAI_API_KEY`) into it, run `pnpm install`, and run the story app from the worktree for brief runs.
- Check: `pnpm check` (story-core alone: `pnpm --filter @visual-flow/story-core test`)
- Commits: Conventional Commits, `feat(story): <what> (KL<n>.<m>)`, `docs(story): …`, `test(story): …`; the body says why, then the session's attribution lines
- Pull requests: title `feat(story): <phase name> (KL<n>)`, body: summary, changes, test plan (incl. brief run results), attribution. Procedure as in `.claude/skills/ship-to-dev/SKILL.md` steps 3–6 (`gh pr create --base dev`, `gh pr checks --watch`, `gh pr merge --squash --delete-branch`, remote branch check, sync `dev`)
- Merge: squash into `dev` as the auto-merge answer says; never into `main`
- Checkpoints: none for questions and plan deviations: the lead takes its own recommendation and logs it here (user, 2026-12-11: "continue with auto-accepted mode of your recommendations. I will fine-tune later during manual tests if needed"). No trial pauses after KL2 and KL4; the user tests by hand later. Still stop for red CI, or for blocking review findings left after two fix rounds
- Blocking findings (user, 2026-12-12, KL2 and later): a wrong key picture, a crash, a correct request refused, or an approved picture that changes unnoticed. A fault that shows only while things move doesn't block a merge; it goes on the list of the phase that handles motion (KL3.6)
- Release: `dev` → `main` is a separate request
- Docs per phase: the `feature-docs` skill rules (status in `docs/product-modules/story/`, roll-up to `roadmap.md`, Feature map in `AGENTS.md`)

### Agents and models

| Work | Agent | Model |
|------|-------|-------|
| Orchestration, plan status | lead (this session) | Opus, low effort |
| Phase files (Detail: needed) | `phase-planner` | Opus |
| Design-heavy steps (place verb, spec v2 grammar and compiler) | `phase-implementer` | Opus |
| Well-specified steps (a look, a layout, guide sections, docs) | `phase-implementer` | Sonnet |
| Writing plain-language briefs from the lead's item list; judging runs against the checklist | general-purpose | Sonnet |
| Running `run-briefs`, collecting result tables, status and progress-log lines, mechanical renames in fixtures and docs | general-purpose | Haiku |
| Phase review | `phase-reviewer` | Opus |
| Push, PR, CI, merge | `pr-runner` | Haiku |

### Satellite files

```
docs/product-modules/story/plans/key-snapshot-layouts/
  master-plan.md            overview, status, progress log (stays short)
  P0-vocabulary.md … P7-roadmap.md   one per phase (design, steps, review rounds)
  vocabulary.md             spec v2 reference: regions, layouts, via, others, old patterns, brief words
  tests/
    kl<n>-briefs.md         per phase: items, briefs, expected checks
    kl<n>-report.md         per phase: baseline vs after, failure types, fixes
apps/story/scripts/briefs/kl<n>.json   brief texts (runner input)
apps/story/test-runs/kl<n>-*/           run files (lab Test runs panel)
```

## Phases

### KL0: Vocabulary decision and baseline

- Status: done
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

- Status: done
- Phase file: `P1-place-verb.md`
- Delivery: branch `feat/story-ks-layouts-p1`, PR "feat(story): place verb, regions and derived motion (KL1)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions:
  1. Default for on-screen elements the next picture doesn't list. Options: A leave, B stay. Recommended: A, because a key snapshot is the whole picture, and it fixes the c02 overlap; `others: keep` covers B. **Answer (user, 2026-12-11): A, they leave.**
  2. Depth of the title region now. Options: A one level (title items in a row, columns or grid), B nested regions inside the title. Recommended: A; the engine's nested `FrameLayout` keeps B open. **Answer (user, 2026-12-11): A, one level.**

Steps:
- KL1.1 `PlaceStep` types and region geometry (one `FrameLayout` per region, `fr` tracks from percentages; `ring` from the regroup code)
- KL1.2 `verbs/place.ts` and its schema: kept elements move, new ones enter, the rest leave, stay or dim; sidebar and ring lines; a story may open with any layout
- KL1.3 Reveal one by one or together with interim snapshots; typing; the title keeps its size
- KL1.4 Look change of kept elements, within what the engine allows (a card to its icon or title; text to a box; box to container)
- KL1.5 Titled boxes as body items, filled one by one
- KL1.6 Overlap and cut-off lint (`lint.ts`): an error for `place` pictures, a warning for other scripts
- KL1.7 Lab demo script and docs

### KL2: Spec v2: title region and universal layouts

- Status: done
- Phase file: `P2-spec-v2.md`
- Delivery: branch `feat/story-ks-layouts-p2`, PR "feat(story): spec v2 with title region and atomic layouts (KL2)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions:
  1. Old specs (test runs, fixtures). Options: A parse `pattern:` as a preset alias, B drop it. Recommended: A, cheap and keeps KS6 runs replayable. **Answer (user, 2026-12-11): B, drop it.**

Steps (the phase file has the detail; KL1's demo notes and baseline findings 1–10 and 12 are covered there):
- KL2.1 Engine: default size grows with the free room, a single item really sits in its corner, cards as wide as their label needs
- KL2.2 Spec text: v2 types, item syntax, parser, formatter, round trip
- KL2.3 Layout registry with brief words, catalogue text, JSON draft schema
- KL2.4 Cast: which label is which element, looking ahead over the whole spec
- KL2.5 Compiler to `place`, and the checker with plain messages
- KL2.6 The switch: old patterns removed (except `zoom-into` and `rail-detail`, until KL3), committed specs and tests rewritten
- KL2.7 Revision rules; the issues of each attempt are stored
- KL2.8 Lab: a contact sheet of every key snapshot in a test set; `measure` command in the runner
- KL2.9 Guide rewrite
- KL2.10 Docs
- KL2.11 Test round on OpenAI with a visual check of every picture; `tests/kl2-report.md`; at most two fix rounds

### KL3: Transitions as atoms (`via`)

- Status: done (PR #29)
- Phase file: `P3-via.md`
- Delivery: branch `feat/story-ks-layouts-p3`, PR "feat(story): via zoom, move on and back to overview (KL3)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps (detail in the phase file):
- KL3.1 Engine: zoom that brings X to half the view, `carry`, `back`, elements that stay put
- KL3.2 `via` in the spec text and the registry
- KL3.3 Cast, checker and compiler for `via`
- KL3.4 The switch: `zoom-into` and `rail-detail` deleted, specs migrated, revision rules, guide
- KL3.5 Cards get a shape per picture, as boxes do (an approved row keeps its type size when a later picture adds cards); open points of [kl2-report.md](./tests/kl2-report.md) marked KL3 (sizes of text and icons, draft clean-up)
- KL3.6 Motion check between stills (also: boxes that swap sides pass through each other), `measure --recompile`, steps on the contact sheet
- KL3.7 Test round, docs, `tests/kl3-report.md`

### KL4: Tier 1 capabilities in the spec

- Status: done
- Phase file: `P4-tier1.md`
- Delivery: branch `feat/story-ks-layouts-p4`, PR "feat(story): numbers, captions, steps with arrows, highlight (KL4)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps (each with its briefs run and judged before the next):
- KL4.1 `look: stat` (value + caption, count-up via `count`); KPI row = `layout: row` + stat
- KL4.2 Item caption (second line: `Anna (user) — CEO`) and status (`done`, `in progress`, `warning`) → card body, `status`, `flag`
- KL4.3 `layout: sequence` (row or column with arrows, optional numbers) via connector `arrow` / `flow`
- KL4.4 Highlight one: `others: dim` + `focus` on an element on screen; "one takeaway" as text in `layout: center`
- KL4.4b `headers` for columns and rows, moved up from KL5 (lead): a heading per column is a typical request, and KL2 can only do it with boxes
- KL4.5 Report `tests/kl4-report.md`; user trial

### KL5: Tier 2 capabilities

- Status: done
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

- Status: done
- Phase file: `P6-test-round.md`
- Delivery: branch `feat/story-ks-layouts-p6`, PR "docs(story): KL test round and guide tuning (KL6)"
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions: none

Steps:
- KL6.1 Run all `kl*` brief sets + KS6 set with revisions on OpenAI (Haiku)
- KL6.2 Judge (Sonnet, checklist) and summarise (Opus); `tests/kl6-report.md` with first-try validity, notes applied, cost and seconds
- KL6.3 Guide and catalogue tuning; commit a replay set (brief + expected checks)

### KL7: Roadmap entries (no code)

- Status: done
- Phase file: none, step KL7.1 in `P6-test-round.md`
- Delivery: same PR as KL6 (small, docs only)
- Detail: ready · Review: verify-only · Implementer: haiku
- Blocking questions: none

Steps:
- KL7.1 `roadmap.md`: footer region, free placement (anchors and coordinates), nested title regions, enter/exit styles and pacing in the spec, bars, funnel, cross-provider comparison

## Open questions

None that block the whole plan. OpenAI runs cost money; each report records the actual cost.

## Verification

- `pnpm check` green on every step; story-core tests for `place`, the parser round trip, each layout, and the `via` variants.
- Each layout and `via` variant has a lab script, checked in the browser pane (`/lab`, story app on :3001) with a screenshot.
- Brief runs: baseline vs after per phase in `tests/kl<n>-report.md`; the KS6 regression set doesn't get worse.

## Progress log

<!-- date, phase, status, commits, PR, review result -->
- 2026-12-11 · plan approved, auto-merge: all automatically · worktree `../VisualStory-ks-layouts`, branch `feat/story-ks-layouts`
- 2026-12-11 · KL0 in progress (phase-planner)
- 2026-12-11 · KL0 phase file written; blocked on 5 deviations (user approval)
- 2026-12-11 · KL0 deviations 1–5 approved by the user (sides and cycle layouts, 4 zoom briefs, KS6 baseline, fuller v2 grammar, KS6 report line); KL0 in progress
- 2026-12-11 · KL0.1–KL0.5 done (98c9580, a6c420b, 6068618, e508a6e, baseline commit); baseline: 67 of 70 drafts valid, 9 with overlapping or cut-off elements; in review (verify-only)
- 2026-12-11 · KL0 done: PR #26 merged (abab23e)
- 2026-12-11 · KL1 in progress (phase-planner); answers: unlisted elements leave, title region one level, old `pattern:` names dropped (KL2, the two zoom patterns in KL3)
- 2026-12-11 · KL1 phase file written; deviations 1–7 accepted (user: auto-accept recommendations); KL1.1 started
- 2026-12-11 · KL1.1–KL1.7 committed (994e4c4 … 2e6d5ae); review round 1: 2 blocking, 6 nits, 2 plan questions (decided by the lead); fixing
- 2026-12-11 · KL1 review findings fixed (4ec9f09); KL2 phase file written, deviations 1–11 accepted (auto-accept); `headers` moved from KL5 to KL4
- 2026-12-12 · KL1 review round 2: 1 blocking finding from a fix, fixed by the lead with the reviewer's tested change; all 20 committed scripts and specs compile as on `dev`
- 2026-12-12 · KL1 done: PR #27 merged (9a0b8d7); KL2 in progress on `feat/story-ks-layouts-p2`
- 2026-12-12 · KL2.1–KL2.11 done (fbfbe2f … 596e0a8), two fix rounds; final run: 30 of 30 valid, 27 first try (baseline 26), placement 16 of 18 (4) and 7 of 12 (5), 0 overlaps; report `tests/kl2-report.md`; last code re-review running
- 2026-12-12 · KL2 last re-review: R1–R6 fixed; 1 blocking (K1, boxes keep room for later items) and 4 nits open; waiting for the user
- 2026-12-12 · User: fix K1, then merge (third fix round approved); KL3 planning started
- 2026-12-12 · K1 fixed (986f1f9), re-review running; KL3 phase file written, deviations 1–10 accepted (auto-accept), plus a limit on silence after a zoom
- 2026-12-12 · KL2 round 4: one regression of the K1 fix, corrected by the lead (KL2.fix7); re-check before the merge
- 2026-12-12 · KL2 round 5: KL2.fix7 clean; same fault in other layouts fixed (KL2.fix8); the user decides about the merge
- 2026-12-12 · User: faults that show only during movement don't block merges
- 2026-12-12 · KL2 done: PR #28 merged (e70ef3b), last re-check clean; KL3 in progress on `feat/story-ks-layouts-p3`. For KL3.6: small overlaps (under 40 px) while box items move
- 2026-12-12 · KL3.1–KL3.6 committed (3b37aca … e5babc0), plus KL3.5b for what the motion check found (3cde9d1: empty screen between pictures 16 → 0, silences over 2.5 s 3 → 0 in the KL2 sets); test round and code review running
- 2026-12-12 · KL3 fix rounds 1 and 2 committed (22f8273, fa326f8, 465921f, a6e6aff, c870260), final re-review running
- 2026-12-12 · Lead decision after the user's question about speed: KL4 and KL5 are planned together now; a short foundation step first, then 2 to 3 implementers at once, each in its own worktree with its own files; one owner for guide, catalogue and vocabulary; branches join one at a time with `pnpm check`. KL3 took about 80 min to build and more than 100 min to test, review and fix, so only the first part gets faster
- 2026-12-12 · KL3 final re-review: 5 blocking cases left after two fix rounds (H1 to H5). User decision: one short third round (KL3.fix6), then a check of only those cases and the automated tests, then merge; newly found rare cases go on a list for KL6
- 2026-12-12 · KL4 and KL5 planned with parallel tracks ([P4-tier1.md](./P4-tier1.md), [P5-tier2.md](./P5-tier2.md)); the planner's deviations accepted by the lead (auto-accept). Estimate about 435 min one after another, 345 min with tracks
- 2026-12-12 · KL3 fix round 3 (3df05c6), limited check of H1 to H5 clean; pull request next. Rare open cases are listed in P3-via.md for KL6; a status that changes during a story goes to the roadmap (KL7)
- 2026-12-12 · KL3 done: [PR 29](https://github.com/EMK-solutions/visual-story/pull/29) squash-merged into `dev` (b9ecc58), CI green. KL4 started on `feat/story-ks-layouts-p4`
- 2026-12-12 · KL4 in review: steps KL4.1 to KL4.14 and four fix steps committed, [report](./tests/kl4-report.md), all 33 planned OpenAI calls used. Two fix rounds left one blocking case (steps shown again as a list); user decision: fix, then merge. Its check found one more of the same change (a new item in `columns`), fixed with a test. "Highlight each in turn" (kl4-10) is not reliable with the model: KL5 guide, KL6
- 2026-12-12 · KL4 done: [PR 31](https://github.com/EMK-solutions/visual-story/pull/31) squash-merged into `dev` (c513760), CI green; the user approved the merge after the fourth review round. KL5 in progress on `feat/story-ks-layouts-p5`: track D (tree, cycle, sides) joined; tracks E (timeline, compare) and F (sub-bullets) start at the same time
- 2026-12-12 · KL5 in review: all steps and three fix rounds committed, [report](./tests/kl5-report.md). 18 of 18 KL5 briefs and 12 of 12 KS6 briefs valid with the current code; a first round of 33 calls ran on a server with old code and doesn't count, `run-briefs` now checks that. Two Opus reviews: four blocking findings, all fixed; the last small fix (7ae6272) was read by the lead, not reviewed again. The user approved 30 extra OpenAI calls, 27 used
- 2026-12-12 · KL5 done: [PR 32](https://github.com/EMK-solutions/visual-story/pull/32) squash-merged into `dev` (88e48fd), CI green. KL6 started on `feat/story-ks-layouts-p6`
- 2026-12-12 · KL6 and KL7 done, merged with one pull request: [report](./tests/kl6-report.md), [Layouts, later](../../roadmap.md#layouts-later). 70 of 70 briefs valid. Three Opus reviews and four fix rounds (user decision for the last one: fix, then merge); the last fix (e8ebd35) was checked by the lead with the tests and three live notes, not reviewed again. 69 of 70 planned OpenAI calls used
