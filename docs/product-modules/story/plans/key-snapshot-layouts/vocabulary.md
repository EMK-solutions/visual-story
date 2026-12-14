# Spec v2 vocabulary (key-snapshot layouts)

> Status: InProgress — KL1 to KL5 are built; each section names the phase that delivered it

Decision: [ADR-003](../../../../technical-architecture/adr-003-key-snapshot-picture.md) · Plan: [master plan](./master-plan.md) · Today's spec: [spec guide](../../storyboard-spec-guide.md)

This is the reference for spec v2. KL1–KL5 implement these names; **all five are built**, and the parser, the checker and the layout registry (`packages/story-core/src/layouts/catalogue.ts`) follow this file. The guide the model reads is [storyboard-spec-guide.md](../../storyboard-spec-guide.md). A later change to a name is a plan deviation, not an implementer choice.

A model is shown every word of it: the JSON schema, the guide and the parser share the same lists.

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

`AI Media Library` was the opening element, so it moves up into the title band and keeps its size. `via: in place` and `others: leave` are the defaults, so that line may be left out.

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
| `Label` | 1 to 3 words (a sentence is allowed in `center` or the title; at most 80 characters, and a card holds about 25 letters). A label stands for one element: the same label twice is allowed only in different columns, rows or boxes, otherwise it is an issue. An element on screen is named word for word, without regard to case | today |
| `icon` | a Lucide name, as today | today |
| `tone` | `accent`, `warning`, `negative`, `positive`, as today | today |
| `status` | `done`, `in-progress`, `todo`, `blocked`, also as the chip shows them (`In progress`, `To do`): a chip with that word. A `warning` or `negative` tone on the item gives the chip a flag in that tone. It stands at the right end of a card, and under the label in a card too narrow for that. Not in a box or a title, nor on a `stat`. It holds for the whole story; one given in a later key snapshot comes with a say line of its own | KL4 (done) |
| ` — caption` | a smaller second line of at most 40 letters: a role, a price, a date, what a number counts. With `icon-label`, `icon-top`, `text` and `stat`, not in a box or a title. One caption for the whole story; it may come in a later key snapshot, with one say line per new caption or one for all. A caption with a comma stands in quotes | KL4 (done) |
| `[a, b]` | sub-items: children inside a `box` or `container` (one level deep, at most 6). A sub-item its box no longer lists leaves; a box listed without any keeps what it holds, and one that shrinks to its title (a container in the title, or `look: text`) loses it for good. A sub-item that is later a box by itself is a new element | KL2 (done); with `look: text` in `column`, `columns`, `sidebar` or `compare`: smaller points under the item, KL5 (done) |

**Quotes.** A label that holds `( ) [ ] | , — ·`, starts with `#` or is the word `none` is written in double quotes: `"Faster, cheaper" (zap)`. The formatter adds quotes only where needed, and a `"` inside a label is not supported. A comma inside a number (`10,000 visitors`) splits nothing. ` · ` separates fields only outside quotes, and a `say:` line is taken as it stands. `at: "Faster, cheaper" left` accepts a quoted label too. The old rule that a label may hold no syntax characters is gone. (KL2.)

Examples: `Dana Kim (user) — Head of Operations`, `Billing (credit-card, warning, blocked)`, `Findings (search) [Slow onboarding, Unclear pricing]`.

## 3. Fields

Default in brackets. "Reads" lists the layouts that act on the field. The checker refuses a field that its layout does not read.

