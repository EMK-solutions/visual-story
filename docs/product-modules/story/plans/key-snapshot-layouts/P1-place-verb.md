# KL1 — Engine: `place` verb (picture to motion)

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

`place` takes a whole picture (title region + body region), computes every box, and derives the motion from what is on screen now. KL2 compiles spec v2 to it. KL1 is engine only: the spec, the patterns and the existing verbs do not change.

Read first: [vocabulary](./vocabulary.md) §3, §5, §6, §8, §9 · [ADR-003](../../../../technical-architecture/adr-003-key-snapshot-picture.md) · `packages/story-core/AGENTS.md` · [motion verbs](../../motion-verbs.md). Code: `packages/story-core/src/` `layout.ts`, `nesting.ts`, `lint.ts`, `verbs/` (`builder`, `common`, `children`, `arrange`, `free-space`, `fade-first`, `regroup`, `boxes`, `explain`, `script`).

User decisions: unlisted elements leave (`keep` and `dim` are exceptions) · the title region is one level · old patterns are dropped in KL2/KL3, so **nothing existing is removed or changed here**.

Rules: story-core stays framework-free and deterministic. Files under 800 lines, functions under 50. No mutation, no `any`. Public API only through `src/index.ts`.

## Design

### Files (all new ones in `packages/story-core/src/verbs/`)

| File | Holds |
|---|---|
| `place-types.ts` | the types below, no logic |
| `place-size.ts` | natural size of an item in a form, smallest readable scale |
| `place-layouts.ts` | body geometry: one function per layout, `LAYOUT_RULES` |
| `place-regions.ts` | region areas, title geometry, free area beside kept elements |
| `place-plan.ts` | the diff: what is kept, new, leaving, staying |
| `place-forms.ts` | whole ↔ part changes |
| `place.ts` | the verb: turns the plan into stills |

### Types (`place-types.ts`)

```ts
export type PlaceLayout = 'center' | 'row' | 'column' | 'columns' | 'grid' | 'sidebar' | 'ring';
export type TitleLayout = 'row' | 'columns' | 'grid';
export type GridCell = 'top-left' | 'top' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';
/** How an element shows: the whole element, one part of it, or (a group) with room for its shown children / for all its children. */
export type PlaceForm = 'whole' | 'icon' | 'title' | 'box' | 'container';
export type OthersRule = 'leave' | 'keep' | 'dim';
export type PlaceReveal = 'one-by-one' | 'together';

export interface PlaceTitle { items: string[]; layout?: TitleLayout; scale?: number }
export interface PlaceBody {
  layout: PlaceLayout;
  items?: string[];                  // all layouts but `columns`; reveal order
  columns?: string[][];              // `columns`
  rows?: string[][];                 // `grid`, instead of `items`
  main?: string;                     // `sidebar`, `ring`
  widths?: number[];                 // percentages, one per column track
  heights?: number[];                // percentages, one per row track
  gridColumns?: number;              // `grid`: 1 to 4
  at?: Record<string, GridCell>;     // `grid`
  connect?: boolean;                 // lines main → items. ring: true, sidebar: false
  scale?: number;                    // largest item scale, of natural size. Default 1
  mainScale?: number;                // largest main scale. sidebar 1.25, ring 1
  inside?: Record<string, string[]>; // group or list id → its children that appear in this picture
}
export interface PlacePicture { title?: PlaceTitle; body?: PlaceBody; as?: Record<string, PlaceForm> }
export interface PlaceStep extends EnterFields, ExitFields, TypingFields {
  picture: PlacePicture;
  others?: OthersRule;   // default 'leave'
  reveal?: PlaceReveal;  // default 'one-by-one'
  lines: string[];       // one per beat, see Beats
  keys?: RevealKeys;
  titles?: string[];     // snapshot titles, one per line
  seconds?: number;
  ease?: TransitionEase;
}
```

Regions live under `picture` because other verbs and the lab use `title` on a step for the snapshot's title.

**How later phases extend it without changing the shape.** A new layout (`sequence`, `timeline`, `tree`, `compare`, `sides`, `cycle`) is a new `PlaceLayout` value, one `LAYOUT_RULES` entry and one geometry function, plus optional fields (`direction`, `route`, `headers`). Its lines come back through `links` (below), so arrows between neighbours need no new mechanism. `compare` and `sides` reuse `columns`. A footer is `picture.footer`. `via` needs nothing here: every box is computed relative to the current camera, so KL3 emits `zoom` or `travel`, then `place`. KL4's "highlight one" adds a layout value `stay`. Do not implement any of these now.

