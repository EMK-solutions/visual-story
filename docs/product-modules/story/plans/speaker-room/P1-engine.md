# P1 — Engine: layouts and their changes

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

Today "the frame" means both the output and what the camera fills. This phase separates them. Each picture may have a `staging`, which gives the **viewport** (where the animation shows) and the **slot** (where the speaker is), and a change of staging is part of the ordinary move between two pictures.

Nothing is drawn differently yet: the player comes in P2, the keep-clear check in P5. Stories without `staging` must give byte-equal states, cameras and faults.

Read first: `packages/story-core/AGENTS.md`, [ADR-015](../../../../technical-architecture/adr-015-speaker-layouts.md), the master plan's sections 1 to 3 and 7, [`speaker-room.md`](../../speaker-room.md). Engine paths below are relative to `packages/story-core/src/`; tests go to `packages/story-core/src/__tests__/` unless a path says otherwise.

Rules that hold for every step:

- `project.frame` is the **output**. Code that asks "what does the camera fill" uses `viewFrame` or `FrameState.viewport`.
- Verb scripts, storyboard specs (spec v2), `layouts/`, `sequence.ts`, `kinds.ts`, `name-advice.ts` and mixed mode (`apps/story/src/lib/server/mixed-join.ts`) have no staging and stay on `project.frame`. Do not touch them.
- For a picture whose staging is omitted, `content` or `over`, `viewFrame` returns `project.frame` itself (the same object), and every formula below must reduce to today's arithmetic, not only to a close number.

## Design

### D1. Types and boxes (`staging/types.ts`, `staging/boxes.ts`)

```ts
export type Staging =
  | { kind: 'content' }
  | { kind: 'speaker' }
  | { kind: 'beside'; side: 'left' | 'right'; share?: 60 | 70 }
  | { kind: 'stacked'; speaker: 'top' | 'bottom'; share?: 50 | 60 }
  | { kind: 'over'; corner: 'bottom-left' | 'bottom-right' };

export const STAGING_KINDS = ['content', 'speaker', 'beside', 'stacked', 'over'] as const;
export const CONTENT_STAGING: Staging;                       // { kind: 'content' }
export const stagingOf: (snapshot: Pick<Snapshot, 'staging'>) => Staging;   // omitted = content
export function sameStaging(a: Staging, b: Staging): boolean;               // with the default share filled in
export const isLandscape: (frame: Frame) => boolean;         // designWidth > designHeight

export interface StagingBoxes { viewport: ViewBox | null; slot: ViewBox | null }
export function stagingBoxes(staging: Staging, frame: Frame): StagingBoxes;
```

`side` and `speaker` say where the **speaker** is. `share` is the **animation's** part in percent (defaults 60 and 50). `ViewBox { x; y; width; height }` is a new exported interface in `types.ts`, in output pixels.

| Staging | Viewport | Slot |
|---|---|---|
| `content` | whole output | `null` |
| `speaker` | `null` (D2 decides) | whole output |
| `beside` | full height, `share` % of the width, on the other side | the rest |
| `stacked` | full width, `share` % of the height, on the other side | the rest |
| `over` | whole output | the corner box |

The corner box: landscape `width = round(0.28 × designWidth)`, `height = width`; portrait `width = round(0.45 × designWidth)`, `height = round(width × 4 / 3)`; 48 px from the side edge and the bottom edge. These are named constants in `boxes.ts` (`OVER_SLOT`), to tune in P5. For 1920×1080 bottom-left: `{ x: 48, y: 494, width: 538, height: 538 }`. For 1080×1920 bottom-right: `{ x: 546, y: 1224, width: 486, height: 648 }`.

`Snapshot` gets `staging?: Staging`, documented as "How this picture shares the output with a speaker. Omitted: `content`". `types.ts` also gets `VERTICAL_FRAME: Frame` = `{ aspectRatio: '9:16', designWidth: 1080, designHeight: 1920 }` beside `DEMO_FRAME`.

### D2. The view of a picture (`staging/viewport.ts`)

```ts
export interface StillView { viewport: ViewBox; camera: Camera }

/** What the rules need: usable with a project and, in `expandFreeScene`, with written snapshots and beats. */
export interface ViewSource {
  frame: Frame;
  stills: readonly Pick<Snapshot, 'id' | 'camera' | 'staging'>[];
  /** Snapshot ids in playing order, one per beat. Called only when a `speaker` picture is asked for. */
  playback: () => readonly string[];
}
export const projectViews: (project: Project) => ViewSource;

export function stillView(source: ViewSource, still: ViewSource['stills'][number]): StillView;
export const viewOf: (project: Project, snapshot: Snapshot) => StillView;
export const viewportOf: (project: Project, snapshot: Snapshot) => ViewBox;
export function viewFrame(project: Project, snapshot: Snapshot): Frame;
export function frameOfViewport(viewport: ViewBox, output: Frame): Frame;
```