| Text key / JSON | Values | Reads | Phase |
|---|---|---|---|
| `title` / `title` | `none` [none]. One item: a label on screen moves into the title band and keeps its size (scaled down only to fit the band); a new label becomes a title text (`icon-label` when it has an icon). 2+ items: laid out by `title-layout` | all | KL2 (done) |
| `title-layout` / `titleLayout` | `row` [row]: natural sizes, centred · `columns`: equal tracks · `grid`: 2 columns | title with 2+ items | KL2 (done) |
| `layout` / `layout` | a layout from section 6 [`center` for 1 item, `row` for 2–4, `grid` for 5+] | — | KL2, KL4, KL5 (done) |
| `main` / `main` | one item: ring hub, sidebar rail, tree root, sides system | ring, sidebar, tree, sides | KL2, KL5 (done) |
| `main-look` / `mainLook` | a look [sidebar: `icon-bare` at large size; ring: its own look, a new hub `icon-top-circle`; tree, sides: `icon-label`] | ring, sidebar, tree, sides | KL2, KL5 (done) |
| `items` / `items` | body items, in reveal order | all but columns, compare, sides | KL2 (done) |
| `columns` / `columns` | items per column, columns split by `\|`; 1–4 columns | columns, compare (2), sides (inputs \| outputs) | KL2, KL5 (done) |
| `headers` / `headers` | one label per column, or per row of a `grid` with `rows`: a label alone, without icon or caption. A header has no say line; it comes with the first new item of its column or row | columns, grid, compare | KL4, KL5 (done) |
| `rows` / `rows` | items per grid row, rows split by `\|` (uneven allowed: each row is centred and shares out the whole width, so a short row has larger items; with `grid` or `widths` the rows share their columns) | grid | KL2 (done) |
| `grid` / `gridColumns` | `N columns`, N 2–4 [by item count: 2→2, 3→3, 4→2, 5–6→3, 7–8→4] | grid | KL2 (done) |
| `widths` / `widths` | percentages, one per column track (grid, columns, compare) or per item (row, sequence); sidebar 2 values [25%, 75%]; `column`, and `sequence` with `direction: down`, 2 values: the list and the empty side | row, column, columns, grid, sidebar, sequence, compare | KL2, KL4, KL5 (done) |
| `heights` / `heights` | percentages, one per grid row or `column` item | grid, column | KL2 (done) |
| `at` / `at: [{label, cell}]` | `Label cell, …` (section 9) | grid | KL2 (done) |
| `via` / `via` | `in place` [default] · `zoom into <label on screen>` · `move on` · `back` | all | KL3 (done). JSON: `via` (`in-place`, `zoom-into`, `move-on`, `back`) and `zoomInto`, the label |
| `others` / `others` | `leave` [default] · `keep` · `dim` | all | KL2, KL4 (done) |
| `look` / `look` | as today, for body items; also re-looks a kept element, within the limits of the forms table below (icon-label → icon, text → box). `stat`: the label is a number and counts up while its line is spoken (`1.2M`, `$40`, `14 min`), the caption says what it counts; it mixes with no other look while it is on screen. Two equal numbers in one picture need a word in the label (`12 hires`). `box` (label centred in a box), `container` (label as the box title, contents below) | all | KL1, KL2, KL4 (done) |
| `size` / `size` | `hero`, `large`, `normal`, `small`, as today | all | today; default `normal` (`center`: `hero`; a `row` of 3 to 5 items: `large`), see section 9 |
| `bigger` / `bigger` | one label on this picture: an item, `main` or a title item. It and all it holds is drawn about 1.5 times as large as it would be among its peers, which make room | all, with at least two elements | KL3 (done) |
| `reveal` / `reveal` | `one by one` [default] · `together` · `typing` (a `center` item with look `text`) | all | KL2 (done) |
| `lines` / `lines` | yes/no. Defaults: ring [yes], tree [yes, elbow], sequence [yes, arrows], sidebar [no], timeline [yes], sides and cycle [yes, arrows] | ring, tree, sequence, sidebar, sides, cycle | KL2, KL4, KL5 (done) |
| `numbers` / `numbers` | yes/no [no]: a round badge with the place in the list, on `icon-label`, `icon-top` and `text`, not on a box. An item that stays keeps its number, so the order stays too | sequence, column | KL4 (done) |
| `direction` / `direction` | `across` [default] · `down` | sequence | KL4 (done) |
| `say` / `say` | one line per beat (section 4) | all | KL2 (done) |

**Default looks.** Without `look`, a new item gets a look from its icon and its place: with an icon, `icon-label` (four or more in a `row` without `widths`, five or more in a `tree` and the steps of a `sequence` across, when all have one, labels have at most 23 letters and none of them becomes a box or `icon-label` while it stays: `icon-top`, with the icon beside the label in a later list or where the label is larger by it, as no look is written); without one, `text` in `center`, in the title and as `main`, and a card without an icon in other body places (never a made-up circle). A new `main` of a sidebar shows its icon alone, bare (without an icon, its text); a new `main` of a ring is `icon-top-circle`; a kept `main` keeps its form. A kept item without `look` keeps its form, except a title item that showed only its icon, which shows its label again, and the element of a `zoom into` as the `main` of a sidebar, which shows its icon alone (`main-look` says otherwise). An element that becomes the title keeps its icon, beside its label also when it was `icon-top`; `look: text` in that key snapshot shows its words only, unless it was `icon-top` and the title writes its icon again. A box becomes its label. The ring and sidebar defaults are in the registry (`defaults.mainLook`). `icon-label-left` is gone. Looks beyond the first three exist: `icon-top`, `icon-top-circle`, `icon-top-outline` (big icon, label below), `icon-bare` (the icon alone). A look that needs an icon is refused for an item without one (`"Sales" has look icon-bare but no icon`).