### Regions and sizes

All numbers are for the 1920×1080 frame; multiply by `unit = camera.width / frame.designWidth`. Areas are shares of the current camera window. `place` **never moves or widens the camera**.

| Constant | Value |
|---|---|
| Side margin | 5% of the width |
| Title band | 7% to 23% of the height |
| Body | 27% to 93% with a title, 7% to 93% without |
| `TRACK_GAP` (between grid and column tracks, and title items) | 40 |
| `ITEM_GAP_MIN` / `ITEM_GAP_MAX` (items stacked in a column) | 24 / 64 |
| `MIN_TEXT` / `MIN_ICON` (smallest font / icon on the frame) | 20 / 48 |
| `DIM_OPACITY` | 0.3 |

**Natural size** (`place-size.ts`): `naturalSize`, with two exceptions. A group with a room uses `roomSize` (export it from `boxes.ts`). A text that is unstyled or `style: 'title'` uses its estimated width with no minimum: export `textWidth(text, height)` from `children.ts` (the words + padding part of `statementSize`, which then calls it), heights 110 and 64. Form `icon` is the icon kind's base size; form `title` is the title part's text size.

**Smallest readable scale** (`smallestScale`): the largest of these over the element and its parts, using the part boxes of `compositeLayout`: a text needs `MIN_TEXT / (0.52 × its box height)`; an icon needs `MIN_ICON / its box width`; `shape`, `plate` and empty composites 0.3. Kinds whose HTML has fixed type cannot shrink, because the player keeps their font size: `stat`, `chip`, `detail`, `copy`, `chapter`, `lane`, `icon-label` (the raw kind, not the card), and text `style: 'body'`. They need `1 / min(unit, 1)`. An icon-label card comes out at about 0.6.

**Scale per item.** For each item, `fit` is the largest scale at which it fits its cell (all its neighbours in a stack included, with `ITEM_GAP_MIN`). Every body item gets the same scale, `min(scale ?? 1, smallest fit)`, so peers are equal. Exception: when `widths` (or `heights`) has unequal values, each column (or row) track gets its own scale, so a narrow column does not shrink a wide one. Tracks within 1 point of each other count as equal and share a scale (33, 33, 34; review round 1, P2). `main` always has its own scale. A kept body item takes the region's scale like its peers.

**Title size.** An item already on screen in the same form starts from its current box size; a new one from natural size × `title.scale ?? 1`. One factor of at most 1 shrinks them together to fit the band. So a title keeps its box exactly from picture to picture. Only when a wider view made it unreadable does it grow, to the smallest readable size.

**When it does not fit** (final scale below `smallestScale`, or no area left): throw. Message shape: `"place": 7 items do not fit in a column: "Billing" would be 58% of its size, the smallest readable is 60%. Use a grid or columns, or fewer items`. The advice per layout: row → "a grid or a column"; column → "a grid or columns"; columns, grid → "fewer items, wider columns or icons only"; ring, sidebar → "fewer items or icons only"; center, title → "a shorter text". `compileScript` adds the scene and step.

### Layouts

`row`, `column`, `columns`, `grid`, `sidebar`, `center` and the title build a `FrameLayout` with final item sizes as `width`/`height` and go through `measureLayout`. `ring` uses `fitShape` (export it from `regroup.ts`). Each region is its own `FrameLayout`; nothing is stored on `Snapshot.layout`.

| Layout | `FrameLayout` |
|---|---|
| `center` | grid 1×1; exactly one item |
| `row` | grid 1×N, columns `{ fr: width }` or equal; items centred in their cells |
| `column` | no `heights`: flex column, gap = `clamp((H − items) / (N + 1), ITEM_GAP_MIN, ITEM_GAP_MAX)`, in a box as wide as the widest item, the block centred in the area, items `align: 'start'`. With `heights`: grid N×1 fr tracks, the same centred box, items centred vertically in their track |
| `columns` | 1 to 4 tracks; each child is a flex column as above, centred across its track. One gap for all columns (from the tallest). All columns start at the same top; the tallest column is centred in the area |
| `grid` | C×R tracks, items centred in cells. C = `gridColumns`, or the longest row of `rows`, or by count: 1→1, 2→2, 3→3, 4→2, 5–6→3, 7 or more→4 |
| `grid` with `at` | only corner names → 2×2, else 3×3. Unplaced items fill the free cells in reading order |
| `sidebar` | 2 tracks [25, 75]; `main` centred in the left one; items as a `column` centred in the right one |
| `ring` | `fitShape(items, 'cycle', area, sizes, hub box at the centre)`: hub and items shrink together |