- The camera of a view is the snapshot's own, else `{ x: 0, y: 0, width: viewport.width, height: viewport.height }`.
- `frameOfViewport` returns `output` itself when the viewport has the output's size, else `{ aspectRatio: '<width>:<height>', designWidth: width, designHeight: height }`. `viewFrame` = `frameOfViewport(viewportOf(...), project.frame)`.
- This file must not import `timeline.ts` (the timeline imports it).

**Neighbour rule for `speaker`, at rest.** It takes viewport *and* camera from another picture, the first found of:

1. the nearest picture that is not `speaker`, before its **first** use in `playback()`;
2. the nearest one after that use;
3. when no beat uses it: the same two, by position in `stills`;
4. the whole output with the full camera.

So a `speaker` between two different layouts holds the one before it, at the opening the one after it, and a reused one always the same.

**In a move with one `speaker` end,** both ends take the view of the *other* end, so the animation's view stands still under the slot. A move between two `speaker` pictures stands still in the view of the first.

Consequence, wanted: after `A → speaker → B`, the viewport of the state jumps from A's to B's at the instant when the second move starts. It cannot be seen: the slot is the whole output at opacity 1 there. Continuity therefore means **equal, or fully covered by the slot**.

### D3. A move between two views

```ts
export interface MoveView { from: StillView; to: StillView; now: StillView; isResized: boolean }
export function moveView(source: ViewSource, from: Still, to: Still, progress: number, ease: TransitionEase): MoveView;
```

`isResized`: the two viewports differ in width or height (a change of place only, such as beside left to right, does not count). With `e = easeProgress(ease, progress)` and `lerp(a, b, e) = a + (b − a) × e`:

- `now.viewport`: its four sides lerp by `e`.
- `!isResized`: `now.camera = interpolateCamera(from.camera, to.camera, progress, ease)`, unchanged.
- `isResized`: camera `x`, `y`, `width` lerp by `e` as today. The height follows the moving viewport:

```
rest(view)  = view.camera.height − view.camera.width × view.viewport.height / view.viewport.width
now.height  = now.width × now.viewport.height / now.viewport.width + lerp(rest(from), rest(to), e)
```

`rest` is about 0 (a camera has the shape of its viewport); it keeps both ends exact when a camera is off by a rounding. So the window has the viewport's shape at every instant and nothing is stretched. The scale `viewport.width / camera.width` is a ratio of two linear functions, so it goes one way only, and it is exactly 1 throughout when neither picture has a camera.

Put `interpolateView` for the two formulas in `camera.ts`, next to `interpolateCamera`.

**View-anchored elements** (`anchor.ts`). Today they blend as shares of the window. When the viewport changes size that would make a header 110 px high bulge to about 124 px half-way (stacked to content), so they blend in viewport **pixels**:

```ts
export interface ViewSize { width: number; height: number }
export interface MoveCameras { from: Camera; to: Camera; now: Camera; sizes?: { from: ViewSize; to: ViewSize; now: ViewSize } }
export function toView(state: ElementState, camera: Camera, size?: ViewSize): ElementState;
export function fromView(state: ElementState, camera: Camera, size?: ViewSize): ElementState;
```

With `size`, `toView` multiplies the four shares by it and `fromView` divides by it first. Without `size` the arithmetic is exactly today's. `sizes` is set only when `isResized`. Both places in `nesting.ts` that use them (`blendNested`, `keptSize`) pass the matching size.

**In step.** Two habits of ordinary moves let content run over the edge of a moving viewport. On `settle` and `arrive` a box changes its size later than its place (`SCALE_LAG`), and in spec v3 a box that stays waits until 0.2 of the move (`AREA_MOVE_WINDOWS.moving`). A title that spans the picture would be cut by up to about 290 px in the middle of content → beside. So:

- `MotionSample` gets `isInStep?: boolean`; when true, `interpolateElementState` uses `travel` for the size too. The timeline sets it when `isResized`.
- `areaMoveTiming(before, after, options?: { isInStep?: boolean })` gives no `moving` window when `isInStep`; `leaving` and `entering` stay. D6 passes it.

A `timing`, `stagger` or `path: 'arc'` that the author or model wrote still wins and may run over the edge for a moment; the viewport cuts it off.

### D4. The timeline

`FrameState` gets a required `viewport: ViewBox`. `stateAt` and `blendSnapshots` set it. (Checked: no test and no code outside `timeline.ts` builds a `FrameState` or compares one with a literal.) Private `cameraAt` becomes `viewAt(project, timeline, time): StillView`, and `moveCameras` uses `moveView`. `blendSnapshots` keeps its handling of a reversed stored transition.

A new export says what is on screen at a time, for D5 and for readers of a pose:

```ts
export type Moment =
  | { kind: 'hold'; snapshot: Snapshot }
  | { kind: 'move'; from: Snapshot; to: Snapshot; share: number };   // share: eased progress of the whole move
export function momentAt(project: Project, timeSeconds: number): Moment | null;   // null: a story without segments
```

Joins, returns and `via` need nothing of their own: a join makes no new hold, each `via` leg is a transition segment, and a 0 s transition is a cut (progress 1 at once). Voice timing arrives through `resolveTimeline`.