**One element, one icon and tone.** The first icon or tone given counts everywhere. A different one while the element stays on screen is an issue; a missing one on a later mention is fine.

**Which look changes work (KL1, `as` in `place`).** Element content is fixed for a story, so a look change only shows more or less of one composite, or changes a group's room:

| Change of a kept element | Works | How |
|---|---|---|
| card whole → `icon` or `title` (also entering as a part) | yes | the other parts fade first, the part detaches and moves to its cell |
| part → `whole` | yes | the part re-attaches and the card grows out of it |
| group's title text → `whole`, `box` or `container`, and back | yes | the same two changes on the group |
| `box` ↔ `container` | yes | the group's room: children shown so far ↔ all children |
| `icon` ↔ `title` directly | refused | show `whole` in a picture between |
| icon backdrop, `icon-label` ↔ `icon-top`, a plain text into a group | no | needs a content change. The cast looks ahead and creates the element in the look it needs, or refuses with a plain message (`"Search" is icon-label in 1.1 and can't become icon-top while it stays on screen; use one look for both`) |

## 4. Say lines and opening

**Say lines** for a key snapshot:

- 1 line if `reveal: together`, else one line per new body item, where a box brings in all its sub-items at once. Two more counts are accepted: one per item and per sub-item, and one per sub-item where a new box enters with its first;
- a new `main` (ring, sidebar) may have a line of its own before those; it then enters by itself;
- at least 1 line in total (a picture with nothing new takes 1, or none, see below; so does a `back` that shows the earlier picture as it was). A draft without lines gets the label of the one new thing as its line; with several new things it is sent back;
- a picture of what is on screen already (no `via`, nothing new, not `others: dim`) may have no say line: it passes in about a second, as a plain `back` does;
- with `zoom into`, `move on` or `back`, one more line may come first: it is spoken during the camera move. Without it the move is silent and the first line starts as the first item appears. A new `main` takes that line itself;
- `via: back` that lists nothing takes exactly 1 line.

**A line that goes on (`+`).** A row with `-` is a line: something new is shown. A row with `+` goes on with the line before it: the picture stays while this is said. Each row is a speech segment of its own, but a line with its `+` rows counts as **one** line in the rules above.

```
### Key snapshot: checkout
- layout: center · items: Checkout (shopping-cart)
- say:
  - The new checkout had the biggest effect.
  + Before, one in three customers left without paying.
  + Now it is one in five.
```

The line for a camera move may go on in the same way. The camera moves during the first segment, the view it arrived at rests during the others, and the new item comes with the next `-` line:

```
- via: zoom into Shelves · items: One order
- say:
  - and to see what we found there,
  + and what it costs us every day,
  - let's walk through one single order.
```

A `+` needs a space after it, a `say` line before it, and words. In the spec's data and in the JSON of a model the rows are one `say` string with line breaks. A model may keep such breaks in a revision; in a new draft they are refused for now, as the guide does not explain them yet.

An element is **on screen** only if it is visible and inside the current view. A listed element that is still on the canvas but outside the view (the camera has moved on) counts as new: it enters at its place and needs its own line. Example: `a, b`, the camera moves right, then `a, c`: two lines.

Kept elements move in the first beat. A key snapshot that only repeats the one before it is an issue, and so are two or more in a row that each add one item to the same picture (put all items in one key snapshot; boxes are exempt).