`LAYOUT_RULES: Record<PlaceLayout, { reads: readonly (keyof PlaceBody)[]; needsMain: boolean }>` drives `assertBody(body)`, which throws on: a field the layout does not read; missing or extra `main`; no items; both `items` and `rows`; `center` without exactly one item; `ring` with one item; `widths`/`heights` whose count differs from the tracks, sum is not 100 ± 1, or a value under 10; `at` naming an unlisted item, two items in one cell, more items than cells, or used with `gridColumns`/`rows`. `scale` and `inside` are read by every layout.

```ts
// place-layouts.ts
export interface ItemSpec { size: Size; min: number; name: string }
export interface PlacedBody { boxes: Record<string, ElementState>; links: Array<[from: string, to: string]> }
export function bodyIds(body: PlaceBody): { main: string | undefined; items: string[] }
export function assertBody(body: PlaceBody): void
export function placeBody(body: PlaceBody, area: Box, specs: Readonly<Record<string, ItemSpec>>, unit: number): PlacedBody
// place-regions.ts
export function regionAreas(camera: Camera, hasTitle: boolean): { title: Box; body: Box }
export function placeTitle(title: PlaceTitle, area: Box, specs: Readonly<Record<string, ItemSpec>>, unit: number): Record<string, ElementState>
export function freeArea(area: Box, taken: readonly Box[], gap: number): Box | null
// place-size.ts
export function itemSpec(draft: StoryDraft, id: string, form: PlaceForm, unit: number): ItemSpec
```

Geometry functions work on item ids. For forms `icon` and `title`, `place-plan.ts` moves the box to the part's id.

### The diff (`place-plan.ts`)

- **Listed** = title items, `main`, body items. They must be distinct, known, not strokes, and none may be part of another: a box's items go in `inside`.
- **On screen** = it shows (opacity over 0.01) **and** its box reaches into the current view (review round 1, P1). One helper, `isOnScreen`, decides it for listed and unlisted elements.
- **Kept** = listed and on screen, whole or as a detached part. **New** = the other listed ones. `applyVerb` lifts listed children out of their composite first (`actedOn`).
- **Others** = not listed, not a part or descendant of a listed element, top-level or detached, not a stroke, on screen and overlapping the camera window. Elements outside the view are never touched.
- A listed element that stands outside the view is **new**: it vanishes there in the settle still (which is made for it if need be), enters at its place and has its own line. So row [a, b], travel right, row [a, c] takes two lines.
- `leave`: they exit (`resolveExit`, default fade in place). `keep`: they stay put at opacity 1 (a dimmed element is restored). `dim`: they stay put at `DIM_OPACITY`. With `keep` and `dim`, each region uses `freeArea`: the largest band beside the others that intersect it, gap 5% of the view height. No band (null): throw `"place": no room beside "logo"; list it in the picture, or let the others leave`.
- A dimmed element that a later picture lists is kept and goes back to opacity 1.

`DIM_OPACITY` works in the player as it is: `Stage` and `Strokes` draw `opacity` directly, and an attached child multiplies its parent's. One builder change: in `withLinks`, a line takes the lower opacity of its two ends when that is under 1. Today's stills only use 0 and 1, so they do not change.

**Lines.** Links are elements `linkId(from, to)`; reuse `addLinks` (export it from `explain.ts`). `commitStill` draws any connector whose two ends show. So each `place` step puts every engine-made link (its id equals `linkId(fromId, toId)`) that this picture does not want into `draft.held`, and takes the wanted ones out. Two kinds it leaves alone: lines between two elements that stay, and lines whose two ends both stand outside the view. A held line retracts. `explain` may draw a retracted line again, and a recalled still (`returnTo`) releases the lines it shows. Connectors the script declares itself keep today's behaviour.

### Beats and stills

A **unit** is one thing that gets a beat: a new body item, or a child in `inside` that is not showing yet (right after its box). New title items and a new `main` are not units.

`lines.length` must be `max(1, units)` for one by one, and 1 for `together` or with no units. Otherwise throw, naming both counts.

All boxes are computed once, for the complete picture. Each still shows a subset, so nothing shifts during the reveal. Stills, in order:

| Still | When | What | Time |
|---|---|---|---|
| **fade**, interim, silent | a kept element goes from whole to a part | `fadeFirst` (0.6 s): its other parts fade in place, its kept part detaches; the others that leave fade too, unless the step sets an exit | `fade-first.ts` |
| **settle**, interim, silent | there are units, and something leaves, moves, resizes or changes form; or a listed element stands outside the view | leaving 0–0.4 · kept 0.2–1 · new title and new `main` 0.5–1 | 1.2 s, or 0.6 s when nothing moves; hold `FADE_FIRST_HOLD_SECONDS` |
| **beats** | always | one unit each, or all units with `staggerWindows`. `revealKind(keys)` | 1 s; together 1.8 s |

Without a settle still, the first beat carries it all. With units: new title and `main` 0–0.5, the first unit (or the staggered units) 0.35–1. Without units (only kept elements): leaving 0–0.4, kept 0.15–0.85, new title and `main` 0.55–1, 1.6 s. `step.seconds` sets the beats only. Lines keep the default draw and retract windows.

Entrance: `resolveEnter`, default rise in place; for `ring` and connected `sidebar`, pop from `main` (its final box). `typing` applies to new body texts in their beat (`withTyping`), texts inside a box included (`typedInside`), not to the title.

**Carrying states forward.** Each new still starts from the current one without the elements that have already left: drop a state with opacity ≤ 0.01 when it is top-level or its parent is not showing, and drop every element that exited in an earlier still of this step. Then an element that comes back enters normally (`parked` only fills missing states).

**Opening.** With no current still, `place` opens the story: everything listed is new, no settle, the camera is the full frame. `StoryScript.start` becomes optional; without it the first scene's first step must be `place`. Otherwise `ScriptError`: `start: the story opens with "start", or with a "place" step first`.

### Forms (`as`)

Default: an element on screen keeps its form; a new one enters `whole`. Element content never changes during a story, so a form only shows more or less of one composite.

| Change | How | Step |
|---|---|---|
| card whole → `icon` or `title` (also entering as a part) | as `regroup`: the part detaches and moves to the cell, the rest fades first | KL1.4 |
| part → `whole` | the part's own state is dropped, so it re-attaches; the card (hidden) is parked around the part, scaled to it, and grows out of it | KL1.4 |
| text → box: group as `title` → `whole`, `box` or `container`, and back | the same two changes on a group whose title child is the text | KL1.4 |
| `box` ↔ `container` | `draft.rooms`: `shown` ↔ `all` | KL1.5 |
| `icon` ↔ `title` directly | refused, with a message | — |
| icon backdrop, `icon-label` ↔ `icon-top`, a plain `text` element into a group | not possible: it needs a content change. See Deviations 4 | — |

### Containers

`place` handles groups itself, so KL2 does not mix two ways of laying out. The `boxes` verb stays for the old patterns. A group with `inside` children gets room `all`, so it has its final size from its first still and children appear in their place, hidden until their beat (`held`, as `grow` does for list rows). `box` sets room `shown`, `container` sets `all`. `inside` also works for a `list`. A child not named in any `inside` shows with its box, as today.

### Lint (`lint.ts`)

```ts
export interface PictureIssue { kind: 'overlap' | 'cut-off'; ids: string[]; /** 0 to 1 */ share: number }
/** `only`: report an issue only when it involves one of these ids. */
export function pictureIssues(elements: readonly Element[], still: Pick<Snapshot, 'states' | 'camera'>, frame: Frame, only?: ReadonlySet<string>): PictureIssue[]
/** Warnings for a whole project: its key snapshots. */
export function crowdedSnapshots(project: Project): string[]
```

- Works on world boxes of top-level and detached elements with opacity over 0.01 that overlap the camera window. Overlap = shared area inside the window over **5%** of the smaller box. Cut-off = over **5%** of a box outside the window.
- Exempt: strokes; `plate`, `lane` and `shape` (backdrops); an element and its own ancestor or descendant; a box that covers the whole window (zoomed into). `crowdedSnapshots` also skips cut-off for boxes less than half inside: neighbours left behind by a zoom or travel.
- `place` runs `pictureIssues` on the stills it made, except the fade still, with `only` = the listed elements on screen and those that stay (`keep`, `dim`; lead, after KL1.3), and throws. A staying element that only reaches out of the view is fine: a zoom leaves neighbours so. So it is in every generate → check loop through `compileScript`. Other verbs are **not** checked; `compile-script` prints `crowdedSnapshots` as warnings, exit code 0. No committed script, fixture or spec can start failing.

## Steps