### D5. The speaker (`staging/speaker.ts`)

```ts
export interface SpeakerView { slot: ViewBox; opacity: number; keepClear: ViewBox[] }
export function speakerOf(project: Project, snapshot: Snapshot): SpeakerView | null;                  // at rest
export function speakerAt(project: Project, timeSeconds: number): SpeakerView | null;
/** For a pose drawn with `blendSnapshots`; `progress` as there (not eased). */
export function speakerBetween(project: Project, fromSnapshotId: string, toSnapshotId: string, progress: number): SpeakerView | null;
export type OutputLayer = 'animation' | 'speaker';
export function outputLayers(project: Project): OutputLayer[];
```

At rest: `null` for `content`; else the slot of `stagingBoxes`, opacity 1. In a move, with `s` the eased share and the slots of both ends:

| Ends | Slot | Opacity |
|---|---|---|
| both have a slot | four sides lerp by `s` | 1 |
| `beside` or `stacked` → `content` | keeps its size and slides out over its own edge by `s` × its width (or height) | 1 |
| `over` → `content` | grows or shrinks around its bottom outer corner: size `lerp(1, 0.6, s)` of the full slot | `1 − s` |
| `speaker` → `content` | stays the whole output | `1 − s` |
| `content` → `content` | `null` | |

The other direction is the same picture backwards: `a → b` at `s` equals `b → a` at `1 − s`. Implement one direction (towards `content`) and call it with `1 − s`.

- **`keepClear`** is `[slot]` only at rest in `over`. It is `[]` in moves (elements may pass under), in `beside` and `stacked` (the slot is outside the viewport) and in `speaker` (the picture is covered anyway).
- **Where the stage colour shows.** When neither end is `over` and the speaker does not change sides, viewport and slot together cover the output at every instant. In moves with an `over` end, and from one side to the other, a part of the output shows the stage colour. That is the design of the master plan ("the output behind both has the stage colour").
- `outputLayers`: `['animation', 'speaker']` when some snapshot's staging is not `content`, else `['animation']`, so existing stories keep their DOM.

### D6. Free answers (`staging/read.ts`, `staging/pace.ts`, `free/`)

`staging` is a written field of a snapshot. Add `'staging'` at the **end** of `SNAPSHOT_FIELDS` (the closest-name advice takes the first match, and "sta" must still suggest `states`). `expandSnapshot` already keeps fields it does not know, so it stays on the snapshot and on every step of its `reveal`; a test pins that.

`stagingFaults(snapshots: readonly Json[], frame: Frame): string[]` runs at the start of `expandFreeScene` with the other field faults, before anything is laid out. Texts, all starting with `Snapshot "p2": `:

| Case | Text |
|---|---|
| not an object, or no or unknown `kind` | `"staging" needs a "kind": one of content, speaker, beside, stacked, over.` |
| `beside` without a valid `side` | `staging "beside" needs "side": "left" or "right", the side the speaker is on.` |
| `stacked` without a valid `speaker` | `staging "stacked" needs "speaker": "top" or "bottom", where the speaker is.` |
| `over` without a valid `corner` | `staging "over" needs "corner": "bottom-left" or "bottom-right".` |
| wrong `share` | `staging "beside": "share" is the animation's part in percent: 60 or 70.` (`stacked`: `50 or 60`) |
| a field the kind does not have | `staging "over" has no field "side".` |
| `beside` in 9:16 | `staging "beside" is for 16:9 stories; this one is 9:16. Use "stacked", "over", "speaker" or "content".` |
| `stacked` in 16:9 | `staging "stacked" is for 9:16 stories; this one is 16:9. Use "beside", "over", "speaker" or "content".` |
| `camera` on a `speaker` picture | `the speaker fills this picture, so it has no camera; leave out "camera".` |

**Output frame.** `frame?: Frame`, default `DEMO_FRAME`, is a new option of `expandFreeScene`, `FreeSceneOptions` and `FreeStoryOptions` (so also of `assembleKeyFrames`, which passes its options on), and a new fourth parameter `options: { frame?: Frame } = {}` of `assembleFreeProject`. The project's `frame` is a copy with the keys in today's order (`aspectRatio`, `designWidth`, `designHeight`).

**Layout in the viewport.** `expandFreeScene` builds one `ViewSource` from `frame`, the written snapshots and the written beats. Its three uses of `DEMO_FRAME` become the picture's own view:

- `withAreas` passes `frameOfViewport(view.viewport, frame)` to `resolvePicture`. `measuredPicture` needs no change: it derives view and unit from that frame.
- `seenScaleOf` = viewport width / camera width.
- `viewAnchors` takes `viewOf: (snapshot) => StillView` instead of `frame`. A move with a `speaker` end does not count as a camera move. When both viewports have one size the cameras are compared as today; otherwise the move counts when camera `x`, `y` or `zoomWidth` (D7) differ. So beside ↔ content without cameras anchors nothing.

A `speaker` picture may omit `states` and is laid out in its neighbour's view. As today, a picture without areas ends the chain of kept areas, so the picture after it writes its header again.

