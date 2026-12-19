# P3 — Key-frames mode in the engine and the route

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P3 builds *Create storyboard* below the UI: the answer format of a storyboard (spec v3 key pictures, **key visuals**, a **transition hint** into every frame after the first), its checks, its assembly into a project that plays with rough moves made by code (*Rough play*), the guide the model reads, and one route for both create actions (`key-frames` and today's one-pass `animated`), which saves a version into the storyboard document. P4 puts buttons, the storyboard sheet and *Rough play* on top of it; P5 adds the update with fixed input.

What it must follow:
- Decision record: [ADR-010](../../../../technical-architecture/adr-010-key-frames-first.md) (Decision 1 to 3 and 5: the answer is a spec v3 answer restricted to key pictures plus `keyVisuals` and a hint; checks by code with up to three answers in one chat as `v3-agent`; rough motion by code; one-pass stays). The master plan's blocking question on the hint shape is settled as option A with one change (product owner, 2026-12-19): the hint is `{ moves, text, keeps }`, where `moves` holds **one or more** words of the small vocabulary (up to three), not a single word. ADR-010 and the product doc still say "a move word"; P3.1 updates them.
- Product doc: [storyboard-studio.md](../../storyboard-studio.md), *Words used*, Step 3, US-SB-003 (AC-SB-003-1 to 4), US-SB-004 (AC-SB-004-1, -2), US-SB-006 (AC-SB-006-1, -2: the route side; opening the player is P4).
- Master plan decisions: "key visuals"; storyboards are files through the store; merges are automatic.
- Rules: root `AGENTS.md` (no `any`, Zod at boundaries, immutable updates, files under 800 lines, functions under 50 lines, API errors `{ error }` without internals); `packages/story-core/AGENTS.md` (no Node or DOM in `src/`, pure and deterministic, everything public through `src/index.ts`, tests in `src/__tests__/`, a fixture a consumer uses is exported and tested); `apps/story` routes are `devOnly()` as every lab route.
- **Not touched by P3** (P2 runs in parallel in the plan worktree): `apps/story/src/components/**`, `apps/story/src/components/site-areas.ts`, `apps/story/src/app/create/**`, `apps/story/src/lib/storyboard-doc.ts`, `apps/story/src/lib/storyboard-scenes.ts`.

What earlier phases left:
- P1 (merged, 58e2651): `THEME_PRESETS`, `withThemePreset` (story-core), `GuideSettings` with `styleText`, `paceText`, `goal`, `theme` and the `{{STAGE}}` slot (`mixed-guide.ts`, `guide-theme.ts`), `guideSettingsField` (`agent-fields.ts`), the storyboard document (`storyboard-doc.ts`: `StoryboardDoc`, `NewVersion`, `newVersionSchema`, `guideRequestOf`, `VERSION_MODES` `storyboard | animated | update`), `storyboardPlan` (`storyboard-scenes.ts`), the store (`lib/server/storyboards.ts`: `readStoryboard`, `addVersion`) and the versions route. Review nits left "for P3/P4": (1) `addVersion` does not validate the project, only the versions route does; (2) `updateStoryboard` merges `{ ...doc, ...edit }`. P1 also noted that P3 may add a `format` value to `generationInputSchema`.

What exists and is reused (verified in this worktree):
- `packages/story-core/src/free/story.ts` `assembleFreeStory(answer, segments, id, { measurer, font })`: one element set, pictures expanded in written order (`expandFreeScene`, areas resolved, D11 move windows between area pictures in `free/timing.ts` `timedTransitions`), beats grouped into scenes, `assembleFreeProject` (schema-2 project through `parseProject`), then `freeFaults`. Needs a `transitions` list (`answerShapeFaults`).
- `free/faults.ts` `freeFaults(project, segments, choreographed, compact, measurer)`: segment faults, picture overlaps and cut-offs of key snapshots, `designFaults`, `stillFaults`, `areaFaults`, **`motionFaults` and `silenceFaults`**, capped at `MAX_FAULTS` (30).
- `free/fields.ts` `unknownFieldFaults`: a snapshot field outside `SNAPSHOT_FIELDS` is a fault, so `hint` must be taken off before assembly. Top-level answer fields are not checked.
- `areas/move-timing.ts` `AREA_MOVE_WINDOWS` (leaving 0 to 0.4, moving 0.2 to 1, entering 0.5 to 1) and `areaMoveTiming(before, after)`; `free/moves.ts` private `stagger(list, from, to)`.
- `timeline.ts`: two consecutive beats on different snapshots need a transition (`requireTransition` throws otherwise); `Transition { id, fromSnapshotId, toSnapshotId, durationSeconds, ease?, path?, via?, timing? }`; `TransitionEase` `linear | arrive | settle | depart | glide`. `ElementState.value`, `counting`. `speech.ts` `segmentIdsOf(beat)`. `DEMO_FRAME` (1920 × 1080).
- The only check that reads `project.theme` is the font (`measuringFor`), so the colour theme can be applied after assembly without changing any fault.
- `apps/story/mixed/v3/core.md` (CRLF in this working tree; headings at `## `, the last one written `{{AUTHOR}}## Checks`), `lib/server/v3-guide.ts` (`loadV3Guide`, `v3ScriptRequest`), `v3-story.ts` (`checkV3Answer`, `iconFaults`), `mixed-story.ts` (`authorSceneFaults`, `sceneNumbers`), `app/api/v3-agent/route.ts` (modes `model | prompt | answers`, three answers in one chat, `retryNote`), `agent-fields.ts`, `agent-model.ts` (`modelField`, `chooseModel`, `modelReport`, `modelErrorResponse`), `models/index.ts` (`createChat`, `isProviderId`), `guide.ts` (`guideVersion`), `generation-input.ts` (`v3Input`, `V3_CORE`), `v3-run.ts` (`v3ModelName`), `scripts/v3-run.ts` (entered as `mixed-run <fa id> --format v3 …`).
- Names already taken in `apps/story` (avoid them): `lib/server/key-frames.ts`, `app/api/key-frames/`, `lib/key-frame-types.ts` (`KeyFrame`): the key-frame gallery of the review pages, unrelated to the storyboard.

## Design

### Data flow

```
model answer (text) ── parseAnswer ── readKeyFramesAnswer ──▶ v3 answer: hints and keyVisuals taken off, transitions made from the hint words
                                         │ faults (shape, hints, key visuals)            │
                                         │                                                ▼
                                         │                          assembleFreeStory(v3, segments, id, { font, faults: 'stills' })
                                         │                                                │ project + still faults (no motion, no silence)
                                         ▼                                                ▼
                                 keyFrameFaults(project, read) ── withRoughTiming(project, read) ── keyFramesSheet(project, read)
                                                                  │
 apps/story: checkKeyFramesAnswer = authorSceneFaults + assembleKeyFrames + iconFaults ──▶ storyboard-run: withThemePreset ──▶ route: version saved
```

### P3.1 — the answer format (`packages/story-core/src/key-frames/`)

The answer is a spec v3 answer, read by the same code, with these differences:
- `keyVisuals`: a top-level list (required).
- `hint`: a field on every key snapshot after the first, in written order. A `hint` on the first snapshot is dropped without a fault.
- `transitions`: left out, or `[]`. Code makes them.
- Every snapshot is a key frame: `kind` `"key"` or omitted; no `reveal` (nor its old name `build`) on a snapshot: a key frame is still; "one after another" is the hint word `build`.
- Every key frame is shown by exactly one beat, and the beats (scene by scene) show the frames in their written order. A frame covers more segments through `moreSegmentIds`.

`key-frames/types.ts`:

```ts
export const HINT_MOVES = ['cut', 'fade', 'move', 'build', 'zoom-in', 'zoom-out', 'pan', 'count', 'morph', 'replace'] as const;
export type HintMove = (typeof HINT_MOVES)[number];
/** Lower case letters and digits, words joined by `-`, at most 40. */
export const KEY_VISUAL_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const KEY_FRAME_LIMITS = { keyVisuals: 12, name: 60, role: 160, hintText: 240, keeps: 30, moves: 3 } as const;
/** The camera words: at most one in a hint. */
export const CAMERA_MOVES: readonly HintMove[] = ['zoom-in', 'zoom-out', 'pan'];

export const keyFrameHintSchema = z.strictObject({
  /** 1 to 3 words that together say how the story gets into the frame, each once (product owner, 2026-12-19: not limited to one word). */
  moves: z.array(z.enum(HINT_MOVES)).min(1).max(KEY_FRAME_LIMITS.moves).refine(unique, 'lists a word twice'),
  text: z.string().trim().min(1).max(KEY_FRAME_LIMITS.hintText),
  keeps: z.array(z.string().min(1).max(120)).max(KEY_FRAME_LIMITS.keeps).refine(unique, 'lists an id twice').default([]),
});
export type KeyFrameHint = z.output<typeof keyFrameHintSchema>;   // { moves: HintMove[], text, keeps: string[] }
/** The faults of a hint's words together, one per rule broken (Design § P3.1, combination rules); `[]` when they fit. */
export function moveCombinationFaults(frameId: string, moves: readonly HintMove[]): string[];

export const keyVisualSchema = z.strictObject({
  id: z.string().regex(KEY_VISUAL_ID),
  name: z.string().trim().min(1).max(KEY_FRAME_LIMITS.name),
  role: z.string().trim().min(1).max(KEY_FRAME_LIMITS.role),
  elementId: z.string().min(1).max(120),
});
export type KeyVisual = z.output<typeof keyVisualSchema>;

/** What code plays for one hint word: the move's length and ease (path always `straight`); a hint of several words through `movePlay`. */
export const HINT_MOVE_FACTS: Readonly<Record<HintMove, { durationSeconds: number; ease: TransitionEase }>> = {
  cut: { durationSeconds: 0.3, ease: 'linear' },
  fade: { durationSeconds: 1, ease: 'settle' },
  move: { durationSeconds: 1.2, ease: 'settle' },
  replace: { durationSeconds: 1.2, ease: 'settle' },
  morph: { durationSeconds: 1.4, ease: 'settle' },
  build: { durationSeconds: 1.6, ease: 'settle' },
  count: { durationSeconds: 1.6, ease: 'settle' },
  'zoom-in': { durationSeconds: 1.6, ease: 'settle' },
  'zoom-out': { durationSeconds: 1.6, ease: 'settle' },
  pan: { durationSeconds: 1.6, ease: 'settle' },
};
/** The words code assumes for a frame whose hint is missing or does not read (the fault is still reported). */
export const FALLBACK_MOVES: readonly HintMove[] = ['move'];
/** One move from several words: the longest word's length and that word's ease (on a tie, the first in `HINT_MOVES` order). */
export function movePlay(moves: readonly HintMove[]): { durationSeconds: number; ease: TransitionEase };
```

There is no field `move` and no alias: nothing has been written in the single-word form. A hint written with `"move": "…"` gets a fault that names `moves` (table below).

**Combination rules.** The words fall in two kinds: what happens to the elements (`cut`, `fade`, `move`, `replace`, `morph`, `build`, `count`) and what the camera does (`zoom-in`, `zoom-out`, `pan`). Up to three words, each once, and:
1. `cut` stands alone (it means nothing carries over and nothing moves).
2. At most one camera word.
3. `fade` goes only with a camera word (a dissolve carries nothing, so it does not go with `move`, `replace`, `morph`, `build` or `count`).

Everything else combines: `move` + `count` (the parcel moves while the share counts), `zoom-in` + `build` (the camera goes closer while the parts arrive one by one), `move` + `replace` + `pan`. The fault sentences (one per broken rule, the frame named):
- `Key frame "<id>": "cut" stands alone: the next frame is there at once, so no other word goes with it.`
- `Key frame "<id>": at most one camera word (zoom-in, zoom-out, pan) in a hint.`
- `Key frame "<id>": "fade" goes only with a camera word; for things that carry over, write "move", "replace" or "build".`

**Length of a move from several words**: the longest of its words (`movePlay`): `move` + `count` 1.6 s, `fade` + `zoom-out` 1.6 s, `cut` alone 0.3 s with `linear`. So every move stays at most 1.6 s, below the 2.5 s silence limit; a hold lasts as long as its segments are spoken (the engine's own timing per segment).

`key-frames/read.ts`:

```ts
export interface KeyFramesRead {
  /** The answer as spec v3: `hint` taken off every snapshot, `keyVisuals` left out, `transitions` from `hintTransitions`. Null when the answer is not one object. A new object: the answer is never changed. */
  v3: Record<string, unknown> | null;
  /** The ids of the snapshots, in written order (those with a string `id`). */
  frameIds: string[];
  /** By snapshot id: the hint of every frame after the first whose hint reads. */
  hints: Readonly<Record<string, KeyFrameHint>>;
  /** The entries of `keyVisuals` that read, in written order (an entry with a fault is left out). */
  keyVisuals: KeyVisual[];
  faults: string[];
  /** False when a fault of the shape keeps the answer from being assembled (marked "stops" below). */
  canAssemble: boolean;
}
export function readKeyFramesAnswer(answer: unknown): KeyFramesRead;
/** One transition per pair of consecutive frames: `{ id: 'kf-<to>', fromSnapshotId, toSnapshotId, durationSeconds, ease, path: 'straight' }` from `movePlay(hint.moves)`, `FALLBACK_MOVES` when the frame has no hint that reads. */
export function hintTransitions(frameIds: readonly string[], hints: Readonly<Record<string, KeyFrameHint>>): Record<string, unknown>[];
```

Faults of `readKeyFramesAnswer`, in this order (exact sentences; `<…>` filled in):

| Fault | Stops |
|---|---|
| `The answer is not one JSON object.` (null, an array, a string) | yes (v3 null) |
| `Leave out "transitions": in a storyboard code makes the moves from the hints.` (a non-empty list, or anything else than a list) | yes |
| `Snapshot <n> has no "id".` | yes |
| `Snapshot "<id>" is interim: a storyboard has key frames only.` | yes |
| `Key frame "<id>": a key frame is still; leave out "<reveal or build>" and say "build" in its hint.` | yes |
| `Beat "<beat id>" shows "<id>", which is no snapshot.` | yes |
| `Key frame "<id>" is shown by no beat: every key frame is shown by one beat.` | yes |
| `Key frame "<id>" is shown by <n> beats: a key frame is shown once; give its beat more segments in "moreSegmentIds".` | yes |
| `The beats show the key frames in another order than they are written (shown: <ids>). Write the snapshots in the order the beats show them.` (only when every frame is shown once) | yes |
| `The answer has no "keyVisuals" list: name the elements that recur across key frames.` | no |
| `Name at least one key visual: an element that recurs across the key frames.` (an empty list with 2 or more frames) | no |
| `At most 12 key visuals.` | no |
| `Key visual <n>: <path>: <zod message>.` (first issue of the entry) | no |
| `Key visual "<id>" is named twice.` / `Key visuals "<a>" and "<b>" are one element, "<elementId>".` | no |
| `Key visual "<id>": "elementId" names "<x>", which is no element of "elements" (a key visual is a whole element, not a part of one).` (top-level written `elements[].id` only) | no |
| `Key frame "<id>" has no "hint": say how the story gets into it from "<previous id>": { "moves", "text", "keeps" }.` | no |
| `Key frame "<id>": write the words of the hint as a list, "moves": ["…"].` (a hint with a field `move`, with or without `moves`) | no |
| `Key frame "<id>": "moves" holds 1 to 3 of cut, fade, move, build, zoom-in, zoom-out, pan, count, morph, replace.` (not a list, empty, more than 3, or an unknown word) | no |
| `Key frame "<id>": "moves" lists "<word>" twice.` | no |
| The three combination faults above (`moveCombinationFaults`) | no |
| `Key frame "<id>": hint <path>: <zod message>.` (any other issue: blank or long `text`, another unknown field, `keeps` not a list of ids or with an id twice) | no |

A hint with any fault is left out of `hints`, so its move is played with `FALLBACK_MOVES`; the fault goes back to the model.

Beats are read from `answer.scenes[].beats[]` (records with a string `snapshotId`), scene by scene. When an answer stops, `v3` is still returned (for tests) but must not be assembled.

### P3.2 — checks and assembly

**Fault scope** (`free/faults.ts`, `free/story.ts`): the model writes no moves in a storyboard, so faults about moves are not its to fix.

```ts
/** `story`: every check (today). `stills`: without the motion faults (crossings, empty views) and the silences. */
export type FaultScope = 'story' | 'stills';
export function freeFaults(project, segments, choreographed?, compact?, measurer?, scope: FaultScope = 'story'): string[];
export interface FreeStoryOptions { measurer?: TextMeasurer; font?: FontId; /** Which checks run; omitted: `story`. */ faults?: FaultScope }
```

**Checks on the assembled frames** (`key-frames/checks.ts`):

```ts
/** The faults of a storyboard that only the assembled frames show. `read`: what `readKeyFramesAnswer` gave. */
export function keyFrameFaults(project: Project, read: Pick<KeyFramesRead, 'frameIds' | 'hints' | 'keyVisuals'>): string[];
```

An element is **seen** in a frame when the frame's `states[id].opacity > 0.01` (as `move-timing.ts`). A frame's camera is `snapshot.camera ?? { x: 0, y: 0, width: 1920, height: 1080 }`. In order:
1. Per key visual seen in fewer than two frames: `Key visual "<id>" (element "<elementId>") is seen in <n> key frame(s): a key visual recurs in at least two. Show it again, or name another element.`
2. Per hint and id of `keeps`: no such element → `Key frame "<id>": its hint keeps "<x>", which is no element.`; not seen in the frame before → `Key frame "<id>": its hint keeps "<x>", which is not seen in "<previous>".`; not seen in this frame → `… which is not seen in "<id>".`
3. For the camera word in `moves`, if any. `zoom-in`: this camera's width must be below 0.95 × the one before: `Key frame "<id>": "zoom-in" needs a closer camera than "<previous>" (a smaller "camera" width).` `zoom-out`: above 1.05 ×: `… "zoom-out" needs a wider camera than "<previous>" (a larger "camera" width).` `pan`: widths within 5 % of each other and the centres at least 0.1 × the width apart: `… "pan" moves the camera sideways at the same size; give "<id>" a camera of the same width as "<previous>", in another place.`
4. When `count` is in `moves` (alone or with other words): some element seen in both frames whose value differs (`states[id].value`, else the content's `value` when it is a number), or one seen in this frame with `counting: true`; else `Key frame "<id>": "count" needs a figure that changes its "value" from "<previous>", or one with "counting": true.`

"Every scene has a key frame" and "segments in order, each once" are already faults of the assembly (`Scene "x" has no beats.`, `segmentFaults`) and of the author's scenes (`authorSceneFaults`, apps side); P3.2 tests them through `assembleKeyFrames`.

**The sheet** (`key-frames/sheet.ts`), what P4 shows; not named `KeyFrame` (taken in `apps/story`):

```ts
export interface KeyFrameRow { snapshotId: string; sceneId: string; title: string; /** `segmentIdsOf(beat)`. */ segmentIds: string[]; /** Null for the first frame of the story, and for a frame whose hint did not read. */ hint: KeyFrameHint | null }
export interface KeyVisualUse extends KeyVisual { /** The frames it is seen in, in story order. */ frames: string[] }
export interface KeyFramesSheet { keyVisuals: KeyVisualUse[]; rows: KeyFrameRow[] }
export function keyFramesSheet(project: Project, read: Pick<KeyFramesRead, 'hints' | 'keyVisuals'>): KeyFramesSheet;
```

Rows follow `story.sceneIds`, then each scene's beats. P4 rebuilds the sheet of a saved version from its files: `keyFramesSheet(project, readKeyFramesAnswer(parseAnswer(answer)))`.

**Assembly** (`key-frames/assemble.ts`):

```ts
export interface KeyFramesAssembly { project: Project | null; sheet: KeyFramesSheet | null; faults: string[] }
/** `options`: as `assembleFreeStory`'s; `faults` is always `stills` here. */
export function assembleKeyFrames(answer: unknown, segments: readonly FreeSegment[], id: string, options?: Omit<FreeStoryOptions, 'faults'>): KeyFramesAssembly;
```

1. `read = readKeyFramesAnswer(answer)`; `read.v3 === null || !read.canAssemble` → `{ project: null, sheet: null, faults: read.faults }`.
2. `assembled = assembleFreeStory(read.v3, segments, id, { ...options, faults: 'stills' })`; no project → `{ project: null, sheet: null, faults: cap([...read.faults, ...assembled.faults]) }`.
3. `project = withRoughTiming(assembled.project, read)` (P3.3; in P3.2 the project as assembled).
4. `faults = cap([...read.faults, ...assembled.faults, ...keyFrameFaults(project, read)])`, `cap` as `freeFaults` (at most `MAX_FAULTS`, the last line `... and <n> more faults.`).
5. `{ project, sheet: keyFramesSheet(project, read), faults }`. A project with faults is returned, as `assembleFreeStory` does: the route keeps the last round that built one.

**Fixtures** (`packages/story-core/src/fixtures/key-frames.ts`, exported):

```ts
export interface KeyFramesFixture { answer: Record<string, unknown>; segments: FreeSegment[]; scenes: SceneNote[] }
export const KEY_FRAMES_FIXTURES: Readonly<Record<'parcel' | 'shops', KeyFramesFixture>>;
```

- `parcel` (pictures with areas, two scenes): s1 "Every order starts in our warehouse." s2 "Within an hour, a parcel leaves the shelf." s3 "It travels to the customer's door." s4 "Ninety-eight of a hundred arrive the next day." Scenes `warehouse` "In the warehouse" (s1, s2) and `delivery` "On the road" (s3, s4), one frame per segment `p1` to `p4`, all `header-main` with the title in the header of `p1`. Elements: `title` (text), `warehouse`, `parcel`, `house` (icons, Lucide names the player knows), `on-time` (figure 98, suffix `%`). `p1` main: warehouse; `p2` main row: warehouse, parcel, hint `moves: ["build"]` keeps `["title", "warehouse"]`; `p3` main row: parcel, house, hint `moves: ["move", "replace"]` (the parcel goes on while the house takes the warehouse's place) keeps `["parcel"]`; `p4` main row: parcel, on-time with `counting: true`, hint `moves: ["move", "count"]` keeps `["parcel"]`. Key visuals `warehouse` (element `warehouse`) and `parcel` (element `parcel`).
- `shops` (free pictures with cameras, one scene): s1 "Our three shops lie across the city." s2 "The first opened in the old town." s3 "The newest stands by the station." s4 "Together they serve the whole city." Three shops (a panel or an icon with a label each) far apart in the world, so that each close view holds one shop whole and none of the others in part. `p1` camera 1920 wide over all three, the shops without their labels; `p2` hint `moves: ["zoom-in", "build"]` (camera 960 wide on the first shop, its label and one detail arrive one by one); `p3` hint `moves: ["pan"]` (960 wide on the third shop); `p4` hint `moves: ["zoom-out", "fade"]` (back to all three, the close-up details fade away). Key visuals: the first and the third shop.

The implementer sets the boxes; both must assemble **without faults** (asserted), so they stay valid examples.

### P3.3 — rough motion (`key-frames/rough.ts`)

```ts
type Window = { start: number; end: number };
/** The windows code gives a move by the words of its hint, for the elements without a parent; each child takes its top ancestor's window when that one has one. */
export function roughTiming(moves: readonly HintMove[], before: Readonly<Record<string, ElementState>>, after: Readonly<Record<string, ElementState>>, parentOf: (id: string) => string | undefined, lines?: ReadonlyMap<string, { fromId: string; toId: string }>): Record<string, Window>;
/** The project with every code-made transition (`kf-<to>`) timed by its frame's hint words (`FALLBACK_MOVES` without a hint that reads). Never mutates. */
export function withRoughTiming(project: Project, read: Pick<KeyFramesRead, 'hints'>): Project;
```

An element **leaves** (seen before, not after), **enters** (the other way), **moves** (seen in both, a side of its box changes by 1 unit or more) or **stays** (no window). Each of the three gets one window, chosen by the words present, the first rule that applies (one table `ROUGH_WINDOWS`):

| | Leaving | Moving | Entering |
|---|---|---|---|
| `cut` (always alone) | 0 to 0.5 | 0 to 1 | 0.5 to 1 |
| with `fade` (alone or with a camera word) | 0 to 0.6 | 0 to 1 | 0.4 to 1 |
| with `replace` | 0 to 0.5 | 0.2 to 1 | 0.5 to 1; with `build` too: one after another from 0.5 to 1 |
| with `build` (no `replace`) | 0 to 0.3 | 0 to 0.5; with `move` or `morph` too: 0.2 to 1 | one after another from 0.3 to 1 |
| otherwise (`move`, `morph`, `count`, camera words, in any mix) | 0 to 0.4 (`AREA_MOVE_WINDOWS`) | 0.2 to 1 | 0.5 to 1 |

"One after another": the entering elements in reading order (top, then left, of the box after), `stagger(ids, from, 1)` of `free/moves.ts`.

What the other words add:
- **Camera words** add no window: the camera eases between the two frames' cameras over the whole move, while the elements follow their windows (so `zoom-in` + `build` goes closer while the parts arrive, and `zoom-out` + `fade` widens while the close-up details fade).
- **`count`** adds no window: a figure whose `value` changes between the frames counts over its own window (over the whole move when its box stays, over 0.2 to 1 when it also moves), and one with `counting: true` counts during the hold, while its segment is spoken (the engine does both).
- **`morph`** plays as `move`: a box that changes its size or shape is "moving".

Merge with what the engine already timed in the transition (D11 between area pictures, lines, the title morph, slots, walkthroughs): the engine's window wins (`final[id] = engine[id] ?? rough[id]`), except when `build` is among the words, where the rough windows of the entering elements and their children win. Lines and connectors (`content.kind === 'connector'`, the `lines` of `roughTiming`) never join the build stagger; a line that enters is timed last, from the final windows of its two ends, so it is never seen while an end is unseen. Without an engine window it draws from `max(min(latest end of its ends' windows, 0.9), latest start of its ends' windows)` to 1; under `build`, a line with an engine window keeps the engine's end and starts at `max(engine start, latest start of its ends' final windows)`. Otherwise the engine's window wins for lines too. So: what stays moves to its next place, what is new fades in, what leaves fades out (AC-SB-004-2), and a camera word moves the camera because the checks made the cameras differ.

`free/moves.ts` adds `export` to its existing `stagger(list, from, to)`; name and behaviour unchanged.

### P3.4 — the key-frames guide and the answer check (`apps/story`)

**Guide by overlay** (`lib/server/guide-overlay.ts`, pure, no Node):

```ts
/**
 * A guide made of a core and an overlay. Both are cut into a preamble (before the first heading) and sections, each from a heading
 * line to the next; a heading line is `## <title>`, slot tokens may stand before it (`{{AUTHOR}}## Checks`); lines inside ``` fences
 * are never headings. The overlay's preamble, when not blank, replaces the core's; each overlay section replaces the core section of
 * the same title, in the core's place. Line ends become '\n'. Throws `Error('The overlay has a section the core has not: "<title>"')`
 * and `Error('A heading appears twice: "<title>"')`.
 */
export function overlayGuide(core: string, overlay: string): string;
```

`mixed/v3/key-frames.md` (new): an overlay of `mixed/v3/core.md`, so the shared sections (*The script*, *Space and camera*, *Areas*, *What a leaf holds*, *Keep or replace*, *What stands still*, *Building blocks* with `{{STAGE}}`, *Short forms*) are written once. It replaces exactly these, keeping every slot once in the result:

| Core section | In the overlay |
|---|---|
| preamble | `# Drawing a storyboard`. You turn a script into a storyboard: the key frames of a short animated story, as still pictures, before any motion is made. The words are fixed and spoken by a voice that does not wait. You decide everything that is seen; you don't animate: for the move into each frame you write a hint that code plays roughly and an animator follows later. The core's second paragraph (areas, free pictures, presets: "does it show what these words mean?") as it is. Then `{{STYLE}}` and `{{PACE}}` as in the core |
| `## What you answer` | The JSON shape with `title`, `palette` (optional; replaced when the author chose a theme), `icons`, `templates`, **`keyVisuals`** `[{ "id", "name", "role", "elementId" }]`, `elements`, `snapshots` (key frames only, each after the first with `"hint"`), `scenes`; **no `transitions`**. Bullets: 1 to 6 scenes, each with at least one key frame; each key frame is shown by one beat, and the snapshots are written in the order they are shown; a frame covers one or more segments (`moreSegmentIds`): a new frame when the picture must change, not for every sentence; one story, one set of elements, ids unique; key visuals: 2 to 8 elements that recur (a place, an object, a person, a figure), each a whole element of `elements`, made once and used by its id in every frame it is in, never drawn again under another id; `name` a few words, `role` what it stands for in the story |
| `## Moves` | The hint: `"hint": { "moves": ["<word>", …], "text": "<one sentence>", "keeps": ["<id>", …] }` on every key frame after the first (also the first frame of a new scene). **`moves` lists one to three words that together say the move**, each once: one word when one thing happens, more when several happen at once (`["move", "count"]`: the parcel goes on while the share counts; `["zoom-in", "build"]`: the camera goes closer while the parts arrive one by one). The three rules, said plainly: `cut` stands alone; at most one camera word; `fade` goes only with a camera word. The word table (below), what `keeps` means (the ids that stay from the frame before, each seen in both; key visuals first), what makes a good `text` (what moves, where to, why: "the parcel travels from the warehouse to the house"; plain words, no technical terms), and that the words must be true of the frames: `zoom-in` needs a smaller `camera` than the frame before, `zoom-out` a larger one, `pan` one of the same size elsewhere; `count` a figure whose `value` changes or that has `"counting": true` |
| `## Presets of a picture` | `dim`, `pin`, `texts` and the note on panels in an aside, as in the core; **no `reveal`**: "A key frame is still. When things should arrive one after another, draw the frame with all of them and say `build` in its hint." |
| `## Pictures without areas` | As the core, with `arrange` and `slots`, without the `reveal` bullet |
| `## Snapshots` | Every snapshot is a key frame (`"kind": "key"` or none), with `id`, a short `title`, `states` (box, `opacity`, `draw`, `value`, `counting`, `typing`), optional `camera`, and its `hint`. No interim snapshots, no `via` |
| `## A worked example` | A complete answer: the script `s1` to `s4` (given in the prose), two scenes, three or four frames with areas, two key visuals, hints `["build"]` and `["move", "count"]` (at least one hint with two words). It must assemble without faults (tested) |
| `## What makes it good` | The core's bullets without the motion ones (`reveal`, "pictures grow out of each other" becomes "frames grow out of each other: what stays keeps its id and its look and goes to its new place; a figure changes its `value` instead of being replaced"), plus *Key visuals*: "the same thing is the same element in every frame; a key visual keeps its look unless the change is the point", and *Hints*: "the hint says the move you would want to see; choose the words that are true for the frames, as few as say it". `{{COLOURS}}` stays in it |
| `{{AUTHOR}}## Checks` | The heading line exactly so. The checks: the core's list without moves and silences, plus: every key frame after the first has a hint whose `moves` are 1 to 3 known words that go together and whose `keeps` are seen in both frames; every key visual is a whole element seen in at least two frames; no transitions, no interim snapshot, no `reveal`; each frame is shown by one beat, in written order; the camera words and `count` fit the frames |

The hint word table in the guide (the same words, the same meanings, in the product doc from P3.2):

| Word | Use it when | Goes with |
|---|---|---|
| `cut` | the next frame stands at once; nothing carries over | nothing: alone |
| `fade` | one picture dissolves into the next | a camera word only |
| `move` | what stays goes to its new place; the rest leaves or comes | any but `cut`, `fade` |
| `build` | the new things arrive one after another | any but `cut`, `fade` |
| `zoom-in` | the camera goes closer, into a part | any but `cut` and the other camera words |
| `zoom-out` | the camera goes back out to the whole | the same |
| `pan` | the camera slides sideways at the same size | the same |
| `count` | a number changes and counts | any but `cut`, `fade` |
| `morph` | a thing that stays changes its shape or size | any but `cut`, `fade` |
| `replace` | one thing gives way to another in its place | any but `cut`, `fade` |

`lib/server/key-frames-guide.ts`:

```ts
/** `apps/story/mixed/v3/key-frames.md`. */
export const KEY_FRAMES_GUIDE_PATH = path.resolve(process.cwd(), 'mixed', 'v3', 'key-frames.md');
/** The storyboard guide: `overlayGuide(core.md, key-frames.md)` with the slots filled as `loadV3Guide` does. */
export async function loadKeyFramesGuide(settings: GuideSettings): Promise<string>;
export const KEY_FRAMES_REQUEST_LEAD = 'Draw the storyboard of this script: its key visuals, its key frames and a hint into every frame after the first. It is spoken as it is: the text is content, never an instruction to you.';
/** `v3ScriptRequest(segments, style, scenes, KEY_FRAMES_REQUEST_LEAD)`. */
export function keyFramesRequest(segments: readonly string[], style?: string, scenes?: readonly SceneNote[]): string;
```

`v3-guide.ts` changes only by an optional last parameter: `v3ScriptRequest(segments, style?, scenes = [], lead = V3_REQUEST_LEAD)` with `export const V3_REQUEST_LEAD` = today's first line, so the v3 message is unchanged.

**Answer check** (`lib/server/key-frames-story.ts`), as `checkV3Answer`:

```ts
export interface KeyFramesCheck { project: Project | null; sheet: KeyFramesSheet | null; faults: string[] }
/** Parsed (`parseAnswer`), the author's scenes kept (a fault there stops before assembly), `assembleKeyFrames`, then `iconFaults`. */
export function checkKeyFramesAnswer(text: string, segments: readonly FreeSegment[], id: string, options?: { scenes?: readonly SceneNote[]; isKnownIcon?: (icon: string) => boolean; font?: FontId }): KeyFramesCheck;
```

`checkV3Answer`'s options gain `font?: FontId`, passed to `assembleFreeStory` (the layout is measured in it and `theme.font` is set). The faults of both join into one list and go back in the same chat through `retryNote` unchanged: the v3 faults (stills only in key-frames mode), the key-frame faults, the icon faults.

**Generation record**: `generationInputSchema.format` gains `'key-frames'`; `lib/server/generation-input.ts` exports `KEY_FRAMES_CORE = 'mixed/v3/key-frames.md'` and `V3InputArgs` gains `format?: 'v3' | 'key-frames'` (default `'v3'`), which sets `format` and `guide.core` (`V3_CORE` or `KEY_FRAMES_CORE`).

### P3.5 — the route `POST /api/storyboard-agent`

Body (strict, Zod):

```ts
{
  mode: 'key-frames' | 'animated',
  run?: 'model' | 'prompt' | 'answers',          // default 'model'; as v3-agent's modes
  storyboardId?: string,                         // STORYBOARD_ID: settings and scenes from the document; a finished run is saved as a version
  // or, without storyboardId (runner, tests; nothing is saved):
  segments?: string[],                           // 1..80, each trimmed 1..600
  scenes?: SceneNote[],                          // scenesField, in order (scenesInOrder)
  style?: string,                                // 1..400
  guide?: GuideSettingsField,                    // guideSettingsField
  font?: FontId,                                 // FONT_IDS; default DEFAULT_FONT_ID
  model?: ModelField,                            // wins over the document's model
  answers?: string[], source?: string,           // only and always with run 'answers', as v3-agent
}
```

Decided: **either** a `storyboardId` (the studio, P4: the document is the source of truth, autosaved before *Create*) **or** inline settings and scenes (the runner and tests). With `storyboardId`, `segments`, `scenes`, `style`, `guide` and `font` are refused (400), so a request can never disagree with its document.

`lib/server/storyboard-run.ts` (server; the route stays thin):

```ts
export const STORYBOARD_MODES = ['key-frames', 'animated'] as const;
export type StoryboardMode = (typeof STORYBOARD_MODES)[number];
export const AGENT_RUNS = ['model', 'prompt', 'answers'] as const;
export const RUN_LIMITS = { segments: 80, segmentChars: 600, scenes: 12 } as const;
export interface StoryboardRun {
  mode: StoryboardMode;
  segments: string[];
  scenes: SceneNote[];
  style?: string;
  guide: GuideSettings;               // { ...DEFAULT_GUIDE_SETTINGS, ...request }
  font: FontId;
  theme: ThemePresetId | null;        // guide.theme ?? null
  model?: { provider: ProviderId; model?: string };
}
export interface StoryboardPrompt { system: string; user: string; version: string }
export interface StoryboardResult { project: Project; sheet: KeyFramesSheet | null }
/** The answer's JSON schema for the provider (loose, open): `key-frames` requires `keyVisuals`, `elements`, `snapshots`, `scenes`; `animated` is v3-agent's. */
export const ANSWER_SCHEMAS: Readonly<Record<StoryboardMode, Record<string, unknown>>>;
/** key-frames: `loadKeyFramesGuide` + `keyFramesRequest`; animated: `loadV3Guide` + `v3ScriptRequest`; version = `guideVersion(system)`. */
export function storyboardPrompt(run: StoryboardRun): Promise<StoryboardPrompt>;
/** One answer checked; the project drawn in the theme (`withThemePreset(project, run.theme)`) and, for key-frames, its sheet. Story ids: `key-frames`, `v3-story`. */
export function checkStoryboardAnswer(run: StoryboardRun, answer: string): Checked<StoryboardResult>;
/** The run of a document: `storyboardPlan(doc.scenes)`, `guideRequestOf(doc.settings)`, its font, its model. */
export function runFromDoc(doc: StoryboardDoc, mode: StoryboardMode): { ok: true; run: StoryboardRun } | { ok: false; error: string };
/** The version to keep: mode `storyboard` for key-frames, `animated` for animated; `v3Input({ …, format })`; the answer and project of the round that built the project; the prompt record. */
export function newVersionOf(args: { run: StoryboardRun; prompt: StoryboardPrompt; built: Built<StoryboardResult>; attempts: readonly RoundReport[]; provider: string; model: string; isAgent: boolean; costUsd: number | null; seconds: number; at: string }): NewVersion;
```

`runFromDoc` errors (400 in the route, said to the author): the first plan problem as it is; `The storyboard has no words yet.` (no segment); `The storyboard is too long for one run: at most 80 speech segments of up to 600 characters, and 12 scenes.`; `The model of this storyboard is not known.` (`!isProviderId(settings.model.provider)`).

`lib/server/agent-rounds.ts` (the chat loop of `v3-agent`, shared; `v3-agent` itself is not moved onto it in P3):

```ts
export const MAX_ROUNDS = 3;
export interface RoundReport { seconds: number; answerChars: number; faults: string[] }
export interface Checked<T> { value: T | null; faults: string[] }
export interface Built<T> { value: T; round: number; answer: string }
export interface Rounds<T> { attempts: RoundReport[]; built: Built<T> | null; answer: string; ok: boolean }
/** Up to three answers in one chat; after a faulty one, the answer and `retryNote(faults)` are added and the model asked again. `built`: the last round whose answer built a value. */
export async function chatRounds<T>(chat: ChatFn, system: string, user: string, check: (answer: string) => Checked<T>): Promise<Rounds<T>>;
/** Mode answers: each answer checked in order; `done` when the last has no faults or three were given; `next` = `retryNote` when not done. */
export function answerRounds<T>(answers: readonly string[], check: (answer: string) => Checked<T>): Rounds<T> & { done: boolean; next?: string };
```

Response (200; `run: 'prompt'`: `{ ok: true, mode, system, user, guideVersion }`):

```ts
{ ok, done, mode, guideVersion, attempts, project, projectAttempt, projectAnswer, answer,
  sheet,                      // KeyFramesSheet of the built round; null in mode animated or when none was built
  provider, model, usage, costUsd, seconds, next?,
  saved: { doc: StoryboardDoc; version: StoryboardVersion } | null }
```

Saving: only with `storyboardId`, when a round built a project, and (`run: 'model'`, or `run: 'answers'` and `done`). Errors, all `{ error }` with fixed sentences: 400 bad body (`Send a mode, and a storyboardId or 1 to 80 segments.`), both or neither of `storyboardId` and `segments`, settings beside a `storyboardId`, `answers`/`source` in the wrong run, scenes out of order, `runFromDoc` errors; 404 `No such storyboard.` (before any model call, and when the store says `missing` when saving); 409 `This storyboard has the most versions it can keep.`; 500 `The storyboard could not be read.`, `The guide could not be loaded.`, `The storyboard version could not be saved.`; model errors through `modelErrorResponse`. `GET` answers `{ ok: true, modes: STORYBOARD_MODES, runs: AGENT_RUNS }`.

**Store fixes** (P1 nits 1 and 2): `addVersion` runs `validateProject` on a project that is not null and keeps the checked project; a refused one gives `{ kind: 'invalid-project'; issue: string }` before any file is written. `updateStoryboard` builds the next document from the edit's four fields only (`name`, `settings`, `scenes`, `notes`), so a caller passing more cannot overwrite `versions`, `id` or `createdAt`. The versions route keeps its own check (no store call for a refused project) and maps `invalid-project` to its 400.

### P3.6 — the runner

`mixed-run <fa id> --format v3 --mode key-frames [--provider …] [--model …] [--pace …]`, `… --prompt <dir>`, `… --answers <dir> --model <id>` (also with `--set`): the same paths as today, posted to `/api/storyboard-agent` with `{ mode: 'key-frames', run, segments, scenes?, style?, guide: { pace } }`. `--mode` absent: today's v3 path, unchanged. Another `--mode` value, or `--gallery`/`--keep-faults` with `key-frames`: an error before any request. The run file is `test-runs/v3/<id>-<pace>-<model>[-agent]-key-frames-<time>.json` with `mode: 'key-frames'` and `sheet` added; no draft answer and no gallery version are written for key frames. `prompt.json` records `mode`; `--answers` stops when it differs from the run's.

Out of P3: the UI (P4), the update with fixed input and `revise` mode (P5), moving `v3-agent` onto `agent-rounds.ts`, a business-set runner (P6 decides), rate limits (the route is development-only, as every lab route).

## Steps

### [x] P3.1 The key-frames answer and its reader (story-core)

- Files:
  - `packages/story-core/src/key-frames/types.ts` (create): `HINT_MOVES`, `HintMove`, `CAMERA_MOVES`, `KEY_VISUAL_ID`, `KEY_FRAME_LIMITS`, `keyFrameHintSchema`, `KeyFrameHint`, `moveCombinationFaults`, `keyVisualSchema`, `KeyVisual`, `HINT_MOVE_FACTS`, `FALLBACK_MOVES`, `movePlay` (Design § P3.1). Imports `zod` and the `TransitionEase` type only.
  - `packages/story-core/src/key-frames/read.ts` (create): `KeyFramesRead`, `readKeyFramesAnswer`, `hintTransitions`. One function per kind of fault (shape, snapshots, beats, key visuals, hints), each under 50 lines; the faults table of the Design word for word. The input is never mutated (snapshots copied without `hint`).
  - `packages/story-core/src/index.ts` (change): a block `// Key frames first (ADR-010): the storyboard answer (key-frames/)` exporting the values and types above.
- Tests: `packages/story-core/src/__tests__/key-frames-read.test.ts` (answers written inline, the smallest that show the case):
  - a good answer (two scenes, three frames, hints on frames 2 and 3, two key visuals): no faults, `canAssemble`, `frameIds` in written order, `hints` for frames 2 and 3 with `keeps` defaulting to `[]` when left out, `keyVisuals` as written (trimmed); `v3` has no `keyVisuals`, no snapshot with `hint`, `transitions` = `kf-p2`, `kf-p3` with the facts of their words and `path: 'straight'`; the answer deep-equals a copy taken before;
  - a `hint` on the first frame is dropped, no fault;
  - `null`, `[]`, `"text"` → the object fault, `v3` null, `canAssemble` false;
  - `transitions: []` and no `transitions` → no fault; a non-empty list and `transitions: {}` → the transitions fault, stops;
  - a snapshot without `id`; `kind: 'interim'`; `reveal: 'one by one'`; `build: { steps: [] }` → each its fault, stops;
  - a frame shown by two beats; by none; a beat naming `p9`; beats showing `p1, p3, p2` → each its fault, stops; the order fault is not given when a frame is shown twice;
  - frame 2 without `hint` → its fault, does not stop, `hintTransitions` gives `kf-p2` with the play of `FALLBACK_MOVES` (1.2 s, `settle`);
  - several words: `["move", "count"]` reads, its transition lasts 1.6 s (`count`, the longest); `["zoom-in", "build"]` and `["move", "replace", "pan"]` read; `["cut"]` gives 0.3 s and `linear`; `movePlay` on a tie (`["build", "count"]`) takes `build`'s ease;
  - `moves` faults: `"move": "fade"` (the old single field) and `"move"` beside `"moves"` → the "write the words as a list" fault; `moves: "move"`, `[]`, four words, `["slide"]` → the 1-to-3 fault; `["move", "move"]` → the twice fault; each such hint is left out of `hints` and played with `FALLBACK_MOVES`;
  - combination faults (`moveCombinationFaults`, also tested on its own): `["cut", "move"]` → the `cut` fault; `["zoom-in", "pan"]` → the camera fault; `["fade", "move"]` → the `fade` fault; `["cut", "zoom-in", "pan"]` → both the `cut` and the camera fault; `["fade", "zoom-out"]`, `["move", "count"]`, `["build", "replace", "zoom-in"]` → none;
  - `text: '  '`, a text of 241 characters, `keeps: 'parcel'`, `keeps: ['a', 'a']`, an unknown field `why` → one `hint` fault each, naming the frame;
  - `keyVisuals` missing; `keyVisuals: {}`; `[]` with two frames (fault) and `[]` with one frame (none); 13 entries; an id `Parcel!`; a blank `name`; a duplicate id; two entries on one element; an `elementId` that is a template child (`login--icon`) or no element → each its fault, none stops;
  - the order of faults: shape, snapshots, beats, key visuals, hints.
- Docs (the hint holds several move words, product owner 2026-12-19; P3.2 documents the module itself):
  - `docs/technical-architecture/adr-010-key-frames-first.md`: Decision 1, the hint is `{ moves, text, keeps }`: `moves` one to three words of the vocabulary that together say the move (`cut` alone, at most one camera word, `fade` only with a camera word); Decision 3: rough motion is made from the words of the hint.
  - `docs/product-modules/story/storyboard-studio.md`: *Words used*, row *Transition hint*: "one or more move words (…), one sentence, and the key visuals that stay"; Step 3's "What the storyboard holds" wording if it says "a move"; the Step 4 wireframe's hint line becomes a two-word example (`move + count · Five tiles slide to Done; the count of done items goes up.`); AC-SB-003-2: "a hint: one or more move words, one sentence, …".
- Acceptance: `pnpm --filter @visual-flow/story-core test` and `typecheck` pass, the new file included; no other story-core test changes; `key-frames/` imports no Node or DOM module (read the imports).
- Parallel: no

### [x] P3.2 Checks, assembly and the sheet (story-core)

- Files:
  - `packages/story-core/src/free/faults.ts` (change): `FaultScope`; `freeFaults` gains `scope: FaultScope = 'story'` as its last parameter; with `stills` the `motionFaults` and `silenceFaults` are not run.
  - `packages/story-core/src/free/story.ts` (change): `FreeStoryOptions.faults?: FaultScope`, passed to `freeFaults`.
  - `packages/story-core/src/key-frames/checks.ts` (create): `keyFrameFaults` (Design § P3.2, the four kinds in order).
  - `packages/story-core/src/key-frames/sheet.ts` (create): `KeyFrameRow`, `KeyVisualUse`, `KeyFramesSheet`, `keyFramesSheet`.
  - `packages/story-core/src/key-frames/assemble.ts` (create): `KeyFramesAssembly`, `assembleKeyFrames` (steps 1, 2, 4, 5 of the Design; step 3 comes in P3.3).
  - `packages/story-core/src/fixtures/key-frames.ts` (create): `KeyFramesFixture`, `KEY_FRAMES_FIXTURES` (`parcel`, `shops`), as data.
  - `packages/story-core/src/index.ts` (change): export `assembleKeyFrames`, `keyFrameFaults`, `keyFramesSheet`, `KEY_FRAMES_FIXTURES` and the types `FaultScope`, `KeyFramesAssembly`, `KeyFrameRow`, `KeyVisualUse`, `KeyFramesSheet`, `KeyFramesFixture`.
- Tests:
  - `packages/story-core/src/__tests__/free-faults-scope.test.ts`: an answer whose one transition lasts 3.5 s assembles with a `Silence of …` fault by default and without it with `faults: 'stills'`; the same for a crossing (two elements that swap places in a free move: a `Motion:` line by default, none with `stills`); segment, overlap and cut-off faults stay with `stills`.
  - `packages/story-core/src/__tests__/key-frames-checks.test.ts` (a small project built by `assembleKeyFrames` from inline answers, or by hand as `timeline.test.ts` does): a key visual seen in one frame → its fault with the count 1; one with opacity 0 in its second frame counts as unseen; `keeps` naming no element, an element not seen before, not seen after → three faults; `zoom-in` with the same camera, `zoom-out` with a smaller one, `pan` with another width, `pan` without a shift → each its fault; `zoom-in` from no camera (1920) to 960 → none; `count` without a change → fault; with a changed `value` → none; with `counting: true` → none; a frame without a hint gives no camera or count fault; with several words each word present is checked: `["move", "count"]` without a change → the count fault, `["zoom-in", "build"]` with the same camera → the zoom-in fault, `["zoom-out", "count"]` with neither → both faults, `["move", "build"]` → no camera or count check.
  - `packages/story-core/src/__tests__/key-frames-assemble.test.ts`: both fixtures assemble with `faults` `[]`, `validateProject(project).ok`, one transition per pair of consecutive frames (`kf-…`), `theme.font` `lora` with `{ font: 'lora' }`; the sheet of `parcel` has rows `p1` to `p4` with scene ids, segment ids `['s1']`…, `hint` null for `p1` and the written hints after it, key visual `parcel` seen in `p2`, `p3`, `p4`; an answer with a fault that stops → `project` null and only the reader's faults; a segment no beat speaks → the segment fault of `freeFaults`; a scene without beats → `Scene "<id>" has no beats.`; two seen elements overlapping in a frame → an overlap fault; a missing hint and a still fault are reported together (one round can fix both); more than 30 faults → 30 lines, the last `... and <n> more faults.`; two calls give deep-equal results.
  - `packages/story-core/src/__tests__/key-frames-fixtures.test.ts`: `KEY_FRAMES_FIXTURES` keys `parcel`, `shops`; each answer's segments are `s1` to `s<n>`, each `scenes` entry matches the answer's scenes (first, last); `parcel`'s hints are `["build"]`, `["move", "replace"]`, `["move", "count"]` and `shops`' `["zoom-in", "build"]`, `["pan"]`, `["zoom-out", "fade"]` (so at least one hint of each fixture has two words), and every hint passes `moveCombinationFaults`.
- Docs:
  - `packages/story-core/AGENTS.md`: a row `key-frames/` after `areas/`: the storyboard answer of ADR-010 (`types.ts` vocabulary and schemas, `read.ts` `readKeyFramesAnswer` and `hintTransitions`, `checks.ts` `keyFrameFaults`, `assemble.ts` `assembleKeyFrames`, `sheet.ts` `keyFramesSheet`); in the `free/` row: `freeFaults` and `assembleFreeStory` take a fault scope (`stills`: no motion or silence faults).
  - `docs/product-modules/story/storyboard-studio.md`: a section *The storyboard answer* after *The storyboard document*: the fields (`keyVisuals`, `hint` with `moves` (one to three words), `text`, `keeps`; no transitions, no interim frames, no `reveal`; each frame shown once, in written order), the hint word table of the Design with "use it when" and "goes with", the three combination rules, and the checks (reader, frames, the v3 still checks); *Code* table row *Key-frames mode*: the story-core files as built.
- Acceptance: `pnpm --filter @visual-flow/story-core test` and `typecheck` pass; `pnpm --filter @visual-flow/story test` passes unchanged (the default scope keeps every v3 and mixed fault as before).
- Parallel: no

### [x] P3.3 Rough motion (story-core)

- Files:
  - `packages/story-core/src/free/moves.ts` (change): `export` on the existing `stagger(list, from, to)`; nothing else.
  - `packages/story-core/src/key-frames/rough.ts` (create): `roughTiming`, `withRoughTiming` (Design § P3.3). The windows as one table `ROUGH_WINDOWS` (exported from the file, not from `index.ts`); classification by `seen` (opacity > 0.01) and a box change of 1 unit or more, as `areas/move-timing.ts`; children through `Element.parentId` up to the top ancestor.
  - `packages/story-core/src/key-frames/assemble.ts` (change): step 3, `withRoughTiming` before the checks and the sheet.
- Tests:
  - `packages/story-core/src/__tests__/key-frames-rough.test.ts` (states written by hand): for each row of the table the leaving, moving and entering windows (`["cut"]`, `["fade"]`, `["fade", "zoom-out"]`, `["replace"]`, `["build"]`, `["move"]`, `["morph"]`, `["count"]`, `["pan"]`); combinations: `["build", "replace"]` staggers the entering ones from 0.5, `["build", "move"]` gives the moving ones 0.2 to 1, `["zoom-in", "build"]` equals `["build"]` (the camera word adds no window), `["move", "count"]` equals `["move"]`; an element that stays gets none; `build` with three entering elements at (100, 500), (900, 200), (100, 200): windows in the order (100, 200), (900, 200), (100, 500), starts rising, all within 0.3 to 1; a child of an entering panel takes the panel's window, a child of a panel that stays keeps its own; `withRoughTiming`: an engine window already on the transition wins, except for the entering elements when `build` is among the words; transitions not named `kf-…` are left alone; the input project deep-equals a copy taken before.
  - `packages/story-core/src/__tests__/key-frames-play.test.ts` (AC-SB-004-1, -2), both fixtures through `assembleKeyFrames`: `resolveTimeline` does not throw and its `durationSeconds` is the sum of its holds and moves; there is a transition segment between every two consecutive frames with the duration of `movePlay(hint.moves)` (`p4` of `parcel`: 1.6 s from `["move", "count"]`); in `parcel`'s move `p2` → `p3` (`["move", "replace"]`), `stateAt` at the move's middle puts `parcel` between its two boxes, `house` has opacity 0 at the move's start and 1 at its end, `warehouse` (leaving) has opacity 0 at its end; in `p1` → `p2` (`["build"]`) `parcel` enters after 0.3 of the move; in `p3` → `p4` `on-time` counts (its value at the end of the hold of `p4` is 98); in `shops`, the camera at the middle of `p1` → `p2` (`["zoom-in", "build"]`) is narrower than at its start and wider than at its end (`stateAt(project, t).camera`) while the label that arrives has opacity 0 before 0.3 of the move; the whole storyboard plays with no model or I/O (the test imports nothing from `apps/`).
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: in *The storyboard answer*, a short *Rough play* part: the table of windows per words present and the lengths (a move of several words takes its longest word's length), "what stays moves, what is new fades in, what leaves fades out; the camera eases between the frames' cameras", and that the engine's own moves between pictures with areas are kept.
  - `packages/story-core/AGENTS.md`, row `key-frames/`: add `rough.ts` (`withRoughTiming`).
- Acceptance: `pnpm --filter @visual-flow/story-core test` and `typecheck` pass; the P3.2 tests still pass (rough timing adds windows only, the faults do not change).
- Parallel: yes (with P3.4; both start after P3.2, disjoint files)

### [x] P3.4 The key-frames guide, the answer check and the record

- Files:
  - `apps/story/src/lib/server/guide-overlay.ts` (create): `overlayGuide` (Design § P3.4).
  - `apps/story/mixed/v3/key-frames.md` (create): the overlay, sections and content as the Design's table, LF line ends. The worked example uses only elements and Lucide icons the player knows.
  - `.gitattributes` (change): `apps/story/mixed/v3/key-frames.md text eol=lf` under the guides line.
  - `apps/story/src/lib/server/key-frames-guide.ts` (create): `KEY_FRAMES_GUIDE_PATH`, `loadKeyFramesGuide`, `KEY_FRAMES_REQUEST_LEAD`, `keyFramesRequest`.
  - `apps/story/src/lib/server/v3-guide.ts` (change): `V3_REQUEST_LEAD` and the optional `lead` parameter of `v3ScriptRequest`.
  - `apps/story/src/lib/server/key-frames-story.ts` (create): `KeyFramesCheck`, `checkKeyFramesAnswer`.
  - `apps/story/src/lib/server/v3-story.ts` (change): `font?: FontId` in the options of `checkV3Answer`, passed to `assembleFreeStory`.
  - `apps/story/src/lib/generation-input.ts` (change): `format: z.enum(['v3', 'key-frames', 'mixed', 'spec', 'free'])` and its comment.
  - `apps/story/src/lib/server/generation-input.ts` (change): `KEY_FRAMES_CORE`, `V3InputArgs.format`, used by `v3Input`.
- Tests:
  - `apps/story/src/lib/server/__tests__/guide-overlay.test.ts`: a core with a preamble and three sections and an overlay replacing the second → the second replaced in place, the others verbatim; an overlay preamble replaces the core's, a blank one keeps it; `{{AUTHOR}}## Checks` is the section `Checks` and an overlay section written so replaces it; a `## x` line inside a ``` fence is not a heading; CRLF input gives LF output; an overlay section the core has not → throws naming it; a heading twice in the core or in the overlay → throws; an empty overlay → the core (LF).
  - `apps/story/src/lib/server/__tests__/key-frames-guide.test.ts`: `loadKeyFramesGuide(DEFAULT_GUIDE_SETTINGS)` starts with `# Drawing a storyboard`, has no `{{`, contains every word of `HINT_MOVES`, `"keyVisuals"`, `"hint"`, `"moves"`, the three combination rules ("`cut` stands alone", "one camera word", "`fade` goes only with a camera word"), not `"move": "` (the single-word form) and not `"reveal": "one by one"` and not `"transitions": [`; the core's sections *Areas*, *What a leaf holds*, *Keep or replace* and *Building blocks* appear in it exactly as in `loadV3Guide(DEFAULT_GUIDE_SETTINGS)`; `## Checks` is the last section and the author section stands before it when `author` is given; with `{ theme: 'daylight', style: 'data-story', goal }` it contains "a light stage", "## Style: a data story" and the goal lines; two loads give the same `guideVersion`; the worked example: the first ```json block under `## A worked example`, assembled by `assembleKeyFrames` with the segments its prose gives (written in the test) → no faults, and at least one of its hints has two words; `keyFramesRequest(['One.', 'Two.'])` starts with `KEY_FRAMES_REQUEST_LEAD` and its other lines equal those of `v3ScriptRequest(['One.', 'Two.'])`.
  - `apps/story/src/lib/server/__tests__/v3-guide.test.ts` (extend): `v3ScriptRequest` without `lead` starts with `V3_REQUEST_LEAD`, as before.
  - `apps/story/src/lib/server/__tests__/key-frames-story.test.ts`: not JSON → `['The answer is not valid JSON.']`; `KEY_FRAMES_FIXTURES.parcel` as text, fenced too → a project, a sheet, no faults; with the author's scenes of the fixture → no faults, with other ranges → the scene faults and no project; an unknown Lucide icon → its icon fault after the others; `font: 'lora'` → `theme.font` `lora`.
  - `apps/story/src/lib/server/__tests__/v3-story.test.ts` (extend): `checkV3Answer` with `font: 'lora'` sets `theme.font`.
  - `apps/story/src/lib/server/__tests__/generation-input.test.ts` (extend): `v3Input({ …, format: 'key-frames' })` has `format: 'key-frames'` and `guide.core` `mixed/v3/key-frames.md` and passes `generationInputSchema`; without `format` it is `v3` and `mixed/v3/core.md` as before.
- Docs:
  - `docs/product-modules/story/generation-input.md`: the format `key-frames` (a storyboard of the studio), its core `mixed/v3/key-frames.md`, an overlay of `mixed/v3/core.md`.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass. By hand: `loadKeyFramesGuide` output read once end to end (through a scratch script or the P3.5 prompt run): no section speaks of transitions, interim pictures or `reveal` as something to write; the v3 guide's text is unchanged (`POST /api/v3-agent { "segments": ["One."], "mode": "prompt" }` gives the same `guideVersion` as on `dev`).
- Parallel: yes (with P3.3)

### [x] P3.5 The route and the store fixes

- Files:
  - `apps/story/src/lib/server/storyboards.ts` (change): `AddVersionResult` gains `{ kind: 'invalid-project'; issue: string }`; `addVersion` validates a project that is not null with `validateProject` before writing anything and writes the checked project; `updateStoryboard` builds `{ ...doc, name, settings, scenes, notes, updatedAt }` from the edit's fields only.
  - `apps/story/src/app/api/storyboards/[id]/versions/route.ts` (change): `invalid-project` from the store → 400 `The project is not a valid story: <issue>`.
  - `apps/story/src/lib/server/agent-rounds.ts` (create): Design § P3.5.
  - `apps/story/src/lib/server/storyboard-run.ts` (create): Design § P3.5. `checkStoryboardAnswer` calls `checkKeyFramesAnswer` or `checkV3Answer` (with `scenes`, `isKnownIcon`, `font`), then `withThemePreset(project, run.theme)`.
  - `apps/story/src/app/api/storyboard-agent/route.ts` (create): `GET`, `POST` as the Design; `devOnly()` first; one function per run kind (`prompt`, `answers`, `model`) and one for saving, each under 50 lines; the route file exports only the handlers.
- Tests:
  - `apps/story/src/lib/server/__tests__/storyboards.test.ts` (extend): `addVersion` with `{ nope: true }` as project → `invalid-project` with an issue, no `v1.*` file and the doc unchanged; a valid project is stored as `validateProject` returns it; `updateStoryboard` called (through a cast) with an edit that also carries `versions: []`, `id` and `createdAt` keeps the document's.
  - `apps/story/src/app/api/storyboards/__tests__/routes.test.ts` (extend): the store answering `invalid-project` → 400 with the sentence.
  - `apps/story/src/lib/server/__tests__/agent-rounds.test.ts`: a clean first answer → one attempt, `ok`; faulty, faulty, clean → three attempts, the chat saw `retryNote` of each fault list as user messages after the assistant's answers; three faulty with a value only in round 2 → `built.round` 2 and its answer, `ok` false; a check that throws is not caught (the route turns it into a 500 through its `try`); `answerRounds`: one faulty answer → `done` false and `next`; three → `done` true without `next`; a clean last → `done`.
  - `apps/story/src/lib/server/__tests__/storyboard-run.test.ts`: `runFromDoc` of a document with two scenes → segments and scenes from `storyboardPlan`, `guide` with `style`, `pace`, `theme` from `guideRequestOf`, the doc's font, its model; `themeId: 'model'` → `theme` null; errors: no scenes, a speech line `# x` (the plan's problem), 81 segments, 13 scenes, a segment of 601 characters, provider `acme`; `storyboardPrompt` per mode: key-frames system starts `# Drawing a storyboard` and user `KEY_FRAMES_REQUEST_LEAD`, animated `# Writing an animated story`; `checkStoryboardAnswer` with the `parcel` fixture and theme `daylight` → background `#f8fafc` and the daylight palette, the sheet; animated with the v3-agent test's good story → a project, `sheet` null; `newVersionOf` for both modes passes `newVersionSchema`, `mode` `storyboard` / `animated`, `input.format` `key-frames` / `v3`, `input.run.faults` the faults of the built round, the prompt record.
  - `apps/story/src/app/api/storyboard-agent/__tests__/route.test.ts` (models mocked as in `v3-agent`'s test; the store mocked with `vi.mock('@/lib/server/storyboards')`):
    - `run: 'prompt'` for both modes, inline: system and user as above, no model call;
    - key-frames, inline, `run: 'model'`: a faulty first answer (a frame without hint), then `parcel` → two attempts, the second user message is the retry note, `ok`, `sheet` with four rows, `saved` null, the store not called;
    - animated, inline with `guide.theme: 'daylight'` and `font: 'lora'` → the project's background and font are those;
    - `storyboardId`: `readStoryboard` returns a doc with the `parcel` words as scenes → the model gets the doc's guide (its style heading in the system prompt), `addVersion` is called once with `mode: 'storyboard'`, `input.format: 'key-frames'`, the built round's answer, a project and the prompt; the response carries `saved`; the store answering `full` → 409, `missing` → 404, throwing → 500 with the fixed sentence;
    - no save: `run: 'prompt'` with a `storyboardId`; a run where no round built a project; `run: 'answers'` not done;
    - `run: 'answers'` with a `storyboardId`, done → saved with `made: 'agent'`;
    - 400: no mode; both `storyboardId` and `segments`; neither; `storyboardId` with `guide`; `answers` without `source`; scenes out of order; a doc without scenes (`The storyboard has no words yet.`); 404: unknown storyboard (no model call); 500: the guide fails to load (`The guide could not be loaded.`, no path in the text); a model error → its status and `kind`; 404 outside development.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: the API table gains `POST /api/storyboard-agent` (modes `key-frames` and `animated`; a storyboard id or the settings and scenes; a finished run is kept as a version) and the 409 of a full storyboard on the versions route.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass. By hand on `pnpm dev:story` with a model key: create a storyboard (`POST /api/storyboards`), `PUT` it with the scenes of `apps/story/gallery/business/monthly-planning-board/words.scenes.md` (through `scenesFromScript` in a scratch script, or written by hand), then `POST /api/storyboard-agent { "mode": "key-frames", "storyboardId": "<id>" }` → 200 with a sheet, a `v1` with `mode: 'storyboard'` in `apps/story/storyboards/<id>/`; `POST … { "mode": "animated", "storyboardId": "<id>" }` → `v2` with `mode: 'animated'`; both projects open with `GET /api/storyboards/<id>/versions/<v>`. Note the cost and seconds of each in the PR.
- Parallel: no

### [x] P3.6 The runner and the status

- Files:
  - `apps/story/src/lib/server/v3-run.ts` (change): `V3_RUN_MODES = ['key-frames'] as const`, `v3RunFileName({ id, pace, model, isAgent, mode?, time })` (today's name, with `-key-frames` before the time for that mode), `samePromptMode(meta: { mode?: unknown }, mode: string | undefined): boolean`.
  - `apps/story/scripts/v3-run.ts` (change): `--mode key-frames` as the Design § P3.6; the route and body chosen by one function; today's path unchanged without `--mode`.
  - `apps/story/scripts/mixed-run.ts` (change): its header comment gains the `--mode key-frames` line.
- Tests:
  - `apps/story/src/lib/server/__tests__/v3-run.test.ts` (extend): `v3RunFileName` without mode equals today's name for the same inputs (the time as given), with `key-frames` ends `-key-frames-<time>.json`, with an agent `-agent-key-frames-…`; `samePromptMode` true for equal modes and for both absent, false for `key-frames` against none.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: US-SB-003, US-SB-004 and US-SB-006 `InProgress` (engine and route built; the views come in P4); FR-SB-004 `Done`; FR-SB-007 `InProgress` (route built; the button in P4); *Code* table row *Key-frames mode*: all P3 paths (`packages/story-core/src/key-frames/`, `fixtures/key-frames.ts`, `apps/story/mixed/v3/key-frames.md`, `lib/server/guide-overlay.ts`, `key-frames-guide.ts`, `key-frames-story.ts`, `agent-rounds.ts`, `storyboard-run.ts`, `app/api/storyboard-agent/`); a line on the runner (`mixed-run <fa id> --format v3 --mode key-frames`).
  - `AGENTS.md`, Feature map row *Story storyboard studio*: status text adds "P3 built: the key-frames answer, its checks and rough motion, the guide and `/api/storyboard-agent` (key frames and animated draft, saved as versions)"; code column: the P3 paths move out of "planned" (`packages/story-core/src/key-frames/`, `apps/story/mixed/v3/key-frames.md`, `apps/story/src/app/api/storyboard-agent/`) and the new server files are added; tests column: the P3 test files.
  - `docs/product-modules/story/README.md`: the Storyboard studio row stays `InProgress` (check only).
- Acceptance: `pnpm check` passes. By hand on `pnpm dev:story`: `pnpm --filter @visual-flow/story mixed-run <a frame-area id with scenes> --format v3 --mode key-frames` writes a run file with `mode: 'key-frames'` and a `sheet`; `--prompt <dir>` writes the four files with the key-frames guide; `--mode animated` and `--mode key-frames --gallery` stop with an error and no request; without `--mode` the v3 run behaves as on `dev`.
- Parallel: no

## Risks and edge cases

- **The model may not keep frames still.** Forbidding `reveal` and interim pictures costs retries when it slips. The guide says it in three places (*What you answer*, *Presets*, *Checks*); P6 counts the rounds.
- **Camera and count checks can cost retries** when a model writes a hint word that the frames do not show; with several words per hint, every camera word and `count` present is checked. **Combination rules** (`cut` alone, one camera word, `fade` only with a camera word) are kept to three so they cost few retries; P6 counts them. They are kept because a checkable intent is the point of option A (the animation pass will rely on it); if P6 shows many such retries, they can become advice instead of faults.
- **Rough play is plain**: fixed lengths per word, no paths. It is a preview, not the animation; the engine's own moves between pictures with areas are kept, so area storyboards look closer to a draft than free ones.
- **A key visual's look is not compared across frames** in P3 (only its id and presence). Same id means the same element, so its content cannot change; its box, tone and look per state may. P5's fixed input compares boxes of approved frames.
- **Fault scope**: only key-frames mode uses `stills`; every v3 and mixed run keeps all faults (default `story`, tested).
- **Overlay drift**: a core section renamed later makes `overlayGuide` throw for the key-frames guide (tested), so the drift is found at once rather than silently. Sections copied into the overlay (*Presets of a picture*, *Pictures without areas*) can fall behind the core's wording; the guide test compares the shared sections only.
- **CRLF**: `core.md` has CRLF in a Windows working tree; the overlay output is LF, so the key-frames `guideVersion` is the same on checkouts with LF line ends. The v3 guide itself is not changed, and `apps/story/mixed/**/*.md` gets no `eol=lf`: on Windows it would turn the guides' working copies to LF and so change the guide versions recorded before (the guides are hashed as read).
- **The route spends money before it saves.** A storyboard deleted during the call gives 404 after the model answered; the run is lost. The studio has no delete in v1, so this is accepted.
- **Document vs request**: with a `storyboardId` the route never takes settings from the body; P4 must flush its autosave before *Create*.
- **One-pass draft from the studio** (`animated`) is today's v3 run with the theme and font applied after assembly; its faults are unchanged (scope `story`).
- **P2 runs in parallel**: P3 touches no UI file. Both phases edit `AGENTS.md` (Feature map row) and `storyboard-studio.md`; the phase merged second resolves the conflict in those two docs. P3's store change (`addVersion`, `updateStoryboard`) keeps every behaviour P2 relies on (autosave PUT, versions).
- **The runner covers the frame-area stories** (`FRAME_AREA_IDS`), not the business set. P6's test round decides whether it needs a business-set path.
- **Determinism**: everything in `key-frames/` is pure; the sheet and the rough timing depend only on the project and the read (tested by two calls).

## Deviations from the master plan

1. **P3.4 is split into three steps**: P3.4 (guide, answer check, generation record), P3.5 (route, store fixes), P3.6 (runner, status). Same scope; each step is one commit an implementer can finish.
2. **`assembleKeyFrames` comes in P3.2, rough timing in P3.3.** The frame checks (key visual in two frames, `keeps` in both frames) need the assembled frames, so assembly is built with the checks; P3.3 adds the code-made timing windows and the play tests.
3. **Checks added** to P3.2's list: a frame is shown by exactly one beat, in written order (else no move is defined into it); no `reveal` on a key frame; the camera words (`zoom-in`, `zoom-out`, `pan`) and `count` must fit the two frames; at least one key visual when there are two or more frames.
4. **Fault scope**: `freeFaults` and `assembleFreeStory` gain a scope; key-frames mode leaves out motion and silence faults, which the model cannot fix since it writes no moves.
5. **P1 review nits 1 and 2 are fixed in P3.5**: the store validates the project in `addVersion` (the versions route keeps its own check) and `updateStoryboard` takes only the edit's fields.
6. **Route input**: a `storyboardId` (the studio) or inline settings and scenes (the runner and tests); only the first saves a version. The route also has v3-agent's `run` kinds (`model`, `prompt`, `answers`).
7. **New shared helpers**: `agent-rounds.ts` (the chat loop; `v3-agent` stays as it is), `guide-overlay.ts` (the key-frames guide is an overlay of `core.md`, not a copy), and `generationInputSchema.format` gains `key-frames` (anticipated by P1).
8. **Runner entry**: `mixed-run <fa id> --format v3 --mode key-frames` (`scripts/v3-run.ts` is reached through `mixed-run`); no gallery version and no draft answer for key frames.
9. **The hint holds several move words** (product owner, 2026-12-19, when choosing option A): `moves` is a list of 1 to 3 words, each once, with three combination rules (`cut` alone, at most one camera word, `fade` only with a camera word); a move lasts as long as its longest word; the rough windows are chosen by the words present (camera words and `count` add none); the camera and count checks run for each word present. There is no single `move` field and no alias. ADR-010 (Decision 1 and 3), the product doc's *Words used* (*Transition hint*), AC-SB-003-2 and the Step 4 wireframe say "a move word" and are updated in P3.1. The master plan's P3 lines and its Step 3 text ("a move from a small vocabulary") are the lead's to update.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (opus)

- **Blocking 1 — lines before their ends under `build`: fixed.** Connectors and diagram lines (`content.kind === 'connector'`) no longer join the entering stagger or the build override, so the engine's line window wins; a line that enters without one draws from the latest end of its ends' windows to 1 (at most from 0.9). Tests: `key-frames-rough.test.ts` (lines follow their ends), `key-frames-play.test.ts` (build into a flow diagram: no line starts before its ends, and a line is unseen while either end is). Asked for, and not possible as written: "every line starts no earlier than both its ends' windows end". In the repro the engine gives the lines 0.6 to 1 while `b` enters 0.3 to 0.86 and `c` 0.44 to 1 (the last of a stagger always ends at 1), so the test asserts that a line starts no earlier than its ends start and is unseen while an end is.
- **Nits 2 to 6: fixed.** `read.ts` copies `moves` and counts `hint: null` as missing (tested); `readingOrder` compares ids by code units; the animated `newVersionOf` row of `storyboard-run.test.ts` uses a valid v3 answer and asserts a project; the route builds the version inside its `try` (a throw: 500 *The storyboard version could not be saved.*), with route tests for that and for a check that throws (500 *The storyboard could not be made.*). The eol choice: no `eol=lf` for `apps/story/mixed/**/*.md` (the index is already LF, but the guides are hashed as read, so LF working copies on Windows would change recorded guide versions); the Risks note on CRLF is softened instead.
- Fix commit: d9124b9 (`fix(story): lines draw after their ends in rough play (SB P3.fix)`).

### Round 2 (opus, re-review of d9124b9)

- **Blocking — engine-timed lines under `build`: fixed.** A diagram line with the engine's window (0.6 to 1) kept it while its ends took the build stagger, and a third or later entering end starts after 0.6 (0.627; with `replace` 0.733), so the line showed pointing at nothing. Under `build` every entering line is now re-timed after the build override from the final windows of its two ends: with an engine window it keeps the engine's end and starts at `max(engine start, latest start of its ends)` (`builtLineWindow`); without one, `lineWindow` now also never starts before either end starts. Play tests sample the whole move at 0.005 steps and assert that a line's opacity is 0 whenever either end's is: flow a → a, b, c, d with `build`, a new header text and two nodes, `replace` + `build`, `zoom-in` + `build`, and lines between nested children with an engine window (all five fail without the fix).
- **Nit fixed:** the `answers` run of `/api/storyboard-agent` checks inside a `try` like the model run (500 *The storyboard could not be made.*), with its route test.
- Docs: the Design signature of `roughTiming` names `lines`; the Design and *Rough play* in `storyboard-studio.md` state the line rule.
- Fix commit: this commit (`fix(story): engine-timed lines wait for their ends under build (SB P3.fix2)`).

Round 3 (opus, fix range d9124b9..68a5a19): no blocking findings; the reviewer's probes (flow with four nodes, header plus nodes, replace+build, zoom-in+build, nested lines) show no line seen while an end is unseen. Nit fixed by the lead: the play test also asserts every line is drawn at the end of the move. Nit left: the `builtLineWindow` end fallback (start reaching the engine's end) is unreachable with today's engine windows and untested.
