# P5 — Scene by scene, engine and server

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

After this phase the server can make key frames for chosen scenes and keep all others, carry out notes while another scene has a changed script, and give a storyboard another look without a model call. No page offers it yet: P6 does. Until then *Create* and *Update* work as today.

- Design 8 to 16 and *Look changed after key frames exist* of the master plan, [ADR-014](../../../../technical-architecture/adr-014-key-frames-scene-by-scene.md), [ADR-013](../../../../technical-architecture/adr-013-updates-answer-with-changes.md) (the update path that is reused). Criteria AC-SB-003-8 and 10, AC-SB-005-8, AC-SB-001-7 (the server's part of each).
- Rules: root `AGENTS.md`, `packages/story-core/AGENTS.md`. Files under 400 lines, functions under 50. The engine stays pure and deterministic.
- Branch `feat/studio-scene-runs` (PR 2), after PR 1 is merged. Line numbers and page files may have moved in P2 to P4: look for the names.
- **No model call** in this phase, not in the checks either. Tests feed answers in; by hand, use run `prompt` and run `answers`.
- Not touched: the guides, `run-stream.ts`, `agent-rounds.ts`, the judge, `storyboard-round.ts`, the animated draft.

Paths: `kf/` is `packages/story-core/src/key-frames/`, `lib/` is `apps/story/src/lib/`, `server/` is `lib/server/`, `api/` is `apps/story/src/app/api/`, `create/` is `apps/story/src/components/create/`.

Words: **base** is the version a run starts from. **Kept** scenes stay, **made** scenes get new key frames. A **joint** is a kept key frame whose key frame before it is another one than in the base, or that has none now.

## Design

### 1. The version record

`VERSION_MODES = ['storyboard', 'animated', 'update', 'scenes', 'look']`

| Mode | Made by | `basedOn` | `update` | `kept` |
|---|---|---|---|---|
| `storyboard` | A create that keeps nothing: the whole story, or a first run with some scenes | – | – | – |
| `animated` | Animated draft | – | – | – |
| `update` | *Update storyboard* | always | as today | – |
| `scenes` | A run that keeps at least one scene | always | – | always |
| `look` | *Apply new look* | always | – | – |

```ts
// lib/version-record.ts (new)
/** One scene of a version: which scene of the document it is, and what it was made from. */
export interface VersionScene {
  /** The document's scene. Null: worked out for an old version, and no scene of the document fits. */
  sceneId: string | null;
  /** On one line; 'Scene 3' for a blank title. */
  title: string;
  /** `sceneShows(scene.shows)`. */
  shows: string;
  /** Its segments in `input.script.segments`, from 1, both included. */
  first: number;
  last: number;
  /** Its scene in the answer and the project. */
  answerSceneId: string;
}
/** What a run of scenes took over from its base, by the ids of the answer. */
export interface VersionKept { scenes: string[]; frames: string[] }
export const BASED_MODES: readonly VersionMode[] = ['update', 'scenes', 'look'];
```

`StoryboardVersion` and `NewVersion` get `scenes?: VersionScene[]` and `kept?: VersionKept`. Both are optional in the schema, so stored versions read as before. Every version made on the server writes `scenes`, the animated draft too; an inline run (no document) has none.

Schema rules: ranges follow each other without a gap from 1 to the number of segments; ids that are not null are unique; `answerSceneId` unique; at most 40 scenes. `kept` only and always with mode `scenes`, which also needs `scenes`; `kept.scenes` are among the `answerSceneId`s; at most 200 frames. `basedOn` only and always with `BASED_MODES`. Words are not stored again: they are the segments of the range.

### 2. Which scene is which

```ts
// lib/version-scenes.ts (new), pure, client-safe
/** The scenes a version was made from. Old versions: from the project's scenes and beats, with the title and description of the guide's scene note. Null when there is neither. */
export function scenesOfVersion(version: StoryboardVersion, project: Project | null): VersionScene[] | null;
/** For each scene of the document its scene in the version, and the scenes that are left. */
export function matchScenes(scenes: readonly StoryboardScene[], made: readonly VersionScene[], segments: readonly string[]): { bySceneId: ReadonlyMap<string, VersionScene>; removed: VersionScene[] };

export type SceneState = 'no-words' | 'no-key-frames' | 'script-changed' | 'needs-review' | 'approved';
export interface SceneStatus {
  sceneId: string;
  state: SceneState;
  /** Speech segments in the script now. */
  segments: number;
  made: VersionScene | null;
  /** Its key frames in the version, in story order. */
  frames: string[];
  approved: number;
  /** Notes of the version on this scene or one of its key frames. */
  notes: number;
}
export function sceneStates(
  scenes: readonly StoryboardScene[],
  board: { version: StoryboardVersion; project: Project } | null,
  marks: Pick<StoryboardDoc, 'notes' | 'approvals'>,
): { scenes: SceneStatus[]; removed: VersionScene[] };
/** Trimmed lines without the blank ones, joined with '\n' (what `scenesToScript` keeps of a description). In `lib/storyboard-scenes.ts`. */
export function sceneShows(shows: string): string;
```

**Old versions.** Range: the lowest and highest segment number (`s<n>`) of the scene's beats. Title: the `target` of the guide's scene note whose first segment is the range's first, else the title of the project's scene. `shows`: that note's text, else `''`. `sceneId`: null.

**Matching.** Each made scene is given once. The rules run one after the other over all scenes, in script order:

1. the same id and the same words;
2. the same words;
3. the same id;
4. a made scene without id: the same title, not blank.

Words are compared as segments (`sceneStats(scene).segments`). A scene without words matches by rules 3 and 4 only. What is left of the version is *Removed from the script*.

**State.** First that holds: no words → `no-words`; no match → `no-key-frames`; other words or another description (`sceneShows` on both sides) → `script-changed`; all frames approved → `approved`; else `needs-review`. A new title alone changes nothing. `made` and `frames` are given in every state, so a scene whose words were deleted still shows what it has.

### 3. What stays and what goes

A run of scenes gets the ids of the ticked scenes and the base. In script order, each scene of the document is:

| Scene | In the run |
|---|---|
| Ticked | Made, from the script as it is now |
| Not ticked, with key frames in the base | Kept, with the words, title and description it was made from (also with changed or deleted words) |
| Not ticked, without key frames | Left out; the model gets its title |

Scenes of the base that match no scene of the document go. When nothing is kept, the run is an ordinary create of the ticked scenes (mode `storyboard`, no `basedOn`).

### 4. Engine: the reduced storyboard

```ts
// kf/scene-run.ts (new), pure
export type RunScene =
  /** `sceneId`: of the base answer. `first`: its first segment in the new story, from 1. */
  | { kind: 'keep'; sceneId: string; first: number }
  /** `sceneId`: the id the answer must use. */
  | { kind: 'make'; sceneId: string; title: string; first: number; last: number };

export interface SceneRun {
  /** In story order. */
  scenes: readonly RunScene[];
  /** The kept scenes only: valid but for the hints of the joints, which are taken out. */
  answer: Record<string, unknown>;
  /** What kept frames are held to: the ORIGINAL base as it was assembled, its rows cut to the kept frames, in the new order, with the new segment ids. */
  held: KeyFramesSide;
  fixed: FixedInput;
  /** `3.1` per kept frame, as the new story numbers it. */
  labels: ReadonlyMap<string, string>;
  /** The kept frames that need a new hint, in story order. `before`: the kept frame before it, null when a made scene is. */
  joints: { frameId: string; before: string | null; oldHint: KeyFrameHint | null }[];
  /** Key visuals of the base that kept frames show less than twice. Their elements are still in `answer`. */
  reuse: KeyVisual[];
}
/** `base`: the whole base answer without `notApplied`, and that answer assembled. */
export function sceneRunOf(base: { side: KeyFramesSide; answer: unknown }, scenes: readonly RunScene[], approved: readonly string[]): SceneRun;
/** The scene id for a new scene: `scene-<n>`, the first number free. */
export function newAnswerSceneId(taken: ReadonlySet<string>): string;
```

Rules of the reduction, inputs never changed:

1. **Scenes, beats, snapshots.** Only the kept scenes, in the new order. Snapshots of the others go.
2. **Segments.** `speechSegmentId` and `moreSegmentIds` of a kept scene shift by the distance between its old and new first segment.
3. **Written in at the joints.** A frame takes headers and other areas over from the frames before it (`areas/continuity.ts`). For each joint, code writes into its `contents` every area that the stored `Snapshot.areas` fills (`ids`) and the frame does not write itself, copied from the nearest earlier frame **of the base** that writes it. The same for that area's entry in `areas.show`, and for `texts`: an element shown there in a later wording (`textVersionBase`) gets the words from the nearest earlier frame that sets them. Later frames take over from the joint. Checked on the six stored storyboards: with one scene taken out, the warehouse storyboard loses its header in three frames; written in, no frame of any of them differs.
4. **Hints.** A joint's hint is taken out and kept in `oldHint`. The first frame of the story needs none, so it is no entry of `joints`, but its hint goes as well.
5. **Key visuals.** Those that fewer than two kept frames show leave `keyVisuals` (the check would call them a fault) and stand in `reuse`.
6. **Elements.** An element stays when a kept frame shows it, when it belongs to a key visual of the base, or when its id stands anywhere in a kept snapshot or an element that stays (keys and values, repeated until nothing is added). The rest go: otherwise dead elements would grow with every run and stand in *Building blocks*. A `reuse` element nobody used goes with the next run.
7. **Templates, icons, palette, title** stay.
8. All scenes kept, in the old order: the same answer (deep equal), no joints.

**Held to the original, never to the reduced one.** Comparing with the reduced storyboard would hide what the reduction itself changed. `fixedFrameFaults(run.held, after, run.fixed, …)` compares with the frames as the author saw them. `fixed.keyVisuals` are the ones left in `keyVisuals`.

**What the reduction can still change** (corner pins from a removed scene, the compact look of panels, shared widths of numbers):

```ts
/** Kept frames that differ from the base although the model has not answered yet, in words; [] mostly. */
export function sceneRunDrift(run: SceneRun, reduced: KeyFramesSide): string[];
```

The server assembles `run.answer` with the kept segments only and gives the result in. The request lists these faults, so that the model writes the difference in with its first answer.

### 5. Engine: the answer

The answer of an update without `notApplied`, plus one field:

`"hints": { "p3": { "moves": ["move"], "text": "…", "keeps": ["parcel"] } }`

So the model writes a new hint for a kept frame without sending the frame again, which costs less and cannot damage it.

```ts
/** The changes of the model in the reduced storyboard. */
export function mergeSceneRun(run: SceneRun, changes: unknown): MergedUpdate;
/** Hints for joints that still have none, once the merged storyboard is assembled; the same object when nothing is missing. */
export function settleJoints(run: SceneRun, answer: Record<string, unknown>, project: Project): Record<string, unknown>;
```

`mergeSceneRun`:

1. takes `hints` and `notApplied` out of the changes (`notApplied` is dropped without a word);
2. gives a beat of a made scene whose id a kept beat has another id (`<id>-2`, …);
3. `mergeUpdateAnswer(run.answer, rest)`;
4. writes `hints` into the kept frames named there. A hint for the first frame is dropped; one for a frame that is not kept is a fault;
5. puts the scenes in the order of `run.scenes` (unknown ones last) and the snapshots in the order of the beats (`inBeatOrder`, exported from `merge.ts`).

Its own faults, before those of the checks. All are sent back; none stops the merge:

| Case | Words |
|---|---|
| A scene to make is not in `scenes` | `Scene 2 "Sorting" is missing: send it in "scenes" with the id "scene-2" and beats for s3 to s4.` |
| A scene with an id that is neither kept nor to be made | `Scene "x" is not one of the scenes to make. Use the ids given: "scene-2".` |
| A sent snapshot has the id of a kept frame, and a made scene shows it | `Key frame id "p3" is taken by a kept key frame: give the new key frame another id.` |
| `hints` names a frame that is not kept | `"hints" is for kept key frames; "p9" is none. Write the hint into the key frame itself.` |

Everything else is found by the checks of today: an element id used again with other content (`fixedFrameFaults`, "looks different"), a new frame in a kept scene or missing segments (the author's scenes, "segments no beat speaks"), a kept frame or scene removed.

`settleJoints`, only for joints the model sent neither in `hints` nor complete with a hint: `oldHint` without the `keeps` not seen on both sides, and without camera words and `count` that do not hold here. No word left, no old hint, or a combination that is not allowed: `{ moves: ['fade'], text: 'The picture changes to the next scene.', keeps: [] }`. The tests are the functions of `checks.ts`, exported, not copied. So a kept frame never costs another round because of its hint alone.

### 6. Engine: the request

```ts
// kf/scene-run-request.ts (new), pure
export interface LeftOutScene { title: string; /** Scenes of this story before it. */ after: number }
export interface SceneRunRequest {
  /** From `sceneRunDrift`. */
  drift: readonly string[];
  leftOut: readonly LeftOutScene[];
  /** Carried-out notes on the whole story, oldest first. */
  storyNotes: readonly string[];
}
export function sceneRunRequest(run: SceneRun, request: SceneRunRequest): string;
export function sceneRunRetryNote(faults: readonly string[]): string;
/** '' without any. Also for a first run with only some scenes. */
export function leftOutLine(scenes: readonly LeftOutScene[]): string;
```

The parts of the request, an empty line between them. Parts without content are left out. `SHARED_LINE`, `NUMBERS_LINE` and `TAKES_OVER_LINE` come from `update.ts` (exported); the last one ends here with "Its hint goes in \"hints\"." instead of its last sentence, so split that sentence off.

| Part | Text |
|---|---|
| Lead | `The JSON above is the storyboard so far: the scenes of the script that keep their key frames. The other scenes of the script have none yet. Make key frames for these, and for no others:` |
| Scenes to make | `- Scene 2 "Sorting", segments s3 to s4. Its id in "scenes" is "scene-2".` |
| Left out | `The author has more scenes, which get their key frames later. Do not draw them: "Returns" (after scene 3).` (`before scene 1` for 0) |
| How | `The new scenes belong to the same story: the same look, the same kinds of areas, the same things drawn by the same elements. Reuse elements, templates and icons of the storyboard by their ids. New key frames and elements get ids that the JSON above does not have.` |
| Key visuals | `Key visuals to go on with: …` (id, name, element) for the fixed ones. For `reuse`: `These recurred before and are no longer in "keyVisuals": … When you show one again, so that it is in at least two key frames, send it in "keyVisuals" with the same id, name, role and element.` Then `At most 12 key visuals in all, so <n> more.` |
| Fixed | `Fixed:`, the frames with labels (`, approved` as in an update), `TAKES_OVER_LINE`, key visuals, `SHARED_LINE`, `NUMBERS_LINE` |
| Drift | `Without the scenes that went, these kept key frames look different. Send them complete, with what keeps them looking the same written in them:` and the lines |
| Hints | `These kept key frames now come after another key frame. Give each a new hint in "hints", which fits what is seen before it:` and per joint `- p3 (3.1 "To the door"), after scene 2` or `after key frame p2` |
| Story notes | `Earlier notes of the author on the whole story. Follow them in the new scenes:` and the lines |
| Answer | The answer lines of an update without `notApplied`, with `hints` in the example |

`CompareOptions` gets `labels?: ReadonlyMap<string, string>` (instead of `frameLabels(before.sheet)`) and `fixedBy?: 'notes' | 'scenes'` (default `'notes'`, today's words). With `'scenes'`: "is fixed (its scene is kept)" for "no note is about it", "is fixed (kept key frames show it)" for a key visual, and at the end of the advice on numbers "if it still changes, leave the number that needs it out of the new key frames" instead of the part about `notApplied`.

`sceneRunRetryNote`: `## Faults of your last answer`, the faults, then `RETRY_LINE` of `storyboard-update.ts` with "and "hints"" for "and "notApplied"". The server keeps no state, so all changes are asked for again.

### 7. The server run

```ts
// server/storyboard-run.ts
export type RunSettings = Pick<StoryboardRun, 'guide' | 'font' | 'theme' | 'model'>;
export function runSettings(doc: StoryboardDoc): { ok: true; settings: RunSettings } | { ok: false; error: string };
/** `sceneIds`: only these scenes (the others are named to the model); omitted: the whole document, as today. */
export function runFromDoc(doc: StoryboardDoc, mode: StoryboardMode, sceneIds?: readonly string[]): …;
/** The most a story made scene by scene may hold. */
export const STORY_LIMITS = { segments: 200, scenes: 40 } as const;
// StoryboardRun gets `sceneIds?: string[]` (beside `scenes`, for the version record) and `leftOut?: LeftOutScene[]`

// server/storyboard-scenes-run.ts (new)
export interface ScenesPlan { run: StoryboardRun; basedOn: string; scenes: VersionScene[]; sceneRun: SceneRun; request: SceneRunRequest; /** Faults the base has already. */ baseFaults: readonly string[] }
export type ScenesPlanResult = { ok: true; kind: 'create'; run: StoryboardRun } | { ok: true; kind: 'scenes'; plan: ScenesPlan } | { ok: false; status: 400 | 404; error: string };
export function planScenes(doc: StoryboardDoc, settings: RunSettings, sceneIds: readonly string[], basedOn: string | null, base: { version: StoryboardVersion; answer: string | null } | null): ScenesPlanResult;
export function scenesMessages(plan: ScenesPlan, prompt: StoryboardPrompt): ChatMessage[];
export interface ScenesResult extends StoryboardResult { answerText: string; keptFaults: readonly string[] }
export function checkScenesAnswer(plan: ScenesPlan, answer: string): Checked<ScenesResult>;
export function newScenesVersionOf(args: ScenesVersionArgs): NewVersion;
```

**Refusals before the model is asked**, in this order:

| Status | Case | Words |
|---|---|---|
| 409 | 200 versions | as today |
| 400 | Unknown model | as today |
| 400 | An id is not a scene of the document | `One of the scenes is not in the script any more. Reload the page.` |
| 400 | A ticked scene has no words, or a line that starts with # or > | the problem of `storyboardPlan` for the ticked scenes |
| 400 | More than 12 ticked scenes, 80 segments, or a segment over 600 characters | `Too much for one run: …` (12 scenes, 80 segments of up to 600 characters). Tick fewer scenes. |
| 400 | `basedOn: null` although a version that is not an animated draft exists | `This storyboard has key frames by now. Reload the page.` |
| 404 / 400 | No such version; an animated draft; an answer that cannot be read or assembled | as for updates |
| 400 | The new story is over `STORY_LIMITS` | `The story would have 212 speech segments; a storyboard holds at most 200.` (scenes alike) |
| 409 | The copied notes or approvals do not fit into the document | `This storyboard has too many notes to copy those of the kept scenes. Delete some first.` (approvals alike) |

**The run.** `run.segments` and `run.scenes` are the whole new story: kept scenes with their old words, titles and descriptions, made ones from the script. A blank title is `Scene <n>` by its place in the document. Font and guide are the settings'. **Theme:** the chosen preset. When the author lets the model choose: a base with a palette keeps it (`theme: null`); a base without one keeps the theme it was drawn in, also in `guide.theme`, as a new palette would recolour the kept frames.

**Messages:** system; user (`keyFramesRequest` of the whole new story); assistant (the reduced answer); user (`sceneRunRequest`).

**One answer:**

1. `parseAnswer`, `mergeSceneRun`;
2. `checkKeyFramesValue` on the merged storyboard with the author's scenes;
3. `settleJoints` with the project; when it changed something, `checkKeyFramesValue` once more;
4. `fixedFrameFaults(held, after, fixed, { palette: run.theme === null, labels, fixedBy: 'scenes', isWrittenAlike })`. Any: nothing is built;
5. faults the base had already (the same line) are not sent to the model, as it must not touch those frames. They go into `keptFaults` and are added to `input.run.faults` of the version.

`answer` of the version is the merged storyboard. `input.note`: `New key frames for 2 scenes on v3; kept: 1 scene, 4 key frames.` The prompt record holds the turns as an update's does.

**A first run with some scenes** (`kind: 'create'`): `runFromDoc` with `sceneIds`; `leftOutLine` after the request of today. With every scene of the document ticked, the request is byte for byte today's.

### 8. Notes and approvals

```ts
// lib/carried-marks.ts (new), pure
export interface CarryFrom { basedOn: string; /** Null: everything (a new look). */ kept: VersionKept | null; before: KeyFramesSide; after: KeyFramesSide }
export function carriedMarks(doc: Pick<StoryboardDoc, 'notes' | 'approvals'>, from: CarryFrom, versionId: string, now: Date, newId?: () => string): Pick<StoryboardDoc, 'notes' | 'approvals'>;
/** The local list plus the server's notes of `versionId` that it lacks (as `withApprovalsOf`). In `lib/storyboard-notes.ts`. */
export function withNotesOf(local: readonly StoryboardNote[], server: readonly StoryboardNote[], versionId: string): StoryboardNote[];
```

| Mark of the base | Copied when |
|---|---|
| Approval | Its frame is kept |
| Note on a key frame | The frame is kept |
| Note on a scene | The scene is kept |
| Note on the story | Always |
| Note on a building block or key visual | It is in the new storyboard |

A copy has a new id and the new version; text, place and time stay. `on` is dropped when its frame is not kept. The id of its part goes through `matchedElementId` (the engine numbers wordings anew); a part not found is dropped, the note stays. The base keeps its own notes and approvals.

`addVersion` gets a fourth, server-only parameter `carry?: (doc: StoryboardDoc, versionId: string) => Pick<StoryboardDoc, 'notes' | 'approvals'>` that returns what to **add**. It runs in the queue on the document as it is then, so notes written during the run are copied too. When they no longer fit under `MAX_NOTES` or `MAX_APPROVALS`, the first ones that fit are added: a paid version is never lost.

**Earlier notes.** `updateChain` walks on through `scenes` and `look` versions. Notes of an update from before a `scenes` version count only when their scene or frame is in its `kept`; notes on the story, a block or a key visual always; an `on` in a frame not kept is dropped (a new frame may have taken the id).

### 9. Updates read the version's words (design 15)

`planUpdate(doc, settings, basedOn, base)` builds its run itself: segments from `base.version.input.script.segments`, scenes from `scenesOfVersion(base.version, side.project)`, the rest from `RunSettings`. The refusal "The words changed since version …" goes, on the server and in the summary before an update, and so does `wordsChanged`. An update may be as large as `STORY_LIMITS`, else a story made scene by scene could not be updated. Problems in the script of the document no longer stop an update. For an old base, `matchScenes` gives the scene ids that the new version writes down.

### 10. Estimate

`GET /api/storyboards/<id>/estimate?scenes=<ids, by comma>&base=<v>` answers for key frames of these scenes:

```ts
// lib/storyboard-estimate.ts
export interface ScenesEstimate {
  /** Why it cannot run (the refusals of section 7, or a provider without a key). */
  problem: string | null;
  /** Segments to make. */
  segments: number;
  estimate: ModeEstimate | null;
}
export const scenesEstimateSchema: z.ZodType<ScenesEstimate>;
/** Above this many segments the page advises fewer scenes: one answer holds 16,000 tokens. */
export const ADVISED_SEGMENTS = 20;
```

Without parameters: as today. `promptChars` counts all messages, the kept storyboard too. "Your last version" takes the modes `storyboard` and `scenes`; for `scenes` it divides by the segments made (those of the scenes not in `kept.scenes`). Updates and looks never count.

### 11. Apply new look

```ts
// lib/version-look.ts (new), pure, client-safe
export interface VersionLook { theme: ThemePresetId | null; font: FontId }
/** `theme`: the preset in the guide's parameters, null when the model chose; `font`: `project.theme.font`, else Inter. */
export function lookOfVersion(version: StoryboardVersion, project: Project): VersionLook;
/** Whether the answer has a palette of its own. */
export function hasOwnPalette(answer: string | null): boolean;
/** The theme for a storyboard that exists: the preset; for the model's choice the palette it has (null), or without one the theme it was drawn in. */
export function themeFor(settings: StoryboardSettings, current: VersionLook, hasPalette: boolean): ThemePresetId | null;
/** The look *Apply new look* gives; null when the storyboard has it already. */
export function newLookOf(settings: StoryboardSettings, current: VersionLook, hasPalette: boolean): VersionLook | null;

// server/storyboard-look.ts (new)
export function newLookVersion(doc: StoryboardDoc, base: { version: StoryboardVersion; answer: string | null; project: Project | null }, at: string): { ok: true; version: NewVersion; sides: Pick<CarryFrom, 'before' | 'after'> } | { ok: false; status: 400; error: string };
```

The answer text is copied as it is, assembled with the new font, drawn in the new theme (`withThemePreset`). `input` is the base's with: the `theme` parameter replaced, added or taken out; `run: { at, attempts: 0, faults, costUsd: 0, seconds: 0, warnings }` counted anew; `note: 'New look of v3: Daylight, Lora.'` Style and pace parameters stay, as they say how the content was made. No prompt record. `scenes` from `scenesOfVersion`. All notes and approvals are copied.

Refused: 404 no such version; 400 an animated draft, an answer that cannot be read, `This storyboard has these colours and this font already.`; 409 with 200 versions or when the copies do not fit.

## What P6 gets

| Call | Body or query | Answer |
|---|---|---|
| `POST /api/storyboard-agent` | `{ mode: 'key-frames', storyboardId, sceneIds: string[], basedOn: string \| null, stream? }` | As a create. For a run that keeps scenes also `basedOn`, and `projectAnswer` is the merged storyboard. `saved: { doc, version }` |
| the same without `sceneIds` | as today | as today |
| `GET …/estimate?scenes=…&base=…` | `base` left out for a first run | `ScenesEstimate` |
| `POST /api/storyboards/<id>/look` | `{ versionId: string }` | 201 `{ doc, version }` |

- `basedOn` is `keptStoryboard(versions, shownVersionId)?.id ?? null` (P4). `sceneIds` and `basedOn` always go together.
- States, removed scenes and counts for the warnings: `sceneStates`. It takes the place of the matching in `createSceneRows`. The `answerSceneId` in `made` leads to the scene in the board's view.
- When to offer *Apply new look*: `newLookOf(settings, lookOfVersion(version, project), hasOwnPalette(answer)) !== null`.
- **`onKept` in `StudioWorkspace` must add `withNotesOf` beside `carryApprovals`** for the modes `scenes` and `look`. Otherwise the next autosave deletes the copied notes.
- `versionModeText` names all modes: `New scenes on v3`, `New look of v3`.

## Steps

### [x] P5.1 A version knows its scenes

- Files:
  - `lib/version-record.ts` (create): section 1, with `versionScenesSchema`, `versionKeptSchema` and `checkVersionFields` (instead of `checkUpdateFields`). To avoid a circle, `VERSION_MODES`, `VersionMode`, `VERSION_ID`, `SCENE_ID`, `SCENE_LIMITS`, `FIXED_ID_LIMIT` and `MAX_UPDATE_ITEMS` move here; `storyboard-doc.ts` exports them again, so no import changes elsewhere
  - `lib/storyboard-doc.ts` (change): the two fields in both types and schemas; `MAX_APPROVALS` exported; the message for `basedOn` becomes "This version is based on an earlier version, or must not be". Stays under 400 lines
  - `lib/storyboard-scenes.ts` (change): `sceneShows`, used by `scenesToScript`
  - `lib/version-scenes.ts` (create): section 2
  - `server/storyboard-run.ts` (change): `StoryboardRun.sceneIds`, set by `runFromDoc`; `newVersionOf` writes `scenes` from `run.scenes`, `run.sceneIds` and `project.story.sceneIds` by position; none without `sceneIds`
  - `server/storyboards.ts` (change): `addVersion` keeps both fields
  - `create/storyboard-compare.ts`, `create/studio-steps.ts`, `create/VersionBar.tsx` (change): `VERSION_MODE_LABELS` with `scenes: 'New scenes'`, `look: 'New look'`; `versionModeText` moves to `studio-steps.ts` and is the only place that words `Update of v1`, `New scenes on v1`, `New look of v1`; the version picker uses it
- Tests:
  - `lib/__tests__/version-record.test.ts` (create): a gap, an overlap and a missing last segment in the ranges are refused; two scenes with the same id; two nulls are fine; `kept` missing on `scenes`, present on `update`; `basedOn` missing on `look`, present on `storyboard`; a `kept` scene that is none of the version; a stored version without the new fields reads and is unchanged
  - `lib/__tests__/version-scenes.test.ts` (create): `scenesOfVersion`: stored scenes as they are; an old version with descriptions, without, with a scene of one segment and a beat with `moreSegmentIds`; no project: null. `matchScenes`: two scenes with the same words, matched by id first, by order without ids; reordered; one deleted; one added between; words of A moved into B (words before id); the same title with other words, old and new version; a blank title never matches by title; other line breaks. `sceneStates`: each state; a new title alone; a changed description; blank lines in it do not count; words deleted; all, some and no frames approved; notes on the scene and on its frame count, on the story not, of another version not; no version
  - `server/__tests__/storyboard-run.test.ts`, `storyboard-update.test.ts`, `storyboards.test.ts`: creates, animated drafts and updates write `scenes` with the document's ids; an inline run has none
  - `create/__tests__/`: words of the five modes in the picker, the stepper's line and *Compare*
- Docs: none yet (P5.8)
- Acceptance: `pnpm check`. By hand: `/create` on the copied storyboards; every stored version opens and *Compare* works
- Commit: `feat(story): versions know their scenes (SS P5.1)`
- Parallel: yes, with P5.2

### [x] P5.2 Engine: scenes out of a storyboard, new ones in

- Files:
  - `kf/scene-run.ts` (create): `RunScene`, `SceneRun`, `sceneRunOf`, `newAnswerSceneId`, `sceneRunDrift` (section 4)
  - `kf/scene-run-elements.ts` (create): rule 3 (written in) and rule 6 (which elements stay), so that both files stay small
  - `kf/scene-run-merge.ts` (create): `mergeSceneRun`, `settleJoints` (section 5)
  - `kf/merge.ts` (change): `inBeatOrder` exported; `kf/checks.ts` (change): the tests of one hint exported (`keepsHold`, `moveHolds`), used by `keyFrameFaults` too; `kf/compare.ts` (change): `labels` and `fixedBy` in `CompareOptions` (section 6)
  - `src/index.ts` (change): exports; also `matchedElementId`
  - `src/fixtures/key-frames-scenes.ts` (create): `KEY_FRAMES_SCENES_FIXTURE`, from the parcel: segments of the new story, the changes for a new scene *At the sorting hall* (2 segments) between its two scenes, with a hint for `p3` in `hints`, and the merged answer, which has no faults. A test holds it to that
- Tests, `src/__tests__/key-frames-scene-run.test.ts` and `key-frames-scene-merge.test.ts` (create):
  - a scene added first, in the middle, last: segment ids, order, joints; `held` has the new ids; the inputs are not changed (frozen objects)
  - made again with more and with fewer segments; one scene removed; two scenes in another order; removed and reordered at once
  - nothing removed or reordered: deep equal, no joints
  - `moreSegmentIds` shift
  - the first parcel scene goes: the header of `p3` is written in, and no kept frame differs from the base; the same with `areas.show`, and with a header whose words changed in `p2`
  - a base of free pictures with cameras (`shops` cut in two scenes): nothing written in, a `pan` that no longer holds
  - elements: one only a removed frame shows goes; one that a template copy, a parent, `anchor`, `pin` or a state with opacity 0 names stays; a former key visual stays and is in `reuse`
  - key visuals: seen twice, once and never in the kept frames
  - merge: the fixture; `notApplied` ignored; a taken beat id; each fault of the table; a hint for the first frame; a kept frame sent complete with its own hint; scenes sent in the wrong order
  - `settleJoints`: a missing hint from the old one without the lost `keeps`; `count` and camera words that no longer hold; nothing left gives the fade; a hint of the model is never touched
  - `fixedFrameFaults` on a merged storyboard: an element used again with other content; `labels` and the words of `fixedBy: 'scenes'`; without the options the words of today (the tests of today stay)
  - `sceneRunDrift`: `[]` for the parcel; one line for a base whose removed scene has the widest number
- Docs: none yet
- Acceptance: `pnpm --filter @visual-flow/story-core test`, then `pnpm check`. By hand, in a test that is not committed: for each stored storyboard and each scene taken out, no kept frame differs from the base
- Commit: `feat(story): scenes taken out of a storyboard and merged in (SS P5.2)`
- Parallel: yes, with P5.1

### [x] P5.3 Engine: the request for new scenes

- Files:
  - `kf/scene-run-request.ts` (create): section 6
  - `kf/update.ts` (change): the shared lines exported, the last sentence of `TAKES_OVER_LINE` split off. The text of an update stays byte for byte
  - `src/index.ts` (change)
- Tests, `src/__tests__/key-frames-scene-request.test.ts` (create): the whole text for the fixture (inline snapshot); two scenes to make, one with one segment ("segment s3"); a joint after a kept frame and after a made scene; no joints, no `reuse`, no drift, nothing left out: no empty parts; approved frames marked; labels are those of the new story; 12 key visuals: 0 more; `leftOutLine` before the first, between, after, none; line breaks and quotes in a title stay on one line; the word `notApplied` stands nowhere in the request or the retry note. `key-frames-update.test.ts` unchanged
- Docs: none yet
- Acceptance: `pnpm check`; the implementer reads the text of the fixture once as a whole and compares it with section 6
- Commit: `feat(story): the request for new scenes (SS P5.3)`
- Parallel: no (after P5.2)

### [x] P5.4 Updates take their words from the version

- Files:
  - `server/storyboard-run.ts` (change): `RunSettings`, `runSettings` (used by `runFromDoc`), `STORY_LIMITS`
  - `server/storyboard-update.ts` (change): section 9; `UpdatePlan` gets `scenes: VersionScene[]`, written into the version
  - `api/storyboard-agent/route.ts` (change): `updatePlanOf` uses `runSettings` and the check for 200 versions; the request's model still wins
  - `lib/storyboard-notes.ts` (change): `wordsChanged` goes
  - `create/update-summary.ts` (change): `WORDS_CHANGED` goes, with `scenes` in what it needs from the actions if nothing else uses it
- Tests:
  - `server/__tests__/storyboard-update.test.ts`: the refusal's test becomes: changed words of one scene; a deleted scene; a scene without words; a line with `#` in the script; 13 scenes. Each plans, with the words of the version in the request. The new version has the segments and scenes of its base, and the base's scene ids. An old base: ids by matching, null for a scene that is gone. A base with stored `scenes`
  - `api/storyboard-agent/__tests__/update.test.ts`: the 400 becomes a run that is kept
  - `create/__tests__/update-summary.test.ts`, `update-run.test.ts`, `lib/__tests__/storyboard-notes.test.ts`: *Start update* is on after a script change; tests of `wordsChanged` go
- Docs: `storyboard-review.md` section 6 and `storyboard-studio.md` (the row of `/api/storyboard-agent`, *Update storyboard* in step 4): the refusal goes, the words are those of the version
- Acceptance: `pnpm check`. By hand: change a word of scene 2 on a copy, write a note on scene 1: *Start update* can be pressed (do not press it: it is paid); run `prompt` shows the old words
- Commit: `feat(story): updates keep the words of their version (SS P5.4)`
- Parallel: no (after P5.1)

### [x] P5.5 The run of scenes on the server

- Files:
  - `lib/version-look.ts` (create): `VersionLook`, `lookOfVersion`, `hasOwnPalette`, `themeFor` (section 11)
  - `server/storyboard-scenes-run.ts` (create): section 7; when it grows over 400 lines, the check goes into `storyboard-scenes-check.ts`
  - `server/storyboard-run.ts` (change): `sceneIds` in `runFromDoc`, `leftOut`; `ANSWER_SCHEMAS` gets the key `'scenes'` (`AnswerSchemaId = AgentMode | 'scenes'`): the update's without `notApplied`, with `hints`, `required: ['snapshots', 'scenes']`
  - `server/key-frames-guide.ts` (change): `keyFramesRequest(segments, style, scenes, leftOut?)`
  - `server/storyboard-update.ts` (change): `baseSide` exported and used here
  - `lib/storyboard-notes.ts` (change): `updateChain` through `scenes` and `look` (section 8); `storyNotesOf(versions, versionId): string[]`, the carried-out notes on the story, at most `MAX_EARLIER_NOTES`
- Tests, `server/__tests__/storyboard-scenes-run.test.ts` (create), on the parcel document with a new scene, and one with three scenes:
  - each refusal, in the order of the table; `basedOn: null` with only animated drafts is a first run
  - what is made, kept and left out: added in the middle; a changed scene ticked; a changed scene not ticked keeps its old words in the script and the record; a scene without words that has key frames is kept; a deleted scene goes; all with key frames ticked: a create
  - first run: 1 of 3 scenes names the two others; every scene ticked gives exactly the messages of `runFromDoc(doc, 'key-frames')`; a blank title has its number of the document
  - the fixture's changes: built, no faults; the version's `scenes`, `kept`, `basedOn`, note, merged answer, prompt record; it passes `newVersionSchema`
  - a broken kept frame: nothing built, the fault says why; a missing hint is settled; a fault the base already has: not sent back, `ok`, counted in `input.run.faults`
  - theme: preset; the model's choice on a base with a palette and on one without; a palette changed by the answer is a fault
  - an old base without `scenes`
  - `lib/__tests__/storyboard-notes.test.ts`: chains update → scenes → update: a note on a kept scene goes along, on one made again not, on the story does; `on` in a frame that is not kept; through a look; versions of today unchanged
  - `lib/__tests__/version-look.test.ts` (create): preset, model's colours, no font in an old project; `themeFor` in its four cases
- Docs: none yet
- Acceptance: `pnpm check`
- Commit: `feat(story): key frames for chosen scenes, the server run (SS P5.5)`
- Parallel: no (after P5.3 and P5.4)

### [x] P5.6 Route, notes and approvals

- Files:
  - `lib/carried-marks.ts` (create), `lib/storyboard-notes.ts` (change: `withNotesOf`): section 8
  - `server/storyboards.ts` (change): `carry` in `addVersion`. The approvals of an update stay as they are
  - `api/storyboard-agent/body.ts` (create): the body's schema and `shapeError`, moved out of `route.ts`, with `sceneIds` (1 to 40, unique, `SCENE_ID`) and `basedOn` that may be null. New rules: `sceneIds` only with mode `key-frames` and a `storyboardId`, and only together with `basedOn`; `basedOn: null` only with `sceneIds`
  - `api/storyboard-agent/route.ts` (change): `runScenes`; `RunSpec.schema: AnswerSchemaId`; `Keeper.carry?`; run `prompt` gives `request` (the last user turn) beside system and user. Under 400 lines
- Tests:
  - `lib/__tests__/carried-marks.test.ts` (create): each row of the table, kept and not; a new id per note, the base's marks unchanged; `on` with a frame gone, a part under a new number, a part gone; a look copies all; `withNotesOf`: adds what is missing, the same array when nothing is, a local note is never doubled
  - `server/__tests__/storyboards.test.ts`: `carry` sees notes written after the plan; it is cut at 2000 notes and 4000 approvals; without it nothing changes
  - `api/storyboard-agent/__tests__/scenes.test.ts` (create, mocks as in `update.test.ts`): the shape rules; a run kept with copied marks; the model's schema and messages; a faulty and then a good answer, the second checked against the base; three faulty ones: nothing kept; streamed; `prompt`; `answers`; 409 before any call; a kind `create` run is kept as `storyboard`. The tests of today stay
- Docs: none yet
- Acceptance: `pnpm check`. By hand on a copy of the warehouse storyboard, no model: run `prompt` for its first scene with the newest version as `basedOn` shows the header written into `p4`; run `answers` with a small hand-written answer gives a version that opens in Review with the approvals of the kept frames
- Commit: `feat(story): key frames for chosen scenes, notes and approvals kept (SS P5.6)`
- Parallel: no

### [x] P5.7 The estimate for ticked scenes

- Files: `lib/storyboard-estimate.ts`, `server/storyboard-estimate.ts` (`estimateScenes(doc, sceneIds, base, env)`), `api/storyboards/[id]/estimate/route.ts` (change): section 10. An empty or malformed `scenes` or `base`: 400; an unknown base: 404
- Tests: `server/__tests__/storyboard-estimate.test.ts`: a scene of 2 segments from a last version of mode `scenes` that made 4 of 10; an update or look in between is passed over; measured numbers grow with the kept storyboard in the prompt; each kind of refusal is a `problem`; a first run; all scenes ticked gives the numbers of today. `api/storyboards/__tests__/estimate.test.ts`: the parameters; without them the answer of today
- Docs: none yet (P5.8)
- Acceptance: `pnpm check`
- Commit: `feat(story): time and cost for ticked scenes (SS P5.7)`
- Parallel: yes, with P5.8

### [x] P5.8 Apply new look, docs

- Files:
  - `lib/version-look.ts` (change): `newLookOf`; `server/storyboard-look.ts` (create); `api/storyboards/[id]/look/route.ts` (create): section 11, saved with `carry`
- Tests:
  - `server/__tests__/storyboard-look.test.ts` (create): new colours: only the theme of the project differs, `compareKeyFrames` finds nothing; a new font: the same ids, words and frames; faults and warnings counted anew; the `theme` parameter replaced, added, taken out; the base's prompt is not copied; an old base; a look of a look; each refusal
  - `lib/__tests__/version-look.test.ts`: `newLookOf`: the same look; only the font; the model's choice with and without a palette
  - `api/storyboards/__tests__/look.test.ts` (create): 201 with all notes and approvals copied; 400, 404, 409; no call to `createChat`
- Docs:
  - ADR-014: a section *Settled in P5*: the five modes and `kept`; `hints`; kept frames held to the base as it was; areas written in at the joints; the theme when the model chose; the copies of notes; `sceneIds`. Status stays *Proposed* (P7)
  - `storyboard-studio.md`: the version record, the routes, the limits (12 scenes and 80 segments per run, 40 and 200 per storyboard); `storyboard-review.md`: earlier notes go through runs of scenes and looks
  - Root `AGENTS.md`, Feature map row *Story storyboard studio*: SS P5 files and tests
  - `packages/story-core/AGENTS.md`, the row `key-frames/`: the new files `scene-run*.ts`, `labels` and `fixedBy` of `CompareOptions`, the new fixture
- Acceptance: `pnpm check`. By hand: `POST …/look` on a copy after choosing *Daylight* and *Lora*: the new version is there at once, Review shows it, notes and approvals are on it, the base is as before
- Commit: `feat(story): a new look for a storyboard without a model call (SS P5.8)`
- Parallel: yes, with P5.7

## Conflicts with P3 and P4

These steps start after PR 1 is merged, so there is nothing to merge by hand if the order is kept. If P5.1 to P5.3 are built earlier on their own branch: P5.2 and P5.3 touch the engine only and are safe. P5.1 meets `storyboard-scenes.ts` (P3.1), `studio-steps.ts` (P2, P4.2) and `VersionBar.tsx`; P5.7 meets `storyboard-estimate.ts` (P4.2, `estimateWords`). P5.4 meets no file of P3 and P4.

## Risks and edge cases

| Risk | Answer |
|---|---|
| A number in a new scene changes the width of numbers in a kept frame | Found by `fixedFrameFaults`; the advice names the element, its width and its decimals. No answer that changes a kept frame is ever kept |
| A pin of a removed scene goes on into a kept one | Not written in by code (rare); it is in the drift lines, and a fault if the model does not solve it |
| A run without ticks, only to take out deleted scenes or to reorder | Not offered: they go with the next run. Review shows them as *Removed from the script* until then |
| The script changes during the run | The run keeps the words it started with; the scene is then *Script changed* |
| A scene is ticked and the base is an old version matched wrongly | At worst a scene counts as changed or new; nothing of the base is lost, it stays as a version |
| The new frame of a scene made again has the id of an old one | Allowed; *Compare* shows it as changed. Earlier notes on the old one do not go along (`kept`) |
| Text of the request differs from what the model needs | The trial (P7) may adjust the wording once |

## Decided here

| Question | Decision | Why |
|---|---|---|
| Mode of a run that keeps scenes | Own mode `scenes`, with `basedOn` | An update has notes and an *Update* tab; a create has no base. The pages and the estimate must tell them apart |
| A second path beside updates? | Same merge, checks, comparison, rounds and saving; only reduction, request and joints are new | One set of rules for what "kept" means |
| Hints of kept frames | An extra field `hints` | Sending the whole frame for one line costs tokens and risks the frame |
| Unused elements | Dropped, former key visuals kept for one run | They would pile up and show in *Building blocks* |
| Title of a kept scene that was renamed | Stays as it was made | "Kept as they are"; a new title alone is no change |
| Faults the base already has | Counted, not sent to the model | It must not touch those frames, so it would answer three times for nothing |
| Limit of a whole storyboard | 40 scenes, 200 segments | The document's limit; the list of fixed frames in a version holds 200 |

## Deviations from the master plan

1. **P5.4, name of the field.** `sceneIds`, not `scenes`: the route has an inline field `scenes` with another meaning.
2. **Steps.** Eight instead of five: the engine's merge and its request are apart, updates from the version's words have their own step, so have the server run and the route. The estimate is P5.7.
3. ***Apply new look*, server part, moves from P6.3 to P5.8.** It shares the record, the copies of notes and the theme rule with this phase. P6.3 keeps the page.
4. **`scenesOfVersion(version, project)`** instead of `(version, doc)`; the document comes in with `matchScenes`. Old versions need the project for their scene ids.
5. **Limits.** Updates may be as large as a whole storyboard (40 scenes, 200 segments); today 12 and 80. Otherwise a story made scene by scene could no longer be updated.
6. **P6 has two more tasks:** `withNotesOf` in `onKept`, and `sceneStates` in place of the matching in `createSceneRows` (P4 says P5 does this; no page is changed for it here).
7. **A page file in P5:** `update-summary.ts` and the words of the version modes change here, as the server's rules change.

## Review

<!-- filled by the reviewer -->

Built on `feat/studio-scene-runs` (P5.1 5cafdbc3, 403aceeb; P5.2 9e159bcf; P5.3 0d95bee2; P5.4 8dda67b4; P5.5 5f8c55ea; P5.6 57b88da1; P5.7 3f918e36; P5.8 a196f036; fixes 0aa7eea0, 4faba05c). Decided on the way: a kept scene that cannot stay exactly is refused before the paid call, and no drift lines go to the model. The product owner is looking at a rule for changes to nearby frames.

## Docs to write once the pages are merged into this branch

**ADR-014, *Settled in P5***
1. A version has one of five modes: `storyboard`, `animated`, `update`, `scenes`, `look`. The last three name their base in `basedOn`; `scenes` also says in `kept` which scenes and key frames it took over.
2. New hints for kept key frames come in a field of their own, `hints`. Code writes a hint the model leaves out.
3. Kept key frames are held to the base as it was assembled, not to the reduced storyboard. Kept scenes and fixed key visuals are restored by code.
4. Areas, pins and panel types that a kept key frame took over from a scene that goes are written into it at the joint.
5. With *Let the model choose*, a run that keeps scenes stays in the theme the base was drawn in. A run of scenes made in a preset stores no palette.
6. A kept scene that cannot stay exactly is refused before the model is asked, with the scene to tick.
7. Faults the kept key frames already had are counted in the version and never sent to the model.
8. Notes and approvals of what was kept are copied to the new version with new note ids, in the save queue. The base keeps its own.
9. The request field is `sceneIds`, as `scenes` has another meaning in the route.

**`storyboard-studio.md`**: the version record (`scenes`, `basedOn`, `kept`); routes `/api/storyboard-agent` with `sceneIds` and `basedOn`, `/estimate?scenes=&base=`, `POST /api/storyboards/<id>/look`; limits (12 scenes and 80 segments per run, 40 scenes and 200 segments per storyboard, 200 versions); an estimate learns from versions of the modes `storyboard` and `scenes` only; *Apply new look* asks no model and copies all notes and approvals; an update keeps the words and scenes of its version, whatever the script says now (P5.4: also lines that say it is refused).

**`storyboard-review.md`**: earlier notes also go through runs of scenes and new looks; section 6 without the refusal for changed words.

**Root `AGENTS.md`**, row *Story storyboard studio*: `lib/version-record.ts`, `version-scenes.ts`, `version-look.ts`, `carried-marks.ts`; `lib/server/storyboard-scenes-run.ts`, `storyboard-scenes-check.ts`, `storyboard-look.ts`; `app/api/storyboard-agent/body.ts`; `app/api/storyboards/[id]/look/`; tests `carried-marks`, `version-look`, `storyboard-scenes-run`, `storyboard-look`, `look`, `scenes`.

**`packages/story-core/AGENTS.md`**, row `key-frames/`: `scene-run.ts`, `scene-run-merge.ts`, `scene-run-request.ts`, `scene-run-carried.ts`, `scene-run-elements.ts`; `labels` and `fixedBy` of `CompareOptions`; `isUncapped`; the fixture `KEY_FRAMES_SCENES_FIXTURE`.

**Page work left for P6**: `onKept` adds `withNotesOf` beside `carryApprovals` for the modes `scenes` and `look`; `ReviewActions.scenes` has no reader left; the page saves before *Apply new look*, which uses the saved settings.