**Pace.** `MIN_LAYOUT_CHANGE_SECONDS = 0.8` (to tune in P2). `withLayoutPace(transitions, snapshots)` runs last in `expandFreeScene`. For each move between two different stagings, and for each `via` leg on its own: a `durationSeconds` above 0 and below 0.8 becomes 0.8, and if that raised the transition itself and its `ease` is `linear`, the ease becomes `settle`. **0 stays 0**: a cut the author wrote. The same function covers `kf-` transitions, because `assembleKeyFrames` goes through `expandFreeScene`; so the hint `cut` (0.3 s) becomes a short move when the layout changes; `rough.ts` needs nothing for the pace, only for its windows (D8).

The minimum is never applied in `resolveTimeline` or in validation, so stored stories are untouched. A voice may shorten a move below it (`voice/retime.ts`); that is accepted, the words lead.

### D7. Comparing views

In `staging/viewport.ts`:

```ts
/** The camera's width as if its viewport had the output's width: smaller = closer. Exactly camera.width when the widths are equal. */
export const zoomWidth: (view: StillView, output: Frame) => number;
/** How far the view moves, in world units: 0 when one window lies inside the other after a change of viewport. */
export function windowShift(from: StillView, to: StillView): number;
```

`zoomWidth = viewport.width === designWidth ? camera.width : camera.width × designWidth / viewport.width`. `windowShift`: viewports of one size, the distance of the camera centres, as today; else per axis how far the smaller window reaches outside the larger one, as `Math.hypot(dx, dy)`.

- **zoom-in / zoom-out:** today's shares (0.95, 1.05) on `zoomWidth`. **pan:** the two `zoomWidth`s within 5%, and `windowShift ≥ 0.1 ×` the camera width before. So beside → content without cameras is neither a zoom nor a pan.
- `frame-labels.ts` uses the same two functions with its own shares; `roleOf` gets `zoomWidth`.

### D8. Who reads what

"Rest" = one still, with `viewOf` / `viewFrame`. "Moment" = `FrameState.viewport`.

| Reader | Now asks | Speaker pictures |
|---|---|---|
| `free/design-faults.ts` `seenElements`, `designFaults` | rest. The rule that a card keeps its shape across pictures compares only pictures whose viewports have one size | skipped |
| `free/still-faults.ts` `cameraShapeFaults` | rest; text below | cannot have a camera |
| `free/still-faults.ts` `marksOf`, `textOverlapFaults`, `twoLineFaults` | rest | skipped |
| `free/still-faults.ts` `bodyCutFaults` | rest for the scale; its resting box (the first still) stays, it must match the player | skipped |
| `free/faults.ts` `pictureFaults`; `lint.ts` `keySnapshotIssues` | pass `viewFrame` as the `frame` of `pictureIssues` | skipped |
| `lint.ts` `offFrameConnectors` | rest | skipped |
| `areas/checks.ts` `areaFaults` | world units, unchanged | skipped |
| `drawing-contrast.ts` | rest: scale, and the size in `isOnBareStage` | skipped |
| `motion-lint.ts` | moment: pixels from `viewport.width`; `isSameOnScreen` takes each end's own viewport and compares pixels | a move with a `speaker` end has no `empty` issue |
| `key-frames/checks.ts` | D7 | see below |
| `key-frames/compare.ts` | the effective camera of `viewOf`, and a new difference | cameras not compared |
| `key-frames/parts.ts` | rest: shares of the viewport | `frameParts` returns `[]` |
| `key-frames/part-change.ts` | rest; pixels of each side's viewport; other sizes = not the same | not the same |
| `key-frames/rough.ts` | whether the viewport changes its size in the move (`moveView(…).isResized`): then what stays gets no window, as in `areaMoveTiming` with `isInStep` | a move with a `speaker` end changes no size |
| `frame-labels.ts` | rest and D7 | labelled as today, its picture as written |
| `maps/tilt.ts` `seenFrame` | moment | |
| `maps/project-maps.ts` `closeMaps` | `viewFrame` and `zoomWidth` | skipped |
| `voice/arrivals.ts` `shownIn` | rest | shows nothing |
| `voice/arrivals.ts` `canWait` | false when the stagings differ, so cues never stretch a layout change | |

`cameraShapeFaults` keeps today's text for `content` and `over` in 16:9. Otherwise the ratio is written reduced by its greatest common divisor:
`Picture "One": a camera keeps the shape of the place the animation has (1152 × 1080 here: height = width × 15/16); this one is 960 × 540.` For `content` and `over` in 9:16: `a camera keeps the frame's shape (height = width × 16/9); this one is …`.