**Opening.** The first key snapshot may use any layout (KS6 item 9). An opening `center` with one item at `hero` size is today's intro. The old "open with an intro" check is gone (KL2). Only a `via` needs an earlier picture.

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
| `DIM_OPACITY` | 0.4 (`DIM_SURFACE_OPACITY` 0.55 for cards, numbers, lists and boxes, whose words stand on a fill) |
| `LOOSE_LABEL` (with a `size`: largest label of a loose text or an `icon-top` card) | 56 with `normal`, 72 with `large` and `hero` |
| `LARGEST_LABEL` (largest label of a tile) | 72 |
| `LARGEST_ICON` (largest icon with a `size`) | 360 |
| `WIDE_TRACK` (a column of `widths` this much wider than the narrowest: an item in it may take the 72 px label) | 1.3 |
| `ALONE_FILL` (share of the frame an element alone after a zoom fills) | 0.35 `small`, 0.5 `normal`, 0.65 `large`, 0.8 `hero` (the default) |
| Overlap and cut-off tolerance (`pictureIssues`) | 5% of the smaller box / of a box |

Phase: KL1 (regions in `place`), KL2 (spec fields).

## 6. Layouts

Tier 1 layouts came in KL2 and KL4, tier 2 layouts in KL5: all thirteen are built. The registry in `layouts/catalogue.ts` holds, per layout, the picture, these brief words, the fields it reads and its defaults.

| Layout | Geometry | Brief words that map here | Phase |
|---|---|---|---|
| `center` | one item centred in the body [size `hero`] | "one big", "alone", "in the middle", "headline", "the one thing to remember" | KL2 (done) |
| `row` | grid 1×N, `widths` or equal, items centred in their cells | "side by side", "in a row", "left to right", "next to each other" | KL2 (done) |
| `column` | grid N×1, `heights` or equal, a left-aligned block centred | "list", "bullets", "one under another", "top to bottom" | KL2 (done) |
| `columns` | grid 1×N tracks (`widths`); each a nested flex column, top-aligned; an optional band of headers on top | "two/three columns", "left side … right side", "split into", "now, next, later" | KL2, `headers` KL4 (done) |
| `grid` | C×R tracks (`grid` or `rows`, `widths`, `heights`); `at` cells | "grid", "2 by 2", "quadrants", "tiles", "top-left", "corners" | KL2 (done) |
| `sidebar` | grid of 2 tracks [25/75]: `main` centred on the left, large; items as a column on the right | "X on the left, details on the right", "keep X at the side", "rail" | KL2 (done) |
| `ring` | `main` at the centre, items on an ellipse that follows the frame, the hub 1.3 to 1.7 times their scale, lines from `main` | "around", "hub", "at the centre", "ecosystem", "connected to" | KL2 (done) |
| `sequence` | a row (or a stack with `direction: down`), arrows between neighbours, optional numbers; without a `look`, items that all have icons are `icon-top` across and `icon-label` down; about 5 steps across, 6 down | "steps", "process", "flow", "arrows", "pipeline", "numbered" | KL4 (done) |
| `timeline` | a horizontal line across the middle of the body; items evenly spaced, caption above, label below | "timeline", "roadmap", "milestones", "quarters", "dates" | KL5 (done) |
| `tree` | `main` top centre, items in a row below, elbow lines (`explain below`, `route: elbow`); one level | "org chart", "reports to", "hierarchy", "breaks down into" | KL5 (done) |
| `compare` | 2 headed columns, a vertical divider, the left column revealed first | "before and after", "vs", "compared with", "pros and cons", "old way / new way" | KL5 (done) |
| `sides` | `main` in the middle, `columns: inputs \| outputs` left and right, arrows in → main → out (`explain sides`) | "what goes in and what comes out", "inputs", "outputs", "feeds into" | KL5 (done) |
| `cycle` | items on a circle, arrows between neighbours, last → first (`reshape cycle`) | "cycle", "loop", "repeats", "flywheel" | KL5 (done) |

## 7. `via`

Phase: KL3 (done). `via` moves the camera only. One rule holds for every value: listed and on screen stays, without a say line; not listed leaves; listed and not on screen is new, with a say line. What follows is the key snapshot's normal layout.

