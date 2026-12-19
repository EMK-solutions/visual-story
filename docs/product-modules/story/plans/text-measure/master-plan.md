# Text measure and project fonts: master plan

Plan folder: `docs/product-modules/story/plans/text-measure/` (this file is `master-plan.md`)
Status: done (P0 to P8; P9 dropped)
Auto-merge: yes (product owner, 2026-12-18): merge after green CI on a branch synced with `dev`; stop only for blocking questions

## Context

The engine sizes text from an estimate: `textWidth` = characters × a glyph factor (`packages/story-core/src/verbs/children.ts`). It does not use real fonts, and the player draws in `'Segoe UI'`, a system font that Linux and macOS don't have (`apps/story/src/app/globals.css:9`). So `auto` rows, panel sizes and the model's overflow checks rest on guesses. The player can then cut text off or leave gaps.

This plan does three things:
1. It brings in **project fonts**: self-hosted web fonts, chosen per project.
2. It adds a **measurer seam** to story-core.
3. It adds a **browser measurer**: canvas metrics of the real font. With it, a story with areas is laid out in the browser, stays live while text is edited, gets heights from its content, handles overflow and reflows to other aspect ratios.

The engine stays pure and synchronous: the measurer is passed in, so Node and tests keep the estimate. A **server measurer**, on the same font files, goes into the roadmap.

### Notes on the user's assumptions

- **Live editing:** that is the main reason for doing this in the browser. A text edit lays the story out again on the client right away, with no round trip. story-core already runs in the browser (`SpecPanel.tsx` compiles there).
- **Load:** the browser does take load off the server, but less than it seems. A layout takes milliseconds; the expensive server work is model calls, voice and video export, and that stays on the server. The real gain is that the server never needs a headless browser to measure text. The catch: checks fed back to the model run on the server and keep the estimate until the server measurer is built (roadmap).

## Fonts: recommendation

- **Source:** fonts from Google Fonts, under the SIL Open Font License, **self-hosted** through `@fontsource-variable/*` npm packages. They are never loaded from Google's servers: a German court ruled that doing so breaks the GDPR (LG München, 2022). The packages are versioned woff2 files in `node_modules`, so the later server measurer reads the same bytes.
- **Default: Inter** (variable). It was made for screens, has clear digits and tabular figures, covers Latin, Cyrillic and Greek, and stays good at large statement sizes.
- **Catalogue v1** (all variable, all with Cyrillic):

  | Kind | Fonts |
  |---|---|
  | Sans | Inter, Roboto, Open Sans, Source Sans 3, IBM Plex Sans, Manrope, Noto Sans (most scripts) |
  | Display | Montserrat (geometric, for headings), Nunito (rounded, friendly) |
  | Serif | Source Serif 4, Lora |
  | Mono | JetBrains Mono |

- **Per project:** `Theme.font` already exists in `types.ts` and nothing uses it. It becomes a catalogue id, with Inter as the default. An unknown id falls back to Inter with a warning.
- **The user's choice:** a font picker with a preview in the lab now; in the editor with M5. Roadmap: a heading font and a body font as a pair, and custom font uploads (R2, licence check).

## Scope

- **In scope:**
  - the font catalogue and project fonts in the player;
  - the `TextMeasurer` seam in story-core, on the path of stories with areas (v3 and free: `areas/`, `free/`);
  - the browser measurer;
  - layout in the browser, with a check of measured against drawn sizes;
  - heights from content and an overflow policy;
  - live text edits in the lab;
  - reflow to other aspect ratios.
- **Out of scope:**
  - the server measurer (roadmap);
  - the older verbs (`place`, spec v2, mixed mode), which keep the estimate;
  - the editor (M5);
  - uploaded fonts.

## Execution

- Base: `dev`
- Branch: `feat/text-measure` (P0), then `feat/text-measure-p<n>` per phase from the updated `dev`
- Worktree: yes, `../VisualStory-text-measure`
- Check: `pnpm check`
- Commits: Conventional Commits, `type(story): <what> (TM P<n>.<step>)`, body says why, attribution lines as the session requires
- Pull requests: title from the phase name; body: summary, changes, test plan; `gh pr create --base dev`
- Merge: squash after green CI, on a branch synced with the latest `origin/dev`; delete the branch, sync `dev`
- Checkpoints: blocking findings only
- Release: `dev` to `main` is a separate request

## Phases

