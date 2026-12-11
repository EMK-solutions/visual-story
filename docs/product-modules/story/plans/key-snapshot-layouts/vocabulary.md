# Spec v2 vocabulary (key-snapshot layouts)

> Status: InProgress — each section names the phase that delivers it

Decision: [ADR-003](../../../../technical-architecture/adr-003-key-snapshot-picture.md) · Plan: [master plan](./master-plan.md) · Today's spec: [spec guide](../../storyboard-spec-guide.md)

This is the reference for spec v2. KL1–KL5 implement these names. A later change to a name is a plan deviation, not an implementer choice.

## 1. Spec v2 at a glance

The spec header, `## scene` and `### Key snapshot: <name>` stay as today. Fields go on `- field: value` lines. Several fields can share a line, joined by ` · `. Field names may contain `-`. JSON draft keys are the camelCase of the text key (`title-layout` → `titleLayout`).

A key snapshot is **the whole picture**. What it lists is on screen. What it does not list leaves, unless `others` says otherwise.

```
### Key snapshot: capabilities
- title: AI Media Library
- layout: columns
- columns: Face detection (scan-face), Search (search) | Analysis (chart-bar), Data extraction (database)
- widths: 50%, 50%
- via: in place · others: leave
- look: icon-top · reveal: one by one · lines: no
- say:
  - It spots faces in photos and videos.
  - It finds any asset in seconds.
  - It analyses what is in each file.
  - And it pulls out the data you need.
```

`AI Media Library` was the opening element, so it moves up into the title band and keeps its size.

The four title forms:

```
### Key snapshot: rules            ← no title
- title: none
- layout: column
- items: Outages first (siren), Paying customers (credit-card), Bugs before questions (bug)

### Key snapshot: rules            ← new text: becomes a title text
- title: How we triage
- layout: column
- items: Outages first (siren), Paying customers (credit-card), Bugs before questions (bug)

### Key snapshot: marketing        ← an element on screen: it moves into the band
- title: Marketing
- layout: tree
- main: Manager (user)
- items: Public relations (megaphone), Market research (search), Campaigns (target)

### Key snapshot: plan             ← 3 items in the title band
- title: Q1 (calendar), Q2 (calendar), Q3 (calendar)
- title-layout: row
- layout: row
- items: Hire (users), Build (hammer), Launch (rocket)
```

## 2. Items

```
Label (icon, tone, status) — caption [sub, sub]
```

| Part | Meaning | Phase |
|---|---|---|
| `Label` | 1 to 3 words, unique across the story (an element on screen is named word for word) | today |
| `icon` | a Lucide name, as today | today |
| `tone` | `accent`, `warning`, `negative`, `positive`, as today | today |
| `status` | `done`, `in-progress`, `todo`, `blocked`: card status. A `warning` or `negative` tone on a status item adds the flag icon | KL4 |
| ` — caption` | a smaller second line: a role, a date, a value label | KL4 |
| `[a, b]` | sub-items: children inside a `box` or `container`; sub-bullets in `column` or `columns` | KL2 (boxes), KL5 (sub-bullets) |

Examples: `Dana Kim (user) — Head of Operations`, `Billing (credit-card, warning, blocked)`, `Findings (search) [Slow onboarding, Unclear pricing]`.

## 3. Fields

Default in brackets. "Reads" lists the layouts that act on the field. The checker refuses a field that its layout does not read.