**Key frames.**
- A `speaker` frame counts as showing nothing: not towards a key visual's two frames, and `keeps` cannot hold there (today's text says it is not seen).
- A camera word on a move with a `speaker` end is a fault: `Key frame "p3": "zoom-in" has no camera to move: the speaker fills "p2". Use another word, such as "fade" or "move".`
- When viewports differ in size, the zoom and pan faults name the number: `Key frame "p3": "zoom-in" needs a closer camera than "p2": its animation is 1152 wide here, so a "camera" width below <n>.` with `n = floor(0.95 × zoomWidth(before) × viewport.width / designWidth)`; the same for `zoom-out` with `above` and `ceil(1.05 × …)`. Same sizes keep today's texts.
- New `FrameDifference` `{ kind: 'staging' }`, placed after `title` and before `camera`. When it is given, no `camera` difference is added. In words for the model: `its layout changed`; for the author: `Its layout changed`.

**Maps** may change layout like anything else; no fault is needed. Halves (`maps/half.ts`), names and tilt are all relative to the camera and its frame. One formula changes: the eye of a tilted map is `2200 × designWidth / 1920`, which in a narrow or tall viewport would come close enough to show the horizon and would change the perspective during a move. New, in one helper used by `tiltPlane` and `scaleAtFoot`:

```
eye = TILT.eye × max(designWidth, designHeight × 16 / 9) / 1920
```

It is exactly today's value at 1920×1080, and constant between `beside` and `content`.

## Steps

### [x] P1.0 A golden record of today's playback and faults
Added step (see Deviations). It must be committed **before** any engine change.
- Files:
  - `apps/story/src/lib/__tests__/timeline-golden.ts` (create): `timelineGolden(storyDir): Promise<string>`, one line per source with digests. Follow `estimate-golden.ts` beside it (folders, sorting, `digest`, `attempt`); move what both need into `golden-files.ts` in the same folder.
  - `apps/story/src/lib/__tests__/timeline-golden.test.ts` (create), snapshot `__snapshots__/timeline-golden.txt`, timeout 120 s, comment "Change this file only when playback is meant to differ".
- What each line digests:
  - every stored project and every script (as `estimate-golden`): `play` = `stateAt` at progress 0, 0.25, 0.5, 0.75 of every segment and at the end; `pose` = `blendSnapshots` at 0.3 and 0.7 of every transition, forward and backward; `faults` = `freeFaults(project, segments)`, `motionIssues`, `crowdedSnapshots`, `offFrameConnectors`, `frameLabels`, `drawingContrast`, `projectOutlines`.
  - every hand answer of `FRAME_AREA_STORIES` through `compileFrameAreaStory`: project and faults.
  - `KEY_FRAMES_FIXTURES`, the update, scenes, blocks and variants fixtures through `assembleKeyFrames`: project, sheet and faults; `compareKeyFrames` and `frameParts` where the fixture has two versions.
- **Pick the fields** `timeSeconds`, `elements`, `camera` of a `FrameState` by name, so the later `viewport` does not change a digest.
- Acceptance: the test passes twice in a row without `-u`; changing `SCALE_LAG` locally makes it fail (then undo). The stored projects take about 1 s.
- Parallel: no

### [x] P1.1 `Staging`, its boxes and its validation
- Files:
  - `staging/types.ts`, `staging/boxes.ts` (create): D1.
  - `types.ts`: `ViewBox`, `VERTICAL_FRAME`, `Snapshot.staging`.
  - `staging/schema.ts` (create): `stagingSchema` (strict zod, discriminated on `kind`) and `stagingIssues(project): string[]`.
  - `validate.ts`: `staging: stagingSchema.optional()` on the snapshot, and `stagingIssues` with the other reference issues. Issues: `snapshot "p2": staging "beside" is for 16:9 stories`, `… staging "stacked" is for 9:16 stories`, `… a "speaker" picture has no camera`.
  - `index.ts`: export the types, `stagingOf`, `sameStaging`, `stagingBoxes`, `STAGING_KINDS`, `VERTICAL_FRAME`.
- Tests: `staging-boxes.test.ts`: every kind, side and share in its shape, with the numbers of D1; viewport and slot of `beside` and `stacked` tile the output; the corner lies inside the output; `sameStaging` with an omitted and a written default share. `staging-validate.test.ts`: a project of each kind loads and keeps its `staging`; unknown kind, wrong `share`, extra field, `beside` in 9:16, `stacked` in 16:9, camera on `speaker` each give one issue; a project without `staging` loads to the same value as before.
- Docs: `docs/product-modules/story/model.md`, Snapshot row: `staging`, viewport and slot in two sentences, with a link to `speaker-room.md`. `packages/story-core/AGENTS.md`: a row `staging/`.
- Acceptance: `pnpm check`; golden unchanged.
- Parallel: no

### [x] P1.2 The viewport in the timeline
- Files:
  - `staging/viewport.ts` (create): D2, `moveView` (D3), `zoomWidth`, `windowShift` (D7).
  - `camera.ts`: `interpolateView`. `anchor.ts`, `nesting.ts`: sizes. `interpolate.ts`: `MotionSample.isInStep`.
  - `timeline.ts`: D4. Build one `MoveView` per call and use it for camera, viewport, `sizes` and `isInStep`. The file has 522 lines; keep it below 560.
  - `types.ts`: `FrameState.viewport`. `index.ts`: `viewOf`, `viewportOf`, `viewFrame`, `frameOfViewport`, `momentAt`, `StillView`, `Moment`.