- `in place` [default]: the camera stays.
- `zoom into X`: the camera moves close to X while the others fade, in one move (`zoom` with `fill`). The layout is placed in the zoomed view. Not listed, X is the title. With nothing listed at all, X shows alone: the zoom itself is the key snapshot, X fills the frame (`ALONE_FILL`), and all say lines are spoken over it. It takes a second step only when X has to look different.
- `move on`: the camera travels to fresh canvas on the right (`travel`). Listed elements on screen fly along (`carry`). Unlisted ones stay behind on the canvas. It needs something to show. With one more say line and nothing on screen that comes along, the line waits for the title or `main`; without those the first item enters with it and goes on with its own line.
- `back`: the camera returns to the picture before the latest `zoom into` or `move on` (the `back` verb). With only `say`, that picture is shown as it was; without a line too, in silence: 1.5 s at the end of a story, else so short that the next word comes after about 2.5 s, at most 3. With a body, it lists the whole picture, changed. With only `say`, a `title`, `look`, `size` or other field that asks for another picture is refused, as it would do nothing. After a zoom inside a zoom, each `back` returns one step.
- A pinned element goes along with every move (`zoom into`, `move on`, `back`) and need not be listed, until a picture removes it: `others: leave` written out on the move, or a picture without a move that does not say `others: keep`. Pinned is what one key snapshot placed alone in a named cell of a `grid`, other than `center`, such as a logo in a corner. Where nothing is pinned, `others: keep` is refused on `zoom into` and `move on`.

**After a zoom**, the ordinary fields give four variants. The examples leave out `say`: 1 line per new item (1 with `reveal: together`), and 1 more if the zoom has a line of its own.

Details inside: X is not listed, so it becomes the title and the layout fills the space below it.

```
### Key snapshot: face detection
- via: zoom into Face detection
- layout: row
- items: Find faces (scan-face), Group people (users), Name them (tag)
```

The same, with the title written out:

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

X to the sidebar (the old `rail-detail`):

```
### Key snapshot: face detection
- via: zoom into Face detection
- layout: sidebar
- main: Face detection
- items: Find faces (scan-face), Group people (users), Name them (tag)
```

X alone needs no `layout` either: `via: zoom into Face detection` and a say line.

When X is a box, its sub-items may be listed next to it: X then shows as its label, as the title or as `main`. A sub-item that is drawn in another way here than in its box (with sub-items of its own, as a box, over its label) is another element with the same icon and tone, so the overview keeps its picture.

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
| `leave` [default] | they leave. With a `via`, a pinned element stays unless `leave` is written out | KL1/KL2 |
| `keep` | they stay put; the layout uses the free space | KL2 |
| `dim` | they stay put at low opacity. **A highlight**: when all that is listed is on screen already, the picture before shows again as it was, and what is not listed goes dim. It takes one say line; of the other fields only `bigger` works. A caption can name its element. To show all bright again, list the whole picture. With something new listed it is a picture of its own, and what was there stays dim beside it | KL4 (done) |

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
- Each value is at least 10%. A smaller value is refused with a message (`5% in widths is too small; give every column at least 10%`), not clamped. A write like `0.2, 0.8` is turned into percentages by the draft's `normaliseDraft`; no other slip is fixed silently.

**`grid: N columns`** sets the column count, N from 2 to 4. Without it, the count follows the item count: 2 items → 2, 3 → 3, 4 → 2, 5–6 → 3, 7–8 → 4. `rows` sets the rows directly. Rows of one length share their columns; rows of different lengths each share out the whole width.

**`at`** places items in named cells: `Label cell, …`. The cell is the last token of each entry:

```
top-left    top     top-right
left        center  right
bottom-left bottom  bottom-right
```

Corner names only → a 2×2 grid. Any other name → a 3×3 grid. Unplaced items fill the free cells in order. `top left` with a space is accepted. Two items in one cell, an unknown label, and `at` together with `rows` or `grid` are refused.

**The corner rule.** A `grid` with `at` that holds exactly one item puts it against the edges its cell names: `top-left` the top and left edge of the body area, `top` the top edge, centred. With more items each stays centred in its cell. This is how "the logo shrinks into the bottom-right corner" works: a grid with one item, then a key snapshot with `others: keep`, or one with a `via`. A draft that lists a `small` element of a corner again in its cell after a camera move would make it a tile; it is read as staying in its corner (`withKeptCorners` in `verbs/spec-tidy.ts`).

**Size.** `size` (`small`, `normal`, `large`, `hero`) gives the items a share of the largest scale that fits, within limits. Without it nothing grows over its natural size. The room always decides when it is tight, and `size` and `scale` do not go together.

| `size` | Share of the largest that fits | Smallest | Largest | Default of |
|---|---|---|---|---|
| `small` | 0.5 | 0.7 | 0.9 | |
| `normal` | 0.92 | 1 | 1.5 | every layout except `center` and a `row` of 3 to 5 items |
| `large` | 1 | 1 | 1.75 | a `row` of 3 to 5 items |
| `hero` | 0.85 in `center`, else 1 | 1 | 2 | `center` |