| Text key / JSON | Values | Reads | Phase |
|---|---|---|---|
| `title` / `title` | `none` [none]. One item: a label on screen moves into the title band and keeps its size (scaled down only to fit the band); a new label becomes a title text (`icon-label` when it has an icon). 2+ items: laid out by `title-layout` | all | KL2 |
| `title-layout` / `titleLayout` | `row` [row]: natural sizes, centred · `columns`: equal tracks · `grid`: 2 columns | title with 2+ items | KL2 |
| `layout` / `layout` | a layout from section 6 [`center` for 1 item, `row` for 2–4, `grid` for 5+] | — | KL2–KL5 |
| `main` / `main` | one item: ring hub, sidebar rail, tree root, sides system | ring, sidebar, tree, sides | KL2/KL5 |
| `main-look` / `mainLook` | a look [sidebar: `icon-bare` at large size; ring: its own look, a new hub `icon-top`; tree, sides: `icon-label`] | ring, sidebar, tree, sides | KL2 |
| `items` / `items` | body items, in reveal order | all but columns, compare, sides | KL2 |
| `columns` / `columns` | items per column, columns split by `\|`; 1–4 columns | columns, compare (2), sides (inputs \| outputs) | KL2 |
| `headers` / `headers` | one label per column | columns, compare | KL4 |
| `rows` / `rows` | items per grid row, rows split by `\|` (uneven allowed: each row is centred and shares out the whole width, so a short row has larger items; with `grid` or `widths` the rows share their columns) | grid | KL2 |
| `grid` / `gridColumns` | `N columns`, N 2–4 [by item count: 2→2, 3→3, 4→2, 5–6→3, 7–8→4] | grid | KL2 |
| `widths` / `widths` | percentages, one per column track (grid, columns, compare) or per item (row); sidebar 2 values [25%, 75%] | row, columns, grid, sidebar, compare | KL2 |
| `heights` / `heights` | percentages, one per grid row or `column` item | grid, column | KL2 |
| `at` / `at: [{label, cell}]` | `Label cell, …` (section 9) | grid | KL2 |
| `via` / `via` | `in place` [default] · `zoom into <label on screen>` · `move on` · `back` | all | KL3 |
| `others` / `others` | `leave` [default] · `keep` · `dim` | all | KL2 (keep), KL4 (dim) |
| `look` / `look` | as today, for body items; also re-looks a kept element, within the limits of the forms table below (icon-label → icon, text → box). New looks: `stat` (KL4), `box` (label centred in a box), `container` (label as the box title, contents below) | all | KL1/KL2, KL4 |
| `size` / `size` | `hero`, `large`, `normal`, `small`, as today | all | today |
| `reveal` / `reveal` | `one by one` [default] · `together` · `typing` (a `center` item with look `text`) | all | KL2 |
| `lines` / `lines` | yes/no. Defaults: ring [yes], tree [yes, elbow], sequence [yes, arrows], sidebar [no], sides [yes, arrows] | ring, tree, sequence, sidebar, sides | KL2–KL5 |
| `numbers` / `numbers` | yes/no [no]: number badges | sequence, column | KL4 |
| `direction` / `direction` | `across` [default] · `down` | sequence, timeline (`across` only in KL5) | KL4 |
| `say` / `say` | one line per beat (section 4) | all | KL2 |

**Which look changes work (KL1, `as` in `place`).** Element content is fixed for a story, so a look change only shows more or less of one composite, or changes a group's room:

| Change of a kept element | Works | How |
|---|---|---|
| card whole → `icon` or `title` (also entering as a part) | yes | the other parts fade first, the part detaches and moves to its cell |
| part → `whole` | yes | the part re-attaches and the card grows out of it |
| group's title text → `whole`, `box` or `container`, and back | yes | the same two changes on the group |
| `box` ↔ `container` | yes | the group's room: children shown so far ↔ all children |
| `icon` ↔ `title` directly | refused | show `whole` in a picture between |
| icon backdrop, `icon-label` ↔ `icon-top`, a plain text into a group | no | needs a content change; KL2 creates the element in the look it needs |

## 4. Say lines and opening

**Say lines** for a key snapshot:

- 1 line if `via` is `zoom into` or `move on`;
- plus 1 line if `reveal: together`, else one line per new body item, sub-items included;
- at least 1 line in total;
- `via: back` takes exactly 1 line.

An element is **on screen** only if it is visible and inside the current view. A listed element that is still on the canvas but outside the view (the camera has moved on) counts as new: it enters at its place and needs its own line. Example: `a, b`, the camera moves right, then `a, c`: two lines.

Kept elements move in the first beat.

**Opening.** The first key snapshot may use any layout (KS6 item 9). An opening `center` with one item at `hero` size is today's intro. The checker changes in KL2.

## 5. Regions and geometry