- Tests: `staging-viewport.test.ts`:
  - neighbour rule: `speaker` first, last, between beside and content (takes the one before), used by two beats (the first use decides), before another `speaker`, in no beat, alone in the story; it takes the neighbour's camera too; order follows scenes, not the snapshot list.
  - `viewFrame` returns the very object `project.frame` for omitted, `content` and `over`.
  - `zoomWidth` is `camera.width` for the output's width; `windowShift` is 0 for beside → content without cameras.

  `staging-timeline.test.ts`: at samples of 0.05 through content → beside with a camera on one end, camera height / width equals viewport height / width within 1e-9; the scale is monotone, and exactly 1 without cameras; both ends equal the rest views exactly; a full-width title never reaches over the viewport's edge (this fails without `isInStep`); an anchored header 110 px high stays 110 px high and at the same place from the viewport's top, stacked → content, with and without zoom; a header inside a panel (`keptSize`) likewise; `speaker` ends keep the view still; `blendSnapshots` reversed equals the forward pose at `1 − p`; a 0 s transition; a `via` through another layout; `momentAt` in a hold, a move, at time 0 and at the end.
- Docs: `packages/story-core/AGENTS.md` rows `camera.ts`, `anchor.ts`, `timeline.ts`; `docs/product-modules/story/camera-and-paths.md`: a short section "The camera in a smaller viewport".
- Acceptance: `pnpm check`; golden unchanged; no existing test edited.
- Parallel: no

### [x] P1.3 The speaker at a time
- Files: `staging/speaker.ts` (create): D5. `index.ts`: `speakerAt`, `speakerOf`, `speakerBetween`, `outputLayers`, `SpeakerView`, `OutputLayer`.
- Tests: `staging-speaker.test.ts`: rest in each kind with slot, opacity, `keepClear`; each row of the D5 table at share 0, 0.5 and 1 with numbers (beside-left 60 → content at 0.5: slot x −384, width 768); backwards = forwards reversed for each row; `over` corner stays 48 px from the bottom and its side while it grows; `keepClear` is empty in every move and in `speaker`; `speakerBetween(…, p)` equals `speakerAt` at the matching time, also against the stored direction; `null` for a story without staging and for one without segments; `outputLayers` both ways.
- Docs: none beyond the `staging/` row.
- Acceptance: `pnpm check`; golden unchanged.
- Parallel: no

### [x] P1.4 Free answers: `staging`, the output frame, layout in the viewport
- Files:
  - `staging/read.ts` (create): `stagingFaults`. `staging/pace.ts` (create): `withLayoutPace`, `MIN_LAYOUT_CHANGE_SECONDS`.
  - `free/fields.ts`: `'staging'` at the end of `SNAPSHOT_FIELDS`.
  - `free/helpers.ts`: option `frame`, the `ViewSource`, D6. The file has 401 lines; put the source building into `staging/written-views.ts` (`writtenViews(scene, frame): ViewSource`, tolerant of malformed entries: what is not a record is skipped, a camera without four finite numbers and a width and height above 0 counts as none; the validation reports it).
  - `free/timing.ts`: `timedTransitions` gets a last parameter `isInStep: (fromId, toId) => boolean = () => false` and passes it to `areaMoveTiming`; `areas/move-timing.ts`: the option.
  - `areas/anchor-fields.ts`: `viewOf` instead of `frame`. Its only caller is `helpers.ts`; no test calls it directly.
  - `free/assemble.ts`, `free/story.ts`, `key-frames/assemble.ts`: option `frame`.
- Tests:
  - `staging-read.test.ts`: every row of the fault table word for word; several faults in one answer; `sta` still suggests `states`.
  - `staging-free.test.ts`: an answer with areas in beside 60 lays its root out in 1152×1080, in stacked 50 in 1080×960, in 9:16 content in 1080×1920; the project has the given frame, without the option exactly today's; a `reveal` puts the staging on every step; a kept header is laid out again in the new viewport's width after beside → content; `speaker` with neither `states` nor areas assembles; a zoomed picture in a viewport has the right seen scale for label floors; no element is anchored for beside ↔ content without cameras, a kept header is when the content picture zooms; `moving` windows are missing in a resized move and present in others.
  - `staging-pace.test.ts`: 0.3 linear → 0.8 settle; 0.5 arrive → 0.8 arrive; 0 stays; 1.2 stays; two legs of a `via`, only the one that changes layout raised; same staging untouched; a key-frames answer with the hint `cut` into another layout.
- Docs: `packages/story-core/AGENTS.md` rows `free/`, `areas/`, `key-frames/`: the `frame` option and `staging`. **Do not** touch the guides in `apps/story/mixed/`: a story of `content` keeps byte-identical guides (P4).
- Acceptance: `pnpm check`; golden unchanged.
- Parallel: no