### P0 — Decisions and docs
- Status: done (#66) · Phase file: none (docs only)
- Delivery: branch `feat/text-measure`, PR "docs(story): text measure and project fonts (TM P0)"
- Detail: ready · Review: verify-only · Implementer: lead
- Blocking questions: none

Steps:
- P0.1 ADR-009 *Text measurement and project fonts* (`docs/technical-architecture/`, in the index): the measurer is passed into the engine; browser first, server in the roadmap; self-hosted catalogue; Inter as the default
- P0.2 Module doc `docs/product-modules/story/text-and-fonts.md` (Status), roadmap rows (TM; *Server measurer*; *Font pairs and uploads*), feature map row in `AGENTS.md`, this plan

### P1 — Project fonts
- Status: done (#67) · Phase file: `P1-fonts.md`
- Delivery: branch `feat/text-measure-p1`, PR "feat(story): project fonts (TM P1)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions:
  1. Default font: **Inter** (answered 2026-12-18)
  2. How to ship the fonts: **`@fontsource-variable/*` packages** (answered 2026-12-18)

Steps:
- P1.1 Font catalogue in story-core (`fonts.ts`: the twelve fonts, `fontOf`, `fontStack`, `drawnWeight`, `fontIssues`); an unknown `Theme.font` is a warning and draws in Inter; tests
- P1.2 The twelve `@fontsource-variable` packages; the app and the stage draw in the project's font (Inter instead of Segoe UI); judge stills wait for fonts; preview
- P1.3 Font picker with a preview in the player's inspector (only for the session, not saved); preview
- P1.4 Check of cut-offs under Inter on the key frames, listed in the phase file (docs only)

### P2 — Measurer seam in story-core
- Status: done (#68) · Phase file: `P2-seam.md`
- Delivery: branch `feat/text-measure-p2`, PR "feat(story): text measurer seam (TM P2)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P2.1 `text-styles.ts`: one table of text styles (statement, title, caption, body, lane) taken from `SlotFace.tsx` and `LabelGhost.tsx`; `textFont` moves there; the renderer reads it
- P2.2 `measure.ts`: `TextMeasurer` (`id`, `lineWidth`, `wrap`), `estimateMeasurer` giving today's numbers exactly, checked against the old functions
- P2.3 The measurer through the layout of pictures with areas (needs, leaf fit, compact panels, arrangements, pins, `expandFreeScene`)
- P2.4 The measurer through the checks (design, still and free faults) and `assembleFreeStory(..., { measurer, font })`; the font option sets `theme.font`. Stats, cards, groups, lists, styled texts and diagrams stay on the estimate until P5

### P3 — Browser measurer
- Status: done (#69) · Phase file: `P3-browser.md`
- Delivery: branch `feat/text-measure-p3`, PR "feat(story): browser text measurer (TM P3)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P3.1 Canvas measurer (`apps/story/src/lib/measure/canvas-measurer.ts`): `measureText` in the project font, letter spacing by hand, CSS white space, a bounded cache; story-core's `MeasureStyle` gets `room` (the side room the estimate adds), so both measurers are interchangeable
- P3.2 `use-text-measurer.ts`: waits for the font's weights and the scripts of the story's text, the estimate until then; safe on the server
- P3.3 Check page `/lab/measure`: canvas widths and lines against the DOM, for the v3 texts, every style, other scripts, body breaks, all fonts, both canvas kinds
- P3.4 Run the check and record the numbers (target: Inter within 1%)

### P4 — Layout in the browser
- Status: done (#70) · Phase file: `P4-client-layout.md`
- Delivery: branch `feat/text-measure-p4`, PR "feat(story): stories laid out in the browser (TM P4)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P4.1 The answer of a Frame areas story reaches the browser (`GET /api/frame-areas?id=`) and is laid out there with the browser measurer (`useMeasuredProject`); with the estimate it rebuilds every stored project exactly
- P4.2 The viewer draws the measured layout; switch *Layout: Stored | Measured here* (measured once fonts load, session only), in the player and in the gallery's Play view for the v3 drafts
- P4.3 Drift check in the inspector: each drawn text against its box (overflow, slack), on demand
- P4.4 Check page `/lab/drift`: every key still of the twelve stories in both layouts, with a report
- P4.5 Run it (Inter, Lora), time the layout, compare with P1's cut-off list, record the numbers; headers that overflow go to P6, layouts slower than 50 ms to P7

### P5 — Composites on the measurer
- Status: done (#74) · Phase file: `P5-composites.md`
- Delivery: branch `feat/text-measure-p5`, PR "feat(story): composites on the measurer (TM P5)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

The sizes P2 leaves on the estimate move onto the measurer, so a story with areas is measured as a whole (product owner, 2026-12-18: postponed from P2, not out of scope).

Steps:
- P5.1 Golden numbers of the estimate over every stored project and script, before any change
- P5.2 Stats measured in the engine (`measureStat`, `statFit`, shared stat widths), as text kinds `stat-number` and `stat-label`
- P5.3 Stats in the browser: tabular digits in the canvas measurer, `StatFace` reads the style rows, stat probes on `/lab/measure`
- P5.4 The stage fits stats with the shown layout's measurer; the drift check reads stats and every text of an element
- P5.5 Cards, groups and lists: composites and styled natural sizes from the measurer (titles and captions never narrower than 560; body fixed until P6); an unknown text style gives a fault instead of a crash
- P5.6 Diagrams in areas: their items measured (`itemSpec`)
- P5.7 Browser run of `/lab/measure` and `/lab/drift`, recorded against P4; US-TF-002 done

### P6 — Heights from content, and overflow
- Status: done (#78) · Phase file: `P6-overflow.md`
- Delivery: branch `feat/text-measure-p6`, PR "feat(story): content heights and text overflow (TM P6)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions:
  1. What happens when text overflows, by role. Options:
     - A: `header` and labels shrink down to a minimum size; `body` is cut to its lines with a fault; everything else gets a fault;
     - B: a fault only, everywhere;
     - C: shrink everywhere.

     Recommended: A (titles stay whole; the model still learns about cut-off text)

     **Answer (product owner, 2026-12-18): A.**

Steps:
- P6.0 The `wrap` contract, wording only
- P6.1 Body heights from content with a real measurer (`text-lines.ts`: lone text in a leaf, cells, natural size)
- P6.2 `auto` tracks hold a body's wrapped height with a real measurer
- P6.2b A lone body gets its wrapped height on the server too (approved exception to "the estimate is unchanged"); top-level bodies leave the "too small" check; no stored file changes
- P6.3 Two-line and body-cut faults; the cut measure moves to `text-lines.ts`
- P6.4 Shrink, floor and cut by role (answer A), and the v3 guide sentences
- P6.5 The stage clamps cut texts with "…"
- P6.6 Cards (all five variants, `stop` included), groups and lists widen to their measured words
- P6.7 Preset chips of v3 panels on the measurer
- P6.8 A long-text fixture on `/lab/drift`
- P6.9 Browser run, results and docs

### P7 — Live text edits
- Status: done (#82) · Phase file: `P7-live-edit.md`
- Delivery: branch `feat/text-measure-p7`, PR "feat(story): live text edits in the lab (TM P7)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P7.1 story-core `free/text-fields.ts`: the editable text fields of a v3 answer and `withTextEdits`
- P7.2 Local edits in this browser (localStorage, limits, stale edits) and the edit hooks (200 ms debounce)
- P7.3 The viewer draws the edits in *Measured here*, with a badge on the layout switch
- P7.4 The *Texts* part in the player's inspector: edit, "Stored words", "Discard all", faults per element, timing line, drift check after an edit
- P7.5 A *Time text edits* run on `/lab/drift` (three stories, 20 edits each)
- P7.6 Browser run in Inter and Lora, results and docs

### P8 — Panel size rules
- Status: done (#85) · Phase file: `P8-panel-size.md`
- Delivery: branch `feat/text-measure-p8`, PR "feat(story): panel size rules (TM P8)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none (rule decided by the product owner, 2026-12-19: the panel's own properties decide whether it can grow; the default is a size the layout gives, not one from its content)

Why: the P7 review found a compact panel sized from its name, which the area then scales down until the name is below readable (*Launch review*, "Audience and partners": 46 px seen). One rule cannot fit all panels; some must keep equal sizes.

Decisions (product owner, 2026-12-19): stored data is not a constraint, the architecture is. Default rule as in CSS grid and flex (spread rows, columns and grids fill across; packed lists, `center` and single panels keep their shape). Every panel has a required `type` (`card`, `tile`, `bar`, `note`, `badge`, `generic`); `sizing` overrides it per axis.

Steps (detail in the phase file):
- P8.1 `PANEL_TYPES` table, readers and faults for `type` and `sizing`
- P8.2 Migration: types written into the stored answers; drafts' projects regenerated by script
- P8.3 Children of a panel never stretch; panels leave the shape check
- P8.4 A panel's box in its cell by type and `sizing` (the default rule)
- P8.5 Hug on width for labels, and `match`
- P8.6 Hug on height for bodies (the first picture that places the panel decides)
- P8.7 `type` required in spec v3
- P8.8 A type per picture (`types`), shown in the inspector
- P8.9 The compact look stays in its cell
- P8.10 Faults that say how to make a panel larger; type and `sizing` in the inspector
- P8.11 The guide's Panels section rewritten around "pick a type", with a test against the engine
- P8.12 A panel-size fixture on `/lab/drift`
- P8.13 Browser run, results and docs

### P9 — Reflow to other aspect ratios
- Status: dropped (the product owner, 2026-12-19: only 16:9 is needed for now, and another ratio mostly needs its own animation, generated for that ratio, not a reflow of the 16:9 one). The planner's measurements stay in `P9-reflow.md` as input for that later work · Phase file: `P9-reflow.md`
- Delivery: branch `feat/text-measure-p9`, PR "feat(story): reflow to other aspect ratios (TM P9)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions:
  1. Which ratios. Options: A 16:9, 9:16, 1:1, 4:5; B 16:9 and 9:16 only. Recommended: A. **Answer (product owner, 2026-12-19): A.**

Steps:
- P9.1 Assembly for a given frame (`Project.frame`): areas are laid out again in the new view, cameras are scaled to it, free pictures are scaled and get a fault when they no longer fit
- P9.2 Player switch for the ratio, and a contact sheet of the reference stories in each ratio

## Roadmap (not in this plan)

- **Server measurer:**
  - same interface, `fontkit` or HarfBuzz as WASM on the same `@fontsource` files;
  - real metrics in the model's checks, the batch runs and video export;
  - the browser check from P4.3 calibrates it.
- **Other aspect ratios** (dropped from P9, the product owner, 2026-12-19: only 16:9 is needed for now, and another ratio mostly needs its own animation, generated for that ratio, not a reflow of the 16:9 one): a story per ratio drafted by the model, with the engine's checks per ratio; `P9-reflow.md` holds the measurements of a rule-based reflow.
- **Font pairs** (heading and body), and **uploaded fonts** (R2, licence check).
- **The older verbs** (`place`, spec v2 outside areas, mixed mode `assembleFreeScene`) move onto the measurer, with the sizes only they use: group cells (`groupWidthFor`, `groupCell`), `stopNeed`, `chipWidth`, map labels and legends (`entrySize`) (moved from P6 by the product owner, 2026-12-19).

## Verification

- `pnpm check` on every phase; `replay.test.ts` and `areas-*.test.ts` show no change until P6 changes behaviour on purpose.
- Browser preview (`pnpm dev:story`, `/` *Frame areas* section): fonts load, the measured layout matches the drawn one (P3.3, P4.3), editing a text reflows live (P7). Screenshots go into each phase file.

## Open questions

none

## Progress log

- 2026-12-18 plan approved; auto-merge yes; P0 in progress
- 2026-12-18 P0 done: PR #66 merged (docs, verify-only)
- 2026-12-18 P1 in progress: phase file by the planner
- 2026-12-18 P1 phase file written; five deviations accepted (P1.3 split, app font, stills wait for fonts, warning not error, screenshots described)
- 2026-12-18 P1 in review: steps d7690fb, 4403ce5, 82016d1, f3b1522; review round 1: 1 blocking + 7 nits fixed in 630b4a2; round 2 clean
- 2026-12-18 P1 done: PR #67 merged after green CI
- 2026-12-18 P2 in progress: phase file by the planner
- 2026-12-18 P2 phase file written; six deviations approved; stats, cards, groups, lists, styled texts and diagrams postponed to a new P5 (*Composites on the measurer*); later phases renumbered P6 to P8
- 2026-12-18 P2 in review: steps b81ae7c, 162c0ca, 520dd02, 28dab99; round 1: 1 blocking + 4 nits fixed in 9ecd174; round 2: no blocking, one-line nits fixed in the status commit, an older `naturalSize` crash moved to P5.2
- 2026-12-18 P2 done: PR #68 merged after green CI
- 2026-12-18 P3 in progress: phase file by the planner
- 2026-12-18 P3 phase file written; four deviations approved (`room` in story-core, check split in build and run, the hook loads scripts, a wider check)
- 2026-12-18 P3 in review: steps ecbe2dd, 8f4ad34, 63412ea, 06fc01a (accuracy: Inter 0.715% max, all fonts under 1%, no wrap mismatch); review: 0 blocking, 7 nits fixed in f38d64b, 1 plan item carried to P6
- 2026-12-18 P3 done: PR #69 merged after green CI
- 2026-12-18 P4 in progress: phase file by the planner
- 2026-12-18 P4 phase file written; seven deviations approved (P4.1 split, check page and run added, drafts in the gallery, answer only, frame areas in the inspector, text marks, drift check for everyone)
- 2026-12-18 P4 in review: P4.1–P4.5 committed; review 1 blocking, 1 plan (false cut-off faults of compact names, fixed now by the product owner's decision), 6 nits, all fixed in dd19bb3; re-review no blocking, 4 nits (3 fixed by the lead, 1 left: a failed map on /lab/drift needs a reload)
- 2026-12-18 P4 done: PR #70 merged after green CI
- 2026-12-18 P5 in progress: phase file by the planner
- 2026-12-18 P5 phase file written; deviations approved (seven steps, stats as text kinds, tabular digits, styled widths ≥ 560, fixed cards and chips moved to P6.4)
- 2026-12-18 P5 in review: P5.1–P5.7 committed, plus two lead-ordered fixes (drift counts only cut or out-of-box overflow, 8c8a2dd; tabular widths read from the page, 75f9310); review 0 blocking, 8 nits (P5.fix), 1 plan item moved to P6.4 (group and list titles). P4's note-title overflow was a false reading of the old drift rule; P6 has no overflow input from the reference stories
- 2026-12-18 P5 done: PR #74 merged after green CI
- 2026-12-18 P6 blocked on its overflow-policy question
- 2026-12-18 P6 overflow policy answered: A (titles and labels shrink to a minimum, body cut with a fault, everything else a fault); P6 in progress, phase file by the planner
- 2026-12-19 P6 phase file written and approved: eleven steps; older-verb sizes (group cells, stop sizes, chips, map labels, legends) moved to the roadmap; the server wraps lone bodies too (no stored file changes); top-level bodies leave the "too small" check
- 2026-12-19 P6 in review: P6.0–P6.9 committed; review 3 blocking (body line rounding, floor rounding, `size` of a lone body), 1 plan item (panel labels never below readable, product owner), 5 nits, fixed in c68bcc7; re-review 0 blocking, 1 plan item ("key frames decide" a label's size, product owner), 3 nits, fixed in 0c40002
- 2026-12-19 P6 done: PR #78 merged after green CI
- 2026-12-19 P7 in progress: phase file by the planner
- 2026-12-19 P7 phase file written and approved: editing in the player's inspector (the Script lab has no v3 answer), six steps
- 2026-12-19 P8 *Panel size rules* added by the product owner after the P7 review (compact name below readable); reflow renumbered to P9
- 2026-12-19 P7 review: 0 blocking; redraw cost fixed now (product owner), 11 nits fixed (de7be06); compact name below readable moved to P8
- 2026-12-19 P7 done: PR #82 merged after green CI
- 2026-12-19 P8 in progress: phase file by the planner
- 2026-12-19 P8 phase file revised and approved: grid and flex default, required panel types, 13 steps; 10 stored projects and 8 golden lines change by design
- 2026-12-19 P8 review: round 1 5 blocking fixed (e0021cf); round 2 5 blocking fixed (79c262d); round 3 1 blocking (guide sentence) fixed with nits (080d484), approved by the product owner; X1 fit-content in auto tracks decided by the product owner
- 2026-12-19 P8 done: PR #85 merged after green CI
- 2026-12-19 P9 blocked on its question: which aspect ratios
- 2026-12-19 P9 question answered: A (16:9, 9:16, 1:1, 4:5); phase file by the planner
- 2026-12-19 P9 dropped by the product owner (the product owner, 2026-12-19: only 16:9 is needed for now, and another ratio mostly needs its own animation, generated for that ratio, not a reflow of the 16:9 one); plan done with P0 to P8; next: the product owner's manual tests and feedback