Fixed by KL1 (`place`, see [motion verbs](../../motion-verbs.md#place-the-whole-picture)).

- Frame 1920×1080; every number below is multiplied by `unit = camera.width / designWidth`. Areas are shares of the current camera window; `place` never moves or widens the camera.
- Side margin: 5% of the width.
- With a title: the title band runs from 7% to 23% of the height, the body from 27% to 93%.
- Without a title: the body runs from 7% to 93%.
- The body layout is the same with or without a title. Only its area changes.
- Each region becomes one `FrameLayout`, measured by `measureLayout` (`ring` has its own ellipse in `verbs/place-ring.ts`, with a larger hub).

| Constant | Value |
|---|---|
| `TRACK_GAP` (between grid and column tracks, and title items) | 40 |
| `ITEM_GAP_MIN` / `ITEM_GAP_MAX` (items stacked in a column) | 24 / 64 |
| `MIN_TEXT` / `MIN_ICON` (smallest font / icon on the frame) | 20 / 48 |
| `DIM_OPACITY` | 0.3 |
| Overlap and cut-off tolerance (`pictureIssues`) | 5% of the smaller box / of a box |

Phase: KL1 (regions in `place`), KL2 (spec fields).

## 6. Layouts

Tier 1 layouts arrive in KL2 and KL4. Tier 2 layouts arrive in KL5.

| Layout | Geometry | Brief words that map here | Phase |
|---|---|---|---|
| `center` | one item centred in the body [size `hero`] | "one big", "alone", "in the middle", "headline", "the one thing to remember" | KL2 |
| `row` | grid 1×N, `widths` or equal, items centred in their cells | "side by side", "in a row", "left to right", "next to each other" | KL2 |
| `column` | grid N×1, `heights` or equal, a left-aligned block centred | "list", "bullets", "one under another", "top to bottom" | KL2 |
| `columns` | grid 1×N tracks (`widths`); each a nested flex column, top-aligned; an optional header first | "two/three columns", "left side … right side", "split into", "now, next, later" | KL2 (`headers` KL4) |
| `grid` | C×R tracks (`grid` or `rows`, `widths`, `heights`); `at` cells | "grid", "2 by 2", "quadrants", "tiles", "top-left", "corners" | KL2 |
| `sidebar` | grid of 2 tracks [25/75]: `main` centred on the left, large; items as a column on the right | "X on the left, details on the right", "keep X at the side", "rail" | KL2 |
| `ring` | `main` at the centre, items on an ellipse that follows the frame, the hub 1.3 times their scale, lines from `main` | "around", "hub", "at the centre", "ecosystem", "connected to" | KL2 |
| `sequence` | a row (or a column with `direction: down`), arrows between neighbours, optional numbers | "steps", "process", "then", "arrows", "pipeline", "numbered" | KL4 |
| `timeline` | a horizontal line across the middle of the body; items evenly spaced, caption above, label below | "timeline", "roadmap", "milestones", "quarters", "dates" | arrives in KL5 |
| `tree` | `main` top centre, items in a row below, elbow lines (`explain below`, `route: elbow`); one level | "org chart", "reports to", "hierarchy", "breaks down into" | arrives in KL5 |
| `compare` | 2 headed columns, a vertical divider, the left column revealed first | "before and after", "vs", "compared with", "pros and cons", "old way / new way" | arrives in KL5 |
| `sides` | `main` in the middle, `columns: inputs \| outputs` left and right, arrows in → main → out (`explain sides`) | "what goes in and what comes out", "inputs", "outputs", "feeds into" | arrives in KL5 |
| `cycle` | items on a circle, arrows between neighbours, last → first (`reshape cycle`) | "cycle", "loop", "repeats", "flywheel" | arrives in KL5 |

## 7. `via`

Phase: KL3. `via` moves the camera only. What follows is the key snapshot's normal layout.

- `in place` [default]: the camera stays.
- `zoom into X`: the others fade first, then the camera zooms onto X (`zoom`, `fadeFirst`). The layout is placed in the zoomed view.
- `move on`: the camera travels to fresh canvas on the right (`travel`). Listed elements on screen fly along. Unlisted ones stay behind on the canvas.
- `back`: the camera returns to the picture before the latest `zoom into` or `move on` (`zoom.return`, overview recall). Only `say` is allowed.

**After a zoom**, the ordinary fields give four variants. The examples leave out `say`: each needs 1 line for the zoom plus 1 per new item (1 with `reveal: together`).

Details inside: X is not listed, so it stays and the layout fills the free space below it.

```
### Key snapshot: face detection
- via: zoom into Face detection
- layout: row
- items: Find faces (scan-face), Group people (users), Name them (tag)
```

X as the title:

```
### Key snapshot: face detection
- via: zoom into Face detection
- title: Face detection
- layout: column
- items: Find faces (scan-face), Group people (users), Name them (tag)
```

X alone (emphasis):

```
### Key snapshot: the key part
- via: zoom into Face detection
- layout: center
- items: Face detection
- size: hero
```

X to the sidebar (today's `rail-detail`):

```
### Key snapshot: face detection
- via: zoom into Face detection
- layout: sidebar
- main: Face detection
- items: Find faces (scan-face), Group people (users), Name them (tag)
```

Back to the overview:

```
### Key snapshot: overview
- via: back
- say:
  - That is the whole library.
```

## 8. `others`

What happens to elements on screen that the key snapshot does not list.

| Value | Effect | Phase |
|---|---|---|
| `leave` [default] | they leave. This fixes the c02 overlap | KL1/KL2 |
| `keep` | they stay put; the layout uses the free space | KL2 |
| `dim` | they stay put at low opacity | KL4 |

Example: keep a logo in its corner while the rest changes.

```
### Key snapshot: next steps
- others: keep
- layout: column
- items: Pilot (flask-conical), Rollout (rocket)
```

## 9. Sizes, `grid` and `at`

Phase: KL2.

**`widths` and `heights`** are percentages, mapped to `fr` tracks (`{ fr: p }`, `LayoutTrack` in `types.ts`).

- One value per track: per column track (grid, columns, compare), per item (row), per grid row or `column` item (`heights`). A sidebar takes 2 values [25%, 75%].
- The values sum to 100, ±1.
- Each value is at least 10%. The checker clamps a smaller value to 10% and reports it.

**`grid: N columns`** sets the column count, N from 2 to 4. Without it, the count follows the item count: 2 items → 2, 3 → 3, 4 → 2, 5–6 → 3, 7–8 → 4. `rows` sets the rows directly. Rows of one length share their columns; rows of different lengths each share out the whole width.

**`at`** places items in named cells: `Label cell, …`. The cell is the last token of each entry:

```
top-left    top     top-right
left        center  right
bottom-left bottom  bottom-right
```

Corner names only → a 2×2 grid. Any other name → a 3×3 grid. Unplaced items fill the free cells in order.

Example, the c02 quadrants (big icons, no text, one by one):

```
### Key snapshot: departments
- title: none
- layout: grid
- items: Marketing (megaphone), Sales (handshake), Operations (settings), Finance (wallet)
- at: Marketing top-left, Sales bottom-left, Operations top-right, Finance bottom-right
- look: icon-bare · size: large
- say:
  - Marketing.
  - Sales.
  - Operations.
  - And finance.
```

## 10. Old patterns and what replaces them

`pattern:` is not part of v2 (user decision, 2026-12-11). This table is for rewriting the committed specs and for the checker's message ("`pattern` is gone; use `layout: …`"). `<main>` and `<items>` are the old fields. Until KL3, `zoom-into` and `rail-detail` keep working as they do today; then they go too.

| Pattern | v2 fields | Phase |
|---|---|---|
| `intro` | `layout: center` · `items: <main>` · `size: hero` | KL2 |
| `title-and-columns` | `title: <main>` · `layout: columns` · `columns` (or `items` as one column) · `lines: no` | KL2 |
| `grid-catalogue` | `layout: <arrange or grid>` · `items` | KL2 |
| `hub-and-spoke` | `layout: ring` · `main` · `items` · `lines: yes` | KL2 |
| `regroup-circle` | `layout: ring` · `main: <new hub>` · `main-look: icon-top` · `items: <shown items>` · `look: icon` · `reveal: together` | KL2 (look change KL1.4) |
| `text-boxes` | `layout: row` · `look: box` · `items` · `size: large` · `reveal: together` | KL2 |
| `text-to-containers` | `layout: row` · `look: container` · `items: <the boxes>` · `reveal: together` | KL2 |
| `boxes-side-by-side` | `layout: row` · `look: container` · `items: <boxes on screen, with their sub-items>, <main> [<items>]` | KL2 |
| `zoom-into` | `via: zoom into <main>` · `layout: row` · `items` · `reveal: together` | KL3 |
| `rail-detail` | `via: zoom into <main>` · `layout: sidebar` · `main: <main>` · `items` · `lines: no` | KL3 |

## 11. Roadmap (KL7)

Not in spec v2. KL7 writes these as roadmap entries:

- a footer region (the same region mechanism as title and body);
- free placement by coordinates;
- nested title regions;
- a sidebar on the right;
- `via: back` with a new title;
- enter and exit styles, and pacing;
- bars, funnel, badges.

## 12. What each phase delivers

| Phase | Delivers |
|---|---|
| KL1 (done) | the `place` verb; title and body regions; derived motion (move, enter, leave, keep, dim); look change on kept elements; containers (`inside`, `box`, `container`); the overlap and cut-off lint |
| KL2 | parser, formatter, layout registry, compiler, guide and revisions for the tier 1 layouts (`center`, `row`, `column`, `columns`, `grid`, `sidebar`, `ring`); `title`, `title-layout`, `widths`, `heights`, `rows`, `grid`, `at`, `others: keep`; the old patterns go, except the two below |
| KL3 | `via`: `zoom into`, `move on`, `back`; the old `zoom-into` and `rail-detail` go |
| KL4 | `look: stat`; item caption and status; `layout: sequence`, `numbers`, `direction`; `others: dim`; `headers`; one takeaway |
| KL5 | `timeline`, `tree`, `compare`, `sides`, `cycle`; sub-bullets |