Every step: `pnpm check` green. Regression guard for steps that touch `builder.ts`, `free-space.ts`, `children.ts`, `boxes.ts`, `regroup.ts` or `explain.ts`: compile every `apps/story/scripts/*.script.json` and every spec in `fixtures/specs.ts` before and after the change with a throwaway script; the project JSON must be identical.

### [x] KL1.1 Types and region geometry

- Files: new `place-types.ts`, `place-size.ts`, `place-layouts.ts`, `place-regions.ts` as designed, without forms (`itemSpec` supports `whole`, `icon`, `title`; rooms come in KL1.5). `children.ts`: `textWidth(text: string, height: number): number`, used by `statementSize`. `free-space.ts`: extract `largestBand(stage: Box, taken: Box, gap: number): { stage: Box; side: Side } | null`, used by `freeStage` and `freeArea`. `regroup.ts`: export `fitShape`. `index.ts`: export the types and `regionAreas`. No verb yet.
- Tests: `__tests__/place-layouts.test.ts` with a helper `__tests__/place-helpers.ts` (`cards(ids)` → icon-label script elements, `specsOf`, `noOverlap`, `insideArea`). Cases:
  - `regionAreas`: body 291.6–1004.4 with a title, 75.6–1004.4 without; a camera twice as wide and offset gives doubled, offset areas.
  - row of 3: centres at 370.7, 960, 1549.3, scale 1. Row of 5: equal sizes under natural. Row of 6 icon-label cards: throws and names the grid.
  - columns with widths 20/80 (1 and 2 cards): the left card 337.6 wide, the right ones 440; same top. Widths 50/50: one scale.
  - three uneven columns (1, 3, 2 items): shared top, tallest block centred, items left-aligned.
  - column of 3 with a title: gap 64, block centred. 6 fit, 7 throw. `heights: [50, 25, 25]` gives a double first track.
  - grid: default C for 2 to 8 items; `rows` [[a, b], [c]]; `at` with four corners → four quadrants; `at: { a: 'center' }` → 3×3 and the rest fills from top-left.
  - sidebar: main centred in the first 25% track, items in the second. Ring: 3 to 7 cards and 8 icons inside the body area with a title, nothing touches.
  - title: one text centred in the band; 3 items as row, columns and grid; an existing 704×224 box shrinks to the band's height and keeps its shape.
  - `smallestScale`: icon-label card about 0.6; `stat` 1; `detail` card 1.
  - `freeArea`: a logo in the top-left corner leaves the band below or right; nothing in the area returns it unchanged; a full area gives null.
  - `assertBody`: one case per rule.
  - every layout × 1 to 8 items, with and without a title: either throws, or no overlap and all inside the area.
- Docs: none. Acceptance: regression guard identical.
- Commit: `feat(story): place geometry, title and body regions (KL1.1)`. Parallel: no.

### [x] KL1.2 The verb: one beat, others, opening

- Files: new `place-plan.ts` (`planPicture(draft: StoryDraft, step: PlaceStep): PicturePlan`, with final boxes, kept, new, units, leaving, staying, links, moved ids) and `place.ts` (`place(draft: StoryDraft, step: PlaceStep): StoryDraft`). This step does `reveal: 'together'` and steps with at most one unit, with the settle still, timing, exits, `keep`, `dim`, carrying states forward and links for `ring` and `sidebar`. More units one by one: throw `not supported yet` (KL1.3 removes it). `as` and `inside` throw the same until KL1.4 and KL1.5.
  - `builder.ts` `withLinks`: a line's opacity is the lower of its ends when under 1. `explain.ts`: export `addLinks`.
  - `script.ts`: `VerbStep` member; `placeStep` schema, strict on `picture`, `title` and `body`, with the literal text `verb: z.literal('place')` in this file (the use-case checker parses it); cases in `actedOn` (title items, `main`, body items) and `runVerb`; `StoryScript.start?` optional with the opening rule in `compileScript`. `agentScriptSchema` keeps `start` required and its step union **without** `place`.
  - `index.ts`: export `place`, `PlaceStep` and its types.