### [x] P1.5a Still and motion checks in the viewport
- Files: `free/design-faults.ts`, `free/still-faults.ts`, `free/faults.ts`, `lint.ts`, `motion-lint.ts`, `drawing-contrast.ts`, `areas/checks.ts`: D8. `pictureIssues` keeps its signature. Put "is a speaker picture" in `staging/types.ts` as `isSpeakerOnly(snapshot)`.
- Tests: `staging-checks.test.ts`: a picture that fills 1152×1080 has no space fault, the same boxes as `content` have the empty-band fault; a text at the least height seen at scale 1 passes in beside, and fails with a camera twice as wide; camera shape texts for 15/16, 45/56 (beside 70), 8/9 (stacked 50), 16/15 (stacked 60) and 16/9 (9:16), and today's text unchanged; one card in beside and in content of another shape is no shape fault, in two beside pictures it is; an element outside the viewport is not seen; `speaker` with leftovers that would overlap has no fault; a drawing on the bare stage judged at the viewport's edge; motion: content → speaker has no `empty` issue; two columns side by side do not cross in beside ↔ content; an anchored header over scrolling content across a layout change is no crossing.
- Docs: `packages/story-core/AGENTS.md`: rows of the changed files.
- Acceptance: `pnpm check`; golden unchanged.
- Parallel: no

### [x] P1.5b Key frames in the viewport
- Files:
  - `key-frames/checks.ts`, `compare.ts`, `parts.ts`, `part-change.ts`: D7 and D8.
  - `apps/story/src/components/create/storyboard-compare.ts` `differenceText`: `'staging'` → `Its layout changed`. `update-report.ts`: add `'staging'` to `CHECKED_KINDS` (it is written, not laid out).
  - `apps/story/src/lib/server/key-frames.ts` `pictureHash`: add `staging` to the hashed object only when the snapshot has one, so existing hashes stay.
- Tests: `staging-key-frames.test.ts`: beside → content without cameras holds neither `zoom-in`, `zoom-out` nor `pan`; a real zoom across the change holds; the texts with the number, and that a camera one unit past it passes; today's texts for equal sizes; camera words on both sides of a `speaker`; a key visual seen in one frame and a `speaker` frame counts once; `frameDifferences` gives `staging` and no `camera`; an omitted staging and `{ kind: 'content' }`, and an omitted and a written default share, are the same; a fixed frame whose layout changed is a fault with its words; `frameParts` in shares of the viewport, `[]` for `speaker`; `partIsSame` false across two viewport sizes. App: a case in `storyboard-compare.test.ts` and in the test of `update-report`; `pictureHash` unchanged without staging.
- Docs: `packages/story-core/AGENTS.md`, row `key-frames/`.
- Acceptance: `pnpm check`; golden unchanged.
- Parallel: no

### [x] P1.5c Frame labels, maps and voice arrivals
- Files: `frame-labels.ts`, `maps/tilt.ts`, `maps/project-maps.ts`, `voice/arrivals.ts`: D7, D8 and the eye formula.
- Tests: `staging-readers.test.ts`: `moveIn` for beside → content is not `zoom-out`, a zoom across the change is; `role` uses `zoomWidth`; the tilt plane at 1920×1080 is exactly as before; the eye is equal in 1152×1080 and 1920×1080; at the greatest tilt no horizon in 1080×960 and 1080×1920 (`toFrame` finite at the top edge, `nearEdge` below the frame); a map with a marker and a name through beside → content and back: markers stay on their places at ten samples; `seenFrame` uses the moment's viewport; `closeMaps` asks for fine outlines by scale; an item beside the viewport is not `shownIn`; a layout change with a cue is not stretched.
- Docs: `docs/product-modules/story/maps.md`: one line, a map may change layout.
- Acceptance: `pnpm check`; golden unchanged.
- Parallel: yes (with P1.5b; no shared source file. `AGENTS.md` of story-core is edited in P1.5b only)

### [x] P1.6 Every change of layout, both ways
- Files: `__tests__/staging-changes.test.ts`, `__tests__/staging-helpers.ts` (create). No engine code; a failure is fixed in the step it belongs to and noted under Review.
- Tests: all ordered pairs of 16:9 {content, speaker, beside left and right × 60 and 70, over left and right} and 9:16 {content, speaker, stacked top and bottom × 50 and 60, over left and right}, each once without cameras and once with cameras zoomed up to 1.5 times on every picture that may have one. For each pair, at 101 samples:
  - the state and speaker at the start and end of the move equal those of the holds; where the viewport differs, the slot is the whole output at opacity 1 (D2);
  - no jump: from sample to sample no side of the viewport or slot moves more than 3.5% of the output's longer side, no side of an element's box as seen on the output more than 10%, and no opacity changes by more than 0.08 (`settle` covers at most 3% of a move per sample, more inside a shorter timing window);
  - camera and viewport have one shape within 1e-6; the scale is monotone;
  - viewport and slot cover the output within 1e-6, except with an `over` end or when the speaker changes sides (D5);
  - a full-width title stays inside the viewport, and an anchored header keeps its height and place;
  - `b → a` is `a → b` backwards for viewport, camera and slot.

  And one story each for: speaker as first, last, and reused picture; a join and a return to a staged picture; a cut (0 s); a `via` with two changes; a voice that shortens a change (still continuous); a change inside a `reveal`.