A sidebar's `main` follows the `large` row whatever the size, and one that is an icon alone fills its column up to 440 px; a ring's hub follows its items (1.7 or 1.5 times their scale while they keep their natural size, else 1.3 or less). The title does not read `size`: it keeps its size from picture to picture. It is never smaller than the largest label below it, except below a `hero`: new in its band it grows for them, and once there it limits them. The same table is `SIZE_RULES` in `verbs/place-layouts.ts`. In a `row`, `grid` or `columns` loose texts, icons and `icon-top` cards may grow over the largest scale, up to the sizes of section 5. Each row of `rows` of different lengths takes its own scale. An icon with its label as a title with nothing below it is as large as a title in words.

**One bigger.** `bigger` names one element. Its column and row get 1.5 times the share (in a list its own part of the height), and it is drawn 1.5 times as large as an item with its natural shape would be; the others keep one common size and give up room only when they must. When a peer could not be read any more, it is 1.35 or 1.2 times; when that does not fit either, the checker says so. In a ring the items make room for a larger hub, down to 0.6 of their size. A title grows in its band, and what is below stays as it was. It is no property of the element: the next key snapshot without the field shows it in its ordinary size, as a move. The code is `verbs/place-lead.ts`. That holds for a title too: a title that stays goes back to its ordinary size, and one large item does not make the title above it larger.

**A label that left and comes back.** It is the same element only when it is drawn the same way (kind and text size); otherwise it is a new one with the same icon and tone, so that a later key snapshot does not change the picture the label left. A text that stays on screen keeps its element, and is as large as the texts beside it, in a list or a row, whatever other key snapshots make of it.

**Shape.** Cards and boxes get the shape of their cells (`verbs/spec-fit.ts`), so a row or a block of columns fills about 88% of the frame's width and its type is as large as the labels allow. For elements that stand together in cells of one size, the compiler looks for the largest scale (`normal` aims at 1.25 and stops at 1.5, `large` 1.5 and 1.75) at which every label fits on one line. When one line stays under the aim, labels of several words take two lines. Tiles in a `row` or `grid` are up to 0.55 times as high as wide, cards in a box up to 0.42; a tile without an icon centres its label. In a large cell the content of a tile or a box grows with it as long as every label fits on one line: up to a type size of 72 px (57 px under a title), the icon in proportion, before the share of the table above is taken. Cells of another size, such as a row with fewer items, have their own size. One item in the first of several `rows` is a strip: as wide as the longer row below it, and as flat as its content, so the type fills about 30% of its height. Cards and boxes are shaped anew in every key snapshot, from what that one shows (a box: the sub-items it has by its end), so what a later one adds never changes the size, type or line breaks of an earlier picture; the card or box changes shape on the way. A caption has one line or two in each picture by itself. A loose text has its line breaks from the first picture it shows in, unless a later one could not be read on one line. Cards in a `column` are at least 560 px wide. `size: small` keeps the natural shape below. A grid centres a last row that is not full.

**Card width.** Cards with no cell to fill keep their natural shape: cards of one kind that stand together share a width chosen from the widest label: one-row cards `168 + text` (without an icon `56 + text`), between 440 and 690 px; icon-top cards `48 + text`, between 320 and 530 px. A label over 25 letters (icon-top: 23) is refused (`"…" is too long for a card; use at most 25 letters, or look text`).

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

`pattern:` is not part of v2 (user decision, 2026-12-11). This table was used to rewrite the committed specs (done in KL2.6) and is the source of the checker's message (`pattern "title-and-columns" is gone; use title: … with layout: columns`, in `GONE_PATTERNS` in `verbs/spec-check.ts`). `<main>` and `<items>` are the old fields. Since KL3 no pattern is left: the checker answers `the pattern zoom-into is gone; write "via: zoom into <X>" and a layout`.

