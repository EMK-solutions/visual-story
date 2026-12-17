# P5 — Diagrams, move presets, view anchor; reference set, part 2

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

P5 adds the parts of spec v3 that P3 and P4 left out, then writes the other six stories of the [reference set](../../frame-areas/migration.md#first-wave-the-v3-reference-set-proposed) with them:

- **diagrams** as leaf contents (`flow`, `timeline`, `tree`, `hub`, `cycle`, `in-out`), placed by spec v2's pure geometry, with their lines;
- **`Element.anchor: "view"`**: an element that stands still on screen while the camera moves;
- **move presets** `walkthrough`, `pin` and `dim`, the **compact look** in `aside` and `nav`, and the **lit entry** of a `nav` or `aside`;
- the **title morph** in a header (gap G7), and the other open gaps of P4 (G2, G5, G6, G9, G10, G11, G12);
- **six reference stories**: rows 5, 6, 8, 9, 10 and 12.

Rules to follow:

- [root AGENTS.md](../../../../../AGENTS.md): coding standards, testing, git, *Before you finish*;
- [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md): pure, framework-free, public API only through `src/index.ts`, tests in `src/__tests__/` that import by relative path;
- in `apps/story`: the `@/` alias for `src/`, at most `../../`; components hold no server code.

The concept: [README.md](../../frame-areas/README.md) (section 5: what the engine does today), [terms.md](../../frame-areas/terms.md) (Diagrams, Move presets, Roles), [ADR-008](../../../../technical-architecture/adr-008-frame-areas.md). The engine as built: [P3-areas.md](./P3-areas.md) (decisions D1 to D15). The reference set so far: [P4-reference-set.md](./P4-reference-set.md) (E1 to E6, authoring rules, harness, *Gaps for P5*).

What earlier phases left:

- **P3**:
  - the areas engine in `packages/story-core/src/areas/`;
  - `ROLE_FACTS` already holds the facts reserved for P5: `anchoredToView` (header, nav, footer), `compactLook` (nav, aside), `lightsCurrent` (nav), `presetTarget` (aside: walkthrough; footer: pin), `zoomTarget` and `leads` (main);
  - `areas/schema.ts` refuses a `diagram` entry with "diagrams are not built yet".
- **P4**:
  - `assembleFreeStory`, the registry `FRAME_AREA_STORIES`, the compile script `apps/story/scripts/frame-areas.ts`, the harness `apps/story/src/lib/server/__tests__/frame-areas.test.ts`;
  - stories 7 and 11 write `opacity` by hand where `dim` belongs (G6);
  - story 11 swaps two title elements (G7).
- **Lessons of the P4 review that bind this phase:**
  - the checks must agree with what the player draws: cut-off is measured per letter (`lineEms × textFont`), a label in a panel is at least 56 high as seen;
  - a step does not tune numbers until a check passes when the picture looks wrong: the lead checks every story by eye in the player before the merge;
  - answers without areas, and spec v2, stay byte-identical: box demos (`apps/story/src/components/box-demos/`), the v2 answers (`apps/story/use-cases/v2/`), the replay tests (`packages/story-core/src/fixtures/replay-specs/`).

Not in this phase: the camera `zoom` preset (`zoomTarget`) and the check that one element leads (`leads`). Neither is in the master plan's P5; they stay unused facts until the P6 guide asks for them. Row 5 writes its camera by hand.

## Design

### Decisions

| # | Decision | Why |
|---|---|---|
| F1 | **Diagrams reuse spec v2's `placeBody`** (`verbs/place-layouts.ts`) in the leaf's box: `flow` → `sequence`, `timeline` → `timeline`, `tree` → `tree`, `hub` → `ring`, `cycle` → `cycle`, `in-out` → `sides`. Spec v2's code is not changed | ADR-008: diagrams reuse the layout geometry. `placeBody` is pure, checks the counts and the readable sizes, and throws a `"place": …` error that becomes a fault |
| F2 | **The lines of a diagram come from its ids, not from the geometry**: flow and timeline join each item to the next; cycle also joins the last to the first; tree and hub join `main` to each item; in-out joins each input to `main` and `main` to each output. `lines` picks the look: `arrows` (straight, head at the end), `line` (straight, no head), `elbow` (elbow route, no head), `none`. Defaults: flow `arrows`, timeline `line`, tree `elbow`, hub `none`, cycle `arrows`, in-out `arrows` (terms.md) | The geometry's links join parts (`<stop>-dot`) that free elements do not have; one rule for all six is easier to read and to test |
| F3 | **Lines are drawn by the engine** like backdrops (D12): a `connector` element per line with the id spec v2 gives it (`linkId`: `a--b`, `a--b--line`, `a--b--elbow--line`), tone `neutral`. A line is seen only when both its ends are seen, in step pictures too | One id per line across pictures, so a line that stays does not blink; the reveal never shows a line to an item that has not arrived |
| F4 | **`anchor: "view"` is resolved in the timeline**, not at compile time. During a move, an anchored top-level element blends its two ends as shares of their cameras (where it is seen), and the blend is placed through the camera of that moment. `stateAt`, `blendSnapshots` and so the player, step mode, apps/web and motion-lint all get it. In `apps/story`, Stage.tsx draws what `stateAt` and `blendSnapshots` return; since review round 1 it draws elements with `anchor: "view"` and their parts in a layer above every world element (`view-layer.ts`), keeping the order inside each layer | A compiled box can follow the camera only for `glide` on a straight path; `settle` and `arrive` lag the resize (`lagClock`), and a timing window of the element breaks it too. In the timeline the element stands still for every ease and path, and the checks (motion-lint uses `stateAt`) see what the player draws |
| F5 | **The engine sets `anchor: "view"`** on a top-level element of a free answer when a move changes the camera and, in every such move, each end where the element is seen places it in a leaf whose role has `anchoredToView` (header, nav, footer), pins it to a corner, or draws it as the backdrop of such a leaf. An answer's own `anchor` wins | Moves where the camera does not change are the same in both spaces, so they do not count: an element may move from `main` into the footer and then stand still while the camera moves (row 6). Projects without camera moves (all of P4, the box demos, v2) are unchanged |
| F6 | **`dim` and `lit` are per picture**, not carried: `dim: { ids }` fades the named elements, `dim: { keep }` fades every seen element of the `main` and `section` leaves except the named ones (the terms.md meaning), `lit: "<id>"` fades the other entries of the `nav` or `aside` leaf that holds the id. Faded means opacity `min(own, 0.55)`, unless the picture's `states` writes the element's `opacity` | One value for every fade (0.55 is what story 11 writes by hand, and above the 0.5 at which the checks count an element as seen); per picture, like `states`, so a picture says what it shows |
| F7 | **The compact look** applies to panels (elements with a size of their own, `KnownSizes`) in a `nav` or `aside` leaf that come from a leaf of another role, and to pinned panels. Such a panel is redrawn as its first icon child and its first text child in a row, 110 high, as wide as its words need; its other children are hidden. Other kinds (icon, text, figure, card) keep their look | "Icon and short label" (terms.md), measured with the same letter widths as the cut-off check, so a compact label is never cut. A panel first placed in an aside keeps its own look (a note card beside the main content) |
| F8 | **`walkthrough: { ids, to? }`** writes the target leaf's contents (`column`, packed at the top, gap 16) and times the move into the picture: the items that move go one after another, what enters the picture comes after them. The detail in `main` is the writer's own contents; the current entry is lit with `lit` | The preset is the part that is the same every time: the list moving into the aside one by one. What `main` shows differs per story |
| F9 | **`pin: { ids, to? }`**: `to` is a `footer` or `aside` leaf or a corner (`top-left`, `top-right`, `bottom-left`, `bottom-right`). Omitted: the first footer, else the first aside, else `bottom-right`. A pin to a leaf adds the ids to the leaf's contents; D8 keeps them. A corner pin stays in the following pictures of the chain until a picture places the id. Pinned panels take the compact look | terms.md: "an element goes to a footer, a corner or an aside and stays" |
| F10 | **The title morph: `texts: { "<id>": "<words>" }`** on a picture changes the words of a text in a `header` leaf. The engine makes a version of the element (`<id>--text-2`, `--text-3`, …; the element itself for its own words), places it where the element was, and crossfades the two in place (old 0 to 0.5, new 0.3 to 0.8) | An element's words are part of the element, not of a picture, and the player draws `content.text`; versions keep the player unchanged and follow D12's naming |
| F11 | **G5 (named columns) is not built.** The P6 guide says to write the grid when columns keep their names across pictures | Writing the grid is two lines and already names every column (P4 story 3); a `names` field would be a second way to say the same |
| F12 | **Row 6 is one story** with the words of `kl3-06-move-on-keep-goal`: the goal is pinned to the footer, then the camera moves from source to source while the header and the footer stand still. The corner pin of `kl2-17-leftovers-logo-corner` is covered by unit tests; the story's player group lists both old use cases | migration.md asks for row 6 "as one". The words of one use case cannot speak the other's |
| F13 | **Row 10 speaks new words**, written in this phase (`apps/story/frame-areas/fa-launch-review.narration.md`), from the content of the launch review fixture (`packages/story-core/src/fixtures/chapters.ts`). `FrameAreaStory` takes `words` (a path) instead of `gallery`; such a story has no gallery version | `chapters-rail` has no gallery pattern and its demo words describe the demo ("The card draws in…") |
| F14 | **Row 9 has no nested 2 × 2 team**: the words have no segment for it. Nesting is exercised by rows 3, 4, 7 and 11 | A picture nobody speaks about would be invented |
| F15 | **Row 12 is a story of free pictures with world boxes**: a first scene without areas (`states` only), then pictures whose only area is a `header` (`["header", "."]`) over a hall written in `states`, which the camera tours; the header stays and is anchored | Areas are laid out in the camera's window, so a camera move is seen only on elements that are not placed by areas. This is what a free picture with a header that stays means |
| F16 | **A title card** (decided in P5.7): a text alone in a `main` leaf that is the whole view (the picture has no other leaf) has a line of `TITLE_CARD_LINE = 200` (`areas/roles.ts`; used by `loneTextBox` in `areas/leaf-fit.ts`, called from `areas/contents.ts`), still one line and capped by the leaf and the words' width. Other lone texts keep their role's line (110; 88 in a nested header) | Story 8's `p1` ("Our story" alone) covered 9% of the frame at 110, below the coverage minimum of 12%, and no knob of the authoring rules could clear it. No P4 story has a lone text in a whole-view `main` |

### Module layout and import rule

New files in `packages/story-core/src/`:

| File | Exports | Step |
|---|---|---|
| `free/steps.ts` | `stepPictures` (moved from `free/helpers.ts`) | P5.0 |
| `free/timing.ts` | `timedTransitions` (moved from `free/helpers.ts`) | P5.0 |
| `areas/diagram.ts` | `DIAGRAM_DEFAULT_LINES`, `diagramIds`, `diagramLines`, `diagramBoxes`, `DiagramLine` (and re-exports `DIAGRAMS`, `DiagramName`, `DIAGRAM_LINES`, `DiagramLines` from `types.ts`) | P5.1 |
| `anchor.ts` | `toView`, `fromView`, `MoveCameras` | P5.2 |
| `areas/anchor-fields.ts` | `viewAnchors` | P5.2 |
| `areas/fade.ts` | `FADED_OPACITY`, `readDim`, `readLit`, `DimSpec`, `fadedStates` | P5.3 |
| `areas/compact.ts` | `COMPACT_HEIGHT`, `compactSize`, `compactIds`, `compactChildren`, `CompactHistory` | P5.4 |
| `areas/walkthrough.ts` | `readWalkthrough`, `WalkthroughSpec`, `withWalkthrough`, `walkthroughTiming` | P5.4 |
| `areas/pin.ts` | `PIN_CORNERS`, `PinCorner`, `readPin`, `PinSpec`, `pinTarget`, `withLeafPins`, `cornerBoxes`, `cornerFaults` | P5.4 |
| `areas/texts.ts` | `textVersionId`, `textVersions`, `TextVersions`, `withTextVersions` | P5.5 |
| `areas/stat-widths.ts` | `withSharedStatWidths` | P5.6 |

The rule of P3 for imports into `areas/` grows by these files, and only these (they are pure and spec v2 does not change because of it):

- `../verbs/place-layouts` (`placeBody`), `../verbs/place-size` (`itemSpec`, `ItemSpec`), `../verbs/place-types` (`PlaceBody`, `PlaceSize`), `../verbs/geometry/types` (`PlaceLink`, type only), `../verbs/explain` (`linkId`), `../verbs/builder` (`startStory`): diagrams (P5.1);
- `../verbs/letters` (`lineEms`), `../verbs/children` (`textFont`, already allowed): the compact look (P5.4);
- `../verbs/stat-size` (`measureStat`): G12 (P5.6);
- `../anchor`: never (the timeline reads `anchor.ts`; `areas/anchor-fields.ts` only sets the field).
- `../camera` (`cameraOrFrame`): `areas/anchor-fields.ts` compares the two cameras of a move (P5.2).

`free/helpers.ts` stays under 300 lines: each new field is read and applied in its own module and called from `expandSnapshot` or `expandFreeScene` with a line or two.

### P5.1 Diagrams

```ts
// areas/types.ts (diagram.ts re-exports these four)
export const DIAGRAMS = ['flow', 'timeline', 'tree', 'hub', 'cycle', 'in-out'] as const;
export type DiagramName = (typeof DIAGRAMS)[number];
export const DIAGRAM_LINES = ['arrows', 'line', 'elbow', 'none'] as const;
export type DiagramLines = (typeof DIAGRAM_LINES)[number];

// areas/diagram.ts
export const DIAGRAM_DEFAULT_LINES: Readonly<Record<DiagramName, DiagramLines>> =
  { flow: 'arrows', timeline: 'line', tree: 'elbow', hub: 'none', cycle: 'arrows', 'in-out': 'arrows' };

/** One line of a diagram: the connector the engine draws. */
export interface DiagramLine { id: string; fromId: string; toId: string; arrow: 'end' | 'none'; route?: 'elbow' }

/** The ids a diagram places, in reading order: flow, timeline, cycle `ids`; tree, hub `[main, ...ids]`; in-out `[...inputs, main, ...outputs]`. */
export function diagramIds(entry: DiagramContents): string[];
/** Its lines (F2), ids by `linkId(from, to, { arrow, route })`. */
export function diagramLines(entry: DiagramContents): DiagramLine[];
/** The boxes of a diagram in a leaf (F1), or the fault; `where` and `leaf` name it in the fault. */
export function diagramBoxes(entry: DiagramContents, leaf: Box, input: { elements: readonly Element[]; sizes: KnownSizes; unit: number; where: string; leafName: string }):
  { boxes: Record<string, Box>; lines: DiagramLine[]; fault?: string };
```

```ts
// areas/types.ts (change)
export interface DiagramContents {
  diagram: DiagramName;
  /** flow, timeline, cycle: the items in order. tree, hub: the items below or around `main`. Not for in-out. */
  ids?: string[];
  /** tree: the element at the top; hub: the one in the middle; in-out: the one between inputs and outputs. */
  main?: string;
  inputs?: string[];
  outputs?: string[];
  /** Omitted: the diagram's default (F2). */
  lines?: DiagramLines;
  /** flow only. Omitted: across. */
  direction?: 'across' | 'down';
  /** As spec v2's `size`. */
  size?: 'small' | 'normal' | 'large';
}
export type AreaContents = ArrangedContents | FreeContents | DiagramContents;
export const isDiagramContents = (contents: AreaContents): contents is DiagramContents => 'diagram' in contents;
```

`areas/types.ts` cannot import from `diagram.ts` (diagram imports types); the constants `DIAGRAMS` and `DIAGRAM_LINES` therefore live in `types.ts` and `diagram.ts` re-exports them.

Schema (`areas/schema.ts`): `entrySchema` returns a `diagramSchema` for an entry with `diagram`: a strict object with the fields above (`ids`, `inputs`, `outputs` as `idList()`, `main` a non-empty string), refined so that:

| Diagram | Needs | Refuses | Fault text (after `${at}: `) |
|---|---|---|---|
| flow, timeline, cycle | `ids` | `main`, `inputs`, `outputs` | `a ${diagram} lists its items in "ids".` / `a ${diagram} has no "${field}".` |
| tree, hub | `main`, `ids` | `inputs`, `outputs` | `a ${diagram} needs "main" and "ids".` / `a ${diagram} has no "${field}".` |
| in-out | `main`, `inputs`, `outputs` | `ids` | `an in-out needs "main", "inputs" and "outputs".` / `an in-out has no "ids".` |
| any but flow | — | `direction` | `only a flow has a "direction".` |
| all | — | an id in two of `main`, `ids`, `inputs`, `outputs` | `"${id}" is listed twice.` |

An unknown `diagram` value: `` `${at}: "diagram" must be one of ${DIAGRAMS.join(', ')}.` `` The old fault "diagrams are not built yet" is gone.

Placement (`diagramBoxes`):

1. Specs per id: an id with a `KnownSizes` entry (a panel) gets `{ size: { width: w × unit, height: h × unit }, min: 0.3, name: id }`; any other gets `itemSpec(startStory({ id: 'diagram', elements }), id, 'whole', unit)`.
2. The body: flow `{ layout: 'sequence', items: ids, direction? }`; timeline `{ layout: 'timeline', items: ids }`; tree `{ layout: 'tree', main, items: ids }`; hub `{ layout: 'ring', main, items: ids }`; cycle `{ layout: 'cycle', items: ids }`; in-out `{ layout: 'sides', main, columns: [inputs, outputs] }`; each with `size` when given.
3. `placeBody(body, leaf, specs, unit)`; the `x`, `y`, `width`, `height` of each returned box. A thrown `Error` → `{ boxes: {}, lines: [], fault: `${where}: contents.${leafName}: ${message without a leading '"place": '}` }` (the counts of spec v2 hold: flow at least 2, timeline 2 to 7, tree 2 to 6 below `main`, hub at least 2, cycle 3 to 8, in-out 1 to 5 a side).
4. `lines: diagramLines(entry)`.

Through the engine:

- `areas/contents.ts`: `idsOf` returns `diagramIds` for a diagram; `leafBoxes` calls `diagramBoxes`; `Placement` gets `lines: DiagramLine[]` (all leaves, in leaf order).
- `areas/needs.ts`: a diagram needs nothing for `auto` tracks (`undefined`, as `slots`).
- `areas/continuity.ts`: `without` of a diagram returns `null` when any of its ids is placed elsewhere (a diagram is carried whole or not at all).
- `areas/drawn.ts`: `DrawnParts` gets `lines: Record<string, { fromId: string; toId: string }>`; new `withLines(parts, lines)` adds a connector element `{ id, tone: 'neutral', content: { kind: 'connector', fromId, toId, arrow, ...(route ? { route } : {}) } }` and the state `LINE_STATE = { x: 0, y: 0, width: 0, height: 0, opacity: 1, draw: 1 }` per line. `resolvePicture` calls it with `placement.lines`; the reserved-name fault covers line ids too.
- `free/steps.ts` (`stepPictures`): in a step picture, a line whose `fromId` or `toId` is waiting gets `{ ...LINE_STATE, opacity: 0, draw: 0 }`.
- `areas/move-timing.ts`: `LINE_WINDOWS = { leaving: { start: 0, end: 0.35 }, entering: { start: 0.6, end: 1 } }` (the values of `RETRACT_WINDOW` and `DRAW_WINDOW` in `verbs/builder.ts`) and `lineTiming(before, after, lineIds)`: a line seen after and not before gets `entering`, seen before and not after gets `leaving`. `free/timing.ts` adds it to the derived timing (D11), after `areaMoveTiming` and before the helpers', the stagger's and the model's own.
- `oneByOneSteps` reads `stored` ids, so a revealed tree brings `main` first, then the items; an in-out its inputs, `main`, its outputs.

### P5.2 The view anchor

```ts
// types.ts (change), in Element:
  /** `view`: during a move it stands still on screen while the camera moves (F4). Omitted: `world`. Top-level elements only. */
  anchor?: 'world' | 'view';

// anchor.ts
/** A state as shares of a camera's window: where it is seen. Fields other than the box are kept. */
export function toView(state: ElementState, camera: Camera): ElementState;
/** The inverse: shares of a window back to world units. */
export function fromView(state: ElementState, camera: Camera): ElementState;
export interface MoveCameras { from: Camera; to: Camera; now: Camera }
```

- `validate.ts`: `elementSchema` gets `anchor: z.enum(['world', 'view']).optional()` (without it `parseProject` drops the field); `nestingIssues` adds `` `element "${id}": "anchor" is for top-level elements; a child follows its parent` `` for a child with `anchor`.
- `nesting.ts`: `NestedMove` gets `cameras?: MoveCameras`. In the top-level branch of `blendNested`, when `element.anchor === 'view'` and `move.cameras` is set: `fromView(between(a && toView(a, cameras.from), b && toView(b, cameras.to), t, motion, fade), cameras.now)` with `a`, `b` the two ends as today (after `endsOf`), then `stripDetached`. Children keep following their parent, so they stand still with it.
- `timeline.ts`: one helper `moveCameras(project, from, to, progress, ease): MoveCameras` (the `cameraOrFrame` of both snapshots and `interpolateCamera` at `progress`). `boxesAt` passes `cameras` in a transition segment; `cameraAt` uses the same helper for `now`, so both always agree; `blendSnapshots` passes `cameras` with the progress it already uses (`move.reverse ? 1 - clock : clock`).
- `src/index.ts`: `export { fromView, toView, type MoveCameras } from './anchor';`.
- A hold needs nothing: a picture's boxes are already in its own camera.

`areas/anchor-fields.ts`:

```ts
/**
 * F5: the elements of an expanded free scene with `anchor: "view"` where the engine sets it. `anchoredIn(snapshotId, id)`:
 * the picture (a step picture counts as its picture) places the id in a leaf whose role is `anchoredToView`, pins it to a
 * corner (P5.4), or draws it as the backdrop of such a leaf.
 */
export function viewAnchors(input: {
  elements: readonly Element[];
  snapshots: readonly Snapshot[];      // expanded, with states and camera
  transitions: readonly Transition[];  // expanded; a `via` gives one move per pair
  frame: Frame;
  anchoredIn: (snapshotId: string, id: string) => boolean;
}): Element[];
```

An element gets `anchor: 'view'` when all of these hold: it has no `parentId`; the answer gave it no `anchor`; at least one move has two different cameras (`cameraOrFrame`, compared field by field) with the element seen (opacity above 0) at one end at least; and at every end where it is seen in such a move, `anchoredIn` holds. `expandFreeScene` calls it after the transitions are timed; `anchoredIn` comes from the `done` map (`picture.leafOf` and the leaf's role, `picture.drawn.backdrops` and the area's role, and from P5.4 `picture.pins`).

### P5.3 `dim` and `lit`

```ts
// areas/fade.ts
export const FADED_OPACITY = 0.55;
export type DimSpec = { ids: string[] } | { keep: string[] };
export function readDim(value: unknown, where: string, known: ReadonlySet<string>): { dim: DimSpec | null; faults: string[] };
export function readLit(value: unknown, where: string, known: ReadonlySet<string>): { lit: string | null; faults: string[] };
/**
 * The states of one picture (or of a step of it) with `dim` and `lit` applied (F6). `written`: the snapshot's own `states`
 * (an `opacity` written there wins); `picture`: its areas, null without areas.
 */
export function fadedStates(states: Readonly<Record<string, ElementState>>, input: {
  dim: DimSpec | null; lit: string | null; written: Readonly<Record<string, ElementState>>;
  picture: ResolvedPicture | null; where: string;
}): { states: Record<string, ElementState>; faults: string[] };
```

Rules:

- `dim` is an object with exactly one of `ids` and `keep`, each a non-empty list of known ids. Faults: `` `${where}: "dim" is { "ids": [ … ] } or { "keep": [ … ] }.` ``; `` `${where}: dim names elements that do not exist: ${list}.` ``; `{ keep }` without areas: `` `${where}: dim "keep" needs areas; name the elements to fade with "ids".` ``
- `{ ids }` fades those ids. `{ keep }` fades every element of a `main` or `section` leaf of the picture (`picture.leafOf` and the leaf's role) that is not in `keep`.
- A diagram line whose two ends are faded is faded too.
- `lit` is a known id placed in a leaf whose role is `nav` or `aside` (written or kept); the other ids of that leaf are faded. Faults: `` `${where}: "lit" names one element.` ``; `` `${where}: lit "${id}" is not in a nav or aside area of this picture.` `` (also without areas).
- Faded: `opacity = min(opacity, FADED_OPACITY)`, only for ids that have a state in the picture and whose `written[id]?.opacity` is undefined. Elements at opacity 0 (waiting in a step) stay at 0.
- `expandSnapshot` reads both fields (and drops them from the snapshot it passes on) and applies `fadedStates` to the whole picture and to every step picture.

### P5.4 Compact look, `walkthrough`, `pin`

Compact look (`areas/compact.ts`):

```ts
/** Design pixels: the height of a compact panel. */
export const COMPACT_HEIGHT = 110;
/** The size of a panel in its compact look, design pixels, and its children's boxes as shares of it; null when it has no text child. */
export function compactSize(panel: Element, elements: readonly Element[]): { size: Size; places: Map<string, Box>; hidden: string[] } | null;
/** The last role each id was placed in along the chain, and whether it was compact there. */
export type CompactHistory = ReadonlyMap<string, { role: AreaRole; isCompact: boolean }>;
/** F7: the ids of the picture that take the compact look. */
export function compactIds(leafOf: ReadonlyMap<string, string>, roleOf: (leaf: string) => AreaRole, history: CompactHistory | undefined, pinned: ReadonlySet<string>, sizes: KnownSizes): Set<string>;
/** The places of the children of compact panels, and the children they hide. */
export function compactChildren(compact: ReadonlySet<string>, elements: readonly Element[]): { places: Map<string, Box>; hidden: Set<string> };
```

- The compact geometry at height `H = 110` (design pixels): padding 16; the first child of kind `icon` is a square of 78 at (16, 16); the first child of kind `text` is 66 high at y 22, at x 110 (x 16 without an icon), and as wide as `lineEms(text) × textFont(66) × 1.08`; width `W` = the text's x + its width + 16. Children's places are these boxes divided by `W` and `H`. Every other child is hidden (opacity 0 at its own place). No text child: not compact (`null`).
- An id is compact in a picture when it is a panel (`sizes.has(id)`) and either it is pinned (P5.4 pin), or its leaf's role has `compactLook` and `history` holds it with a role without `compactLook` or with `isCompact`.
- `resolvePicture`: the compact ids measure and place with `compactSize(...).size` instead of their own `sizes` entry; `contentNeeds` gets the set and does not shrink a compact panel to one line in an `auto` row (`NeedsInput.compact?: ReadonlySet<string>`). `ResolvedPicture` gets `compact: ReadonlySet<string>` and `history: CompactHistory` (the history before, overlaid with this picture's placements).
- `free/helpers.ts` (`placed`): the children of a compact panel take `compactChildren` places, hidden children get opacity 0.

`walkthrough` (`areas/walkthrough.ts`):

```ts
export interface WalkthroughSpec { ids: string[]; to?: string }
export function readWalkthrough(value: unknown, where: string): { walkthrough: WalkthroughSpec | null; faults: string[] };
/** F8: the contents with the target leaf written; faults when there is none, or it is not free. */
export function withWalkthrough(tree: AreaTree, contents: Readonly<Record<string, AreaContents>>, walkthrough: WalkthroughSpec, where: string):
  { contents: Record<string, AreaContents>; faults: string[] };
/** The timing of the move into a picture with a walkthrough. */
export function walkthroughTiming(ids: readonly string[], before: States, after: States): Record<string, TimingWindow>;
```

- Strict object: `ids` a non-empty list of distinct strings, `to` a non-empty string. Fault for another shape: `` `${where}: "walkthrough" is { "ids": [ … ], "to"?: "<area>" }.` ``
- Needs areas: `` `${where}: walkthrough needs areas: an aside or a nav for the items.` ``
- Target: `to`, else the first leaf in reading order whose role is `aside`, else the first `nav`; none: `` `${where}: walkthrough needs an aside or nav area; add one or name it with "to".` `` A `to` that names no leaf: `` `${where}: walkthrough "to" names "${to}", which is no area of this picture.` ``; a leaf of another role: `` `${where}: walkthrough goes to an aside or nav area; "${to}" is a ${role}.` ``; a target with written contents: `` `${where}: contents.${to} is written; walkthrough fills it.` ``
- It writes `contents[to] = { arrange: 'column', ids, align: 'start', gap: 16 }` before D8 (`withKept`), so it replaces a kept entry and D8 keeps it in the next pictures.
- Timing (`free/timing.ts`, when the transition has no `stagger`): the ids seen in both pictures whose box changes by more than 1 unit move one after another, in `ids` order, over 0 to 0.6: with `m` of them, `L = 0.6 / (1 + 0.5 × (m − 1))`, item `k` from `0.5 × k × L` to that plus `L` (rounded to 3 places); every element seen after and not before gets `{ start: 0.6, end: 1 }`. These windows go on top of the derived timing (D11) and under the model's own `timing`. The picture counts as choreographed (`staggered`), as with a `stagger`.

`pin` (`areas/pin.ts`):

```ts
export const PIN_CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
export type PinCorner = (typeof PIN_CORNERS)[number];
export interface PinSpec { ids: string[]; to?: string }
export function readPin(value: unknown, where: string): { pin: PinSpec | null; faults: string[] };
/** The ids to add to a leaf, or the corner, of this picture's pin (F9); faults when the target is not a footer, aside or corner. */
export function pinTarget(tree: AreaTree, pin: PinSpec, where: string): { leaf?: string; corner?: PinCorner; faults: string[] };
/** The contents with the pinned ids added to the leaf's entry (an arranged one; a free, diagram or slots entry is a fault). */
export function withLeafPins(contents: Readonly<Record<string, AreaContents>>, leaf: string, ids: readonly string[], where: string): { contents: Record<string, AreaContents>; faults: string[] };
/** Boxes of the corner pins in the view: compact size for panels, else 110 high at their own proportions; 32 from the view's edges; several in one corner in a row, gap 16, inwards. Design pixels × unit. */
export function cornerBoxes(pins: Readonly<Record<string, PinCorner>>, view: Box, unit: number, size: (id: string) => Size): Record<string, Box>;
/** A corner pin that covers more than 2% of its own area of another placed element. */
export function cornerFaults(corner: Readonly<Record<string, Box>>, placed: Readonly<Record<string, Box>>, where: string): string[];
```

- Strict object, `ids` non-empty distinct, `to` a string. `to` is a leaf of role `footer` or `aside`, or a corner word; otherwise `` `${where}: pin goes to a footer or aside area, or to a corner (${PIN_CORNERS.join(', ')}); "${to}" is neither.` `` Omitted: the first footer leaf, else the first aside leaf, else `bottom-right`. A pin without areas is a fault: `` `${where}: pin needs areas.` ``
- To a leaf: the ids count as placed elsewhere for D8 (`withKept` gets them in its `elsewhere` set), and then go at the end of the target's entry (written, or kept, or a new `{ ids }`). Pinned ids that the picture's own contents place in another leaf: `` `${where}: "${id}" is pinned and placed in "${leaf}"; do one.` ``
- To a corner: `ResolvedPicture.pins: Readonly<Record<string, PinCorner>>` holds the picture's corner pins plus those of the picture before that this picture does not place (D9 chain). Their boxes join `boxes(shown)`; `cornerFaults` runs against the other placed boxes.
- Pinned panels are compact (`compactIds`' `pinned`): to a leaf, while D8 keeps them there; in a corner, while the pin lasts.
- `viewAnchors`' `anchoredIn` also holds for a corner pin (P5.4 adds it).

Order inside `resolvePicture` after P5.4 and P5.5: read areas and contents → `withWalkthrough` → pin target and `withLeafPins` for a written target → `withKept` (D8) → `withLeafPins` for a kept or new target → corner pins carried → `withTextVersions` (P5.5) → compact ids and sizes → measure, `withoutMovedAway`, place → corner boxes and faults → drawn parts and lines.

### P5.5 The title morph (`texts`)

```ts
// areas/texts.ts
export const textVersionId = (id: string, version: number): string => (version === 1 ? id : `${id}--text-${version}`);
/** Every version the answer's `texts` fields ask for: the new elements, and per snapshot the version of each text it names. */
export interface TextVersions { elements: Element[]; bySnapshot: ReadonlyMap<string, Readonly<Record<string, string>>>; faults: string[] }
export function textVersions(snapshots: readonly Json[], elements: readonly Element[]): TextVersions;
/** The contents with every header id that is the text or one of its versions replaced by this picture's version. */
export function withTextVersions(contents: Readonly<Record<string, AreaContents>>, tree: AreaTree, versions: Readonly<Record<string, string>>, where: string):
  { contents: Record<string, AreaContents>; faults: string[] };
```

- `texts` is an object of element ids to non-empty strings. Faults: not an object of strings; an unknown id; an element that is not a `text`: `` `${where}: texts "${id}" is a ${kind}; only a text's words change.` ``
- Versions are numbered per element in the written order of the snapshots: the element's own words are version 1 (the element itself); each new wording gets the next number; the same wording reuses its version. A version element is the element with `id` replaced and `content.text` set.
- `withTextVersions` applies only to leaves of role `header`; a `texts` id that no header leaf of the picture holds (as itself or a version) is a fault: `` `${where}: texts names "${id}", which no header area of the picture holds.` ``
- `expandFreeScene`: `textVersions` runs before the snapshots (the versions must exist when contents are placed); its elements join `expanded.elements`; `PictureContext` gets `texts?: Readonly<Record<string, string>>`.
- Timing (`areas/move-timing.ts`, `TEXT_SWAP_WINDOWS = { leaving: { start: 0, end: 0.5 }, entering: { start: 0.3, end: 0.8 } }`, `textSwapTiming(before, after, baseOf)`): two versions of one element, one seen only before and one seen only after, get these windows, on top of D11.

### P5.6 The other gaps

- **G2**: `free/design-faults.ts`, `shapeFaults` skips elements whose id matches `/--area(-\d+)?$/` and whose kind is `plate` (the area backdrops of D12).
- **G9**: `free/steps.ts`: in the pictures of one reveal (its steps, then the whole picture), an element with `counting: true` keeps `counting` (and `countFrom`) only in the first of them where its opacity is at least 0.5; in the others both fields are removed. The test is written first and fails before the change.
- **G10**: `areas/leaf-fit.ts`, `sharedPackedSizes(boxes, packed, sizes)`: after all leaves are placed, the items of `row` and `column` entries packed at one end (`align` `start`, `center` or `end`) that have equal `KnownSizes` entries take the smallest scale among them (`box.width / size.width`); each such box shrinks about its centre to that scale, and its leaf is packed again (`packedBoxes`). `placeContents` calls it once after the loop; `Placement` keeps the packed entries it needs for that (`packed: Array<{ leaf: ResolvedArea; entry: ArrangedContents; area: Box; gap: number }>`).
- **G11**: `areas/roles.ts`: `NESTED_HEADER_TEXT = 88` and `textHeightOf(role, level)`: 88 for a `header` at level 2 or 3, else `ROLE_FACTS[role].autoTextHeight`. `loneTextBox` takes the level (`leaf.level`) and uses it; `NeedsInput` gets `levels: ReadonlyMap<string, 1 | 2 | 3>` and `elementNeed` uses it. 88 stays above the text minimum of 80.
- **G12**: `areas/stat-widths.ts`, `withSharedStatWidths(elements, snapshots)`: stats (`kind: 'stat'`, `sizedBy: 'box'`, no own `width`) that one `contents` entry of `row`, `column`, `grid`, `slots` or an implicit entry with several ids places together, in any snapshot, form groups (joined when they share an element); each stat of a group gets `content.width` = the largest `measureStat(content).size.width` of the group. `expandFreeScene` applies it to `expanded.elements` before the snapshots. Answers without `contents` are unchanged.
- **G5**: not built (F11).
- **G6**, **G7**: by P5.3 and P5.5; their stories change in those steps.

### The app side

`apps/story/src/components/frame-area-demos.ts` (P5.7):

```ts
/** A story that is not a use case: a fixture of the player, shown as a plain button. */
export type OldStoryId = UseCaseDemoId | 'chapters-rail';

interface FrameAreaStoryBase {
  label: string;
  row: number;
  /** The player's stories with the same content, shown beside it. */
  old?: readonly OldStoryId[];
}
/** Words from a gallery pattern (which also lists the story as its `v3-hand` version), or from a words file of its own, relative to `apps/story/`. */
export type FrameAreaStory = FrameAreaStoryBase & ({ gallery: string; words?: never } | { words: string; gallery?: never });
```

The six P4 entries write `old: ['<id>']` (the planning board none). `player-sections.ts`: `items: [id, ...(old ?? [])]`. `compileFrameAreaStory` reads `path.join(root, words)` when `words` is set.

New registry entries:

| Id | Label | Row | Words | Old |
|---|---|---|---|---|
| `fa-food-bank-history` | Food bank history | 8 | gallery `use-cases/kl5-02-timeline-history` | `kl5-02-timeline-history` |
| `fa-org-chart` | Org chart | 9 | gallery `use-cases/kl5-04-tree-org-chart` | `kl5-04-tree-org-chart` |
| `fa-genetics` | Zoom into Genetics | 5 | gallery `use-cases/kl3-04-zoom-sidebar-biology` | `kl3-04-zoom-sidebar-biology` |
| `fa-launch-review` | Launch review | 10 | words `frame-areas/fa-launch-review.narration.md` | `chapters-rail` |
| `fa-keep-goal` | Goal stays visible | 6 | gallery `use-cases/kl3-06-move-on-keep-goal` | `kl3-06-move-on-keep-goal`, `kl2-17-leftovers-logo-corner` |
| `fa-place-route` | A place with a route | 12 | gallery `cinematic/place-with-route` | — |

The harness (`frame-areas.test.ts`), changed in P5.7:

- Case 3 (story lines equal the words) reads the words through `compileFrameAreaStory`, whichever source.
- Case 4: every key snapshot has `areas`, except those in `EXPECTED[id].free`.
- Case 6 (`continuityBreaks`) and the `kept` check compare boxes **as seen**: `toView(box, cameraOrFrame(frame, snapshot.camera))` times 1920 × 1080, within 1 design pixel. For stories without a camera this is the world box, as before.
- Case 7: the group's items are `[id, ...(old ?? [])]`.
- Case 8 (the gallery's `v3-hand` version) only for stories with `gallery`.
- Case 9 (new), for stories with a camera in any key snapshot: for each transition segment of `resolveTimeline(project)` and each element with `anchor: 'view'` whose box as seen is the same (within 1 design pixel) in the segment's two snapshots, `stateAt` at 25%, 50% and 75% of the segment shows it at that box as seen, within 1 design pixel.
- `Expected` gets `free?: string[]` and `anchored?: string[]` (ids that must have `anchor: 'view'`; every other element must not).

### Authoring rules

P4's rules hold ([Authoring rules](./P4-reference-set.md#authoring-rules-for-the-six-answers)), with these changes:

- A snapshot may have `camera` where the story's table gives one. A camera computed from a box ("centred on X's box in p2") is computed once from the compiled project of the step before it is written, rounded to whole units, and written as a number.
- Numbers you may also change to clear a fault: a camera's `x` and `y` by at most 200; in row 12 the world boxes of `states` (x and y by at most 100, width and height by at most 20%) and the boxes of the first scene's texts.
- A picture that looks wrong in the player is not fixed by numbers: stop and report it, with the picture.
- Icons: when `isKnownIcon` refuses one, use the fallback the table gives; none given: stop and report.

### Story 8: Food bank history (`fa-food-bank-history`, row 8)

Words (`use-cases/kl5-02-timeline-history`): s1 "Our story." · s2 "We opened in a church basement in 1999." · s3 "In 2006, we had our first warehouse." · s4 "In 2014, our mobile pantry van hit the road." · s5 "By 2020, we were serving three times as many families." · s6 "And in 2024, we served one million meals." Exercises: the `timeline` diagram in `main`, its line, `reveal` across a diagram, a title that moves from `main` into the header.

- `title`: "Food bank history". One scene `history`, title "Our story".
- Template `stop`: `{ "tone": "{{tone}}", "content": { "kind": "panel", "width": 360, "height": 360, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (110, 24, 140, 140); text `year` "{{year}}" title, center, box (20, 180, 320, 80); text `name` "{{label}}" title, center, box (20, 270, 320, 72) ] } }`.
- Elements: `title` text "Our story" (center); stops (`stop`): `y1999` ("1999", "Church basement", `lucide:church`, fallback `lucide:home`, `primary`), `y2006` ("2006", "First warehouse", `lucide:warehouse`, `primary`), `y2014` ("2014", "Pantry van", `lucide:truck`, `primary`), `y2020` ("2020", "3× families", `lucide:users`, `primary`), `y2024` ("2024", "1 million meals", `lucide:utensils`, fallback `lucide:soup`, `accent`).

| Picture | Beat | Areas | Contents | Reveal |
|---|---|---|---|---|
| `p1` "Our story" | `b1`: s1 | `main` | `main`: `{ ids: [title] }` | — |
| `p2` "Five stops" | `b2`: s2, more s3, s4, s5, s6 | `header-main` | `header`: `{ ids: [title] }`; `main`: `{ diagram: timeline, ids: [y1999, y2006, y2014, y2020, y2024] }` | `"one by one"` |

Transition `t1` p1→p2 1.4 s.

### Story 9: Org chart (`fa-org-chart`, row 9)

Words (`use-cases/kl5-04-tree-org-chart`): s1 "Meet Dana Kim, Head of Operations." · s2 "Meet Leo, who handles logistics." · s3 "Priya takes care of procurement." · s4 "And Sam looks after facilities." · s5 "Nina runs IT support." Exercises: the `tree` diagram with elbow lines, `reveal` of a tree whose `main` is there already, a kept header.

- `title`: "Org chart". One scene `team`, title "Meet the team".
- Template `lead`: `{ "tone": "primary", "content": { "kind": "panel", "width": 640, "height": 220, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `circle` box (24, 30, 160, 160); text `name` "{{name}}" title, left, box (210, 34, 410, 80); text `role` "{{role}}" title, left, box (210, 124, 410, 70) ] } }`. Template `person`: the same with `"tone": "{{tone}}"`, width 400, height 180, icon box (16, 25, 130, 130), `name` box (160, 28, 224, 64), `role` box (160, 100, 224, 60).
- Elements: `title` text "Operations team" (left); `dana` (`lead`: "Dana Kim", "Head of Operations", `lucide:user-round`); `leo` (`person`: "Leo", "Logistics", `lucide:truck`, `accent`), `priya` ("Priya", "Procurement", `lucide:shopping-cart`, `accent`), `sam` ("Sam", "Facilities", `lucide:building-2`, `accent`), `nina` ("Nina", "IT support", `lucide:monitor`, `accent`).

| Picture | Beat | Areas | Contents | Reveal |
|---|---|---|---|---|
| `p1` "Dana" | `b1`: s1 | `header-main` | `header`: `{ ids: [title] }`; `main`: `{ arrange: center, ids: [dana], size: 0.6 }` | — |
| `p2` "The team" | `b2`: s2, more s3, s4, s5 | `header-main` | `main`: `{ diagram: tree, main: dana, ids: [leo, priya, sam, nina] }` (header kept) | `"one by one"` (dana is not new: the steps are leo, priya, sam, nina) |

Transition `t1` p1→p2 1.2 s.

### Story 5: Zoom into Genetics (`fa-genetics`, row 5)

Words (`use-cases/kl3-04-zoom-sidebar-biology`): s1 "First up, Cells." · s2 "Next up, Genetics." · s3 "Then, Ecology." · s4 "And we’ll finish with Evolution." · s5 "Let’s take a closer look at Genetics." · s6 "We’ll explore DNA and genes." · s7 "We’ll see how inheritance works." · s8 "We’ll look at mutations." · s9 "And we’ll do a small lab on traits." Exercises: a camera that zooms into one item while the header stands still (anchor), `walkthrough` into an `aside`, the compact look, `lit`, `reveal` of a list beside the aside.

- `title`: "Biology this term". Scenes `topics` "Four topics" (b1) and `genetics` "A closer look: Genetics" (b2, b3).
- Template `topic`: `{ "tone": "{{tone}}", "content": { "kind": "panel", "width": 400, "height": 300, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (130, 30, 140, 140); text `name` "{{name}}" title, center, box (20, 190, 360, 80) ] } }`. Template `point`: `{ "tone": "primary", "content": { "kind": "panel", "width": 1100, "height": 150, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (20, 15, 120, 120); text `name` "{{name}}" title, left, box (170, 35, 900, 80) ] } }`.
- Elements: `title` text "Biology this term" (left); topics (`topic`): `cells` ("Cells", `lucide:microscope`, `primary`), `genetics` ("Genetics", `lucide:dna`, `accent`), `ecology` ("Ecology", `lucide:leaf`, `positive`), `evolution` ("Evolution", `lucide:git-branch`, `warning`); points (`point`): `dna` ("DNA and genes", `lucide:dna`), `inheritance` ("How inheritance works", `lucide:git-fork`), `mutations` ("Mutations", `lucide:shuffle`), `lab` ("A small lab on traits", `lucide:flask-conical`, fallback `lucide:beaker`).
- Camera `C`: 960 × 540, centred on the centre of `genetics`' box in `p1` (computed once, see *Authoring rules*).

| Picture | Beat | Areas | Camera | Contents and fields | Reveal |
|---|---|---|---|---|---|
| `p1` "Four topics" | `b1`: s1, more s2, s3, s4 | `header-main` | — | `header`: `{ ids: [title] }`; `main`: `{ arrange: row, ids: [cells, genetics, ecology, evolution], gap: 48 }` | `"one by one"` |
| `p2` "Genetics" | `b2`: s5 | `header-main` | `C` | `main`: `{ arrange: center, ids: [genetics], size: 0.6 }` (header kept; the other topics leave where they are, so they slide out of the zooming view) | — |
| `p3` "A closer look" | `b3`: s6, more s7, s8, s9 | `{ "template": ["header header", "aside main"] }` (aside 25% by D6) | `C` | `walkthrough`: `{ ids: [cells, genetics, ecology, evolution] }`; `lit`: `"genetics"`; `main`: `{ arrange: column, ids: [dna, inheritance, mutations, lab], align: start, gap: 24 }` | `"one by one"` (the steps are dna, inheritance, mutations, lab; the aside is there at once) |

Transitions: `t1` p1→p2 1.6 s; `t2` p2→p3 1.6 s (its walkthrough timing comes from the engine).

**As built (P5.8):** template `topic` became 400 × 420 (icon (120, 60, 160, 160), name (20, 270, 360, 90)) to clear "the bottom 29% is empty" in p1; camera `C` = (254, 345, 960, 540), centred on `genetics`' box (532, 403, 404 × 424) in `p1`. The aside takes its 25% by D6 since P5.8a.

### Story 10: Launch review (`fa-launch-review`, row 10)

Words (new file `apps/story/frame-areas/fa-launch-review.narration.md`, one segment per line, F13):

```
Our launch review has three parts: the audience, the message, and the ask.
First, the audience.
The launch is for team leads who present the same update every week.
Second, the message.
The update names the change, the date, and what the team does next.
Third, the ask.
Each person leaves with one action and the date it is due.
```

Exercises: `nav-main` with a header, `walkthrough` into a `nav`, the compact look kept across pictures, `lit` per scene, four scenes in one chain.

- `title`: "Launch review". Scenes `overview` "Three parts" (b1), `audience` "Audience" (b2), `message` "Message" (b3), `ask` "Ask" (b4).
- Template `chapter`: `{ "tone": "primary", "content": { "kind": "panel", "width": 480, "height": 300, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (170, 24, 140, 140); text `name` "{{name}}" title, center, box (20, 180, 440, 90) ] } }`.
- Elements: `title` text "Launch review" (left); chapters (`chapter`): `audience` ("Audience", `lucide:users`), `message` ("Message", `lucide:message-square`; review round 1: the two icons were swapped in meaning), `ask` ("Ask", `lucide:check`); notes, each `{ "kind": "text", "style": "title", "align": "center", "lines": 2 }`: `audience-note` "Team leads who present the same update every week", `message-note` "The change, the date, and what the team does next", `ask-note` "One action per person, and the date it is due".
- Areas of `p2` to `p4`: `{ "template": ["header header", "nav main"] }` (nav 22%, header `auto`, by D6).

| Picture | Beat | Areas | Contents and fields |
|---|---|---|---|
| `p1` "Three parts" | `b1`: s1 | `header-main` | `header`: `{ ids: [title] }`; `main`: `{ arrange: row, ids: [audience, message, ask], gap: 48 }` |
| `p2` "Audience" | `b2`: s2, more s3 | as above | `walkthrough`: `{ ids: [audience, message, ask] }` (no aside: the nav); `lit`: `"audience"`; `main`: `{ ids: [audience-note] }` |
| `p3` "Message" | `b3`: s4, more s5 | as above | `lit`: `"message"`; `main`: `{ ids: [message-note] }` (header and nav kept) |
| `p4` "Ask" | `b4`: s6, more s7 | as above | `lit`: `"ask"`; `main`: `{ ids: [ask-note] }` |

Transitions: `t1` p1→p2 1.6 s; `t2` p2→p3 1.0 s; `t3` p3→p4 1.0 s.

**Content change decided by the lead (P5.8):** a lone two-line note in `main` left the bottom 35% of p2 to p4 empty (its height is capped by the width its words need), and no knob could clear it. Each chapter page's `main` therefore shows a note panel instead: template `note`, `{ "tone": "primary", "content": { "kind": "panel", "width": 1200, "height": 500, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (500, 40, 200, 200); text `words` "{{words}}" title, center, `lines: 2`, box (60, 280, 1080, 180) ] } }`; `audience-note`, `message-note`, `ask-note` use it with the same words and their chapter's icon. Template `chapter` became 480 × 360 (icon (160, 40, 160, 160), name (20, 230, 440, 90)) to clear "the bottom 27% is empty" in p1. The areas of p2 to p4 write no `columns`: the nav takes its 22% by D6 since P5.8a.


### Story 6: Goal stays visible (`fa-keep-goal`, row 6)

Words (`use-cases/kl3-06-move-on-keep-goal`): s1 "Our goal: plant ten thousand trees!" · s2 "Now, here are the three funding sources!" · s3 "Schools are one source." · s4 "Local companies are another." · s5 "And monthly donors make up the third." Exercises: `pin` to the footer with the compact look, a camera that moves from item to item while the header and the footer stand still (anchor), items that leave where they are while the camera moves.

- `title`: "Planting ten thousand trees". Scenes `goal` "The goal" (b1) and `sources` "Three sources" (b2 to b5).
- Template `goal`: `{ "tone": "positive", "content": { "kind": "panel", "width": 900, "height": 260, "paper": "dark", "children": [ icon `icon` `lucide:trees` shape `rounded` box (30, 40, 180, 180); text `name` "Plant 10,000 trees" title, left, box (240, 70, 620, 120) ] } }` (a template used once, so that the panel's look is written the same way as the others). Template `source`: `{ "tone": "{{tone}}", "content": { "kind": "panel", "width": 480, "height": 320, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (170, 30, 140, 140); text `name` "{{name}}" title, center, box (20, 200, 440, 90) ] } }`.
- Elements: `goal` (`goal`); `sources-title` text "Three funding sources" (left); `schools` (`source`: "Schools", `lucide:school`, `primary`), `companies` ("Local companies", `lucide:building-2`, `accent`), `donors` ("Monthly donors", `lucide:heart-handshake`, `positive`).
- Cameras `C3`, `C4`, `C5`: 1280 × 720, each centred on the centre of `schools`', `companies`', `donors`' box in `p2`.

| Picture | Beat | Areas | Camera | Contents and fields |
|---|---|---|---|---|
| `p1` "The goal" | `b1`: s1 | `main` | — | `main`: `{ arrange: center, ids: [goal], size: 0.8 }` |
| `p2` "Three sources" | `b2`: s2 | `header-main-footer` | — | `header`: `{ ids: [sources-title] }`; `pin`: `{ ids: [goal] }` (to the footer); `main`: `{ arrange: row, ids: [schools, companies, donors], gap: 48 }` |
| `p3` "Schools" | `b3`: s3 | `header-main-footer` | `C3` | `main`: `{ arrange: center, ids: [schools], size: 0.7 }` (header and footer kept) |
| `p4` "Local companies" | `b4`: s4 | `header-main-footer` | `C4` | `main`: `{ arrange: center, ids: [companies], size: 0.7 }` |
| `p5` "Monthly donors" | `b5`: s5 | `header-main-footer` | `C5` | `main`: `{ arrange: center, ids: [donors], size: 0.7 }` |

Transitions: `t1` p1→p2 1.6 s; `t2` p2→p3, `t3` p3→p4, `t4` p4→p5 1.4 s each.

**As built (P5.9):** cameras `C3` = (−283, 180, 1280 × 720), `C4` = (320, 180, 1280 × 720), `C5` = (923, 180, 1280 × 720), centred on `schools`' (80, 355, 555 × 370), `companies`' (683, 355, 555 × 370) and `donors`' (1285, 355, 555 × 370) boxes in `p2`. No knob changed.

### Story 12: A place with a route (`fa-place-route`, row 12)

Words (`cinematic/place-with-route`, 14 segments by `freeSegments`): s1 "Every morning, our warehouse in Basel sends out about 900 parcels." · s2 "Packing them takes two hours." · s3 "Finding the right items takes five." · s4 "That's why we looked at the shelves first," · s5 "and to see what we found there," · s6 "let's walk through one single order." · s7 "It has three items: a lamp, a cable and a box of screws." · s8 "The lamp is near the door." · s9 "The cable is at the other end of the hall." · s10 "And the screws are upstairs." · s11 "So one person walks 400 meters for one parcel." · s12 "If the three items stood side by side, it would be 40." · s13 "That's what we want to change:" · s14 "items that are often ordered together move to the same shelf." Exercises (F15): free pictures without areas; pictures whose only area is a header that stays and is anchored while the camera tours a hall written in `states`; `dim` without areas; paths drawn on.

- `title`: "A place with a route". Scenes `morning` "Every morning" (m1 to m3), `hall` "One order" (h1 to h6), `change` "From 400 to 40" (c1, c2).
- Elements: texts (`style: "title"`, center unless said): `parcels` "≈900", `parcels-label` "parcels every morning", `packing-hours` "2 h", `packing-label` "Packing", `finding-hours` "5 h" (tone `accent`), `finding-label` "Finding items" (tone `accent`), `route-title` "One order through the hall" (left), `door` "Door", `lamp-label` "Lamp", `cable-label` "Cable", `screws-label` "Screws", `same-shelf` "Same shelf" (tone `positive`); lanes `hall` "Ground floor", `upper` "Upstairs"; shapes `shelf-1` … `shelf-5` (`rect`, tone `accent`); icons (shape `circle`, tone `primary`) `lamp` `lucide:lamp`, `cable` `lucide:cable`, `screws` `lucide:bolt`; `person` icon `lucide:user` circle, tone `positive`; figure `distance` `{ value: 400, suffix: " m", label: "for one parcel" }`, tone `neutral`; paths (`{ "kind": "path", "points": … }`): `way-lamp` (240,1180)→(475,1180); `way-cable` (475,1180)→(2185,1180); `way-screws` (2185,1180)→(2240,1180)→(2240,600)→(1525,600); `way-home` (1525,600)→(1525,640)→(2270,640)→(2270,1220)→(240,1220); `way-short` (240,1180)→(557,1180)→(557,1220)→(240,1220).
- World boxes (x, y, width, height) used below: `hall` (120, 700, 2160, 560); `upper` (1360, 300, 920, 340); `shelf-n` (880 + 270 × (n − 1), 820, 190, 250); `door` (140, 740, 240, 110); homes `lamp` (400, 860, 150, 150), `cable` (2110, 860, 150, 150), `screws` (1450, 380, 150, 150); labels `lamp-label` (325, 1005, 300, 110), `cable-label` (2035, 1005, 300, 110), `screws-label` (1620, 400, 300, 110); `person` a 120 × 120 box centred on the point given; side by side `lamp` (310, 960, 130, 130), `cable` (450, 960, 130, 130), `screws` (590, 960, 130, 130); `distance` (160, 300, 1100, 360); `same-shelf` (300, 760, 600, 140). A path's state is `{ x: 0, y: 0, width: 1, height: 1, opacity: 1, draw: 1 }`.
- Cameras: `HALL` (0, 0, 2400, 1350); `DOOR` (0, 560, 1200, 675); `END` (1240, 560, 1200, 675); `UP` (1180, 160, 1200, 675).
- Pictures `h1` to `c2` have `areas: { "template": ["header", "."], "rows": ["auto", "1fr"] }`; `h1` writes `contents: { "header": { "ids": ["route-title"] } }`, the others keep it (D8).

| Picture | Beat | Camera | States (besides what the row above says stays) | Fields |
|---|---|---|---|---|
| `m1` "900 parcels" | `b1`: s1 | — | `parcels` (360, 180, 1200, 460); `parcels-label` (260, 680, 1400, 150) | no areas |
| `m2` "Two hours" | `b2`: s2 | — | `parcels` (160, 200, 760, 420); `parcels-label` (160, 700, 760, 130); `packing-hours` (1000, 200, 760, 420); `packing-label` (1000, 700, 760, 130) | no areas |
| `m3` "Five hours" | `b3`: s3 | — | `packing-hours` (160, 200, 760, 420); `packing-label` (160, 700, 760, 130); `finding-hours` (1000, 200, 760, 420); `finding-label` (1000, 700, 760, 130) (the parcels leave) | no areas |
| `h1` "The hall" | `b4`: s4, more s5 | `HALL` | `hall`, `upper`, `shelf-1` … `shelf-5`, `door` | header written |
| `h2` "Three items" | `b5`: s6, more s7 | `HALL` | the same, and `lamp`, `cable`, `screws` at home with their labels | `dim: { ids: [shelf-1, …, shelf-5] }` |
| `h3` "Near the door" | `b6`: s8 | `DOOR` | the same, `way-lamp`, `person` at (475, 1180) | `dim` as h2 |
| `h4` "The other end" | `b7`: s9 | `END` | the same, `way-cable`, `person` at (2185, 1180) | `dim` as h2 |
| `h5` "Upstairs" | `b8`: s10 | `UP` | the same, `way-screws`, `person` at (1525, 600) | `dim` as h2 |
| `h6` "400 meters" | `b9`: s11 | `HALL` | the same, `way-home`, `person` at (240, 1220), `distance` with `"counting": true` | `dim` as h2 |
| `c1` "Side by side" | `b10`: s12 | `HALL` | `hall`, `upper`, shelves, `door`, the four ways, `way-short`, `person` at (240, 1220), the items side by side (no labels), `distance` with `"value": 40` | `dim: { ids: [shelf-1, …, shelf-5, way-lamp, way-cable, way-screws, way-home] }` |
| `c2` "The same shelf" | `b11`: s13, more s14 | `DOOR` | `hall`, the items side by side, `shelf-1` at (290, 1100, 460, 40), `same-shelf` | — |

Transitions (`path: "straight"`, `ease: "settle"`): m1→m2 1.2 s; m2→m3 1.2 s; m3→h1 2.0 s; h1→h2 1.2 s; h2→h3 1.6 s; h3→h4 2.2 s; h4→h5 1.6 s; h5→h6 1.4 s; h6→c1 1.6 s; c1→c2 1.4 s. The moves between pictures without areas and into `h1` have no derived windows (D11 needs areas at both ends): their default timing is what the player does today.

**As built (P5.10, with the lead's decisions in *Review*):** `t1` to `t3` write their own `timing` (t1: the parcels 0 to 0.5, packing 0.5 to 1; t2: the parcels 0 to 0.35, packing 0.3 to 0.8, finding 0.6 to 1; t3: the morning texts 0 to 0.35). The hall pictures' areas are `{ "template": ["header", "."], "rows": ["auto", "1fr"], "show": { "header": {} } }`, so the header has a backdrop (`header--area`, anchored with the title). `END` is (1240, 600, 1200 × 675). The person walks the route's corners through five interim pictures: `t7` (h4→h5) via `h4-stairs` (person at (2240, 1180), `way-screws` drawn 0.041, camera `END`, 0.3 s) and `h4-up` ((2240, 600), 0.47, camera (1240, 160), 0.8 s), then 0.8 s into h5; `t8` (h5→h6) via `h5-step` ((1525, 640), `way-home` 0.012, `UP`, 0.2 s), `h5-stairs` ((2270, 640), 0.231, (1240, 160), 0.6 s), `h5-down` ((2270, 1220), 0.402, `END`, 0.5 s), then 1.0 s into h6. Knob: the way up the stairs (x 2240) and down (x 2270) ran through the cable and its label, so `cable` moved to (2010, 860, 150 × 150) and `cable-label` to (1965, 1005, 240 × 110) (x −100, −70; width −20%), which cleared "2 crossings of cable-label x person" and "2 crossings of cable x person". Review round 1: the check of texts that overlap found the lane's title "Ground floor" under `door` and `same-shelf`, and `cable-label` stood on the last shelf; `door` moved to (140, 800), `same-shelf` to (300, 800), and `cable-label` to (1965, 720, 240 × 100), above the shelf.

## Steps

### [x] P5.0 Move step pictures and transition timing out of `free/helpers.ts`

- Implementer: sonnet.
- Files:
  - `packages/story-core/src/free/steps.ts` (create): `stepPictures`, moved unchanged.
  - `packages/story-core/src/free/timing.ts` (create): `timedTransitions` and the `hasHelpers` and `hasAreas` it uses, moved unchanged; `ExpandedSnapshot` moves with it as an exported interface (helpers imports it).
  - `packages/story-core/src/free/helpers.ts` (change): imports both; nothing else changes.
- Tests: none new; every existing test passes unchanged.
- Docs: none.
- Acceptance: `pnpm --filter @visual-flow/story-core lint typecheck test` and `pnpm --filter @visual-flow/story typecheck test` pass; `pnpm --silent --filter @visual-flow/story exec tsx scripts/frame-areas.ts` prints `ok` for all six and `git status` shows no change to any `.project.json`. Commit: `refactor(story): step pictures and move timing in files of their own (FA P5.0)`.
- Parallel: no.

### [x] P5.1 Diagrams in a leaf area, with their lines

- Implementer: opus.
- Files:
  - `packages/story-core/src/areas/types.ts` (change): `DIAGRAMS`, `DIAGRAM_LINES`, their types, `DiagramContents`, `AreaContents` with it, `isDiagramContents`.
  - `packages/story-core/src/areas/diagram.ts` (create): as in *Design, P5.1*.
  - `packages/story-core/src/areas/schema.ts` (change): `diagramSchema`, `entrySchema` uses it.
  - `packages/story-core/src/areas/contents.ts`, `needs.ts`, `continuity.ts`, `drawn.ts` (`withLines`, `LINE_STATE`, `DrawnParts.lines`), `picture.ts`, `move-timing.ts` (`LINE_WINDOWS`, `lineTiming`) (change).
  - `packages/story-core/src/free/steps.ts`, `free/timing.ts` (change): lines in step pictures, line timing.
- Tests: `packages/story-core/src/__tests__/areas-diagrams.test.ts` (inline answers through `expandFreeScene` and `assembleFreeStory`, as `areas-free-scene.test.ts` does; panels from one template unless the case says otherwise):
  - schema: each row of the schema table gives its fault, word for word; a strict object refuses an unknown field; `"diagram": "venn"` names the six; the old "not built yet" text is gone;
  - flow of three in `main` of `header-main`: each box lies inside the leaf; `x` increases in `ids` order and `y` is the same; connectors `a--b`, `b--c` with `arrow: 'end'`; the stored leaf `ids` are `[a, b, c]`; `direction: "down"`: `y` increases;
  - timeline of five: one `y`, `x` increasing; lines `a--b--line` … (`arrow: 'none'`); eight stops: a fault with "at most 7 stops", no project;
  - tree: `main`'s bottom lies above every item's top; the items share `y`; lines `m--a--elbow--line` with `route: 'elbow'`; stored ids `[m, a, b, c]`;
  - hub of four: no connectors; `main`'s centre within 5% of the leaf's centre; `lines: "arrows"`: four `m--x` connectors;
  - cycle of four: lines a→b, b→c, c→d, d→a; a cycle of two: a fault (spec v2's count);
  - in-out with two inputs and one output: inputs left of `main`, the output right of it; lines `i1--m`, `i2--m`, `m--o`;
  - `lines: "none"`: no connector element in the project;
  - a text element and an icon as items (not panels) are placed (the `itemSpec` path);
  - `reveal: "one by one"` over a flow of three: in step 1 `a` is seen, `b` waits, `a--b` has opacity 0 and draw 0; in step 2 `a--b` is seen (opacity 1, draw 1);
  - the move into a picture with a new diagram gives its lines `{ start: 0.6, end: 1 }`; a move out of it `{ start: 0, end: 0.35 }`;
  - a diagram in a `footer` is kept by D8; the next picture places one of its ids in `main`: the footer keeps nothing of it (an empty-area fault for the footer when it shows nothing else);
  - an element named `a--b` beside a flow `a`, `b`: the reserved-name fault.
- Docs: none (P5.11).
- Acceptance: `pnpm --filter @visual-flow/story-core lint typecheck test`, `pnpm --filter @visual-flow/story typecheck test` pass; `replay.test.ts`, the box demos and the v2 answers pass without a change to their stored files; the frame-areas script prints `ok` for all six and changes no project.
- Parallel: no.

### [x] P5.2 The view anchor

- Implementer: opus.
- Files:
  - `packages/story-core/src/types.ts` (change): `Element.anchor`.
  - `packages/story-core/src/validate.ts` (change): the schema field and the child issue.
  - `packages/story-core/src/anchor.ts` (create): `toView`, `fromView`, `MoveCameras`.
  - `packages/story-core/src/nesting.ts` (change): `NestedMove.cameras` and the anchored branch.
  - `packages/story-core/src/timeline.ts` (change): `moveCameras`; `boxesAt`, `cameraAt`, `blendSnapshots` use it.
  - `packages/story-core/src/areas/anchor-fields.ts` (create): `viewAnchors`.
  - `packages/story-core/src/free/helpers.ts` (change): calls `viewAnchors` at the end of `expandFreeScene`.
  - `packages/story-core/src/index.ts` (change): exports `toView`, `fromView`, `MoveCameras`.
- Tests:
  - `packages/story-core/src/__tests__/anchor.test.ts` (projects written inline):
    - `toView` then `fromView` gives the box back; other fields (`opacity`, `draw`) are kept;
    - a header text with `anchor: 'view'` that has the same box as seen in two pictures, the second camera half as wide and moved: at 10%, 50% and 90% of the move, with `ease` `settle`, `arrive`, `glide` and `linear`, and with `path` `arc`, `stateAt` shows it at the same box as seen (within 0.5 design pixel); the same element without `anchor` does not, under `settle` (the case that proves the anchor is needed);
    - with a timing window on the anchored element, it still stands still;
    - an anchored element that moves on screen goes straight on screen (its centre as seen at 50% is the middle of its two ends as seen, under `linear`);
    - a child of an anchored panel stands still with it;
    - an anchored element that enters (absent in the first picture) fades in at its place as seen;
    - `blendSnapshots` at 0.5 equals `stateAt` at the middle of the move for the anchored element, both directions (`directedMove` reverse);
    - without cameras in either picture, the anchored element's boxes equal the unanchored ones;
    - `parseProject` keeps `anchor`; `validateProject` gives the child issue for a child with `anchor`;
  - `packages/story-core/src/__tests__/areas-anchor.test.ts` (through `assembleFreeStory`):
    - a header title kept over three pictures, the third with a camera: the title gets `anchor: 'view'`, the main items do not;
    - no camera anywhere: no element gets `anchor` (the P4 stories stay byte-identical);
    - an element in `main` in a picture without a camera and in the footer in the next two, the last with a camera: anchored (the first move does not count, F5);
    - an element in `main` in both pictures of a camera move: not anchored;
    - the answer writes `anchor: 'world'` on the title: it stays `world`;
    - a header backdrop (`show: { header: {} }`) gets `anchor: 'view'` with its header;
    - a step picture counts as its picture (a reveal in the picture with the camera).
- Docs: none (P5.11).
- Acceptance: `pnpm --filter @visual-flow/story-core lint typecheck test`, `pnpm --filter @visual-flow/story typecheck test`, `pnpm --filter @visual-flow/web typecheck test` pass (apps/web calls `blendSnapshots`); the stored projects (box demos, v2, replay, the six frame-area projects) do not change. `apps/story` gets no change: Stage.tsx draws `stateAt` and `blendSnapshots`. By hand: none yet (P5.8 shows it).
- Parallel: no.

### [x] P5.3 `dim` and `lit`; stories 7 and 11 drop their hand-written opacity (G6)

- Implementer: opus.
- Files:
  - `packages/story-core/src/areas/fade.ts` (create): as in *Design, P5.3*.
  - `packages/story-core/src/free/helpers.ts` (change): `expandSnapshot` reads `dim` and `lit`, drops them from the snapshot, applies `fadedStates` to the whole picture and the step pictures.
  - `apps/story/frame-areas/fa-old-new.answer.json` (change): `p2` drops the three `opacity: 0.6` states and gets `"dim": { "ids": ["forms", "meetings", "laptop-late"] }`.
  - `apps/story/frame-areas/fa-planning-board.answer.json` (change): `p6` `"dim": { "ids": ["part-payments", "part-invoices"] }`; `p7`, `p8`, `p9` `"dim": { "ids": ["dark-mode", "partner-reports"] }`; `p10` `"dim": { "ids": ["dark-mode"] }`; the hand-written `opacity: 0.55` states go.
  - Both `.project.json` (by the script).
- Tests:
  - `packages/story-core/src/__tests__/areas-fade.test.ts`: `{ ids }` fades to 0.55; an element at 0.3 stays 0.3; a written `opacity: 0.8` in `states` wins; `{ keep }` fades the other elements of `main` and section leaves and leaves the header, an aside and the kept ones; `{ keep }` without areas, an unknown id, both `ids` and `keep`, an empty list: their faults; a flow line between two faded items is faded, one between a faded and a kept item is not; `{ ids }` works in a picture without areas; the fade holds in every step picture of a reveal and a waiting element stays at 0; `lit` in a nav of three: the other two at 0.55; `lit` in a kept aside (D8); `lit` of an id in `main`, of an unknown id, without areas: faults; `dim` and `lit` do not carry to the next picture.
  - `apps/story/src/lib/server/__tests__/frame-areas.test.ts` (change): in `fa-old-new` `p2` the three old items are at 0.55 (was 0.6) and keep their boxes from `p1`; the planning board's tests unchanged.
- Docs: none (P5.11).
- Acceptance: as P5.1; the script prints `ok` for all six; only `fa-old-new` and `fa-planning-board` projects change, and in them only the opacity of the faded elements (read the diff). By hand: `pnpm dev:story`, *Frame areas*: both stories look as before (story 7's old items a little fainter).
- Parallel: no.

### [x] P5.4 Compact look, `walkthrough`, `pin`

- Implementer: opus.
- Files:
  - `packages/story-core/src/areas/compact.ts`, `walkthrough.ts`, `pin.ts` (create): as in *Design, P5.4*.
  - `packages/story-core/src/areas/picture.ts` (change): the order of *Design, P5.4*; `ResolvedPicture` gets `compact`, `history`, `pins` (`faulty` returns them empty).
  - `packages/story-core/src/areas/needs.ts` (change): `NeedsInput.compact`.
  - `packages/story-core/src/areas/anchor-fields.ts` (change): nothing in the function; `expandFreeScene`'s `anchoredIn` adds corner pins.
  - `packages/story-core/src/free/helpers.ts` (change): compact children in `placed`; reads and drops `walkthrough` and `pin` (the picture reads them from the raw snapshot).
  - `packages/story-core/src/free/timing.ts` (change): `walkthroughTiming` when the transition has no `stagger`; the picture joins `staggered`.
- Tests:
  - `packages/story-core/src/__tests__/areas-compact.test.ts`: `compactSize` of an icon-and-name panel: 110 high, the name 66 high, as wide as its words, its other children hidden; without an icon: the name from x 16; without a text child: null; a panel that moves from `main` into an aside is compact there and in the next picture that keeps the aside (D8), and not when it moves back to `main`; a panel first placed in an aside is not compact; an icon element in a nav keeps its box shape; in a footer `auto` row a compact panel keeps its 110 (not one line); a compact name passes the design checks (56, per letter).
  - `packages/story-core/src/__tests__/areas-walkthrough.test.ts`: four topics from a row in `main` into `aside-main`'s aside: a column packed at the top, gap 16, all compact; with no aside, into the first nav; `to` naming `main`, an unknown area, a written aside, a picture without areas: their faults; the move's windows: four items one after another (`start` increasing, each `end − start` equal), entering detail from 0.6; a transition with a `stagger` keeps its own; the next picture keeps the aside (D8) without writing it.
  - `packages/story-core/src/__tests__/areas-pin.test.ts`: `pin` without `to` into `header-main-footer`: the id ends in the footer, compact, and stays there in the next two pictures; into an aside when there is no footer; to `top-right`: its box is 32 × unit from the top and right edges of the view (camera included), and it stays in the next picture, also when that picture has a camera; a later picture that places the id ends the pin; two ids to one corner stand in a row; a corner pin over a placed element: the `cornerFaults` text; `to: "main"` and a pinned id also in `main`: faults; a corner-pinned element in a camera move gets `anchor: 'view'`.
- Docs: none (P5.11).
- Acceptance: as P5.1 (the six projects unchanged).
- Parallel: no.

### [x] P5.4b The compact look in the design checks; walkthrough timing of items that enter

Two open points of P5.4, decided by the lead after P5.6:

- **a) Compact panels and the design checks.** A panel in the compact look (the ids of `compactIds` in that picture) is exempt from the check "changes its shape" (going compact, and back, is an intended change of shape), and its icon is checked against `DESIGN_LIMITS.compactIcon = 64` instead of 96 (the compact icon is 78 design pixels). `expandFreeScene` returns `compact` (per picture id, step pictures included), `assembleFreeScene` and `assembleFreeStory` pass it to `freeFaults` and on to `designFaults(project, compact?)`; without it the checks are as before.
- **b) `walkthrough` staggers all its ids**, in order, whether an item moves (its box changes) or enters (not seen in the picture before): entering items take the same staggered windows as moving ones instead of the 0.6 to 1 fade. The parts of an item (its children, at any depth) take its window, so a panel never arrives empty. What else enters still comes from 0.6 to 1.
- Files: `free/design-faults.ts`, `free/faults.ts`, `free/assemble.ts`, `free/story.ts`, `free/helpers.ts`, `free/timing.ts`, `areas/walkthrough.ts`.
- Tests: `areas-compact.test.ts` (no shape or icon fault for a panel that goes compact and back; without the compact panels both faults show; a compact icon seen at 39 gives the compact fault); `areas-walkthrough.test.ts` (the Genetics shape: only `genetics` is seen before, `cells`, `ecology`, `evolution` enter; all four start one after another, their parts with them, the detail from 0.6).
- Acceptance: as P5.1 (the stored projects unchanged).

### [x] P5.5 The title morph (`texts`); story 11 drops its second title (G7)

- Implementer: opus.
- Files:
  - `packages/story-core/src/areas/texts.ts` (create): as in *Design, P5.5*.
  - `packages/story-core/src/areas/picture.ts` (change): `PictureContext.texts`, `withTextVersions` in the order above.
  - `packages/story-core/src/areas/move-timing.ts` (change): `TEXT_SWAP_WINDOWS`, `textSwapTiming`.
  - `packages/story-core/src/free/helpers.ts`, `free/timing.ts` (change): `textVersions` before the snapshots; the drop of `texts` from the snapshot; the swap timing in the derived timing.
  - `apps/story/frame-areas/fa-planning-board.answer.json` (change): `title-oct` becomes `title` ("Team board · October"), `title-nov` goes; `p8` writes `"texts": { "title": "Team board · November" }` and no `header` contents (kept); the project (by the script).
- Tests:
  - `packages/story-core/src/__tests__/areas-texts.test.ts`: `texts` in the second of three pictures gives `title--text-2` in the header there and in the third (D8), at the box `title` had; the move gives `title` `{ 0, 0.5 }` and `title--text-2` `{ 0.3, 0.8 }`; a fourth picture back to the first words uses `title` again; the same new words twice reuse `--text-2`; a `texts` id not in a header, an unknown id, an icon, a non-string: their faults; a picture without `texts` changes nothing (`replay`, box demos, v2 unchanged).
  - `frame-areas.test.ts` (change): `fa-planning-board`: `kept` `[{ id: 'title', from: 'p1', to: 'p7' }, { id: 'title--text-2', from: 'p8', to: 'p12' }, …]`; the case "`title-oct` seen in p1 to p7 and not in p8, `title-nov` the other way round" becomes the same for `title` and `title--text-2`, and the two have one box.
- Docs: none.
- Acceptance: as P5.1; only `fa-planning-board` changes. By hand: in the player, October turns into November in place, without a jump.
- Parallel: no.

### [x] P5.6 Gaps G2, G9, G10, G11, G12; the P4 projects again

- Implementer: opus.
- Files:
  - `packages/story-core/src/free/design-faults.ts` (change): G2.
  - `packages/story-core/src/free/steps.ts` (change): G9.
  - `packages/story-core/src/areas/leaf-fit.ts`, `contents.ts` (change): G10.
  - `packages/story-core/src/areas/roles.ts`, `leaf-fit.ts`, `needs.ts`, `picture.ts` (change): G11.
  - `packages/story-core/src/areas/stat-widths.ts` (create), `free/helpers.ts` (change): G12.
  - `apps/story/frame-areas/*.project.json` (change, by the script): every P4 project the gaps change.
- Tests:
  - `packages/story-core/src/__tests__/areas-gaps.test.ts`:
    - G2: a `now--area` backdrop whose ratio changes by 1.5 between two pictures gives no shape fault; a light panel (also a `plate`) with the same change still does;
    - G9 (written first, red before the change): a figure with `counting: true` that arrives in step 1 of a three-step reveal: `counting` only in step 1's picture; `stateAt` in the holds of steps 2 and 3 shows its final value; a figure that arrives in step 2 counts in step 2's picture only;
    - G10: one template's panels in packed columns of a 50% and a 25% leaf get one width and height (the smaller); spread columns and panels of different sizes keep their own; the packed leaf is packed again (gap kept, items from the top);
    - G11: a lone text in a header leaf of level 2 is at most 88 × unit high, of level 1 up to 110; an `auto` row of a nested header is measured at 88;
    - G12: three figures in one `slots` entry get one `width` (the widest's); the same figures in two leaves do not; a figure with its own `width` keeps it; an answer without `contents` is unchanged.
  - `frame-areas.test.ts` (change only where a number of a P4 story changes with the gaps; say which in the commit body).
- Docs: none.
- Acceptance: as P5.1, except that P4 projects change: the script prints `ok` for all six (a fault the P4 knobs cannot clear: stop and report). By hand: every key picture of the six P4 stories in the player (screenshot each); section labels of stories 3, 4, 7 and 11 are smaller than the header title; the three numbers of Quarterly results p3 have one type size; the planning board's tiles have one size in all columns.
- Parallel: no.

### [x] P5.7 Stories 8 and 9 (timeline, tree); the harness for words and cameras

- Implementer: sonnet.
- Files:
  - `apps/story/src/components/frame-area-demos.ts` (change): `OldStoryId`, the new `FrameAreaStory`, `old` as lists, the two ids, entries and imports.
  - `apps/story/src/components/player-sections.ts` (change): items `[id, ...(old ?? [])]`.
  - `apps/story/src/lib/server/frame-areas.ts` (change): words from `words` or `gallery`.
  - `apps/story/frame-areas/fa-food-bank-history.answer.json`, `fa-org-chart.answer.json` (create): stories 8 and 9 of *Design*; their projects (by the script).
  - `apps/story/gallery/use-cases/kl5-02-timeline-history/pattern.json`, `kl5-04-tree-org-chart/pattern.json` (change): the `v3-hand` version as in P4.
- Tests: `frame-areas.test.ts` (change): the harness changes of *The app side* (cases 3, 4, 6, 7, 8, the new case 9, `free`, `anchored`); `EXPECTED`:
  - `fa-food-bank-history`: keys `['p1', 'p2']`; scenes `[['history', 1, 6]]`; kept `[]`; drawn `['y1999--y2006--line', 'y2006--y2014--line', 'y2014--y2020--line', 'y2020--y2024--line']`; levels 1; cases: in `p2` the stops share `y` and stand left to right in year order; the steps of `b2` are `b2--step-1` … `b2--step-4`, `b2` on s2 … s6; in `p2--step-1` `y1999` is seen and `y2006` and the line between them are not (opacity 0); in `p2--step-2` the line is seen; the title is higher in `p1` than in `p2` and is in the header in `p2`;
  - `fa-org-chart`: keys `['p1', 'p2']`; scenes `[['team', 1, 5]]`; kept `[{ id: 'title', from: 'p1', to: 'p2' }]`; drawn `['dana--leo--elbow--line', 'dana--priya--elbow--line', 'dana--sam--elbow--line', 'dana--nina--elbow--line']`; levels 1; cases: in `p2` dana's bottom lies above every report's top and the reports share `y`; the steps bring leo, priya, sam, nina on s2 … s5 and each line is seen from the step its report arrives in.
- Docs: none.
- Acceptance: the script prints `ok` for all eight; `pnpm --filter @visual-flow/story test typecheck` pass (`gallery-entries.test.ts` reads the new versions); by hand: both stories in *Frame areas* beside their old use cases, every key picture and step looked at (screenshots).
- Parallel: no.

### [x] P5.8a Role default tracks ignore cells that span the grid

Decided by the lead in P5.8: in D6 (default tracks by role, view's grid only), a cell whose area spans every column (a header or footer across the whole width) takes no part in its column's default, and one that spans every row none in its row's. `["header header", "aside main"]` then gives the aside its 25% and `["header header", "nav main"]` the nav its 22% without `columns`; before, the header in the same column made both `1fr`.

- Files: `packages/story-core/src/areas/tracks.ts` (`defaultTracks`, `spanning`).
- Tests: `area-templates.test.ts` (header over aside or nav, with a footer, a nav that spans every row beside a header, a cell that spans only part of the width still counts).
- Acceptance: as P5.1; no stored project changes (the P4 stories and stories 8 and 9 compile to the same files).

### [x] P5.8 Stories 5 and 10 (walkthrough, compact look, `lit`, a camera zoom)

- Implementer: opus.
- Files:
  - `apps/story/frame-areas/fa-genetics.answer.json` (create): story 5; camera `C` computed from the compiled `p1` (first compile the answer without `p2` and `p3`'s camera, read `genetics`' box, then write `C`); its project.
  - `apps/story/frame-areas/fa-launch-review.narration.md` (create): the words of story 10.
  - `apps/story/frame-areas/fa-launch-review.answer.json` (create): story 10; its project.
  - `apps/story/src/components/frame-area-demos.ts` (change): the two ids, entries, imports.
  - `apps/story/gallery/use-cases/kl3-04-zoom-sidebar-biology/pattern.json` (change): the `v3-hand` version.
- Tests: `frame-areas.test.ts` (change), `EXPECTED`:
  - `fa-genetics`: keys `['p1', 'p2', 'p3']`; scenes `[['topics', 1, 4], ['genetics', 5, 9]]`; kept `[{ id: 'title', from: 'p1', to: 'p3' }]`; drawn `[]`; levels 1; anchored `['title']`; cases: `p2` and `p3` have the camera `C`, `p1` none; in `p3` the four topics are in the aside, compact (height 110 × unit within 1), `genetics` at opacity 1 and the other three at 0.55; the steps of `b3` bring dna, inheritance, mutations, lab on s6 … s9; in the move into `p3` the windows of the four topics start one after another;
  - `fa-launch-review`: keys `p1` … `p4`; scenes `[['overview', 1, 1], ['audience', 2, 3], ['message', 4, 5], ['ask', 6, 7]]`; kept `[{ id: 'title', from: 'p1', to: 'p4' }, { id: 'audience', from: 'p2', to: 'p4' }, { id: 'message', from: 'p2', to: 'p4' }, { id: 'ask', from: 'p2', to: 'p4' }]`; drawn `[]`; levels 1; anchored `[]` (no camera); cases: the lit chapter is `audience` in `p2`, `message` in `p3`, `ask` in `p4` (opacity 1, the other two 0.55); the chapters in `p2` … `p4` are compact and their names at least 56 high as seen; `fa-launch-review` has no gallery version and its words come from its own file.
- Docs: none.
- Acceptance: the script prints `ok` for all ten; by hand: Genetics zooms in while the title stands still and the other topics slide out of view; the topics then move one by one into the aside, smaller, Genetics lit; the launch review's chapters move into the rail and the lit one changes per scene. Screenshot every key picture and the middle of each camera move.
- Parallel: no.

### [x] P5.9 Story 6 (pin to the footer, a camera tour, anchor)

- Implementer: opus.
- Files:
  - `apps/story/frame-areas/fa-keep-goal.answer.json` (create): story 6; cameras `C3`, `C4`, `C5` computed from the compiled `p2`; its project.
  - `apps/story/src/components/frame-area-demos.ts` (change): the id, entry (two old ids), import.
  - `apps/story/gallery/use-cases/kl3-06-move-on-keep-goal/pattern.json` (change): the `v3-hand` version.
- Tests: `frame-areas.test.ts` (change), `EXPECTED` `fa-keep-goal`: keys `p1` … `p5`; scenes `[['goal', 1, 1], ['sources', 2, 5]]`; kept `[{ id: 'sources-title', from: 'p2', to: 'p5' }, { id: 'goal', from: 'p2', to: 'p5' }]`; drawn `[]`; levels 1; anchored `['sources-title', 'goal']`; cases: `goal` lies in the footer area in `p2` … `p5`, compact (its height as seen 110 within 1); `schools` has no `anchor`; in `p3` `companies` and `donors` have no state (they left), in `p4` `schools` none; the player group of `fa-keep-goal` holds both old use cases.
- Docs: none.
- Acceptance: the script prints `ok` for all eleven; by hand: the camera moves from source to source, the header and the goal in the footer never move, the sources that leave slide out with the camera.
- Parallel: no.

### [x] P5.10a Content under a view-anchored element; `dim` of a state without opacity

Decided by the lead in P5.10 (fault C of story 12, and a nit): in the hall tour, world elements pass under the anchored header while the camera moves, which the motion check counted as crossings.

- `motion-lint.ts` (`isUnderView`): a crossing between an element anchored to the view and a world element whose world box does not change in that move (or that only fades where it is) is not counted: the world element moves on screen only because the camera moves. A world element that itself moves through the anchored one still counts.
- `areas/fade.ts`: a full state written without `opacity` fades as if its opacity were 1 (it gave NaN).
- Tests: `motion-lint.test.ts` (ignored when only the camera moves; counted when the element on top is not anchored; counted when the world element itself moves), `areas-fade.test.ts` (no NaN).
- Acceptance: as P5.1; no stored project and no other story's faults change.

### [x] P5.10 Story 12 (free pictures, then a header that stays)

- Implementer: opus.
- Files:
  - `apps/story/frame-areas/fa-place-route.answer.json` (create): story 12; its project.
  - `apps/story/src/components/frame-area-demos.ts` (change): the id, entry (no old), import.
  - `apps/story/gallery/cinematic/place-with-route/pattern.json` (change): the `v3-hand` version.
- Tests: `frame-areas.test.ts` (change), `EXPECTED` `fa-place-route`: keys `['m1', 'm2', 'm3', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'c1', 'c2']`; scenes `[['morning', 1, 3], ['hall', 4, 11], ['change', 12, 14]]`; kept `[{ id: 'route-title', from: 'h1', to: 'c2' }]`; drawn `[]`; levels 1; free `['m1', 'm2', 'm3']`; anchored `['route-title']`; cases: `m1` … `m3` have no `areas`; in every `h` and `c` picture no element but `route-title` covers, as seen, more than 2% of its own area inside the header area's box; the shelves are at 0.55 in `h2` … `h6`; `distance` counts in `h6` and shows 40 in `c1`.
- Docs: none.
- Acceptance: the script prints `ok` for all twelve; by hand: the morning numbers slide, the hall comes in under a header that then stays put through every camera move (door, other end, upstairs, back), the route draws on.
- Parallel: no.

### [x] P5.11 Docs

- Implementer: sonnet.
- Files: docs only.
  - `docs/product-modules/story/frame-areas/terms.md`: Diagrams (contents form, `lines` values and defaults, counts); Move presets (`walkthrough`, `pin` with corners, `dim` with `ids` and `keep`); the compact look, `lit`, `texts`; `anchor`; the nested header's text height; shared stat widths and packed sizes.
  - `docs/product-modules/story/frame-areas/README.md`: section 5 gets one paragraph per part built here (rules as built, with the fault texts that matter); *Waiting for P5* goes; G5 is noted as written by the guide (F11).
  - `docs/technical-architecture/adr-008-frame-areas.md`: a short addendum *Anchor in the timeline* (F4, F5: why not at compile time).
  - `docs/product-modules/story/storyline-playback.md`: one paragraph: an anchored element stands still on screen while the camera moves.
  - `docs/product-modules/story/frame-areas/migration.md`: rows 5, 6, 8, 9, 10, 12 get their player id and "P5" in *v3 by hand*; the notes of F12, F13, F14; *Order of work*: FA2 done.
  - `docs/product-modules/story/roadmap.md`: FA rows: diagrams, presets, anchor built in P5; the reference set done.
  - `docs/product-modules/story/plans/frame-areas/P4-reference-set.md`: no change (its gaps table stays as written; this file says what became of each).
  - `packages/story-core/AGENTS.md`: the `areas/` row names the new modules; `anchor.ts` beside `timeline.ts`.
  - Root `AGENTS.md`, feature map row *Story frame areas*: status text (P5: diagrams, presets, anchor, twelve reference stories); code entry points add `areas/diagram.ts`, `fade.ts`, `compact.ts`, `walkthrough.ts`, `pin.ts`, `texts.ts`, `stat-widths.ts`, `anchor-fields.ts`, `packages/story-core/src/anchor.ts`, `free/steps.ts`, `free/timing.ts`; tests add `areas-diagrams.test.ts`, `anchor.test.ts`, `areas-anchor.test.ts`, `areas-fade.test.ts`, `areas-compact.test.ts`, `areas-walkthrough.test.ts`, `areas-pin.test.ts`, `areas-texts.test.ts`, `areas-gaps.test.ts`.
- Tests: none.
- Acceptance: `pnpm check` passes; every link in the changed docs resolves (read each by hand).
- Parallel: no.

## Risks and edge cases

- **Diagram sizes.** `placeBody` refuses items it cannot make readable, and the design checks then measure the labels of panels per letter. A panel's own `min` is 0.3 (F1 step 1), so a diagram may place a panel whose label the check finds too small: that is a fault the story's knobs (template sizes) must clear, not a reason to change `min`.
- **The anchor and `via`.** A transition with `via` is several timeline segments; each has its own two cameras, so the anchor holds on every leg. `viewAnchors` counts each leg as a move.
- **The anchor and arcs.** An anchored element on an `arc` path arcs on screen, not in the world: that is what "stands still on screen" means for an element that moves.
- **Compact width.** A compact panel is as wide as its words. In a narrow nav a long label is scaled down and the 56 check then fails: the fix is a shorter label (a story's choice), never a smaller check.
- **Walkthrough crossings.** The items move one after another, so they do not cross; the motion check treats the picture as choreographed, as with a `stagger`.
- **Corner pins and overlaps.** The engine checks that a corner pin covers nothing placed by areas; elements written in `states` are the writer's.
- **Text versions in kept headers.** A version is placed where D8 keeps the header; a picture that writes the header's contents names the base id or a version, and `withTextVersions` maps either to the picture's version.
- **G10 and G11 change P4 stories.** Smaller section labels and shared tile sizes may bring back size or space faults in stories 3, 4, 7 and 11. P5.6 stops and reports a fault the P4 knobs cannot clear.
- **Byte-identity.** Every new field is read only when written, and every gap fix but G9 applies only to contents (areas). G9 applies to every reveal, also a `build` in a picture without areas: a stat that counts in a revealed picture counts only in the first step where it is seen. No stored answer reveals a counting stat, so the stored projects do not change. The equality tests of the box demos, the v2 answers, the replay specs and the frame-area projects catch a leak in the step that causes it.
- **Concurrent edits.** Other sessions merge into `dev`: sync with `origin/dev` before the pull request, especially `AGENTS.md`, `roadmap.md`, `demo-stories.ts`, `player-sections.ts` and the gallery's `pattern.json` files.

## Gaps of P4: what became of each

| # | Gap | In P5 |
|---|---|---|
| G2 | A backdrop counted as a panel for the shape check | Fixed in P5.6 |
| G5 | Named columns for `columns` and `header-columns` | Not built (F11): the P6 guide says to write the grid |
| G6 | `dim` not built | P5.3; stories 7 and 11 use it |
| G7 | The title morph | P5.5 (`texts`); story 11 has one title |
| G9 | Counting across reveal steps | Test and fix in P5.6 |
| G10 | Packed items of one template differ in size | Fixed in P5.6 (shared scale) |
| G11 | A nested header as large as the top one | Fixed in P5.6 (88) |
| G12 | Stats side by side with different type sizes | Fixed in P5.6 (shared `width`) |

## Deviations from the master plan

1. **Steps reorganised.** The master plan's P5.1 to P5.5 become P5.0 to P5.11: a refactor first (P5.0, so that `free/helpers.ts` stays small), the engine parts one per step (P5.1 diagrams, P5.2 anchor, P5.3 `dim` and `lit`, P5.4 compact look, `walkthrough`, `pin`, P5.5 the title morph), the gaps (P5.6), the stories with their tests (P5.7 to P5.10), docs (P5.11). Each story comes with its tests, so every commit is green; G6 and G7 change their stories in the step that builds them.
2. **The import rule of `areas/` grows** by the spec v2 files listed in *Module layout and import rule*. Spec v2's code itself does not change.
3. **Row 6 is one story with the words of `kl3-06`** (F12); the corner pin of `kl2-17` is covered by unit tests only.
4. **Row 9 has no nested 2 × 2 team** (F14).
5. **Row 10 speaks words written in this phase** (F13); `FrameAreaStory` takes `words`, and `old` becomes a list (row 6 has two, row 10's is a player fixture).
6. **G5 is not built** (F11).
7. **`lit` is a field of its own** beside `walkthrough` (F6, F8): the master plan names "the lit `nav` entry" with the presets; it is the same fade as `dim`, and a nav filled by `contents` can use it too.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Review round 1

Status stays *in review*. Findings of the reviewer, the lead's decision on each, and the fix.

**Blocking**

- **B1. Malformed answers threw** instead of faulting: a `via` that is not a list, or entries without a `snapshotId` (`areas/anchor-fields.ts`), a state or `states` that is `null` (`free/steps.ts` `countOnce`, `areas/fade.ts`). Decision: guard them; a malformed answer gives the same `Invalid project` fault as on dev and never throws. Fixed in P5.fix1: `viaStops` skips what is not a stop, `countOnce` and `fadedStates` skip what is not a record; `free-malformed.test.ts` has one test per failing input.
- **B2. The motion check missed real crossings** (P5.10a): it skipped every crossing with an anchored element, also when the anchored element moved on screen or the camera stayed. Decision: skip only when the two cameras differ, the anchored element is at the same place on screen at both ends (within 1 design px) and the world element's box is unchanged. Fixed in P5.fix1 (`motion-lint.ts` `isUnderView`); two tests in `motion-lint.test.ts`: an anchored element that moves on screen through a still world element counts, with and without a camera move. Also nit 7: the dead branch is gone, the anchored set is computed once, one `stateAt` per time.
- **B3. An anchored header was drawn under world elements** the world passed through (the player's z order is by kind and size). Decision (a): the player draws elements with `anchor: "view"` and their parts in a layer above every world element, keeping the order inside each layer. Fixed in P5.fix2 (`apps/story/src/components/view-layer.ts`, `Stage.tsx`, `view-layer.test.ts`); F4, the ADR-008 addendum, the README and `storyline-playback.md` say so.

**Nits**

1. A camera that does not keep the frame's shape was accepted. Now a fault of free answers: `a camera keeps the frame's shape (height = width × 9/16); this one is W × H.`, tolerance 1 (`free/still-faults.ts`, P5.fix1). No stored answer faults.
2. Diagram lines in a move with a `stagger` drew in the move's last 40%, before their end arrived. Now a line that enters takes the later window of its two ends, one that leaves the earlier; lines between `reveal` steps draw in the last 40% of the step, after their newer end arrives (`staggeredLineTiming`, `timedStepMoves`, P5.fix1). The step projects of stories 8 and 9 changed for it.
3. Dividers were not anchored, nor a kept `aside`. Now dividers are anchored like backdrops, and in a move that changes the camera the elements of a leaf the second picture keeps from the first (D8, any keeping role) are anchored (`keptAcross`, P5.fix1). Tests: a divider and a kept aside stand still on screen.
4. A panel whose first text has `lines: 2` was made compact and cut. Now it is not compact (`compactSize` returns null).
5. `pin` named ids without checking them. Now `pin names elements that do not exist: x.` and `pin the panel "goal", not its part "goal-name".`
6. An element named like a text version (`title--text-2`) collided with it. Now a reserved-name fault, as D12.
7. See B2.
8. The *Risks* text on G9 is corrected: it applies to every `reveal`, also with `build` and without areas; stored answers are unaffected.
9. The import rule names `../camera`; `resolvePicture` is split under 50 lines. Nothing was added to `types.ts`.

**Traps (section 3 of the review).** A field written in the wrong place or misspelt was dropped without a word. Now snapshots, transitions, elements and staggers have a list of known fields (`free/fields.ts`, P5.fix3); any other field is a fault that says where a field of spec v3 belongs or which field a misspelling means. Every key of the stored answers (v2 use cases, the twelve frame-area answers, the box demos) is on the list.

**Pictures**

- **V1. Texts on texts in story 12.** Decision: a design check of every still, key and interim: a text that covers more than 20% of the smaller box of another seen text or icon (not two parts of one panel, not a part and its parent; a lane's title counts as a text) is a fault `texts overlap: "a" and "b"` (`free/still-faults.ts`, P5.fix4). Over the 132 stored projects only `fa-place-route` faulted (the lane title "Ground floor" under `door` in 13 pictures, and under `same-shelf` in *The same shelf*); its layout is fixed (story 12, *As built*), and `cable-label` stands above the last shelf instead of on it.
- **V2. Story 10's chapter icons were swapped in meaning.** `audience` (and its note) is now `lucide:users`, `message` (and its note) `lucide:message-square` (P5.fix4).

**Fix commits:** P5.fix1 robustness and checks, P5.fix2 the view layer, P5.fix3 unknown fields, P5.fix4 texts that overlap and the stories.

### Notes: lead decisions for story 12 (P5.10)

The answer as the table writes it compiled with motion faults the knobs could not clear. The lead decided:

- **A, B (the morning slides; morning into the hall).** With the default timing a text slid over one fading in or out, and `door` faded in over the fading "Packing" (the morning pictures have no camera, so they share the hall's world space). The answer writes its own `timing` on t1, t2 and t3: what leaves goes first, what moves in the middle, what enters last. Allowed for this story; moves without areas get no derived windows from the engine (stored answers stay byte-identical).
- **C (the tour under the header).** The screws and their label pass under the anchored header while the camera moves: the motion check no longer counts that (P5.10a), and the answer gives the header a backdrop (`show: { header: {} }`), so the world passes under a plate.
- **D (the person's straight walk)** cut across the cable and lamp labels: the person follows the route through interim pictures at the route's corners, as the gold warehouse does.
- **Camera `END`** is (1240, 600, 1200 × 675) instead of y 560: at 560 the bottom of the `upper` lane showed as a band under the header (8.8% of it inside the header area).
- `dim` on a full state without `opacity` treats the opacity as 1 (P5.10a).

### Notes: deviations of P5.3 to P5.6 accepted by the lead

- **Dim versus a written opacity (P5.3).** An `opacity` written as a field of its own (a state that writes only it, over a computed box) wins over the fade; a state written in full (a picture without areas, a box written by hand, D3) is the element's own state and fades to `min(opacity, 0.55)`, so `dim` with `ids` works in pictures without areas too.
- **Compact panels never grow (P5.4).** In a wide cell a compact panel stays at its compact size, so a column of them in an aside stays one row each.
- **`compactIds` (P5.4)** has a third clause besides F7's two: a panel that was compact stays compact while it stays in a leaf of the role it was compact in (a pin to a footer, kept there by D8).
- **Title morph with a stagger (P5.5).** The text-swap windows apply also when the transition has a `stagger`, which does not name the versions.
- **G11 (P5.6)** applies to texts only: icons and logos in a nested header keep the role's line, so they stay above the icon minimum of 96.
- **G12 (P5.6)**: a number keeps the decimals it is written with (4.6 shows as 4.6), in its content or in any picture, unless it sets its own `decimals`.