- Tests: `__tests__/place.test.ts`:
  - kept elements move, new ones enter (park box on the previous still), unlisted leave; the c02 case (four icons, then a title + row) leaves no element of the first picture visible.
  - settle still: present, interim, silent when something leaves or moves and something is new; absent when nothing changes, and in an opening; the new item is hidden in it.
  - the same title in two pictures has an identical box; an opening hero element becomes the title and only shrinks to the band.
  - `keep`: a corner logo keeps its box and nothing overlaps it. `dim`: opacity 0.3, its line too; the next picture that lists it gives 1; the next with `keep` gives 1.
  - an element that left in the settle still of the previous picture re-enters in its new cell, not from where it last stood.
  - ring draws one line per item; the next picture without lines retracts them; a declared connector still draws.
  - a listed child leaves its box (detached) while the box leaves.
  - opens a story without `start`; a script with neither `start` nor a first `place` gives the `start:` issue.
  - after `travel` or `zoom`, boxes sit in the current camera window and the camera does not change; elements outside the view keep their state.
  - errors: wrong line count, unknown id, an id listed twice, a stroke listed; each with the `scenes.0.steps.1 (place):` prefix.
  - `agentScriptSchema` refuses `place` and a script without `start`.
- Docs: none yet. Acceptance: regression guard identical; check by hand that the lab still opens every existing script.
- Commit: `feat(story): place verb, derived moves, entrances and exits (KL1.2)`. Parallel: no.

### [x] KL1.3 Reveal one by one, typing

- Files: `place.ts` (beats loop, `keys`, `titles`, typing). Move the still builders to `place-stills.ts` if `place.ts` passes 400 lines.
- Tests: `__tests__/place-reveal.test.ts`:
  - title + 4 items in 2 columns: settle, then 4 beats; only the last is key; `keys: 'each'` makes 4 keys; the step's `interim: true` makes none.
  - every shown item has the same box in every beat (compare all stills). Same for a ring and a grid with `at`.
  - 2 kept + 2 new items in a row: the kept ones reach their final places in the settle still; 2 lines. Only kept: 1 line, 1 still.
  - new title + items with nothing on screen: the title shows in the first beat with the first item.
  - ring lines appear with their item. `together`: one line, staggered windows inside 0–1.
  - `typing`: a centred text has `typing: true` in its beat only; the title never.
  - `storylineOutline` gives one key snapshot with its interims grouped under it.
- Docs: none yet. Acceptance: no still between the first and last beat changes the box of an element that is already showing.
- Commit: `feat(story): place reveals items one by one in fixed cells (KL1.3)`. Parallel: no.

### [x] KL1.4 Look change of kept elements

