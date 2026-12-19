# P9 — Reflow to other aspect ratios

Master plan: [master-plan.md](./master-plan.md) · Status: dropped, not built (the product owner, 2026-12-19: only 16:9 is needed for now, and another ratio mostly needs its own animation, generated for that ratio, not a reflow of the 16:9 one). Kept as measurements for that later work

## Context

A spec v3 answer is written for a 16:9 frame of 1920 × 1080 design pixels. The guide says so ("a camera … `height = width × 9 / 16`; without one it shows `0 0 1920 1080`"), and ADR-008 lists "responsive grids … the frame stays 16:9" as out of scope. P9 lays every story with areas out again for other frames, in the browser and on the server. It does not ask the model for anything new.

What is decided:

- **The ratios are 16:9, 9:16, 1:1 and 4:5** (product owner, 2026-12-19).
- **Stored data is not a constraint; good architecture is** (product owner, P8).
- **P6:** titles and labels shrink to a readable floor and are then cut, with a fault. Bodies are cut with a fault. Key frames decide sizes.
- **P8:**
  - every panel has a type and an optional `sizing`;
  - children never stretch;
  - in `auto` tracks a panel grows longer (fit-content);
  - sizes are shares, never pixels.
- **P7:** live text edits. A reflow works with the edits. The target is 50 ms per layout.

### Where the frame is fixed today

The free path assumes 16:9 in five places, all in `packages/story-core/src`:

- `free/assemble.ts:46`, `assembleFreeProject`: the literal `{ aspectRatio: '16:9', designWidth: 1920, designHeight: 1080 }`.
- `free/helpers.ts`:
  - `seenScaleOf` (line 128): `DEMO_FRAME.designWidth / camera.width`;
  - `withAreas` (line 166): `resolvePicture(…, frame: DEMO_FRAME)`;
  - `expandFreeScene` (line 380): `viewAnchors(…, frame: DEMO_FRAME)`.
- `free/still-faults.ts`, `cameraShapeFaults`: the message text says "(height = width × 9/16)"; its test of the shape already uses the project's frame.

`design-faults.ts`, `still-faults.ts`, `motion-lint.ts` and `lint.ts` already read `project.frame`. In the player:

- `apps/story/src/app/globals.css` fixes `.stage-frame` to `aspect-ratio: 16 / 9` and `.stage-canvas` to 1920 × 1080;
- `KeyFrameRail.tsx` uses `aspect-video`.

`Stage.tsx` and `Strokes.tsx` already scale by `project.frame`.

### Measured: three ways to meet another ratio

There were three options for how an area template meets another ratio:

- **A, the same grid:** the grid as written, laid out in the new view.
- **B, a grid per ratio:** the model writes one per ratio.
- **C, rules:** the engine reflows the written grid.

B needs a new guide section, an answer about four times as large, and a model run for each change. The 16:9 answer could not be used without it. A and C were measured on the 12 hand-written reference stories (`apps/story/frame-areas/fa-*.answer.json`) with the estimate measurer and every check, counting ids (scratch prototype: a copy of story-core with the rules below added; not committed).

In 16:9 every story has 0 faults, as stored. The rules of option C were measured one at a time:

- **restack:** areas side by side in the view's grid are stacked, in reading order;
- **flip:** a row, column or grid of items turns or wraps when that makes its items at least 20 % larger;
- **cameras:** a camera keeps its subject.

| Ratio | Option | too small | empty band | cut | overlap | motion |
|---|---|---|---|---|---|---|
| 9:16 | A, same grid | 225 | 26 | 16 | 0 | 1 |
| 9:16 | A + flip | 205 | 26 | 16 | 0 | 0 |
| 9:16 | **C: restack + flip + wrap + cameras** | **68** | **16** | **0** | 0 | 0 |
| 1:1 | A | 225 | 14 | 16 | 11 | 0 |
| 1:1 | restack only rows with a nav or aside, + flip | 205 | 10 | 7 | 11 | 0 |
| 1:1 | **C** | **219** | **8** | **0** | 11 | 0 |
| 4:5 | A | 225 | 20 | 16 | 0 | 1 |
| 4:5 | **C** | **147** | **13** | **0** | 0 | 0 |

Two variants were rejected:

- **Flip without wrap** (9:16: 106 too small; 4:5: 186): C uses both flip and wrap.
- **Rows sized in proportion to the 16:9 columns** (9:16: 68 too small with 19 empty bands; 1:1: 223 too small): C keeps the simpler track rule of D3.

The threshold for a flip, from 1.1 to 1.5, changes little (4:5: 139 to 147).

Per story with C (too small / empty band; other faults named):

| Story | 9:16 | 1:1 | 4:5 | What is left |
|---|---|---|---|---|
| agenda | 6 / 0 | 6 / 0 | 6 / 0 | `points` 55 against the floor of 56; icons 86 against 96 |
| food-bank-history | 15 / 2 | 15 / 1 | 15 / 1 | a timeline diagram has no vertical form |
| four-corners | 0 | 12 / 0 | 8 / 0 | a 2 × 2 grid in a square |
| genetics | 0 / 1 | 8 / 0 | 4 / 0 | |
| keep-goal | 0 / 1 | 0 | 0 / 1 | |
| launch-review | 0 | 0 | 0 | |
| now-next-later | 6 / 0 | 22 / 0 | 19 / 0 | three columns of cards |
| old-new | 0 / 1 | 18 / 1 | 9 / 1 | |
| org-chart | 14 / 2 | 14 / 1 | 14 / 2 | a tree diagram has no vertical form |
| place-route | 27 / 6 | 27 / 3, 11 overlap | 27 / 6 | a free world wider than the frame, seen at about 0.56 of its 16:9 size; in 1:1 the view-anchored title lies over the world |
| planning-board | 0 | 97 / 0 | 45 / 0 | 12 dense pictures; a square has 56 % of the room |
| quarterly-results | 0 / 3 | 0 / 2 | 0 / 2 | |

The same grid (A) is worse in every ratio and cuts 16 texts in each. C cuts none. What is left is mostly content that does not fit a narrow or square frame at a readable size: diagrams with one orientation, a world wider than the frame, and dense pictures in a square. The faults say so; that is the "no longer fits" of the master plan (D5).

**Assembly times** (Node, the estimate, warm median of 5, ms):

| Story | 16:9 | 9:16 | 1:1 | 4:5 |
|---|---|---|---|---|
| planning-board | 6.6 | 5.4 | 5.8 | 6.0 |
| genetics | 2.1 | 2.1 | 1.9 | 1.8 |
| place-route | 2.1 | 2.1 | 2.2 | 2.2 |
| the other nine | 0.8–1.9 | 0.7–1.8 | 0.7–1.9 | 0.6–1.7 |

A reflow costs one assembly in the new frame, plus the 16:9 layout its cameras are read from (D4). In the browser, P7 measured a median of 12.6 to 13.5 ms per assembly with the canvas measurer. A ratio switch therefore costs about 13 ms, and an edit in another ratio about 26 ms (16:9 and the ratio). Both are within the target of 50 ms.

## Design

### D1. The decisions

