# KL0 — Vocabulary decision and baseline

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

KL0 fixes the words before any code: the decision (ADR-003), the spec v2 reference (`vocabulary.md`), plain-language brief sets for every tier 1 and tier 2 item, and a baseline run of those briefs on today's spec, so KL1–KL5 can implement and measure without redesign. Docs and test data only: no file under `packages/` or `apps/*/src` changes.

Rules: root `AGENTS.md` (Documentation, statuses `ToDo`/`InProgress`/`Done`), `packages/story-core/AGENTS.md`, ADR format of [ADR-002](../../../../technical-architecture/adr-002-story-engine.md). Inputs: the master plan's assessment table, spec v2 shape and Part 2 tier table; [KS6 round 1 report](../../test-plans/ks6-openai-round1.md); [brief test plan](../../test-plans/storyboard-briefs.md) (judging checklist); [spec guide](../../storyboard-spec-guide.md); `patterns/catalogue.ts`, `storyboard-spec.ts`, `verbs/from-spec.ts`, `layout.ts`, `types.ts` (`FrameLayout`, `LayoutTrack = number | { fr }`).

## Design: spec v2 (the content of `vocabulary.md`)

Spec header, `## scene` and `### Key snapshot: <name>` stay as today. Fields go on `- field: value` lines, several per line joined by ` · `. Field names may contain `-` (KL2.1 widens the parser's key regex). JSON draft keys are the camelCase of the text key. A key snapshot is **the whole picture**: what it lists is on screen, what it does not list leaves (unless `others`).

**Items.** `Label (icon, tone, status) — caption [sub, sub]`. Icon and tone as today. `status` ∈ `done`, `in-progress`, `todo`, `blocked` (card status; a `warning` or `negative` tone on a status item adds the flag icon) — KL4. ` — caption` is a smaller second line (role, date, value label) — KL4. `[a, b]` holds sub-items: children inside a `box`/`container`, sub-bullets in `column`/`columns` (KL2 parses and uses it for boxes; KL5 renders sub-bullets).

**Fields** (default in brackets; "reads" = layouts that act on it; the checker refuses a field its layout does not read):

| Text key / JSON | Values | Reads | Phase |
|---|---|---|---|
| `title` / `title` | `none` [none]; one item: a label on screen moves into the title band and keeps its size (scaled down only to fit the band), a new label becomes a title text (`icon-label` when it has an icon); 2+ items: laid out by `title-layout` | all | KL2 |
| `title-layout` / `titleLayout` | `row` [row]: natural sizes, centred · `columns`: equal tracks · `grid`: 2 columns | title with 2+ items | KL2 |
| `layout` / `layout` | see layout table [`center` for 1 item, `row` for 2–4, `grid` for 5+] | — | KL2–KL5 |
| `main` / `main` | one item: ring hub, sidebar rail, tree root, sides system | ring, sidebar, tree, sides | KL2/KL5 |
| `main-look` / `mainLook` | a look [sidebar `icon-bare` at large size; ring: own look, a new hub `icon-top`; tree, sides: `icon-label`] | ring, sidebar, tree, sides | KL2 |
| `items` / `items` | body items, in reveal order | all but columns, compare, sides | KL2 |
| `columns` / `columns` | items per column, columns split by `\|`; 1–4 columns | columns, compare (2), sides (inputs \| outputs) | KL2 |
| `headers` / `headers` | one label per column | columns, compare | KL5 |
| `rows` / `rows` | items per grid row, rows split by `\|` (uneven allowed; columns = longest row) | grid | KL2 |
| `grid` / `gridColumns` | `N columns`, N 2–4 [2→2, 3→3, 4→2, 5–6→3, 7–8→4] | grid | KL2 |
| `widths` / `widths` | percentages, one per column track (grid, columns, compare) or item (row); sidebar 2 values [25%, 75%]; sum 100 ±1, each ≥ 10% → `{ fr: p }` | row, columns, grid, sidebar, compare | KL2 |
| `heights` / `heights` | percentages per grid row or `column` item; same rules | grid, column | KL2 |
| `at` / `at: [{label, cell}]` | `Label cell, …`; cell = last token: `top-left top top-right left center right bottom-left bottom bottom-right`. Corner names only → 2×2; any other → 3×3. Unplaced items fill free cells in order | grid | KL2 |
| `via` / `via` | `in place` [default] · `zoom into <label on screen>` · `move on` · `back` | all | KL3 |
| `others` / `others` | `leave` [default] · `keep` (stay put; the layout uses the free space) · `dim` (stay put at low opacity) | all | KL2 (keep), KL4 (dim) |
| `look`, `size` | as today, for body items; `look` also re-looks a kept element (icon-label → icon, text → box); new looks `stat` (KL4), `box` (label centred in a box), `container` (label as the box title, contents below) | all | KL1/KL2, KL4 |
| `reveal` | `one by one` [default] · `together` · `typing` (center + look text) | all | KL2 |
| `lines` | yes/no: ring [yes], tree [yes, elbow], sequence [yes, arrows], sidebar [no], sides [yes, arrows] | those | KL2–KL5 |
| `numbers` | yes/no [no]: number badges | sequence, column | KL4 |
| `direction` | `across` [default] · `down` | sequence, timeline (across only in KL5) | KL4 |
| `say` | one line per beat (rule below) | all | KL2 |
| `pattern` | legacy name: expands to the preset row below; fields written beside it override the preset | all | KL2 (KL3 for zoom-into, rail-detail) |

**Say lines** = (1 if `via` is `zoom into` or `move on`) + (1 if `reveal: together`, else one per new body item, sub-items included); at least 1; `back` takes exactly 1. Moves of kept elements happen in the first beat.

**Opening.** The first key snapshot may use any layout (KS6 item 9); an opening `center` with one item at `hero` size is today's intro. Checker change in KL2.

**Regions and geometry** (targets; KL1 fixes the constants). Frame 1920×1080, margins 5% left/right, 7% top/bottom. With a title: title band from 7% to 23% of the height, body from 27% to 93%. Without: body 7%–93%. The body layout is the same with or without a title; only its area changes. Each region becomes one `FrameLayout`, measured by `measureLayout`.

**Layouts** (tier 1 = KL2/KL4; tier 2 = KL5, marked "arrives later" in the reference):

| Layout | Geometry | Brief words that map here | Phase |
|---|---|---|---|
| `center` | one item centred in the body [size hero] | "one big", "alone", "in the middle", "headline", "the one thing to remember" | KL2 |
| `row` | grid 1×N, `widths` or equal, items centred in cells | "side by side", "in a row", "left to right", "next to each other" | KL2 |
| `column` | grid N×1, `heights` or equal, a left-aligned block centred | "list", "bullets", "one under another", "top to bottom" | KL2 |
| `columns` | grid 1×N tracks (`widths`); each a nested flex column, top-aligned; optional header first | "two/three columns", "left side … right side", "split into", "now, next, later" | KL2 (`headers` KL5) |
| `grid` | C×R tracks (`grid`/`rows`, `widths`, `heights`); `at` cells | "grid", "2 by 2", "quadrants", "tiles", "top-left", "corners" | KL2 |
| `sidebar` | grid 2 tracks [25/75]: `main` centred left, large; items as a column right | "X on the left, details on the right", "keep X at the side", "rail" | KL2 |
| `ring` | `main` at the centre, items on a circle (`explain around`), lines from main | "around", "hub", "at the centre", "ecosystem", "connected to" | KL2 |
| `sequence` | row (or column, `direction: down`), arrow connectors between neighbours, optional numbers | "steps", "process", "then", "arrows", "pipeline", "numbered" | KL4 |
| `timeline` | horizontal line across mid-body; items evenly spaced, caption above, label below | "timeline", "roadmap", "milestones", "quarters", "dates" | KL5 |
| `tree` | `main` top centre, items in a row below, elbow lines (`explain below`, `route: elbow`); one level | "org chart", "reports to", "hierarchy", "breaks down into" | KL5 |
| `compare` | 2 headed columns, vertical divider, left column revealed first | "before and after", "vs", "compared with", "pros and cons", "old way / new way" | KL5 |
| `sides` | `main` in the middle, `columns: inputs \| outputs` left and right, arrows in → main → out (`explain sides`) | "what goes in and what comes out", "inputs", "outputs", "feeds into" | KL5 |
| `cycle` | items on a circle, arrows between neighbours, last → first (`reshape cycle`) | "cycle", "loop", "repeats", "flywheel" | KL5 |

**`via`** (KL3). `in place`: the camera stays. `zoom into X`: others fade first, the camera zooms onto X (`zoom`, `fadeFirst`), then this snapshot's layout is placed in the zoomed view. After-zoom variants come from the ordinary fields: details inside (X not placed: X stays, the layout fills the free space below it), X as the title (`title: X`), X alone (`layout: center`, `items: X`), X to the sidebar (`layout: sidebar`, `main: X`). `move on`: the camera travels to fresh canvas to the right (`travel`); listed elements on screen fly along, unlisted ones stay behind on the canvas. `back`: the camera returns to the picture before the latest `zoom into`/`move on` (`zoom.return` / overview recall); only `say` is allowed.

**Presets** (old pattern → v2 fields; `<main>`/`<items>` are the old fields):

| Pattern | v2 fields | Phase |
|---|---|---|
| intro | `layout: center` · `items: <main>` · `size: hero` | KL2 |
| title-and-columns | `title: <main>` · `layout: columns` · `columns` (or `items` as one column) · `lines: no` | KL2 |
| grid-catalogue | `layout: <arrange or grid>` · `items` | KL2 |
| hub-and-spoke | `layout: ring` · `main` · `items` · `lines: yes` | KL2 |
| regroup-circle | `layout: ring` · `main: <new hub>` · `main-look: icon-top` · `items: <shown items>` · `look: icon` · `reveal: together` | KL2 (look change KL1.4) |
| text-boxes | `layout: row` · `look: box` · `items` · `size: large` · `reveal: together` | KL2 |
| text-to-containers | `layout: row` · `look: container` · `items: <the boxes>` · `reveal: together` | KL2 |
| boxes-side-by-side | `layout: row` · `look: container` · `items: <boxes on screen, with their sub-items>, <main> [<items>]` | KL2 |
| zoom-into | `via: zoom into <main>` · `layout: row` · `items` · `reveal: together` | KL3 |
| rail-detail | `via: zoom into <main>` · `layout: sidebar` · `main: <main>` · `items` · `lines: no` | KL3 |

**Stays roadmap (KL7):** footer region, free placement (coordinates), nested title regions, sidebar on the right, `via: back` with a new title, enter/exit styles and pacing, bars, funnel, badges.

## Steps

### [x] KL0.1 ADR-003
- Files: `docs/technical-architecture/adr-003-key-snapshot-picture.md` (create), `docs/technical-architecture/architecture-decisions.md` (change: row `| ADR-003 | 2026-12-11 | [Key snapshot as a picture: regions, layouts, derived motion](./adr-003-key-snapshot-picture.md) | Accepted |`). Also commit the untracked `master-plan.md` and this file.
- Content (ADR-002 format; Date 2026-12-11, Status Accepted, Deciders Product Owner; 80–130 lines):
  - **Context:** KS6 round 1 (link): drafts compile but the spec can't say what people ask (title on/off, 3+ columns, widths, arrows, big numbers, captions); leftovers overlap (c02); each pattern bundles where / how we get there / how it builds; the engine has the pieces (`measureLayout` with `fr` tracks, `explain` layouts, camera verbs, stat/list/chip/card, arrows, elbows).
  - **Options:** A more patterns (process, timeline, org chart, quadrants, funnel): quick, but names multiply, nothing combines, every request is a new pattern. B the model writes boxes or a script (`story-agent`): flexible, but breaks KS Direction 1 (code computes geometry), less reliable, notes can't target fields. C picture + derived motion (chosen).
  - **Decision:** a key snapshot describes the picture: regions `title` and `body`, each a layout with items; code derives motion by diffing with the previous picture (listed and on screen → move, may change look; new → enter; unlisted → leave by default; `others: keep | dim`); the camera move is a separate `via` atom; reveal unchanged (one say line per new item, interim snapshots derived); sizes are percentages → `fr` tracks; named cells; plain geometry names plus brief words; the spec compiles to a new engine verb `place`; old patterns become presets.
  - **Consequences:** combinable fields a note can target; leftovers fixed by default; old specs and KS6 runs replay through presets (small visual differences accepted); an overlap lint in the compile loop; the guide and catalogue are rewritten; the compiler gets more complex; story-core still imports no deck types.
  - **Out of scope:** the "Stays roadmap" list above (footer uses the same region mechanism later).
  - Links: [vocabulary](../product-modules/story/plans/key-snapshot-layouts/vocabulary.md), the master plan, ADR-002.
- Tests: none. Docs: this step is docs.
- Acceptance: every relative link in both files resolves (check each target with `test -e` from the file's folder); `git status` shows only these files.
- Commit: `docs(story): ADR-003 key snapshot as a picture (KL0.1)`. Parallel: yes (with KL0.2).

### [x] KL0.2 `vocabulary.md`
- Files: `docs/product-modules/story/plans/key-snapshot-layouts/vocabulary.md` (create).
- Content: header `> Status: InProgress — each section names the phase that delivers it` and links (ADR-003, master plan, spec guide). Sections, from the Design above, in this order: 1 Spec v2 at a glance (the master plan's example rewritten with these field names, plus one example per title form: none, text, element on screen, 3 items with `title-layout: row`); 2 Items; 3 Fields (table); 4 Say lines and opening; 5 Regions and geometry; 6 Layouts (table, tier 2 rows marked "arrives in KL5"); 7 `via` (with the four after-zoom variants, each as a 4–6 line spec example); 8 `others`; 9 Sizes (`widths`, `heights` → `fr`, clamping below 10%), `grid`, `at` (example: the c02 quadrants); 10 Presets (table); 11 Roadmap (KL7 list); 12 What each phase delivers (KL1 place verb, regions, derived motion, look change, overlap lint; KL2 parser/registry/compiler/guide/revisions for tier 1 layouts; KL3 `via`; KL4 stat, caption, status, sequence, numbers, dim, takeaway; KL5 timeline, tree, compare, sides, cycle, sub-bullets, headers).
- Tests: none. Docs: this file is the reference later phases cite.
- Acceptance: every field, value and default of the Design appears; every layout has geometry, brief words and a phase; all 10 patterns are in the preset table; no field exists without a "reads" entry. Max 400 lines.
- Commit: `docs(story): spec v2 vocabulary for key-snapshot layouts (KL0.2)`. Parallel: yes.

### [x] KL0.3 Plain-language brief sets
- Files (create): `apps/story/scripts/briefs/kl2.json` … `kl5.json` (same shape as `cases.json`: `[{ "id", "title", "brief" }]`); `docs/product-modules/story/plans/key-snapshot-layouts/tests/kl2-briefs.md` … `kl5-briefs.md`.
- Who: four Sonnet agents in parallel, one per phase file, each given this step, the Design above, `vocabulary.md`, `storyboard-briefs.md` and `cases.json` as style references. One commit for all eight files.
- Items (3 briefs each; ids `kl<n>-<NN>-<slug>`, NN counts through the file; one note per item):
  - **kl2:** title on/off (no heading at all; a heading that stays above the items, the c01 case; a heading dropped for the last picture) · N columns (3 and 4) · widths (20/80, a third/two thirds, a wide middle) · rows (two rows, uneven rows, a small top band) · grid cells (quadrants by name, "X top-right", a 3×3 with a centre) · leftovers (scene 1 items must be gone in scene 2; keep a logo in the corner while the rest changes; replace the picture mid-scene).
  - **kl3:** zoom variants (**4 briefs**, one per after-zoom variant: details inside, X as the title, X alone, X to the sidebar) · move on (new chapter in new space; keep the goal visible; slide over to a topic) · back to overview (sum up each item in a word; return to the pillars; zoom out to the whole).
  - **kl4:** stat/KPI (one number counting up; a KPI row of 3–4; a number with a label under it) · caption/status (team with roles; workstream status with one risk; products with a price line) · sequence with arrows (4 steps left to right; numbered steps top to bottom; a pipeline) · highlight one / takeaway (go through 4 teams highlighting each; dim the others and keep Pro bright; end on one sentence alone).
  - **kl5:** timeline (quarters; years of history; now/next/later) · tree (manager and 3 reports; company and divisions; product and modules) · compare (before/after; old way vs new way; pros and cons) · inputs-system-outputs (pricing engine; data warehouse; support bot) · sub-bullets (findings with causes; agenda with sub-points; risks with mitigations) · cycle (feedback loop; plan-do-check-act; flywheel).
- Brief rules: written as a user talks; never use spec words (pattern names, "key snapshot", "snapshot", "spec", "pattern", "layout", "via", "reveal", "look", or any `field:` syntax); vary tone (formal, informal, friendly, energetic, dry), domain (SaaS, HR, finance, healthcare ops, education, logistics, retail, nonprofit, manufacturing, IT) and length (one sentence + list up to a 3-scene brief); 20–90 seconds; English; at least one brief per item asks for a position or a size directly ("top-left", "a fifth of the width", "much bigger"); the item's feature must be needed for the picture to be right; labels the brief names stay 1–3 words where natural.
- `kl<n>-briefs.md` format: intro line (link the JSON, how to run, set names from KL0.4); per item `## <item>` then per brief `### <id> — <title>` with **Tests** (one line), **Expect (v2)** (scenes, key snapshots, the v2 fields that should appear), **Today** (closest pattern, which check is expected to fail and its failure type), **Checks** (bullets the judge marks pass/partial/fail); then per item one **Note**: brief id, target ("the key snapshot that shows …"), note text in plain words, approvals ("every other key snapshot"), expected v2 result (which field changes) and expected today (`notApplied` with a reason, or which field).
- Example 1 (JSON + md), id `kl2-07-widths-narrow-left`, title "Support ticket triage", brief: "Internal training clip for new support agents, calm and clear, about 40 seconds. Start with the words 'How we triage tickets'. Then split the screen: a narrow strip on the left, roughly a fifth of the width, with the inbox icon, and the big area on the right where the four rules appear one by one as I read them: urgent outages first, paying customers next, bugs before questions, and anything older than two days gets escalated." Tests: widths. Expect (v2): 1 scene; 2 key snapshots (opening text; the split picture, one key snapshot); `layout: sidebar`, `main: Inbox (inbox)`, `widths: 20%, 80%`, 4 items in this order, one by one, 4 say lines; the opening text leaves. Today: `rail-detail` (needs Inbox on screen first) or `title-and-columns`; Placement fails, type `vocabulary` (no widths). Checks: scene count; the four rules kept in order, none invented; one key snapshot for the build-up; 4 say lines in a calm tone; the rail about a fifth of the width. Note: target the split picture: "Make the left strip wider, about a third." v2: `widths: 33%, 67%`; today: `notApplied` (no field for widths).
- Example 2, id `kl5-04-tree-org-chart`, title "New operations team", brief: "Friendly announcement for the whole company, 30 seconds. We have a new operations team. Show Dana Kim, Head of Operations, at the top, and below her in one row the three people who report to her: Leo for logistics, Priya for procurement and Sam for facilities. Draw simple lines from Dana down to each of them, like an org chart, and bring the three in one at a time." Tests: tree. Expect (v2): 1 scene; 1–2 key snapshots (an optional opening on Dana); `layout: tree`, `main: Dana Kim (user) — Head of Operations`, items `Leo — Logistics`, `Priya — Procurement`, `Sam — Facilities`, one by one, lines yes; 3 say lines (+1 for an opening). Today: `hub-and-spoke` (a ring) or `title-and-columns`; roles glued into labels; Placement fails, type `vocabulary` (no tree, no caption). Checks: Dana on top; three in one row below; plain lines; roles kept; friendly tone. Note: target the people picture: "Show it as an org chart with Dana on top, not in a circle." v2: `layout: tree`; today: `notApplied` or a silent swap to `title-and-columns` (judge marks which).
- Tests: validate the JSON: `node -e "for (const n of [2,3,4,5]) { const a = require('./apps/story/scripts/briefs/kl' + n + '.json'); const ids = new Set(a.map((c) => c.id)); if (ids.size !== a.length || a.some((c) => !c.id || !c.title || !c.brief || !c.id.startsWith('kl' + n + '-'))) throw new Error('kl' + n); console.log('kl' + n, a.length); }"` run from the worktree root. Counts: kl2 18, kl3 10, kl4 12, kl5 18 (58 briefs, 19 notes).
- Acceptance: the counts above; every brief id appears once in its md file with Tests/Expect/Today/Checks; one Note per item; a grep for `pattern|snapshot|spec|reveal|via |layout` (case-insensitive) in the brief texts finds nothing; each item has a brief that asks for a position or size.
- Commit: `test(story): plain-language briefs for KL2-KL5 (KL0.3)`. Parallel: no (needs KL0.2).

### [ ] KL0.4 Baseline run on today's spec
- Setup (Haiku): from `C:\EMK-Dev\VisualStory-ks-layouts`: `pnpm install`; confirm `apps/story/.env.local` exists (else copy it from `C:\EMK-Dev\VisualStory\apps\story\.env.local`); start the worktree's story app on its own port so it never hits the main checkout's server: `pnpm --filter @visual-flow/story exec next dev -p 3011 --webpack` (Bash `run_in_background`); wait until `curl -s http://localhost:3011/api/test-runs` returns `{"sets":…}`. Runs land in the worktree's `apps/story/test-runs/<set>/` (the store uses the server's cwd); after the first draft check that folder exists.
- Drafts (paths after `--cases` and notes paths resolve against `apps/story`, because `pnpm --filter` runs the script there):
  - `pnpm --filter @visual-flow/story run-briefs draft all --cases scripts/briefs/kl2.json --set kl2-baseline --provider openai --model gpt-6-luna --host http://localhost:3011`, then the same for `kl3`, `kl4`, `kl5`;
  - KS6 regression (drafts only): `… run-briefs draft all --set kl0-ks6-baseline --provider openai --model gpt-6-luna --host http://localhost:3011` (default `scripts/briefs/cases.json`).
- Revisions (one per item note): run `… run-briefs show <id> --cases scripts/briefs/kl<n>.json --set kl<n>-baseline --host http://localhost:3011`, find the key snapshot the note targets, write `apps/story/test-runs/kl<n>-baseline/notes/<id>-r1.json` as `{ "notes": [{ "scene": 1, "snapshot": 2, "line": "<its first say line>", "note": "<note text>" }], "approved": [<every other key snapshot as { scene, snapshot }>] }`, then `… run-briefs revise <id> test-runs/kl<n>-baseline/notes/<id>-r1.json --cases scripts/briefs/kl<n>.json --set kl<n>-baseline --provider openai --model gpt-6-luna --host http://localhost:3011`. A note whose target does not exist in the draft is recorded as "target missing", not run.
- Collect (Haiku): per set, `node -e "const fs=require('fs'),d=process.argv[1];for(const f of fs.readdirSync(d).filter((f)=>f.endsWith('.json')&&f!=='index.json')){const r=JSON.parse(fs.readFileSync(d+'/'+f,'utf8'));for(const s of r.steps)console.log([r.id,s.kind,s.ok,s.attempts,s.seconds,s.inputTokens,s.outputTokens,s.costUsd,s.noChange,(s.notApplied||[]).length,s.issues.length].join(' | '))}" apps/story/test-runs/<set>/results` into `apps/story/test-runs/<set>/table.md`. Stop the dev server it started (by its task id) when done.
- Judge (one Sonnet agent per set, given `kl<n>-briefs.md`, the results JSONs and the checklist of `storyboard-briefs.md` "How a case is judged"): per brief mark Scenes, Key snapshots, Pattern (fits the picture), Content, Say lines, Look/size/reveal, Placement; per revision Applied, Contained, Approvals, No-op; a failure type per failed check (model / guide / vocabulary / engine; `vocabulary` is the expected baseline for the item's feature, anything else is a finding); one-line finding. Writes `apps/story/test-runs/<set>/findings/<id>.md` and returns a table. For the KS6 set it compares with the round 1 report's table.
- Report (lead, Opus): `docs/product-modules/story/plans/key-snapshot-layouts/tests/baseline-report.md`: what was run (date, model, sets, counts, `--host` port); totals (drafts, revisions, valid first try %, seconds, tokens; cost: `costUsd` is null because `gpt-6-luna` has no price in `apps/story/src/lib/server/models/catalog.ts`, so record "unknown" and the tokens); one table per set (id | draft ok/attempts | checks | failure types | finding); revisions table; failure types per item; non-vocabulary findings (model, guide, engine), each with the phase that should fix it; KS6 regression numbers to beat. Run files stay local: `apps/story/test-runs/` is git-ignored (`.gitignore` line 55), as in KS6, so the report carries the numbers and quotes the key spec lines.
- Tests: none (a measurement). Acceptance: all 70 drafts (58 KL + 12 KS6) and 19 revisions attempted (failures recorded, not retried by hand); every brief has a judged row; the report states per item whether the expected `vocabulary` failure showed. Check by hand: open two runs per set in `/lab` (Test runs panel, `http://localhost:3011/lab`) to confirm the judged placement.
- Commit: `test(story): KL baseline run on today's spec (KL0.4)`. Parallel: no.

### [x] KL0.5 Links
- Files (change): `docs/product-modules/story/roadmap.md`: row after KS: `| KL | Key-snapshot layouts | [master plan](./plans/key-snapshot-layouts/master-plan.md): spec v2 with a title region, atomic layouts, \`via\`, \`others\`, widths and cells; the \`place\` verb; tier 1 and 2 layouts; brief sets on OpenAI ([vocabulary](./plans/key-snapshot-layouts/vocabulary.md)) | \`/lab\` | \`InProgress\` |`, and under the waves table: "KL covers W3's highlight one, before and after, two columns, timeline and return to overview, and W4's org chart." `key-snapshot-storyboard-plan.md`: KS6 row status gets "; adjustments 6–10 continue in [KL](./plans/key-snapshot-layouts/master-plan.md)"; KS6 section, after the round 1 paragraph: "Adjustments 6–10 of the round 1 report (leftovers and overlap, caption and stat, title size, the intro rule, new layouts) move to the [key-snapshot layouts plan](./plans/key-snapshot-layouts/master-plan.md)."; KS7 section, last bullet: "Layout entries (footer region, free placement, pacing in the spec, bars, funnel) are written by KL7 of the [KL plan](./plans/key-snapshot-layouts/master-plan.md)." `test-plans/ks6-openai-round1.md` "Still open" line: append "Items 6–10 continue in the [KL plan](../plans/key-snapshot-layouts/master-plan.md)." Root `AGENTS.md` Feature map, row "Story brief → storyboard spec": Docs gets `plans/key-snapshot-layouts/` (master plan, `vocabulary.md`, `tests/`) and ADR-003; code column gets `scripts/briefs/kl2…kl5.json` next to `cases.json`.
- Tests: none. Acceptance: every new link resolves (`test -e` per target); the roadmap table still has one row per milestone; `pnpm --filter @visual-flow/story-core lint` passes (it checks the use-case catalogue, untouched).
- Commit: `docs(story): link the KL plan from the roadmap, KS plan and feature map (KL0.5)`. Parallel: yes (disjoint from KL0.3/KL0.4).

## Risks and edge cases

- OpenAI cost is unrecorded (`costUsd` null); the report uses tokens. Adding the price is KS6 item 12, outside KL0.
- The runner names runs `run-<stamp>-<first 3 id chars>`, so every KL run ends in `-kl2` etc.; `results/index.json` maps brief ids to runs. Cosmetic.
- Revision targets depend on each draft; the Haiku agent picks the snapshot by the note's target description and records misses.
- Port 3001 may hold the main checkout's server; port 3011 avoids running the old code by mistake.
- `vocabulary.md` fixes names KL1–KL5 must use; a later change to a name is a plan deviation, not an implementer choice.

## Deviations from the master plan

1. **Two extra tier 2 layouts, `sides` and `cycle`.** The master plan's layout list has no layout for inputs → system → outputs or for cycle, both KL5 items. Named layouts keep "brief words" mapping clean. KL5.4 implements them.
2. **kl3 has 4 zoom briefs** (one per after-zoom variant), so kl3 has 10 briefs, not 9.
3. **KL0.4 also drafts the 12 KS6 briefs** (set `kl0-ks6-baseline`) so the "KS6 regression doesn't get worse" check has a baseline on the same day and code; drafts only.
4. **Fields beyond the master plan's sketch:** `main`, `main-look`, `headers`, `numbers`, `direction`, looks `box`/`container`, item caption ` — ` and sub-items `[ ]`, so presets and tier 1/2 items need no later grammar decisions.
5. KL0.5 also adds one line to the KS6 round 1 report's "Still open".

All five approved by the user on 2026-12-11.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->