- Docs: `speaker-room.md`: nothing ticked yet (the criteria need the player); the master plan's progress is the lead's.
- Acceptance: `pnpm check`; golden unchanged against P1.0 (`git diff` on `timeline-golden.txt` since P1.0 is empty); the new test runs in under 10 s.
- Parallel: no

## Risks and edge cases

- **P2 needs these readers of `project.frame` and cameras in the app**, not touched here: `Stage.tsx` (`cameraView`, `overFrame`, `frameRest`, and the `pose` drawn with `blendSnapshots`, which needs `speakerBetween`), `Strokes.tsx`, `map-view.ts`, `marker-ink.ts`, `tilt/tilted-path.ts`, `TiltedMapFace.tsx`, `TiltedMapRegionFace.tsx`, `use-tilted-paths.ts`, `create/key-visual-still.ts`, `FrameDetails.tsx`, `lib/frame-layout.ts` (default height 1080), `lib/frame-motion.ts` (`cameraMove`), `lib/server/gallery.ts`, `scripts/run-briefs.ts`. Until then a staged story plays wrongly in the player.
- Text that is laid out again for a narrower viewport may change its lines during the move; how the player shows that is seen in P2.
- A `speaker` picture without states lets the content fade out while the slot grows over it. To keep the content still under the speaker, write the same states in both pictures (test projects, P2.3).
- `over → beside` on the other side makes the slot cross the content. Allowed; the default corner is on the speaker's own side (P3).
- `stateAt` looks for the neighbour of a `speaker` on every call, over all beats. Fine for tens of pictures; do not add a cache without a measurement.
- The 0.8 s, the corner sizes and the 60% start size of a growing corner are first values to look at in P2 and P5.

## Deviations from the master plan

1. **P1.0 added:** a golden record of today's playback and faults, made before the engine changes. P1.6 alone could not prove "unchanged".
2. **P1.5 split** into P1.5a (still and motion checks), P1.5b (key frames, with three small app files) and P1.5c (labels, maps, voice): too large for one commit.
3. **`key-frames/rough.ts` changes its windows, not its durations.** The least duration of a layout change is applied once, in `expandFreeScene`, which key frames pass through too. The windows had to change (P1.fix): in a move whose viewport changes its size, what stays gets none, or it runs past the edge.
4. **`speaker` ↔ `content` added** to the changes of section 2, which has no row for it: the speaker fades over the whole picture. `speaker-open-close` plays content only → speaker only.
5. **Elements move in step with the viewport** when its size changes (no size lag, no 0.2 wait). Section 2 asks for one progress and curve, but today's area moves break it by up to about 290 px.
6. **"Never a gap"** holds except in moves with an `over` end and from one side to the other, where the stage colour shows beside the slot.
7. **`keepClear`** is empty during moves and while the speaker fills the picture; `speakerAt` alone answers it. The fault itself stays in P5.
8. **`outputLayers`** has no speaker layer for a story without one.
9. **Maps:** no fault is needed; the tilt formula adapts.
10. `speakerBetween`, `momentAt` and `viewFrame` are added to the interface of section 3: a drawn pose has no time, and checks need a `Frame`.

## Review

### Round 1

Fixed in the commit `fix(story): … (RS P1.fix)`.

| # | Finding | Result |
|---|---|---|
| 1 | Blocking. `key-frames/rough.ts`: its own window for what stays filled the gap `areaMoveTiming` leaves on purpose, so content ran past the viewport's edge while the viewport changed its size | Fixed. `staging-rough.test.ts`: four changes, seven sets of hint words |
| 2 | Blocking. `key-frames/compare.ts`: boxes under a speaker who fills the picture follow the neighbour's view, so a correct update of the neighbour was refused | Fixed: no `state` difference when the speaker fills both stills |
| 3 | `key-frames/checks.ts`: the advice for `pan` across a change of layout did not work when followed | Fixed: it names the least distance as `windowShift` counts it. To a wider viewport that is what the camera leaves out, not how far it reaches |
| 4 | `sheet.ts` and `blocks.ts` counted a `speaker` frame as showing its elements | Fixed: one test for the three, `key-frames/seen.ts` |
| 5 | `free/design-faults.ts` said "of the frame" of a smaller viewport | Fixed: "of the place the animation has" |
| 6 | `areas/overflow.ts`: stale comment about the scale | Fixed |
| 7 | `key-frames/update.ts` does not name the layout among what is fixed | Moved to P3 |

### Round 2 (65e77137): no blocking findings

- nit, to P3: `key-frames/rough.ts:110-113` treats an end without a window as moving for the whole move, also when that end does not move. A line between two still elements then draws only in the last tenth. Use the whole move only for an end whose role is `moving`; keep the fallback otherwise.
- nit, to look at in P6: with the hint `build` alone, a card can come in while its neighbour is still leaving that place (content → beside: 41% crossing). `build` does this without a change of layout too (34%).