| Question | Decision |
|---|---|
| How an area template meets another ratio | **Rules (C)**: one written answer; the engine restacks the view's grid (D3), turns or wraps lines of items (D3), and keeps each camera's subject (D4). Per-ratio grids written by the model (B) go to the roadmap. |
| Frames | Each ratio keeps a **short side of 1080**: 1920 × 1080, 1080 × 1920, 1080 × 1080, 1080 × 1350 (D2). |
| Readable floors in narrow frames | **Unchanged** in design pixels (80 for text, 56 for footers and panel labels, 96 for icons, 180 for figures). With a short side of 1080 in every frame, each floor is the same share of the short side, so letters are as large on a phone held upright as on a screen held wide. |
| 16:9 | **Byte-identical**: the rules run only when the frame is not the written frame (1920 × 1080). Golden lines unchanged. |
| Project fields | `Project.frame` (exists) is set by the assembly. **Nothing new is stored**: a reflowed project is computed on demand, in the browser like *Measured here* and on the server for checks (D6). No world size field: the world is unbounded, and cameras say what is seen. |
| Free pictures | They are seen through a camera that keeps their subject (D4). "No longer fits" means a free picture has floor faults ("too small") or "outside the view" faults in that frame, which are the existing checks measured in the new frame (D5). |
| Diagrams | Keep their geometry (a timeline stays horizontal, a tree stays top-down), contain-fitted in their area. Vertical forms go to the roadmap. |
| Faults per ratio | Shown to people (the player's checks, the contact sheet, the report script), **not sent to the model**. **The guide does not change** in P9 (D7). |
| Player | A ratio switch beside the layout switch. A ratio other than 16:9 is always laid out here (D8). |
| Contact sheet | `/lab/reflow`: the 12 reference stories, every key still in the four ratios, counts of faults by class and the time of each layout, and a Markdown report (D9). |

### D2. Frames (story-core, `reflow/frames.ts`)

```ts
export const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:5'] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];
export const isAspectRatio = (value: unknown): value is AspectRatio;
/** The frame of a ratio: the short side is 1080 design px. */
export function frameOf(ratio: AspectRatio): Frame;
// '16:9' → { aspectRatio: '16:9', designWidth: 1920, designHeight: 1080 }
// '9:16' → 1080 × 1920; '1:1' → 1080 × 1080; '4:5' → 1080 × 1350
/** The frame answers are written for: `DEMO_FRAME` (1920 × 1080). */
export const WRITTEN_FRAME: Frame; // = DEMO_FRAME
/** True for 1920 × 1080 (the `aspectRatio` string is not read): the reflow rules do not run. */
export function isWrittenFrame(frame: Frame): boolean;
/** A frame no wider than tall (9:16, 4:5, 1:1): areas side by side are stacked (D3). */
export function isUpright(frame: Frame): boolean; // designWidth <= designHeight
/** "height = width × 9/16" for 1920 × 1080; the fraction is height / width reduced (16/9, 1/1, 5/4). */
export function cameraShapeText(frame: Frame): string;
```

Any `Frame` works in the engine. The four ratios are the ones named in the UI and the tests.

### D3. Areas and items in another frame

**Restack** (`reflow/restack.ts`), only when `isUpright(frame)` and not `isWrittenFrame(frame)`:

```ts
/** The view's grid of a picture with its areas side by side stacked in reading order; `areas` unchanged when nothing is side by side, the grid has faults, or the result would have more than 8 rows. */
export function restackedAreas(areas: unknown, frame: Frame, where: string): unknown;
/** A written snapshot with `restackedAreas` applied to its `areas` (other fields as written). */
export function restackedSnapshot(snapshot: Json, frame: Frame): Json;
```

The rules:

1. Read the top-level grid with `gridOf(areas, areas.roles, where, true)` (`areas/templates.ts`). If `areas` is not an object or `gridOf` gives faults, return `areas` as written.
2. Go through the rows in order. A row with one distinct area name (or only `.`) stays one row with its track. A name already placed in an earlier row (an area spanning rows) is not placed again.
3. A row with two or more distinct names becomes one row per name. The order is `ROLE_FACTS[role].readingRank` (header 0, nav 1, main 2, section 3, aside 4, footer 5), then left to right. `.` cells in it are dropped.
4. **Track of a stacked row:**
   - `auto` when the written row is `auto`;
   - otherwise, from the area's first column:
     - `p%` becomes `(p / 25)fr`, rounded to 4 decimals (25 % = 1fr);
     - `nfr` stays `nfr`;
     - `auto` stays `auto`.

   Measured: rows in exact proportion to the 16:9 columns were worse (Context). A side column of 22–25 % needs about the height of one `fr` once its list lies across the frame.
5. The result is `{ ...areas, template: string[] (one name per row), columns: ['1fr'], rows: tracks }`. `split`, `roles`, `gap`, `divider` and the other fields are kept. If the new template has more than 8 rows (`MOST_TEMPLATE_ROWS`), return `areas` unchanged.
6. Nested grids (`split`) are not restacked (roadmap). Their items still turn and wrap (below).

**Turn and wrap** (`reflow/flip.ts`). An entry of `contents` laid out as `row`, `column` or `grid` (written, or implicit by `implicitLayout`), with 2 or more ids, in a reflowed frame:

```ts
export const FLIP_GAIN = 1.2;
export interface LineLayout { layout: 'row' | 'column' | 'grid'; columns?: number }
/** The layout an entry takes in a reflowed frame: the written one unless another makes its items at least FLIP_GAIN times larger. */
export function reflowedLayout(written: LineLayout, box: Box, units: readonly Size[], gap: number): LineLayout;
/** The scale its items take in `box` (the largest unit width and height over all items). */
export function lineScale(layout: LineLayout, box: Box, units: readonly Size[], gap: number): number;
```

- `lineScale`:
  - n items, the largest unit `w × h`;
  - `row`: `min((W − (n−1)·gap)/n / w, H / h)`;
  - `column`: `min(W / w, (H − (n−1)·gap)/n / h)`;
  - `grid` of c columns and r = ⌈n/c⌉ rows: `min((W − (c−1)·gap)/c / w, (H − (r−1)·gap)/r / h)`;
  - `columns` absent on a grid means `⌈√n⌉`, as `free/arrange.ts` `cells` does.
- **Candidates:**
  - for a `row` or `column`: the other line, then `grid` with c = 2 … n−1 columns, in that order;
  - for a `grid` of c columns: only `grid` with ⌈n/c⌉ columns, and only if that differs from c.
- **Choice:** the candidate with the largest scale, the first in candidate order on a tie. It is taken only when its scale is greater than `FLIP_GAIN ×` the written scale; otherwise the written layout stays.
- **Inputs:**
  - **units:** `input.sizes.get(id)`, else `naturalSize(element, input.elements, input.measuring ?? ESTIMATE_MEASURING)` (`verbs/children.ts`), else `{ width: 1, height: 1 }`;
  - **gap:** `(entry.gap ?? CONTENTS_GAP) × input.unit`;
  - **box:** the leaf's box (before `inset` or `size`).
- **All ids of the entry decide**, not the ids shown in a step, so the steps of a reveal keep their places.
- **Not turned:** `center`, `stack`, `slots`, `free`, diagrams and single items.
- **`walkthrough` columns are turned like any column.** Measured: *Launch review* is clean in every ratio.

### D4. Cameras keep their subject (`reflow/cameras.ts`)

A camera written for 16:9 is aimed at something. In another frame the same rectangle shows a different part of the world, with the wrong shape. The subject of a camera is found in the **reference**: the same answer laid out in 16:9 with the same measurer and font.

```ts
export interface CameraSubject {
  /** Where the subject is read in the reflowed run: this snapshot's written boxes, the written snapshot before it, or none. */
  from: 'own' | 'before' | 'none';
  ids: readonly string[];
  /** The written camera, or 0 0 1920 1080 for a free picture (no `areas`) without one; 16:9 design px. */
  window: Box;
  /** The union of the ids' world boxes in the reference; null for `none`. */
  box: Box | null;
}
export interface Reflow {
  frame: Frame;
  subjects: ReadonlyMap<string, CameraSubject>;
}
/** The reflow of `written` snapshots into `frame`; undefined for the written frame. */
export function reflowOf(frame: Frame, written: readonly Json[], reference: Project): Reflow | undefined;
/** The camera a subject asks for in `frame`; `now`: the subject's union box in the reflowed run (null: none found). */
export function reflowedCamera(subject: CameraSubject, now: Box | null, frame: Frame): Camera;
/** `snapshot` with its camera replaced (D4.3); `before`: the states of the previous written snapshot's whole picture in this run. */
export function withReflowedCamera(snapshot: Json, reflow: Reflow, before: Readonly<Record<string, ElementState>> | undefined): Json;
```

**D4.1 Which snapshots.** A subject is found for:

- every written snapshot with a written `camera`;
- every free picture without `areas` and without a camera, through the window 0 0 1920 1080.

A picture with `areas` and no camera has none: its areas are laid out in the whole new frame.

**D4.2 The subject**, in the reference:

- **Candidates:** the elements seen in a snapshot through the window. An element counts when it is:
  - top level (no `parentId`);
  - not anchored to the view;
  - not drawn by the areas engine (ids ending `--area`, `--area-<n>` or `--divider-<n>`; `isDividerId` and `backdropId` in `areas/drawn.ts`);
  - of opacity above 0.001 and positive size;
  - no larger than 80 % of the window's area;
  - at least 50 % inside the window.
- **`own`:** the candidates of this snapshot that the snapshot writes with a full box (`x`, `y`, `width`, `height` numbers, opacity not 0).
- **`before`:** when `own` is empty, every candidate of the previous written snapshot (written order).
- **`none`:** when both are empty.

`box` is the union of the ids' world boxes (`resolveWorldStates`) in the reference snapshot they were read from. A snapshot id missing in the reference gives `none`.

**D4.3 The new camera** (`reflowedCamera`), with W × H the frame:

- **`none`, or `now` null:** keep the zoom and the centre as shares.
  - `z = 1920 / window.width`;
  - centre `((cx / 1920)·W, (cy / 1080)·H)`;
  - size `W/z × H/z`.
- **Otherwise, the share box:**
  1. Find the part of the 16:9 view that the subject took, clipped to the view:
     - `sx = max(0, (box.x − c.x)/c.width)`, `sy` alike;
     - `ex = min(1, (box.right − c.x)/c.width)`, `ey` alike;
     - `sw = max(0.05, ex − sx)`, `sh` alike.
  2. Size the new camera so that `now` fills that share in one direction and fits in the other:
     - `width = max(now.width / sw, (now.height / sh)·W/H)`;
     - `height = width·H/W`.
  3. Place the camera so that the subject's centre falls at the same share of the view:
     - `x = now.cx − (sx + sw/2)·width`;
     - `y = now.cy − (sy + sh/2)·height`.

  A "fill" variant (scale by the subject's fill of the window) measured 1–3 more faults; not used.
- **`now`:**
  - for `own`, the union of the ids' written boxes in this snapshot (world boxes, top level);
  - for `before`, the union of the ids' states (opacity above 0.001) in the **whole picture** of the previous written snapshot as expanded in this run: the last picture of its expansion, top-level states, so local equals world.

  This is why cameras are set in the expansion loop (`expandSnapshots`), one written snapshot at a time, in one pass.
- A camera's height is always `width × H/W`, so `cameraShapeFaults` finds nothing on a reflowed camera.

**D4.4 Floors under a reflowed camera.** `seenScaleOf(snapshot, frame)` becomes `frame.designWidth / camera.width`. In the written frame `floorScales` is unchanged. In a reflowed frame the scales are taken in the loop, because cameras are known only there:

- a key snapshot: its own reflowed camera's scale;
- an interim snapshot: the scale of the last key snapshot before it in this run, else its own.

This differs from the 16:9 rule only for an interim picture before the first key picture.

**D4.5 Where the reference comes from:**

- `assembleFreeStory(answer, segments, id, { frame, reference? })` uses `reference` when given: the browser passes its 16:9 measured project (D8).
- Otherwise it assembles the reference itself, with the same options and no `frame`.
- A reference that does not assemble returns its own `{ project: null, faults }`.

### D5. Free pictures, and "no longer fits"

A free picture (no `areas`) keeps its written world boxes. In another frame it is seen through the camera of D4. Because the subject is contain-fitted, a world wider than the frame is seen smaller: *Place and route* at about 0.56 of its 16:9 size in 9:16.

**A picture no longer fits a frame when, in that frame, it has a fault of these kinds:**

- "text too small to read";
- "icons too small";
- "numbers too small";
- "… is outside the view".

These are the existing checks (`design-faults.ts`, `lint.ts`), measured as seen in the new frame. No new message text is added. The contact sheet marks such a picture *does not fit* (D9). The checks are not sent to the model (D7).

### D6. The assembly for a frame (story-core)

- `free/story.ts`, `FreeStoryOptions`:
  - `frame?: Frame` (omitted: the written frame);
  - `reference?: Project` (D4.5).
- `assembleFreeStory`, when `frame` is given and `!isWrittenFrame(frame)`:
  1. take or assemble the reference;
  2. `reflowOf(frame, snapshots, reference)`;
  3. `expandFreeScene(…, { reflow })`;
  4. `assembleFreeProject(piece, segments, id, frame)`.

  With the written frame, or without `frame`, it runs exactly as today.
- `free/helpers.ts`, `expandFreeScene(scene, { measuring?, requirePanelTypes?, reflow?: Reflow })`. With a reflow:
  - the written snapshots go through `restackedSnapshot(…, reflow.frame)` before anything reads them;
  - `withAreas` resolves pictures in `reflow.frame` (with `PlaceInput.reflow = true`, so D3's turn and wrap runs in `areas/contents.ts`);
  - `expandSnapshots` sets cameras with `withReflowedCamera` and takes floor scales as D4.4 says;
  - `viewAnchors` gets `reflow.frame`.
- `areas/contents.ts`:
  - `PlaceInput.reflow?: boolean`;
  - `arrangedBoxes` calls `reflowedLayout` when it is true; with a `grid` result it uses the new `columns`.
- `areas/picture.ts`: `resolvePicture` passes `reflow: true` to `placeContents` when `!isWrittenFrame(context.frame)`.
- `free/assemble.ts`, `assembleFreeProject(answer, segments, id, frame: Frame = DEMO_FRAME)`: the project's `frame` is `{ ...frame }`.
- `free/still-faults.ts`: `cameraShapeFaults` builds its text with `cameraShapeText(project.frame)`. The 16:9 text is unchanged: "height = width × 9/16".
- `reflow/report.ts`, the server-side and test helper for counting checks per ratio:

  ```ts
  export const FAULT_CLASSES = ['small', 'cut', 'empty', 'outside', 'overlap', 'camera', 'motion', 'other'] as const;
  export type FaultClass = (typeof FAULT_CLASSES)[number];
  export type FaultCounts = Readonly<Partial<Record<FaultClass, number>>>;
  /** The class of one fault line, by the words of the existing messages. */
  export function faultClass(fault: string): FaultClass;
  /** Counts by class: a "small" or "cut" line counts the ids it names ("<id>" (<n>)), at least 1; any other line counts 1. */
  export function faultCounts(faults: readonly string[]): FaultCounts;
  /** True when the faults of one picture say it does not fit (D5). */
  export function doesNotFit(faults: readonly string[]): boolean;
  ```

  Each class is matched by these words:
  - `small`: "too small to read", "icons too small", "too small for their icons", "numbers too small";
  - `cut`: "cut off", "longer than its box";
  - `empty`: "% of the frame is empty", "covers only";
  - `outside`: "outside the view", "outside its area";
  - `overlap`: "overlap";
  - `camera`: "a camera keeps the frame's shape";
  - `motion`: messages of `motionFaults` and `silenceFaults` (the implementer reads their texts in `free/faults.ts` and lists the exact words);
  - `other`: everything else.

  `freeFaults` caps at 30 lines (`MAX_FAULTS`), so counts from `assembleFreeStory` are at most those of Context, which were not capped.

### D7. The model and the guide

Not changed in P9:

- **The answers are written for 16:9, and the engine reflows them.** The levers that would remove the remaining faults (fewer items per picture, shorter labels, no world wider than the frame) would make the 16:9 pictures emptier. That is a product choice, not a fix.
- **The faults per ratio are shown to people** (the player's checks, the contact sheet, `scripts/reflow-report.ts`), not to the model.

The guide's camera sentence stays true: answers are still written in 16:9. Roadmap:

- the model writes a picture's variant for a ratio when a picture does not fit;
- vertical timeline, tree and flow diagrams;
- restacking nested `split` grids;
- keeping a free world clear of the view-anchored title (1:1 *Place and route*).

### D8. The player

- **Hook** `apps/story/src/lib/measure/use-reflowed-project.ts`:

  ```ts
  /** The chosen ratio's layout: `measured` itself for 16:9; otherwise the answer assembled for the ratio's frame with `measured` as the reference, memoised per source, measured, font and ratio. */
  export function useReflowedProject(source: LayoutSource | null, measured: MeasuredLayout, font: FontId, ratio: AspectRatio): MeasuredLayout;
  ```

  When `measured` is not ready, the result follows it:
  - `none` → `none`;
  - `waiting` → `waiting`;
  - `failed` → `failed`, with the first fault "The 16:9 layout made here failed, so <ratio> cannot be laid out." followed by its faults.
- **Assembly** `measured-layout.ts`, `assembleMeasured(source, stored, measurer, font, reflow?: { frame: Frame; reference: Project })`:
  - passes `frame` and `reference` to `assembleFreeStory`;
  - `ready` and `failed` get `ratio?: AspectRatio` (absent: 16:9);
  - for a reflow, `stored` is the 16:9 measured project, so `boxes` counts the text boxes that differ from 16:9.
- **Choice** `use-layout-choice.ts`, `useLayoutChoice(project, answer, font, ratio: AspectRatio = '16:9')`:
  - `measured` is the chosen ratio's layout;
  - `Held` keeps `ratio` too, so the last ready layout of the same project, font **and ratio** stays drawn while letters load;
  - with a ratio other than 16:9, `shown` is `measured` once ready. Until then the stored 16:9 project is drawn, and the status says so.
- **Switch** `components/RatioSwitch.tsx`:
  - a group `aria-label="Aspect ratio"`, label *Ratio*, four buttons `16:9`, `9:16`, `1:1`, `4:5` with `aria-pressed`;
  - shown when the layout switch is (`layout.hasSource`);
  - stories with a voice or timed segments have no source and no switch, as today.
- **Layout switch** `LayoutSwitch.tsx`, with a ratio other than 16:9:
  - *Stored* is disabled, with the title "Stored layouts are 16:9; other ratios are laid out here";
  - the status reads:
    - ready: "Laid out here for 9:16 in Inter: 210 of 230 text boxes differ from 16:9, 12.1 ms, 3 checks";
    - failed: "Not laid out for 9:16 (2 faults); 16:9 stored shown";
    - waiting: as today.
- **Viewer** `StoryViewer.tsx`:
  - `const [ratio, setRatio] = useState<AspectRatio>('16:9')`, passed to `useLayoutChoice`;
  - `changeRatio(next)` pauses at the same time, because beats and their times do not depend on the frame;
  - the font picker and text edits feed both layouts, so an edit re-lays out 16:9 and the chosen ratio.
- **Stage** (`Stage.tsx`, `globals.css`):
  - `stageStyle` sets the custom properties `--frame-w` and `--frame-h` from `project.frame`;
  - the CSS reads them:
    - `.stage-frame`: `aspect-ratio: var(--frame-w) / var(--frame-h)`, and `width: min(100%, calc((100dvh - 14rem) * var(--frame-w) / var(--frame-h)))` (the `caption-band` rule likewise with 19rem);
    - `.stage-canvas`: `width: calc(var(--frame-w) * 1px)` and `height: calc(var(--frame-h) * 1px)`;
  - `:root` defaults are `--frame-w: 1920; --frame-h: 1080`, so every other stage (gallery, judge, storyboard) is unchanged.
- **Rail** `KeyFrameRail.tsx`: a thumbnail keeps the rail's height (81 px: `w-36` at 16:9) and takes its width from the frame, `aspectRatio: W / H`, centred in its button.

### D9. The contact sheet (`/lab/reflow`)

- **Stories:** the 12 reference stories (`FRAME_AREA_IDS`), loaded by `useDriftSource` (`components/lab/drift/use-drift-source.ts`).
- **Font:** a select, Inter by default, any font of the catalogue.
- **One story at a time** (a select, default the first):
  - four rows, 16:9, 9:16, 1:1 and 4:5;
  - each row has the story's key stills, each a `Stage` at `stopTime` of its key stop with `wholeText`, 180 px high and `180 × W/H` wide, wrapping;
  - each row is headed by its fault counts by class, its assembly time and its pictures that *do not fit*;
  - a still that does not fit has a red ring and the title of its faults.
- ***Run all***:
  - for each story: the 16:9 measured layout (the reference), then the three reflows;
  - with the browser measurer, without stills;
  - a table: story × ratio, counts by class, ms;
  - totals per ratio;
  - the median ms per ratio.
- ***Copy report***: the table as Markdown, `markdownReflowReport(font, rows)`.
- **Timing:** each ratio's assembly is timed alone, the reference once per story and font. The 50 ms target applies to each.

## Steps

The golden test (`apps/story/src/lib/__tests__/estimate-golden.test.ts`) is never run with `-u`. **No golden line changes in any step of P9**: 16:9 is byte-identical. `replay.test.ts`, `areas-*.test.ts` and `measured-layout-stored.test.ts` stay unchanged in every step. Commits follow the master plan's Execution block.

### [ ] P9.1 Frames, and the frame through the free assembly

- Files:
  - `packages/story-core/src/reflow/frames.ts` (create, under 80 lines): D2.
  - `packages/story-core/src/free/assemble.ts` (change): `assembleFreeProject(answer, segments, id, frame: Frame = DEMO_FRAME)`; the project's `frame` is `{ ...frame }`.
  - `packages/story-core/src/free/story.ts` (change): `FreeStoryOptions.frame?: Frame`. With a frame that is not the written frame, `assembleFreeStory` passes `{ frame }` to `expandFreeScene` (as `reflow: { frame, subjects: new Map() }` until P9.4) and the frame to `assembleFreeProject`. `reference` is added in P9.4.
  - `packages/story-core/src/free/helpers.ts` (change): `expandFreeScene` option `reflow?: Reflow`. The type `Reflow` is declared in `reflow/cameras.ts` (create it with only the two interfaces of D4 in this step). The frame, `reflow?.frame ?? DEMO_FRAME`, goes to:
    - `seenScaleOf(snapshot, frame)` and `floorScales(snapshots, frame)`;
    - `withAreas` (`resolvePicture`'s `frame`);
    - `viewAnchors`.

    Written cameras are kept as written in this step.
  - `packages/story-core/src/free/still-faults.ts` (change): `cameraShapeFaults` uses `cameraShapeText(project.frame)`.
  - Comments that say 1920:
    - `areas/overflow.ts:63`: "frame width / its width";
    - `free/design-faults.ts:16`: "in design pixels of the project's frame (short side 1080)";
    - `areas/picture.ts:32`: "the project's frame for free scenes".
  - `packages/story-core/src/index.ts` (change): export `ASPECT_RATIOS`, `isAspectRatio`, `frameOf`, `WRITTEN_FRAME`, `isWrittenFrame`, `isUpright`, and the types `AspectRatio` and `Reflow`.
- Tests:
  - `packages/story-core/src/__tests__/reflow-frames.test.ts` (create):
    - `frameOf` of each ratio: the four sizes of D2, and `aspectRatio` equal to the ratio;
    - `isAspectRatio('9:16')` is true; `'16:10'`, `16` and `undefined` are false;
    - `isWrittenFrame(frameOf('16:9'))` is true; `{ aspectRatio: 'x', designWidth: 1920, designHeight: 1080 }` is true; `frameOf('1:1')` is false;
    - `isUpright`: 9:16, 4:5 and 1:1 are true; 16:9 is false;
    - `cameraShapeText`: "height = width × 9/16", "16/9", "1/1", "5/4".
  - `packages/story-core/src/__tests__/reflow-assembly.test.ts` (create; a small answer built in the test: `header-main`, a title, a row of three `card` panels in `main`, one free picture with a written camera 0 0 960 540; `perCharMeasurer(0.5)` from `measurer-helpers.ts`):
    - without `frame`, and with `frame: frameOf('16:9')`: `toEqual` the same project and the same faults;
    - with `frameOf('9:16')`: `project.frame` is 1080 × 1920; the header's backdrop lies within x 0–1080 and y 0–1920; the free picture's written camera gives the camera fault with "16/9" in its text (P9.4 removes it);
    - with `frameOf('1:1')`: `project.frame` is 1080 × 1080.
  - `apps/story/src/lib/__tests__/reflow-stored.test.ts` (create, node; answers read as `measured-layout-stored.test.ts` reads them): for each of the 12 hand answers, the 10 drafts in `frame-areas/drafts/` and the two fixtures (`long-texts.json`, `panel-sizes.json`), `assembleFreeStory(…)` and `assembleFreeStory(…, { frame: frameOf('16:9') })` give equal projects and faults.
- Docs: `docs/technical-architecture/adr-011-reflow-to-other-ratios.md` (create, `Proposed`):
  - **Context:** the frame was fixed at 16:9, and the owner asked for four ratios;
  - **Options:** A, B and C with Context's measured table;
  - **Decision:** C, frames with a short side of 1080, unchanged floors, computed on demand, the model unchanged;
  - **Consequences:** what still does not fit, and the roadmap.

  Also:
  - `docs/technical-architecture/architecture-decisions.md`: the row of the new ADR;
  - `adr-008-frame-areas.md`, *Out of scope*: "The frame stays 16:9" becomes "One grid per answer; other ratios are reflowed by rules (ADR-011)".

  If ADR-011 is taken when the step runs, use the next free number and say so in the commit body.
- Acceptance:
  - `pnpm check` passes;
  - no golden line changes;
  - `reflow-stored.test.ts` shows 16:9 identical for all 24 answers.
- Commit: `feat(story): frames per aspect ratio through the free assembly (TM P9.1)`
- Parallel: no

### [ ] P9.2 Areas side by side are stacked in an upright frame

- Files:
  - `packages/story-core/src/reflow/restack.ts` (create, under 120 lines): D3 restack (`restackedAreas`, `restackedSnapshot`).
  - `packages/story-core/src/free/helpers.ts` (change): in `expandFreeScene`, with a reflow whose frame `isUpright`, `const written = list(scene.snapshots).map((one) => restackedSnapshot(one, reflow.frame))`. It is used wherever `expandFreeScene` read `list(scene.snapshots)`: `withSharedStatWidths` and `expandedSnapshots`.
- Tests: `packages/story-core/src/__tests__/reflow-restack.test.ts` (create). `restackedAreas` in `frameOf('9:16')`:
  - `{ template: 'nav-main' }` (columns `22%`, `1fr`) → template `['nav', 'main']`, rows `['0.88fr', '1fr']`;
  - `{ template: 'holy-grail' }` → header, nav, main, aside, footer in that order; header and footer keep their `auto` rows;
  - `{ template: 'columns', columns: ['1fr', '1fr', '1fr'] }` → three rows of `1fr`, in written order;
  - `{ template: 'nav main' }` (a template written as a string of names) → as `nav-main` with the role tracks of `gridOf`;
  - `{ template: 'header-main' }` (nothing side by side) → returned as the same object (`toBe`);
  - `aside-main` (aside written first) → main above aside (reading rank);
  - a written `['a b', 'a c']` (`a` spans two rows) → `['a', 'b', 'c']`, `a` once, with the first row's track;
  - a row with `.`: `['a .', 'b c']` → `['a', 'b', 'c']`;
  - an `auto` row of two → two `auto` rows;
  - a grid of 3 × 3 distinct names (9 rows) → unchanged;
  - `split` kept as written; `roles`, `gap` and `divider` kept;
  - a grid with a fault (`columns` of the wrong length) → unchanged;
  - `undefined`, a string, a list → unchanged;
  - with `frameOf('16:9')` → unchanged; with `frameOf('1:1')` → restacked.

  Also `restackedSnapshot` on a snapshot without `areas` returns it unchanged, and `reflow-assembly.test.ts` adds: in 9:16 the three cards' area `main` lies under the header across the frame.
- Docs: none in this step (P9.10).
- Acceptance:
  - `pnpm check` passes;
  - no golden line changes;
  - `reflow-stored.test.ts` still shows 16:9 identical.
- Commit: `feat(story): stack areas side by side in an upright frame (TM P9.2)`
- Parallel: no

### [ ] P9.3 Rows, columns and grids turn or wrap when their items grow

- Files:
  - `packages/story-core/src/reflow/flip.ts` (create, under 100 lines): D3 turn and wrap (`FLIP_GAIN`, `LineLayout`, `lineScale`, `reflowedLayout`).
  - `packages/story-core/src/areas/contents.ts` (change):
    - `PlaceInput.reflow?: boolean`;
    - in `arrangedBoxes`, when `input.reflow` is true and the layout is `row`, `column` or `grid` with 2 or more ids, `reflowedLayout` replaces the layout and the entry's `columns`;
    - units as D3 says (`naturalSize` from `verbs/children.ts`);
    - the file stays under 400 lines; put a helper `unitsOf(entry, input)` beside `arrangedBoxes`.
  - `packages/story-core/src/areas/picture.ts` (change): `placeContents({ …, ...(isWrittenFrame(context.frame) ? {} : { reflow: true }) })`.
- Tests: `packages/story-core/src/__tests__/reflow-flip.test.ts` (create):
  - `lineScale` for row, column and grid on a box of 1000 × 400 with three units of 100 × 100 and a gap of 20: 3.2, 1.2 and, for a grid of 2 columns, `min(490/100, 190/100)` = 1.9;
  - `reflowedLayout`:
    - a row of 4 in a tall box (400 × 1600) → column;
    - a row of 6 units of 100 × 100, gap 20, in a box of 1000 × 1000 → `grid` of 2 columns (row 1.5, column 1.5, grid c = 2 and c = 3 both 3.2, c = 2 first);
    - a row that gains only 15 % → unchanged;
    - a column in a wide box → row;
    - a `grid` of 4 columns, 8 items, in a tall box → `grid` of 2 columns;
    - a grid whose transposition is the same c → unchanged;
    - one item → unchanged;
    - a tie between the other line and a grid → the other line;
  - through `placeContents`:
    - with `reflow: true`, a written `row` of three panels in a leaf of 1000 × 1600 is placed as a column;
    - without `reflow`, as a row;
    - a revealed entry keeps the places of the whole picture in each step;
  - `reflow-assembly.test.ts` adds: in 9:16 the row of three cards in `main` is a column (x equal, y increasing).
- Docs: none (P9.10).
- Acceptance:
  - `pnpm check` passes;
  - no golden line changes;
  - 16:9 identical (`reflow-stored.test.ts`).
- Commit: `feat(story): rows, columns and grids turn or wrap in another frame (TM P9.3)`
- Parallel: no

### [ ] P9.4 Cameras keep their subject

- Files:
  - `packages/story-core/src/reflow/cameras.ts` (change, under 200 lines): D4 (`CameraSubject`, `Reflow`, `reflowOf`, `reflowedCamera`, `withReflowedCamera`, and an internal `subjectsIn(reference, snapshotId, window)`).
  - `packages/story-core/src/free/helpers.ts` (change), `expandSnapshots`:
    - with a reflow, each written snapshot goes through `withReflowedCamera(snapshot, reflow, before)` before `picturePlans`. `before` is the states of the last picture of the previous written snapshot's expansion in this run (`run.done.get(<previous id>)?.pictures.at(-1)?.states`);
    - the seen scale comes from D4.4 instead of `floorScales` when a reflow is set;
    - keep `expandSnapshots` under 50 lines by moving the camera and scale choice into one helper `reflowStep(snapshot, index, written, run, reflow, lastKeyScale)`.
  - `packages/story-core/src/free/story.ts` (change):
    - `FreeStoryOptions.reference?: Project`;
    - a helper `reflowFor(answer, segments, id, options): { reflow?: Reflow; faults: string[] }` assembles the reference when it is not given (`assembleFreeStory` with the same options without `frame` and `reference`). A reference with `project: null` ends the call with its faults;
    - `assembleFreeStory` stays under 50 lines.
  - `packages/story-core/src/index.ts` (change): export `reflowedCamera` and the type `CameraSubject`.
- Tests: `packages/story-core/src/__tests__/reflow-cameras.test.ts` (create):
  - `reflowedCamera`:
    - `none` → zoom and centre shares: window 480 270 960 540 in 9:16 → width 540, height 960, centre (540, 960);
    - `own` with the subject at the view's left half in 16:9 and `now` the same box, in 9:16 → the camera's height is `width × 1920/1080`, and the subject lies within it at the same horizontal share;
    - a subject wider than its window (clipped share) → the share is clipped to 0–1, never negative;
    - `sw` floor 0.05: a subject of zero width does not divide by zero;
  - `reflowOf` on a small reference (built in the test with `assembleFreeStory`):
    - a picture with a written camera over a row of three panels of the picture before → `before`, with those three ids;
    - a free picture without a camera with two written boxes → `own`, window 0 0 1920 1080;
    - a picture with `areas` and no camera → no entry;
    - a picture whose window holds nothing → `none`;
    - an element anchored to the view, a backdrop `x--area` and one covering 90 % of the window are never in a subject;
    - `reflowOf(frameOf('16:9'), …)` → undefined;
  - `reflow-assembly.test.ts`:
    - in 9:16 the free picture has no camera fault, and its written boxes are inside its camera;
    - a zoom picture (`before`) shows its three panels inside its camera;
    - with `reference` given, the result equals the one made without it (`toEqual`);
  - `reflow-stored.test.ts` adds: each of the 12 hand answers assembles (`project` not null) in 9:16, 1:1 and 4:5, with no camera-shape fault, `project.frame` as `frameOf` says, and every snapshot camera of the shape `width × H/W` (to 0.01).
- Docs: none (P9.10).
- Acceptance:
  - `pnpm check` passes;
  - no golden line changes;
  - 16:9 identical.
- Commit: `feat(story): cameras keep their subject in another frame (TM P9.4)`
- Parallel: no

### [ ] P9.5 Checks per ratio, and the report script

- Files:
  - `packages/story-core/src/reflow/report.ts` (create, under 80 lines): D6 (`FAULT_CLASSES`, `FaultClass`, `FaultCounts`, `faultClass`, `faultCounts`, `doesNotFit`).
  - `packages/story-core/src/index.ts` (change): export them.
  - `apps/story/scripts/reflow-report.ts` (create). Run with `pnpm --filter @visual-flow/story exec tsx scripts/reflow-report.ts [--drafts] [--ratio 9:16] [--verbose]`:
    - reads the 12 hand answers (and with `--drafts` the 10 drafts) with `lib/server/frame-areas.ts`;
    - assembles 16:9 with the estimate, then each ratio with it as `reference`;
    - prints a Markdown table, story × ratio, with counts by class and the median ms of 5 runs (the first run not counted), then totals per ratio;
    - `--verbose` lists the faults.
- Tests:
  - `packages/story-core/src/__tests__/reflow-report.test.ts` (create):
    - `faultClass` on one real message of each class, made by the engine where possible (a too-small text, a cut title, an empty band, an outside element, an overlap, a camera-shape fault, a motion fault), and on an unknown line → `other`;
    - `faultCounts` on a "too small" line naming three ids → `small: 3`, and on a line naming none → 1;
    - `doesNotFit` is true for a too-small line or an outside line, false for an empty band alone.
  - `apps/story/src/lib/__tests__/reflow-stored.test.ts` (change): the 12 hand answers in each ratio, totals with `faultCounts` over their faults.
    - **Baselines:** at most the numbers of Context's option C (9:16: small 68, empty 16, cut 0; 1:1: small 219, empty 8, cut 0, overlap 11; 4:5: small 147, empty 13, cut 0), and `cut` 0 in every ratio.
    - Write the measured totals into the test as constants (`REFLOW_BASELINE`) and assert `<=` them, so an improvement passes and a regression fails.
- Docs: none (P9.10).
- Acceptance:
  - `pnpm check` passes;
  - the script prints the table, and its totals are at or under Context's option C. Paste the table into *Results*.
  - If a total is over Context's number by more than 10 %, stop and report to the lead before committing: the single-pass cameras of D4 differ from the prototype's three passes.
- Commit: `test(story): checks per aspect ratio and a reflow report (TM P9.5)`
- Parallel: yes (with P9.6 and P9.7: disjoint files)

### [ ] P9.6 The browser lays out a ratio

- Files:
  - `apps/story/src/lib/measure/measured-layout.ts` (change): D8's `assembleMeasured(…, reflow?)`; `ratio?: AspectRatio` on `ready` and `failed`.
  - `apps/story/src/lib/measure/use-reflowed-project.ts` (create, under 60 lines): D8's `useReflowedProject`.
- Tests:
  - `apps/story/src/lib/measure/__tests__/measured-layout.test.ts` (change):
    - `assembleMeasured` with `{ frame: frameOf('9:16'), reference }` on a hand answer is `ready`, with `ratio` `'9:16'`, `project.frame` 1080 × 1920, `boxes.changed > 0`, and `ms` a number;
    - an answer that does not assemble is `failed`, with `ratio`;
    - without `reflow`, the result is unchanged (no `ratio` field).
  - `apps/story/src/lib/measure/__tests__/use-reflowed-project.test.ts` (create; `renderHook`, `perCharMeasurer`-based measured layouts built in the test):
    - `'16:9'` returns the given `measured` object (`toBe`);
    - `none`, `waiting` and `failed` pass through (`failed` with the first fault of D8);
    - ready plus `'1:1'` → `ready`, ratio `'1:1'`;
    - the same inputs on a rerender → the same object (memoised);
    - a new ratio → a new assembly.
- Docs: none (P9.10).
- Acceptance:
  - `pnpm check` passes;
  - no golden line changes.
- Commit: `feat(story): lay a story out for another ratio in the browser (TM P9.6)`
- Parallel: yes (with P9.5 and P9.7)

### [ ] P9.7 The stage takes its frame's shape

- Files:
  - `apps/story/src/components/Stage.tsx` (change): `stageStyle` adds `'--frame-w': project.frame.designWidth, '--frame-h': project.frame.designHeight`, typed as `CSSProperties & Record<'--frame-w' | '--frame-h', number>`. Both stage roots use it (lines 116 and 194).
  - `apps/story/src/app/globals.css` (change): D8's rules, with `:root { --frame-w: 1920; --frame-h: 1080; }`.
  - `apps/story/src/components/KeyFrameRail.tsx` (change): D8's thumbnail. The still `span` drops `aspect-video` and gets `style={{ height: 81, aspectRatio: \`${W} / ${H}\` }}` and `mx-auto`. W and H come from `project.frame`.
- Tests:
  - `apps/story/src/components/__tests__/stage-frame.test.ts` (create): `Stage` with a project whose frame is 1080 × 1920 sets `--frame-w` `1080` and `--frame-h` `1920` on `data-testid="stage"`; a 16:9 project sets 1920 and 1080.
  - `key-frame-rail.test.ts` (create, or the rail's existing test if there is one): a 9:16 project's thumbnail has `aspect-ratio` `1080 / 1920` and height 81 px.
  - The existing stage tests pass unchanged.
- Docs: none (P9.10).
- Acceptance:
  - `pnpm check` passes;
  - preview (config `story-3011`): the player's *Static-slide presets*, any story, looks as before in 16:9 (stage, rail, captions band); no console errors. Stop the server.
- Commit: `feat(story): the stage takes the shape of its frame (TM P9.7)`
- Parallel: yes (with P9.2 to P9.6: disjoint files)

### [ ] P9.8 The ratio switch in the player

- Files:
  - `apps/story/src/components/RatioSwitch.tsx` (create, under 60 lines): D8.
  - `apps/story/src/components/use-layout-choice.ts` (change): D8 (`ratio` parameter; `Held` with `ratio`; `useReflowedProject` after `useMeasuredProject`).
  - `apps/story/src/components/LayoutSwitch.tsx` (change): prop `ratio?: AspectRatio` (default `'16:9'`); D8's disabled *Stored* and the status lines.
  - `apps/story/src/components/StoryViewer.tsx` (change): the `ratio` state; `changeRatio`; `RatioSwitch` in `ViewerControls` after `LayoutSwitch`, shown with it. The file stays under 400 lines.
- Tests:
  - `apps/story/src/components/__tests__/ratio-switch.test.ts` (create):
    - four buttons;
    - the chosen one is pressed;
    - a click calls `onChange` with its ratio;
    - the group is named *Aspect ratio*.
  - `use-layout-choice.test.ts` (change):
    - `'9:16'` with a ready 16:9 layout → `shown` `measured` and `base.frame` 1080 × 1920;
    - back to `'16:9'` → the 16:9 measured project, the same object as before;
    - while an edit's letters load in 9:16, the last 9:16 layout stays (`isRefreshing`).
  - `layout-switch.test.ts` (change):
    - with `ratio="1:1"`, *Stored* is disabled with D8's title;
    - the ready status says "for 1:1" and "differ from 16:9";
    - the failed status as D8 says.
  - `story-viewer-layout.test.ts` (change):
    - a frame-area story shows the ratio switch;
    - choosing 9:16 draws a stage with `--frame-w` 1080 and keeps the time;
    - a story with a voice shows no ratio switch.
- Docs: none (P9.10).
- Acceptance:
  - `pnpm check` passes;
  - preview: *Launch review*, 9:16 → the nav above main, the stage upright;
  - 1:1 and 4:5 work;
  - an edit in the inspector (P7) changes the 9:16 picture;
  - Lora in the font picker re-lays it out;
  - back to 16:9 → as before;
  - no console errors;
  - stop the server.
- Commit: `feat(story): a ratio switch in the player (TM P9.8)`
- Parallel: no

### [ ] P9.9 The contact sheet of the reference stories in each ratio

- Files:
  - `apps/story/src/app/lab/reflow/page.tsx` (create): renders `ReflowSheet`; its doc comment says what the page shows.
  - `apps/story/src/components/lab/reflow/ReflowSheet.tsx` (create, under 200 lines): D9 (font select, story select, *Run all*, the table, *Copy report*). It queues stories one at a time, as `DriftCheck` does.
  - `apps/story/src/components/lab/reflow/ReflowStory.tsx` (create, under 160 lines). For one story and font:
    - `useDriftSource(id)`;
    - `useTextMeasurer(font, answerText(answer))`;
    - the 16:9 `assembleMeasured`, then each ratio with it as reference;
    - with `showStills`, the four rows of stills;
    - it calls `onDone(rows)`.
  - `apps/story/src/components/lab/reflow/reflow-report.ts` (create, under 100 lines):

    ```ts
    export interface ReflowRow { id: string; ratio: AspectRatio; counts: FaultCounts; faults: string[]; ms: number; misfits: string[] }
    export function markdownReflowReport(font: FontId, rows: readonly ReflowRow[]): string;
    ```

    `misfits` holds the titles of the key pictures for which `doesNotFit` is true over the faults that name them (`Picture "<title>"`).
  - `apps/story/src/app/lab/page.tsx` (change): a link *Reflow to other ratios* beside the drift check.
- Tests:
  - `apps/story/src/components/lab/reflow/__tests__/reflow-report.test.ts` (create):
    - the Markdown has one line per story and ratio, the totals and the median ms per ratio;
    - `misfits` from faults of two pictures.
  - `reflow-sheet.test.ts` (create; jsdom; the measurer mocked as in `drift-check.test.ts`):
    - the page shows 12 stories in the select;
    - *Run all* ends with `Done` and 36 rows (12 × 3) plus 12 rows of 16:9;
    - *Copy report* writes the Markdown (clipboard mocked).
- Docs: none (P9.10).
- Acceptance:
  - `pnpm check` passes;
  - preview: `/lab/reflow` → *Planning board* shows four rows of 12 stills; *Run all* ends `Done` in Inter; no console errors;
  - stop the server.
- Commit: `feat(story): a contact sheet of the stories in each ratio (TM P9.9)`
- Parallel: no

### [ ] P9.10 Run it in the browser, record it, close the docs

- Run on port 3011 (config `story-3011`, the Browser pane visible), and record in *Results*:
  1. `/lab/reflow`, *Run all* in Inter, then in Lora: the two reports (counts by class and median ms per ratio) against Context's estimate table.
  2. Screenshots: the stills of *Launch review*, *Planning board*, *Place and route* and *Now, next, later* in the four ratios, in Inter.
  3. The player, *Static-slide presets*, each of the 12 stories in 9:16: the switch, the stage, the rail, and the checks against the sheet.
  4. *Launch review* in 9:16: rename `audience` (P7 edit). The picture changes live; the status shows the time of the layout; the edit stays when switching back to 16:9.
  5. Timing in the browser: the reflow's ms per story from the sheet, the slowest named. Median at most 50 ms per layout; an edit in another ratio at most 2 × 50 ms.
- Files:
  - this phase file (change): *Results*, *Preview notes*, *Plan items for the lead*.
  - `docs/product-modules/story/text-and-fonts.md` (change):
    - a section *Other aspect ratios* after *Font picker*, covering:
      - the four frames and their short side;
      - the floors;
      - restack, turn and wrap;
      - cameras and subjects;
      - "does not fit";
      - computed, not stored;
      - the switch and the contact sheet;
      - what does not fit yet;
    - *Code* table: `reflow/frames.ts`, `restack.ts`, `flip.ts`, `cameras.ts`, `report.ts`, `use-reflowed-project.ts`, `RatioSwitch.tsx`, `lab/reflow/`, `scripts/reflow-report.ts`;
    - `US-TF-005: A story reflows to another aspect ratio — Done` ("A story with areas plays in 16:9, 9:16, 1:1 and 4:5; its checks are shown per ratio");
    - the module's status: `Done` if every user story is `Done`, else `InProgress`.
  - `docs/product-modules/story/frame-areas/README.md` (change): a section *Other aspect ratios* (restack in reading order, the track rule, turn and wrap, cameras keep their subject), linking to ADR-011.
  - `docs/product-modules/story/frame-areas/terms.md` (change): *written frame*, *reflow*, *restack*, *subject of a camera*, *does not fit*.
  - `docs/technical-architecture/adr-011-…` (change): the browser results under *Consequences*.
  - `AGENTS.md` (change), feature map row *Story text and fonts*:
    - code: `packages/story-core/src/reflow/`, `apps/story/src/lib/measure/use-reflowed-project.ts`, `components/RatioSwitch.tsx`, `app/lab/reflow/`, `components/lab/reflow/`, `apps/story/scripts/reflow-report.ts`;
    - tests: `reflow-*.test.ts` (story-core), `apps/story/src/lib/__tests__/reflow-stored.test.ts`, `use-reflowed-project.test.ts`, `stage-frame.test.ts`, `ratio-switch.test.ts`, `lab/reflow/__tests__/`.
  - `docs/product-modules/story/roadmap.md` (change):
    - the TM row: "P9 reflow to other aspect ratios" done;
    - *Text measure, later* gets the D7 roadmap items.
- Tests: none new; `pnpm check` passes.
- Acceptance: the results are recorded with numbers and screenshots. Each finding is fixed in a commit of this step (named in *Results*) or listed under *Plan items for the lead*.
- Commit: `docs(story): reflow to other aspect ratios, results (TM P9.10)`
- Parallel: no

## Results

To be filled by P9.5 (the report script's table) and P9.10.

## Preview notes

To be filled by P9.7 to P9.10.

## Plan items for the lead

To be filled by the steps.

## Risks and edge cases

- **The camera rule is single-pass in the engine**; the prototype ran three passes. A `before` subject reads the previous picture of the same run, which is final when it is read, so one pass should give the same cameras. P9.5's baselines check this, with a 10 % stop rule.
- **The view-anchored title over a free world** (1:1 *Place and route*: 11 overlap lines, three pictures). The share box puts the subject where it stood in 16:9. A header that wraps to two lines in 1080 is taller, so it covers the top of the world. Left as faults; roadmap.
- **Diagrams keep one orientation.** The timeline of *Food bank* and the tree of *Org chart* are too small in every upright frame (14–15 ids each). `layouts/entries/timeline.ts` sizes its tracks from a 1920-wide body; in an area it is contain-fitted, which is right for P9.
- **Dense pictures in a square.** *Planning board* in 1:1 has 97 too-small ids: a square has 56 % of the room of 16:9 at the same short side. These are faults, shown on the sheet; a picture variant per ratio (roadmap) is the fix.
- **Restacked areas that span rows** get the track of their first row. A written grid whose stacked form would exceed 8 rows is not restacked; only its items turn.
- **Nested `split` grids stay side by side** (roadmap). No reference story needs it: measured clean where a split exists.
- **Interim pictures before the first key picture** take their own reflowed scale for the label floor (D4.4); in 16:9 they take the first key's. No reference story has one with a camera.
- **Storyboard studio answers** (`key-frames/assemble.ts`, plan SB) call `assembleFreeStory` without `frame`: unchanged.
- **A ratio before the 16:9 layout is ready** draws the stored 16:9 project for a moment; the status says "Measuring…".
- **Captions band and the rail on narrow screens**: an upright stage on a desktop is narrow and tall; the width formula keeps it on screen. A phone held upright is not tested in P9 (no phone player yet).
- **Fault cap of 30 lines**: counts in the player and the sheet are capped; the report script uses the same cap. The prototype's numbers were uncapped.

## Deviations from the master plan

1. **Ten steps instead of two**:
   - master P9.1 → P9.1 to P9.5 (frames, restack, turn and wrap, cameras, checks per ratio);
   - master P9.2 → P9.6 to P9.10 (the browser layout, the stage, the switch, the contact sheet, the run and docs).
2. **"Areas are laid out again in the new view"** is done by rules: the view's grid is restacked in upright frames, and lines of items turn or wrap. Per-ratio grids written by the model are not done (roadmap). The model and the guide do not change (D7).
3. **"Free pictures get a fault when they no longer fit"** uses the existing floor and outside-view checks measured in the new frame (D5). No new message is added; the contact sheet marks such pictures *does not fit*.
4. **Diagrams keep their orientation** in every ratio (roadmap).
5. **A new ADR** (ADR-011, or the next free number) records the reflow, and ADR-008's *Out of scope* line on 16:9 changes.
6. **A report script** (`scripts/reflow-report.ts`) is added as the server path for checks per ratio, beside the browser sheet.

## Review

Not reviewed yet.