- Files: new `place-forms.ts`: `formOf(draft: StoryDraft, id: string): PlaceForm | null` (null: not on screen), `shownId(draft, id, form): string` (the element's id or its part's, by `partId`), `fadingParts(draft, id, keep): string[]`, `boxAroundPart(draft, id, partId, part: ElementState): ElementState` (the composite at natural shape, scaled so the part's height matches, centres aligned, opacity 0). `place-plan.ts` and `place.ts` use them for the fade still, parking and dropped states. `regroup.ts`: export `descendants`.
- Tests: `__tests__/place-forms.test.ts`:
  - 5 icon-label cards in a grid → ring with `as: icon` and a new hub: fade still first (cards and labels 0, icons in place), then the icons on the ring, equal sizes, one line.
  - back to a row of whole cards: icons re-attach (no `detached`), cards and labels at opacity 1; at 10% of the move each card's box is around its icon, not where it last stood.
  - an element enters as `icon`, later becomes the title as `whole`.
  - icon-label card → `sidebar` main as `icon`, 250 px wide.
  - text → container: a group shown as `title`, then `whole`, then `title` again.
  - unlisted element in icon form leaves. No `as`: the form stays.
  - errors: `icon` on an element without one; `icon` → `title`.
- Docs: none yet. Acceptance: `stateAt` sampled at 10 points of each move gives finite boxes and no size jump between neighbouring samples over 40%.
- Commit: `feat(story): place changes the look of kept elements (KL1.4)`. Parallel: no.

### [x] KL1.5 Containers as body items

- Files: `boxes.ts`: export `roomSize` (no behaviour change). `place-size.ts`, `place-plan.ts`, `place.ts`: `inside`, forms `box` and `container`, children as units, `draft.rooms` and `draft.held`. `script.ts`: `revealedByGrow` also returns the children in every `place` step's `inside`.
- Tests: `__tests__/place-boxes.test.ts`:
  - two containers in a row, filled one by one: 2 boxes + 5 children = 7 lines; box sizes the same in every beat; children inside their box.
  - the `app-containers` story with `place`: `as: box`, then `container` (grows, title at the top), then filled; then a third box joins and the first two shrink to the same scale.
  - title + containers with widths 30/70. Boxes not listed next leave with their children.
  - `together` with `inside`: one line, every child visible.
  - a `list` with `inside` rows reveals its rows.
  - errors: `inside` child of another parent, or already showing; `container` on a card.
- Docs: none yet. Acceptance: `boxes.test.ts` unchanged and green; regression guard identical.
- Commit: `feat(story): place lays out and fills containers (KL1.5)`. Parallel: no.

### [x] KL1.6 Overlap and cut-off lint

- Files: `lint.ts` as designed; `place.ts` calls it and throws, for example `"place": "Sales" and "Manager" overlap by 34%`; `index.ts` exports; `scripts/compile-script.ts` adds `crowdedSnapshots` to its warnings.
- Tests: `__tests__/picture-lint.test.ts`:
  - 4% overlap passes, 6% fails; the same for cut-off.
  - exempt: child and parent, connector, plate, lane, shape, opacity 0, a box that covers the window, elements outside the view.
  - a detached part over another card fails. `only` hides a pair of two unlisted elements.
  - `crowdedSnapshots`: a hand-made project with the c02 overlap gives one message naming both; interims are skipped; a neighbour cut by a zoom is skipped.
  - `place` with `others: keep` or `dim` and two old elements that already overlap each other is refused, naming both. A picture that does not fit because of elements that stay names them.
  - all committed scripts and specs still compile.
- Docs: none yet. Acceptance: run `compile-script` on every file in `apps/story/scripts/`: all exit 0. List the warnings in the commit body; do not fix those scripts.
- Commit: `feat(story): overlap and cut-off lint for placed pictures (KL1.6)`. Parallel: no.

### [x] KL1.7 Demo script and docs

- Model: sonnet
- Files: new `apps/story/scripts/place-layouts.script.json` (no `start`), one scene per group:
  1. *Opening*: `center`, a text at `scale: 1.6`, typed.
  2. *Title and columns*: the text becomes the title; 3 cards in 2 columns, widths 30/70, one by one.
  3. *Quadrants*: no title, `grid` with `at` in the four corners, `as: icon`, one by one; everything earlier leaves. Then the same four as a ring of icons around a new hub, then one of them whole as the title over a `column` of three.
  4. *Sidebar*: one card as `icon` in the sidebar, 3 items on the right.
  5. *Keep and dim*: a logo icon in the top-left cell of a grid, then `others: keep` with a column of 2, then `others: dim` with one short text in `center`.
  6. *Containers*: 2 groups as `box`, then `container`, filled one by one.
- Tests: `__tests__/place-demo.test.ts`: the script compiles, `crowdedSnapshots` is empty, `offFrameConnectors` is empty, and the number of key snapshots is the number of `place` steps.
- Docs: `motion-verbs.md`: a `place` row in the verb table; a section "`place`: the whole picture" (regions and constants, layouts, others, beats and interims, forms, containers, what it refuses); the "any element a step does not name holds" sentence gets the `place` exception; `compile-script` warnings; Code and Tests tables. `vocabulary.md` §5: the constants; §3 `look` row: which look changes work (the Forms table); §12 KL1 row. `element-library.md`: one line on forms under nesting. `packages/story-core/AGENTS.md`: `lint.ts` and `verbs/` rows. Root `AGENTS.md` Feature map: the motion verbs row gets `place*.ts`, `lint.ts` and the new tests. `roadmap.md`: the KL row says KL1 is done, the row stays `InProgress`. **`script-authoring-guide.md` does not change**: the script-writing model does not get `place`; it is the compile target of spec v2.
- Acceptance: `compile-script` prints OK without warnings. By hand in `/lab?script=place-layouts` (story app, run from this worktree), with a screenshot per key snapshot: nothing overlaps or is cut; the title does not move between pictures that share it; items do not shift during a reveal; dimmed cards are still recognisable; labels fade before icons gather; cards grow out of their icons.
- Commit: `docs(story): place demo script and motion verb docs (KL1.7)`. Parallel: no.

## Risks and edge cases

- **Fixed-type kinds** (`stat`, cards with a body) cannot shrink, so 4 KPI stats in a row are refused today (4 × 420 + gaps is over 1728). KL4.1 should make the player scale their text.
- **A title taken from a shrunk card stays small**, because the title keeps its size (vocabulary §3). If the KL2 trial shows it looks wrong, let a title grow to natural size.
- **Text widths are estimates** (0.56 em per letter). Long statements get a wide box and may be refused in a narrow column. Texts in a `column` line up on the left only with `style: 'title'`; KL2 should emit that style for text items in lists.
- **A dimmed card's label** turns light below 50% card opacity (`onPaper` in `Stage.tsx`). Check it by hand in KL1.7.
- **An element hidden in the still just before** (by an older verb, or by a one-still `place`) has a hidden state there, and `parked` does not replace it. If the next still brings it back, it flies in from where it last stood. Accepted.
- **Long labels** are still cut with an ellipsis inside cards; the lint does not see that.
- The settle still adds about 1.6 s of silence per picture that rearranges and adds. The old title pattern did the same. Pacing is KL7.
- In a one-step picture that follows a custom exit (`exitTo: left`), leavers sit outside the view at opacity 1; the plan ignores elements outside the window.

## Deviations from the master plan

All accepted on 2026-12-11 (user: "continue with auto-accepted mode of your recommendations").

1. **One more step: containers (KL1.5).** KL2 replaces the box patterns with `look: box` and `container`, and the `boxes` verb has no title region, widths, grid or leaving elements. Doing it in `place` now is small (rooms and held children exist) and avoids a second layout path in KL2. The lint becomes KL1.6, demo and docs KL1.7.
2. **The zod schema and registration move from KL1.1 to KL1.2**, so no commit has a verb that does nothing.
3. **Two `FrameLayout`s, one per region**, not one for the picture, and `ring` does not use `measureLayout` (it has no grid form). `stageIn` is not used: its margin is 10%, the vocabulary says 5% and 7%.
4. **Look change is limited to showing the whole composite or one part, and `box` ↔ `container`.** Element content is fixed for a story, so `icon-label` → `icon-top`, a different icon backdrop (`icon` → `icon-bare`), or a plain `text` element into a box would need an engine change. Recommendation: do not build it. KL2 looks ahead over the spec, creates an element as a card or group when any later picture needs it, and its checker refuses the rest with a plain message. One visible effect: a kept `icon-label` in the sidebar shows its round icon, not a bare one.
5. **`start` becomes optional** when the first step is `place`. The vocabulary lets the first key snapshot use any layout (KL2), and `start` cannot do that.
6. **`place` refuses instead of zooming out** when content does not fit. Other verbs widen the camera, which makes text small without telling anyone.
7. **The script-writing model does not get `place`** (`agentScriptSchema`, authoring guide). Otherwise KL1 would change today's script generation.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (phase-reviewer, Opus; range 79f6f82..c8a8b48)

2 blocking, 6 nits, 2 plan questions. Old scripts compile byte-identical; about 50,000 random `place` steps showed no other failure. Everything goes into one fix step (KL1.fix).

| # | Kind | Finding | Decision |
|---|---|---|---|
| 1 | blocking | Sidebar with equal `widths` scales its items as if they were `main` | fix |
| 2 | blocking | Lines `place` removes stay blocked for later verbs, and lines outside the view are removed too | fix |
| 3 | nit | A box listed next to its own children shows them too early | refuse a picture that lists an element and its descendant |
| 4 | nit | A dimmed line flashes brighter as it retracts | fix |
| 5 | nit | The title of an entering box inflates | fix only if old output stays identical |
| 6 | nit | `others: keep` treats backdrops as obstacles | fix |
| 7 | nit | Misleading refusal for a title in a widened view | fix |
| 8 | nit | `typing` skips texts inside a box | support it |
| P1 | plan | "On screen" meant two things | an element outside the view counts as new: it enters and has its own say line (lead, auto-accept) |
| P2 | plan | Thirds written as 33, 33, 34 counted as uneven | tracks within 1 point of each other are equal (lead, auto-accept) |

All ten are fixed in `fix(story): place review fixes (KL1.fix)`. Finding 5 changed the JSON of old `boxes` scripts, so only `place` uses it (`CommitOptions.isParkedInRoom`).

### Round 2 (re-review of 4ec9f09)

All ten points of round 1 hold. One new blocking finding, two nits.

| Kind | Finding | Outcome |
|---|---|---|
| blocking | The items of a box already on screen showed in the silent settle still, before their beat (side effect of fix 5) | fixed as the reviewer proposed and tried: only boxes the previous still lacks are laid out in their room; test added |
| nit | Tracks within 1 point were grouped by order, so a run such as 19, 20, 21 split | fixed, test added |
| nit | A child listed as its icon, from a box outside the view, leaves the rest of its card behind; seen only if the camera goes back | open, look at it with `via: back` (KL3) |