| Pattern | v2 fields | Phase |
|---|---|---|
| `intro` | `layout: center` · `items: <main>` · `size: hero` | KL2 (done) |
| `title-and-columns` | `title: <main>` · `layout: columns` · `columns` (or `items` as one column) · `lines: no` | KL2 (done) |
| `grid-catalogue` | `layout: <arrange or grid>` · `items` | KL2 (done) |
| `hub-and-spoke` | `layout: ring` · `main` · `items` · `lines: yes` | KL2 (done) |
| `regroup-circle` | `layout: ring` · `main: <new hub>` · `main-look: icon-top` · `items: <shown items>` · `look: icon` · `reveal: together` | KL2 (done) (look change KL1.4) |
| `text-boxes` | `layout: row` · `look: box` · `items` · `size: large` · `reveal: together` | KL2 (done) |
| `text-to-containers` | `layout: row` · `look: container` · `items: <the boxes>` · `reveal: together` | KL2 (done) |
| `boxes-side-by-side` | `layout: row` · `look: container` · `items: <boxes on screen, with their sub-items>, <main> [<items>]` | KL2 (done) |
| `zoom-into` | `via: zoom into <main>` · `layout: row` · `items` · `reveal: together` | KL3 (done) |
| `rail-detail` | `via: zoom into <main>` · `layout: sidebar` · `main: <main>` · `items` · `lines: no` | KL3 (done) |

## 11. Roadmap (KL7)

Not in spec v2; see [Layouts, later](../../roadmap.md#layouts-later) in the roadmap:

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
| KL2 (done) | parser, formatter, layout registry, compiler, guide and revisions for the tier 1 layouts (`center`, `row`, `column`, `columns`, `grid`, `sidebar`, `ring`); `title`, `title-layout`, `widths`, `heights`, `rows`, `grid`, `at`, `others: keep`; the old patterns go, except the two below; values under 10% in `widths` and `heights` are refused; revisions: `notApplied` entries carry `partly`, and a failed attempt's issues are kept per attempt |
| KL3 (done) | `via`: `zoom into`, `move on`, `back`; the old `zoom-into` and `rail-detail` go |
| KL4 (done) | `look: stat`; item caption and status; `layout: sequence`, `numbers`, `direction`; `others: dim`; `headers`; one takeaway |
| KL5 (done) | `timeline`, `tree`, `compare`, `sides`, `cycle`; points under an item |

## 13. Revisions from notes

Phase: KL2 (done). `reviseStoryboardSpec` (`verbs/revise-spec.ts`) works on the JSON draft and keeps the rules of the [spec guide](../../storyboard-spec-guide.md).

- A note is either carried out or listed in `notApplied`, never both. An entry is `{ where, partly, reason }`. `partly: true` means the rest of the note was carried out and the reason names what was not; `partly: false` means nothing of it was done.
- When the field a note needs is in an approved key snapshot, the note goes to `notApplied`. The check asks once about an element that only stays from an approved key snapshot (`others: keep`) and is then listed among the items of the noted one; the same answer again stands, as the note may ask for it.
- The check refuses a key snapshot that changed although all its notes are in `notApplied` with `partly: false`, and a revision that changed nothing although an entry says `partly: true`. A change of its say lines does not count when an earlier key snapshot changed what is new in it, and a part may be carried out in another key snapshot.
- A spec that does not compile is refused before the model is called. Audience and takeaway are carried over.
- `via` is compared like the other fields. A `back` that lists nothing shows its overview, so a note on the overview changes it too: the revision is not refused, and the lab asks for a new approval of that `back`. A note on the picture of a `back` lists the whole picture there; the overview stays.
- A key snapshot whose items changed order must move its say lines with them (`staleLineIssues`).
- Writing a default out (`size: normal`, `others: leave`, a layout's default `reveal`) is no change, except `main-look`: its default is for a new main. The defaults come from the registry (`layoutEntry(...).defaults`).
- Every failed attempt of a draft or a revision keeps its issues (`attemptIssues`), so a test report can group them by message.
- Approved key snapshots keep their picture, and scenes without notes too. What counts is what the audience sees and hears (`verbs/spec-compare.ts`): labels, looks, icons, tones, sub-items, places, size, reveal (not when one thing is new at most), say lines, and the shape it is drawn in: content is fixed for the story, so a later key snapshot that turns a card into a box changes the earlier ones too, and is refused while one of them is approved. A name given to a key snapshot or scene that had none is no change. Writing out a look an element already has is allowed; a look that comes in from an earlier key snapshot is not, and the message says to write the old look out. The lab carries an approval over by the same rule (`unchangedKeySnapshots`).
- Removing a later key snapshot can be refused too: an element has one content for the whole story, so an approved earlier picture may have got its icon, its shape or its size from the later one. The message names that picture.
- A change to an earlier picture can change the say lines of the next one (an item that was kept becomes new); if that next picture is approved, the revision cannot pass and the model should list the note in `notApplied`.
