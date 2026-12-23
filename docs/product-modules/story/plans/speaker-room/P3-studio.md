# P3 — Studio

Master plan: [master-plan.md](./master-plan.md) · Engine: [P1-engine.md](./P1-engine.md) · Player: [P2-player.md](./P2-player.md) · Status: done

## Context

After P1 and P2 a picture can have a layout, and the player draws it. This phase lets the author choose it: a shape and a usual layout for the story in *Brief*, another layout for one scene in *Script*. Code writes the choice onto the pictures a model draws. *Create*, *Review* and *Compare* know about it.

It covers US-SR-103 of [speaker-room.md](../../speaker-room.md). The model is told only what it needs to answer at all; advice per layout is P4, the check of the place under a corner speaker is P5.

Rules:

- [ADR-012](../../../../technical-architecture/adr-012-notes-on-parts-of-a-frame.md), [ADR-013](../../../../technical-architecture/adr-013-updates-answer-with-changes.md) (an update answers with changes), [ADR-014](../../../../technical-architecture/adr-014-key-frames-scene-by-scene.md) (kept scenes stay exact), [ADR-015](../../../../technical-architecture/adr-015-speaker-layouts.md) (layouts).
- **A 16:9 story without a speaker sends the same bytes to the model as before**, and its versions are stored as before. P3.0 proves it.
- No stored storyboard is rewritten. Old ones read as 16:9, no speaker.
- No model is called in this phase. Tests and browser checks use the run `answers`.
- The product owner prefers the chosen option as the main content of a page, and few controls.

Paths are relative to `apps/story/src/` unless they start with `packages/`, `apps/` or `docs/`.

### Used from P1 and P2

- Engine: `Staging`, `stagingOf`, `sameStaging`, `stagingBoxes`, `isLandscape`, `outputLayers`, `DEMO_FRAME`, `VERTICAL_FRAME`, option `frame` of `assembleFreeStory` and `assembleKeyFrames`. `reveal` steps take the staging of their snapshot. A `speaker` picture may be empty; it takes the view of its neighbour, and a comparison finds no moved elements under it.
- Player: `stageVars(project.frame)`, `SpeakerPlaceholder`, `FrameStill` and the tiles in the shape of their story, `lib/layout-words.ts` with `layoutWords(staging)` ("Speaker left, animation 60%"), `BeforePicture` in its own shape.

## Design

### D1. What is stored

New file `lib/story-format.ts`, client-safe, imports only the engine and Zod:

```ts
export const STORY_SHAPES = ['16:9', '9:16'] as const;
export type StoryShape = (typeof STORY_SHAPES)[number];

/** What the author chose in Brief. `staging`: the usual layout of a scene; never `speaker`. */
export interface StoryFormat { shape: StoryShape; staging: Staging }
export const DEFAULT_STORY_FORMAT: StoryFormat; // 16:9, { kind: 'content' }
export const storyFormatSchema: z.ZodType<StoryFormat>; // strict; refuses kind 'speaker'

/** What a run or a version was made with: one entry per scene, by its segments, both included. */
export interface StagedScene { first: number; last: number; staging: Staging }
export interface StoryLayout { shape: StoryShape; scenes: StagedScene[] }
export const storyLayoutSchema: z.ZodType<StoryLayout>; // strict; ranges in order without overlap; each staging fits the shape

export function frameOfShape(shape: StoryShape): Frame;      // DEMO_FRAME, VERTICAL_FRAME
export function shapeOfFrame(frame: Frame): StoryShape;      // by isLandscape
export function fittedStaging(staging: Staging, shape: StoryShape): Staging;
/** The layout a scene has now: its own choice, else the usual one, fitted to the shape; the share is always the story's. */
export function stagingOfScene(scene: { staging?: Staging }, format: StoryFormat): Staging;
/** Undefined for 16:9 with `content` everywhere: nothing is stored or said then. */
export function storyLayout(shape: StoryShape, scenes: readonly StagedScene[]): StoryLayout | undefined;
/** 16:9 without scenes for a version that says nothing. */
export function layoutOfVersion(version: { input: { layout?: StoryLayout } }): StoryLayout;
/** The staging of a segment by its number; `content` outside every range. */
export function stagingAt(layout: StoryLayout, segment: number): Staging;
```

| Where | Field | Rule |
|---|---|---|
| `StoryboardSettings` | `format: StoryFormat` | Zod `.default(DEFAULT_STORY_FORMAT)`, so old documents and saves read |
| `StoryboardScene` | `staging?: Staging` | Left out: as the story |
| `GenerationInput` | `layout?: StoryLayout` | `format` is taken by the answer format. Written only when `storyLayout` gives one |

**One source per version.** `input.layout` is the only place a version keeps its layouts. `VersionScene` gets no field: the layout of a made scene is `stagingAt(layoutOfVersion(version), made.first)`. This also works for versions that have no `scenes`.

**A change of shape never rewrites a choice.** `beside` is for 16:9 and `stacked` for 9:16, but the document may hold either; it is *fitted when used*:

| Stored | Used in 16:9 | Used in 9:16 |
|---|---|---|
| `beside`, any side and share | itself | `{ kind: 'stacked', speaker: 'bottom' }` |
| `stacked`, any place and share | `{ kind: 'beside', side: 'left' }` | itself |
| `content`, `speaker`, `over` | itself | itself |

**A scene has no room of its own.** An author sets the room for the animation in *Brief* only, so a scene's own `beside` or `stacked` stores no `share`: `stagingOfScene` takes the one of the usual layout as it is used in the shape, and the default when that has none. A `share` stored on a scene still reads and is ignored. So another room in *Brief* changes the layout of these scenes too (D6). Decided after the preview of P3.7.

Trying the other shape and going back loses nothing. Versions always hold the fitted staging.

**What else touches it.** *Back to default look* keeps the format (it is no part of the look). *Duplicate* copies a scene's layout; *Add scene* has none. A pasted script gives a layout back to the scene with the same words, then to the one with the same title (not `Scene 2`, which only names a place), then by position, but only when there are as many scenes as before; ids stay by position. The question before the paste says so when a scene has a layout of its own. An example is another story, so its scenes have none. *Copy as text* does not name layouts.

### D2. Writing the layout onto the answer

New engine file `packages/story-core/src/staging/write.ts`, exported from the index:

```ts
export interface StagedRange { first: number; last: number; staging: Staging }
/** The answer with the layout of each scene on its snapshots. Never changes the input; the same object when nothing differs. */
export function withStagings(answer: unknown, ranges: readonly StagedRange[]): { answer: unknown; faults: string[] };
/** The answer without any `staging`; the same object when it has none. */
export function withoutStagings(answer: unknown): unknown;
```

Rules of `withStagings`:

1. Any `staging` the model wrote is dropped. The author decides.
2. A snapshot takes the staging of the scene that shows it: the range that holds a segment of its beats (`speechSegmentId`, `moreSegmentIds`; the number of `s<n>`). `content` is not written.
3. A `via` picture that no beat shows takes the staging of the picture the move arrives at; when that is `speaker`, of the one it leaves; when both are, `speaker`.
4. A picture that neither a beat nor a `via` shows gets none.
5. On a `speaker` picture only `id`, `title`, `kind`, `parentSnapshotId` and `hint` stay. Whatever a model draws there would be covered, and must not cause faults.
6. A snapshot that would get two different stagings (`sameStaging`) is a fault, and nothing is assembled: `Snapshot "k2" is shown in scenes with different layouts, so it cannot fit both. Give each scene a snapshot of its own.` For a `via` picture: `Snapshot "x" is passed in moves to pictures with different layouts. Give each move a snapshot of its own.`
7. Malformed parts pass through; the reader reports them.

**Where it runs:** after the check of the author's scenes, before assembling. Two functions of `lib/server/` do it for everyone:

```ts
// key-frames-story.ts: used by checkKeyFramesValue, baseSide and reducedSide
export function assembleStoryboard(answer: unknown, segments: readonly FreeSegment[], id: string, options: AssembleOptions & { layout?: StoryLayout }): KeyFramesAssembly;
// v3-story.ts: the same inside checkV3Answer, option `layout`
```

`assembleStoryboard` calls `withStagings(answer, layout?.scenes ?? [])`; faults: `{ project: null, sheet: null, faults }`. Then `assembleKeyFrames` with `frame: frameOfShape(layout.shape)` only when there is a `layout`.

| Run | Layouts from |
|---|---|
| Create, animated draft | the document |
| Scene run | ticked scenes: the document; kept scenes: the base version |
| Update | the base version, whatever Brief and Script say now. A key frame the model adds gets the layout of its scene |
| *Apply new look* | the stored project and `input` are copied, so they stay; the re-check of the answer uses the base's layout |

**What the answer holds.** Never a layout: the model's text is stored as today, and layouts are written on every read. `baseSide` sends the model `withoutStagings(rest)`, so it never sees a `staging` it once wrote.

### D3. What the run carries

```ts
// storyboard-run.ts
export interface StoryboardRun { /* … */ layout?: StoryLayout } // left out for 16:9 without a speaker
```

- `runFromDoc` builds it with `storyLayout(format.shape, words.scenes.map(…stagingOfScene))`.
- `newVersionOf` passes `run.layout` to `v3Input({ …, layout })`. Updates and scene runs go through `newVersionOf` too, so all are covered.
- `inputChips` gets one more chip when `layout` is there: `9:16`, `16:9 with a speaker`, or `9:16 with a speaker`. `facets` gets `layout` (JSON, `''` without one).

**Nothing to draw.** When every scene of the run's story is `speaker`, it is refused before the model is paid, in `runFromDoc` and at the end of `planScenes`: `The speaker fills every scene of this run, so there is nothing to draw. Give a scene another layout, or tick one that has pictures.` One new `speaker` scene beside kept ones with pictures is an ordinary run.

### D4. What the model is told now

The **system prompt does not change** in P3. `storyboardPrompt` adds a block to the end of the user message, only when `run.layout` is there: `\n\n` and `layoutRequest(run.layout, run.scenes, run.mode)` of the new `lib/server/layout-request.ts`. The user message is also the first turn of an update and of a scene run, so they carry it too. P4 changes this file and the guides.

Text (numbers from `stagingBoxes`; `key frame` is `picture` for an animated draft):

```
## Layouts

The output of this story is 9:16, 1080 × 1920. Where this section differs from sizes or camera shapes given before, this section holds.
The author has chosen where a speaker is seen in each scene. Code places the speaker: never draw a speaker, and never write "staging".
- Scene 1, segments 1 to 3: the speaker is below. Your picture is 1080 × 960: coordinates start at 0, 0, and without a camera it shows 0 0 1080 960. A "camera" has the shape 1080:960.
- Scene 2, segment 4: no speaker. Your picture is 1080 × 1920. A "camera" has the shape 1080:1920.
- Scene 3, segments 5 to 6: the speaker stands in the bottom right corner, over your picture. Your picture is 1080 × 1920. A "camera" has the shape 1080:1920. Keep the place from x 546 to 1032 and y 1224 to 1872 of what is seen free of content.
- Scene 4, segment 7: the speaker fills the picture. Write one key frame with only "id", "title" and "hint", and one beat with all the segments: nothing else on it is seen.
A key frame belongs to one scene. Where the layout changes, the next key frame is laid out for its own size; code moves the speaker.
```

- The first sentence of the output size is there for both shapes. The last line of the list for `speaker` leaves out `"hint"` for an animated draft.
- Only when some scene is `speaker`, one more line: `Around a key frame that the speaker fills: the hints into it and out of it use "fade", with "keeps": [], and the key frame after it writes all its areas and contents again.` For an animated draft: `The picture after one that the speaker fills writes all its areas and contents again.`
- An update adds one line at the end of its request (`updateText`), only with a layout: `The author sets the layouts in the script, not you: when a note asks for another place or size of the speaker, or none, list it in "notApplied" and say that the layout is set under Script.`

### D5. A scene that the speaker fills

- It needs words, as every scene. It gets one key frame, which may be empty.
- `readKeyFramesAnswer` asks for a key visual only when at least two key frames are **not** `speaker` (`NO_KEY_VISUAL`); today it counts all.
- In *Review* it is drawn by the placeholder (P2). The frame can be selected, noted and approved; it has no parts.
- A kept `speaker` scene beside a scene made again stays the same: its hidden boxes follow the neighbour, and the comparison leaves them out. A kept scene **after** it that took its header from an earlier scene is refused by the existing drift check with its existing words.
- A joint into or out of it gets a fade from `settleJoints`, since no camera word holds there.
- Estimates count its segments like any other, so they are a little too high. Accepted.

### D6. Which scenes are made again

```ts
// lib/version-scenes.ts
export interface ScriptNow { scenes: readonly StoryboardScene[]; format: StoryFormat }
export type SceneChangeKind = 'shape' | 'words' | 'shows' | 'layout';
export interface SceneStatus { /* … */ changes: SceneChangeKind[] } // [] unless state is 'script-changed'
export function sceneStates(script: ScriptNow, board: Board | null, marks): { scenes: SceneStatus[]; removed: VersionScene[] };
```

- State names stay. A changed layout or shape gives `script-changed`, so the scene is ticked at first.
- `layout`: `!sameStaging(stagingOfScene(scene, format), stagingAt(layoutOfVersion(version), made.first))`. A share left out equals the default one.
- `shape`: the version has another shape than the format. Then `layout` is not listed as well.
- An unticked scene with a new layout is kept with its old one, as an unticked scene with new words is today.

**Another shape keeps nothing.** In `planScenes`, right after the refusal of an animated base: when `layoutOfVersion(version).shape !== doc.settings.format.shape`, return `createRun(doc, settings, sceneIds)`. The result is an ordinary first storyboard of the ticked scenes; the others are named as left out. So a story too long for one run is made in several: the next run finds the new version and keeps its scenes. Notes and approvals stay with the old version, as for any create.

### D7. The words

New in `lib/layout-words.ts` (P2.12 made the file):

```ts
/** 'no speaker', 'speaker only', 'speaker left', 'speaker right', 'speaker above', 'speaker below', 'speaker in the left corner', 'speaker in the right corner' */
export function speakerWords(staging: Staging): string;
/** '16:9', '16:9, speaker left' */
export function formatWords(format: StoryFormat): string;
/** One sentence for the author. */
export function layoutSentence(staging: Staging): string;
```

| Staging | Sentence |
|---|---|
| `content` | The animation has the whole picture. |
| `beside`, `stacked` | The speaker is on the left. The animation has 60% of the width. (`above`, `below`: of the height) |
| `over` | The animation has the whole picture. The speaker stands over it in the left corner. |
| `speaker` | The speaker fills the picture. Nothing is drawn. |

### D8. *Format* in Brief

`BriefSectionId` gets `'format'`. `FormatSection.tsx` stands between Goal and the heading *Look*, level 2, because it is no part of the look.

- **Closed:** heading `Format: 16:9, speaker left`; under it the chosen layout as a picture (16:9 about 15rem wide, 9:16 about 11rem high) with `layoutSentence` beside it.
- **Open:** a radio group *Shape* with two cards, `Wide 16:9` ("For screens and presentations") and `Tall 9:16` ("For phones"); a radio group *Speaker* with one card per layout; and, only for a layout that shares the picture, a small radio row *Room for the animation*: `60%` `70%`, or `50%` `60%` in 9:16. Below, grey: "A scene can have another layout: set it under Script."

`LayoutOptions.tsx` holds the cards for Brief and Script; `layout-options.ts` the pure part:

```ts
export type LayoutId = 'none' | 'left' | 'right' | 'above' | 'below' | 'corner-left' | 'corner-right' | 'only';
export interface LayoutOption { id: LayoutId; title: string; staging: Staging }
/** In this order. 16:9: none, left, right, corner-left, corner-right. 9:16: none, below, above, corner-left, corner-right. `only` last, for a scene. */
export function layoutOptions(shape: StoryShape, current: Staging, options?: { hasSpeakerOnly?: boolean }): LayoutOption[];
export function layoutIdOf(staging: Staging): LayoutId;
/** The two shares of a layout that has them, else []. */
export function shareChoices(staging: Staging): { share: number; staging: Staging }[];
```

- Titles: `No speaker`, `Speaker left`, `Speaker right`, `Speaker above`, `Speaker below`, `Speaker in the left corner`, `Speaker in the right corner`, `Speaker only`.
- The option of the current layout has the current staging itself. Another option of the same kind keeps its share (left 70% → right 70%).
- Both corners are cards of their own, so there is no hidden default corner and no second control.

`LayoutPicture.tsx` (`{ shape, staging, className? }`): an SVG with the output as its `viewBox`, drawn from `stagingBoxes`: the output, the viewport with three quiet bars and one block for content, the slot with a head and shoulders. For `speaker` the slot alone. `aria-hidden`: the words beside it say the same.

Patterns to follow: `fieldset` with `legend` (`sr-only` for *Speaker*, seen for the other two), `optionCard(isChosen)`, `sr-only` radios with one `name` per group from `useId`, so arrow keys move in a group. *Esc* and focus come from `BriefSection`.

### D9. *Layout* in Script

`SceneLayout.tsx` under the title row of `ScenePage`, above the two columns:

- **Closed:** one line: a small picture (2.5rem high), `Layout: speaker left` and grey `as the story` when it has no own choice, and `Change` (`aria-label="Change layout"`). For a scene that the speaker fills also: `Nothing is drawn, so "What the picture shows" is not used.`
- **Open:** in its place the cards of `LayoutOptions` with *Speaker only*, first the card `As the story (speaker left)`. A card that is the same as the usual layout is left out, since the first one means it, unless it is the scene's own choice. No row for the room: a scene takes the share of the story. `Done` or *Esc* closes (`useSectionToggle`); a choice is kept at once and does not close it.
- *As the story* removes the field (`staging: undefined` is written as no field). An own choice that equals the usual layout stays one: it is named without `as the story`, its card is the chosen one, and *As the story* clears it. Else it would come back unseen when the usual layout changes.
- Open or closed is state of `SceneLayout`; `OpenScene` is mounted anew per scene, so it closes with the scene.

**Scene list:** a scene whose layout differs from the usual one gets a third line `Speaker only` (`speakerWords`, first letter large). Collapsed: added to its name, `Scene 3 On the road, speaker only`.

### D10. *Create* and *Review*

| Place | Shape changed | Only the layout changed | Else |
|---|---|---|---|
| State in the list of *Create* | `Shape changed` | `Layout changed` | `Script changed` |
| Mark in the band of *Review* | none: it would be on every scene | `Layout changed` | `Script changed` |
| Bar above the picture | `The story is 9:16 now. These key frames are 16:9, so all scenes have to be made again.` *Create again* (all scenes with words); no *Show the change* | `The layout of this scene changed after these key frames were made.` with both buttons | as today |
| Tab *Script* | — | *Layout*: before and now, in `layoutWords` | as today, and *Layout* when it changed too |

*Create*, panel:

- After a change of shape a warning above the other lines: `The story is 9:16 now, and the key frames of v3 are 16:9. Key frames cannot change their shape, so all scenes have to be made again.` When a scene with words is not ticked, also: `Scenes 4 and 5 are not ticked: they have no key frames in 9:16 until you make them.` Then today's line for a run that keeps nothing: `This makes a whole new storyboard. Version v3 stays as it is.`
- A scene kept with an old layout, in the small lines: `Scene 2 keeps the layout it was made with.`
- Under *Look*, only when the format is not 16:9 without a speaker: `Format` and `formatWords(format)`.

### D11. *Compare* and *Hold to see before*

- **Compare** draws each side in its own shape (P2.10). With different shapes one line more, like the one for colours and font: `Shape: 16:9 → 9:16`. A frame that both sides have says `Its layout changed`, and no list of moved elements: everything has other coordinates.
- In the engine: `viewDifferences` gives `staging` also when the two outputs differ in size, and `frameDifferences` then leaves out `stillDifferences`.
- **Another layout within one shape** gives the elements another room, so most of them move, change size or look different. The row says `Its layout changed` and lists only real changes of content: an element that is new or gone, or has other words, numbers, another icon or kind (`key-frames/content-change.ts`). When the speaker fills one of the two pictures, nothing is listed: the layout says it. Decided at the preview of P3.9.
- **Hold to see before** is offered for updates only, and an update keeps the shape and the layouts of its base. So nothing is built; a test holds it for a frame with a speaker.

### D12. Two findings from the review of P1

- `packages/story-core/src/key-frames/update.ts`, `fixedLines`: a fixed key frame also keeps its layout. New last parameter `hasSpeaker = false`: with it `the same camera` becomes `the same layout and camera`. `keyFramesUpdateRequest` and `sceneRunRequest` pass `outputLayers(project).includes('speaker')` of the base (`run.held.project`). Without a speaker the request stays as it is.
- `packages/story-core/src/key-frames/rough.ts`, `endWindows`: an end without a window counts as moving for the whole move only when it moves (role `moving`). For another end the fallback stays, so a line between two still elements is not drawn in the last tenth.

## Steps

Commits: `feat(story): … (RS P3.n)`. **Preview** in a step means: the implementer builds and checks it, leaves it uncommitted, starts `pnpm dev:story` on a free port, and gives the lead the link and screenshots outside the repository (1440×900, and 390 wide). The commit follows the lead's OK. Every step ends with a green `pnpm check` and unchanged `timeline-golden.txt`, `estimate-golden.txt` and `stage-golden.txt`.

### [x] P3.0 A golden of today's requests
- Files: `lib/server/__tests__/plain-requests.test.ts`, `__snapshots__/plain-requests.txt` (create). No code changes. From a fixed document (the parcel fixture, `KEY_FRAMES_FIXTURES.parcel`), without a model:
  - SHA-256 and length of the system prompt, and the full user text, of: a first storyboard of all scenes, of one scene with one left out, an animated draft;
  - all turns after the system prompt of an update (one note on a frame part, one approved frame, one earlier note) and of a scene run with a joint;
  - `input` as JSON of the version each of them would keep, with fixed time, cost and model.
- Tests: the file snapshot; running it twice gives the same text.
- Docs: none.
- Acceptance: green, committed before any other change of this phase. P3 never updates this file; P4 uses it for its byte-identical proof.
- Parallel: no

### [x] P3.1 Format and layouts in the document
- Files:
  - `lib/story-format.ts` (create): D1.
  - `packages/story-core/src/index.ts`: export `stagingSchema`.
  - `lib/storyboard-doc.ts`: `settings.format` with its default, `DEFAULT_STORYBOARD_SETTINGS.format`, `newStoryboard` copies it; `StoryboardScene.staging` and `sceneSchema`.
  - `lib/generation-input.ts`: `layout` in the schema, chip and facet (D3).
  - `components/create/import-scenes.ts`: a pasted script keeps `staging` with its id; option `isNewStory` drops it. `use-example-import.ts` passes it.
- Tests:
  - `story-format.test.ts`: every row of the fitting table, there and back; own choice before the usual one; `storyLayout` is undefined only for 16:9 with `content` everywhere, also with a `content` scene among others it lists all; `stagingAt` at the first and last segment of a range and outside; the layout schema refuses overlaps, `beside` in 9:16, `stacked` in 16:9; the format schema refuses `speaker`.
  - `storyboard-doc.test.ts`: a document and a save without `format` read as 16:9 without a speaker; a scene with `stacked` in a 16:9 story reads and stays; an unknown field in `staging` is refused.
  - `generation-input.test.ts`: chips and differences with and without a layout; old records give what they gave.
  - `script-import.test.ts`: layouts kept by position, a scene more than before has none, an example has none. `scene-list.test.ts`: a copy has the layout, a new scene has none. `brief-look.test.ts`: the default look keeps the format.
- Docs: `storyboard-studio.md`, *The storyboard document*: the format, a scene's layout, the version's layout, the fitting table.
- Acceptance: golden of P3.0 unchanged. Every stored storyboard under the local storyboards folder still reads (read only; do not save).
- Parallel: no

### [x] P3.2 Engine: layouts onto an answer
- Files: `packages/story-core/src/staging/write.ts` (create), `index.ts`; `key-frames/read.ts` (D5), `key-frames/compare.ts` (D11), `key-frames/update.ts`, `scene-run-request.ts`, `rough.ts` (D12).
- Tests:
  - `staging-write.test.ts`: each rule of D2: beats with one and several segments; a model's own `staging` dropped; `content` not written; one and two `via` pictures, into and out of `speaker`, one `via` with two layouts; a snapshot shown twice in scenes of one layout (fine) and of two (the fault, word for word); a `speaker` picture with areas, states and camera keeps its five fields only; malformed snapshots, beats and scenes pass; the input is not changed; no ranges and no `staging` gives the same object.
  - `staging-write.test.ts`, assembled: a storyboard in 16:9 beside → content → speaker, and one in 9:16 stacked → over, assemble without faults; `reveal` steps have the layout; an element used only on a `speaker` picture causes no fault.
  - `key-frames-read.test.ts`: no key visual asked for with one drawn frame and two `speaker` ones; still asked for with two drawn ones.
  - `key-frames-compare.test.ts`: 16:9 against 9:16 gives `staging` only, beside words, hint and title.
  - `key-frames-update.test.ts`, `key-frames-scene-request.test.ts`: the layout is named with a speaker; the text without one is as before.
  - `staging-rough.test.ts`: a line between two still ends is drawn from its fallback; one with a moving end waits for it.
- Docs: `packages/story-core/AGENTS.md`: one line on `staging/write.ts`.
- Acceptance: `key-frames-*` tests of today unchanged but for added cases; all goldens unchanged.
- Parallel: no

### [x] P3.3 Create and animated draft with layouts
- Files: `lib/server/key-frames-story.ts` (`assembleStoryboard`, option `layout`), `v3-story.ts` (option `layout`), `layout-request.ts` (create, D4), `storyboard-run.ts` (`layout` in the run, `runFromDoc`, `storyboardPrompt`, `checkStoryboardAnswer`, `newVersionOf`, the refusal of D3), `generation-input.ts` (`V3InputArgs.layout`).
- Tests:
  - `layout-request.test.ts`: the block word for word for a story with all five kinds (`beside` in 16:9, `stacked` in 9:16), for both modes; the extra line only with a `speaker` scene.
  - `storyboard-run.test.ts`: the run of a document with an own layout in one scene, and after a change of shape (fitted); no `layout` and no block for a plain one; an answer checked gives a project with the right `frame` and stagings; the kept version has `input.layout` and the model's text without a layout; the refusal when all scenes are `speaker`, also for ticked scenes of a first run.
  - `key-frames-story.test.ts`, `v3-story.test.ts`: a model's `staging` is ignored with and without a layout; faults of `withStagings` stop the assembly.
  - `app/api/storyboard-agent/__tests__/route.test.ts`: run `answers` on a stored 9:16 storyboard keeps the version; run `prompt` shows the block; inline runs as before.
- Docs: `storyboard-studio.md`, *The storyboard answer*: who writes the layout, and what is stored.
- Acceptance: golden of P3.0 unchanged.
- Parallel: no

### [x] P3.4 Updates, scene runs, new look, estimates
- Files:
  - `lib/server/storyboard-update.ts`: `baseSide(run: Pick<StoryboardRun, 'segments' | 'font' | 'layout'>, answer)`; new `baseInput(version, font)` that gives those three of a version, used by every caller; `planUpdate` puts the base's layout into the run; `readUpdate` passes it; the last line of D4 in `updateText`.
  - `storyboard-scenes-run.ts`: a story scene carries its staging (made: document, kept: base); `runOfStory`, `reducedSide`, `faultsOfKept`, `redrawnFrames`; the change of shape and the refusal of D3 in `planScenes`.
  - `storyboard-scenes-check.ts`, `storyboard-look.ts`: pass the layout. `storyboard-estimate.ts` needs no change: it uses the same plans and prompts.
- Tests:
  - `storyboard-update.test.ts`: an update of a 9:16 version while Brief says 16:9 stays 9:16 with its layouts; a key frame added to a `beside` scene is `beside`; a fixed frame of a staged story comes back the same; the assistant turn holds no `staging` although the stored answer has one; the extra line only with a layout.
  - `storyboard-scenes-run.test.ts`: one scene from `content` to `beside`, the others the same by `frameDifferences`; an unticked scene with a new layout keeps its old one; a kept `speaker` scene before and after a scene made again stays the same and does not drift; joints into and out of it get a fade; one new `speaker` scene beside kept scenes runs; another shape gives kind `create` with the ticked scenes, the rest left out, and nothing carried; the run after it, on the new version, keeps its scenes; 14 scenes in two runs.
  - `storyboard-look.test.ts`: a staged version keeps project, layouts and `input.layout`, and gets no false faults.
  - `storyboard-estimate.test.ts`: a change of shape counts the ticked scenes only and sends no kept storyboard; the refusal is the problem shown.
  - `app/api/storyboard-agent/__tests__/scenes.test.ts`, `update.test.ts`, `app/api/storyboards/__tests__/look.test.ts`: one staged storyboard each.
- Docs: `storyboard-studio.md`: which layouts an update, a scene run and a new look have.
- Acceptance: golden of P3.0 unchanged.
- Parallel: no

### [x] P3.5 Scene states
- Files: `lib/version-scenes.ts` (D6). Callers pass the format: `components/create/create-scenes.ts` (`createSceneRows(script: ScriptNow, …)`), `use-create-scenes.ts` (input `format`), `CreateStep.tsx`, `StudioStepBody.tsx`; `review-scenes.ts` (`reviewScenes(script: ScriptNow | null, board)`, `ReviewScript.format`), `ReviewStep.tsx`, `StudioWorkspace.tsx`.
- Tests: `version-scenes.test.ts`: the usual layout changed (all scenes without their own), one scene's own, an own choice equal to the usual one (no change), share left out against the default one, words and layout both, shape alone (no `layout` beside it), an old version without `input.layout`, a scene without words, an approved scene whose layout changed. `create-scenes.test.ts`, `scene-ticks.test.ts`: such scenes are ticked at first. `review-scenes.test.ts`: `toCreate` holds them. `rowOf` in `scene-rows.ts` gets `changes: []`.
- Docs: `storyboard-studio.md`: what counts as changed.
- Acceptance: a plain storyboard has the same states as before.
- Parallel: no

### [x] P3.6 *Format* in Brief · Preview
- Files: `components/create/`: `FormatSection.tsx`, `LayoutOptions.tsx`, `LayoutPicture.tsx`, `layout-options.ts` (create), `BriefSection.tsx` (id), `BriefStep.tsx`; `lib/layout-words.ts` (D7).
- Tests:
  - `layout-options.test.ts`: options per shape and order; the current staging in its own card; share kept from left to right; ids of every kind.
  - `layout-words.test.ts`: every row of D7.
  - `layout-picture.test.ts`: viewport and slot boxes for each kind in both shapes; hidden from screen readers.
  - `brief-step.test.ts`, `format-section.test.ts`: a new storyboard says `Format: 16:9`; choosing a speaker, a share, the other shape changes only `format`; 9:16 and back gives the old layout again; the room row only for `beside` and `stacked`; arrow keys move in a group; *Esc* closes and the button has the focus; one section open at a time; *Back to default look* keeps it.
- Docs: `storyboard-studio.md`, *Step 1 · Brief*.
- Acceptance: by hand in both shapes: the chosen layout is the main content of the closed section; open, all options fit without a scroll in 1440×900; usable by keyboard alone; nothing overflows at 390 wide.
- Parallel: no

### [x] P3.7 *Layout* in Script · Preview
- Files: `components/create/`: `SceneLayout.tsx` (create), `LayoutOptions.tsx` (first card *As the story*), `ScenePage.tsx`, `OpenScene.tsx`, `ScenesStep.tsx` (prop `format`), `StudioStepBody.tsx`, `SceneList.tsx`, `SceneListItem.tsx`; `scene-list.ts`: `updateScene` leaves out a `staging` that is undefined.
- Tests: `scene-layout.test.ts`: as the story, an own choice, back to *As the story* removes the field; no card for the usual layout; an own choice equal to it reads *as the story*; *Speaker only* with its note; the layout shown after a change of shape is the fitted one; *Esc*, focus, and Alt+↑ still moves the scene. `scene-list.test.ts`, `scenes-step.test.ts`: the third line only where it differs, the name when collapsed; another scene opens with the section closed.
- Docs: `storyboard-studio.md`, *Step 2 · Script*.
- Acceptance: by hand: a plain story has one quiet line more and nothing else; with the options open both text columns stay usable at 1366×768.
- Parallel: no

### [x] P3.8 Changed layout and shape in *Create* and *Review* · Preview
- Files: `components/create/`: `change-words.ts` (create: `changeWords(changes: readonly SceneChangeKind[]): string`), `CreateSceneItem.tsx`, `scene-ticks.ts` (`RunOutlook.shape: { from: StoryShape; to: StoryShape } | null`, `notMade: number[]`, `keptLayout: number[]`; with another shape `kept` is 0 and its lists are empty), `outlook-words.ts`, `CreateStep.tsx`, `CreatePanel.tsx`, `review-scenes.ts` (mark `layout-changed`; `isShapeChanged`), `SceneMarkLine.tsx`, `scene-change.ts` (`layout: ChangeLine[]`), `SceneChangePart.tsx`, `use-script-change.ts`, `ScriptChangedBar.tsx` (`words`, optional `onShowChange`), `OneFrame.tsx`.
- Tests: `outlook-words.test.ts`: the lines of D10 with one and several scenes, all ticked, some not ticked, approved ones; none for a plain story. `create-step.test.ts`: after a change of shape all scenes are ticked and the warning stands. `scene-change.test.ts`, `script-changed.test.ts`, `review-scenes.test.ts`: every column of the table of D10; *Create again* on a changed shape ticks all scenes with words. `create-run.test.ts`: the request after a change of shape.
- Docs: `storyboard-studio.md`, *Step 3* and *Step 4*.
- Acceptance: by hand: change one scene's layout, then the shape, then both back: marks and ticks follow and end as they began.
- Parallel: no

### [x] P3.9 *Compare* · Preview
- Files: `components/create/storyboard-compare.ts` (`VersionComparison.shapeLine: string | null`, from `shapeOfFrame(project.frame)`), `CompareView.tsx`, `CompareRow.tsx`; `packages/story-core/src/key-frames/content-change.ts` (create), `compare.ts` (D11, another layout within one shape).
- Tests: `storyboard-compare.test.ts`, `compare-view.test.ts`: the line and the rows for 16:9 against 9:16; `Its layout changed` within one shape; no line for one shape. `before-picture.test.ts`: *Hold to see before* on a `beside` frame and on a `speaker` frame of an update.
- Docs: `storyboard-studio.md`: *Compare*.
- Acceptance: by hand: a tall and a wide still stand side by side without stretching.
- Parallel: yes (with P3.8; no shared file)

### [x] P3.10 In the browser, and the docs
- Files: only what the check shows. A hand-written storyboard answer as a test fixture (`lib/server/__tests__/speaker-answers.ts`, create): five scenes, one per layout of 16:9, and the same for 9:16; used by one test that assembles both without faults (`speaker-answers.test.ts`). Found and corrected: across two shapes *Compare* said "1 scene made again" although all were (`compare-scenes.ts`).
- Do, on a storyboard made for this check and removed afterwards (touch no other): set the format and layouts in the page; send the answers with run `answers` and a `source`; then in the page: play it, write a note on a part and on the `speaker` frame, change one scene's layout, send a scene run by `answers`, update by `answers`, change the shape, apply a new look, compare.
- Docs: `speaker-room.md`: US-SR-103 ticked as far as seen, `InProgress`. `storyboard-studio.md`: files and tests under *Code*. `docs/product-modules/story/README.md`: status line. `AGENTS.md`: the new files in the row *Room for a speaker*.
- Acceptance: every sentence of US-SR-103 seen. `pnpm check` green; golden of P3.0 unchanged since its commit. No paid call was made.
- Parallel: no

## Risks and edge cases

- **The guide still says 1920 × 1080** in P3. The block says it holds instead, but a model may mix them up. That is acceptable until P4: nobody pays for a run before the guides are done. Tell the product owner so at the previews.
- **Order of the checks:** `answerSceneFaults` first. `withStagings` relies on each scene having its own segments.
- **Two ways to number segments:** ranges are numbers of the whole story. `reducedSide` and `faultsOfKept` assemble only some segments but keep their ids, so the ranges still fit. Do not renumber.
- **A page opened before this change** saves settings without `format`, which then reads as the default. Only a page left open over the update can do this.
- **`beside` left against right** counts as another layout although the size is the same: the scene is offered again. Simple, and the picture may lean to one side.
- **The usual layout changes under scenes with their own:** those keep their place of the speaker and take the story's new room. The scene list shows them as different.
- **A version made from a run given inline** has no `scenes` but may have a layout one day (P4.5); `stagingAt` works without them.
- **Text sizes and shares:** 9:16 stacked is tight; how it looks is judged in P4 and P6, not here.

## Deviations from the master plan

1. **P3.0 added:** a golden of today's requests and records, before any change.
2. **Steps split and ordered anew.** P3.1 is P3.1; P3.2 is P3.6; P3.3 is P3.7; P3.4 is P3.2 to P3.4; P3.5 is P3.4, P3.5, P3.8 and P3.9. P3.10 is the browser check. Data and runs come before the page, so each visible part works when it is shown.
3. **Layouts are kept in the version's input record only**, not in `VersionScene` as well. Two copies could disagree, and versions without `scenes` need the record anyway.
4. **More engine work than named:** `staging/write.ts`, key visuals not asked for around `speaker` pictures, comparison across shapes, and two findings from the review of P1.
5. **"All scenes again" after a change of shape is a new storyboard of the ticked scenes**, not a forced run of all: one run takes at most 12 scenes, so longer stories need several.
6. **No default corner.** Section 2 says a speaker shrinks "by default" into the corner on their own side. Both corners are offered as cards, so the author sees and picks one.
7. **Part of P4.3 is built here:** each scene's layout in the request. Without it no run could answer. P4 adds the advice and may reword the block.
8. ***Hold to see before* needs nothing new**: only updates have it, and they keep shape and layouts.
9. ***Speaker only* is not offered as the usual layout** of a story, only for a scene.
10. **A layout goes with the words, not with the place,** when a script is pasted (review round 1). By position alone, a scene added at the top moved every layout by one and ticked all scenes for a paid run.
11. **The description of a scene that the speaker fills does not count** (review round 1): it is not sent to the model, and editing it is no change while the speaker fills the scene now and in the version. The version keeps the text with its scene.

## Review

To do after P3.10, by `phase-reviewer` (opus). Look closely at: the golden of P3.0 unchanged; every caller of `assembleKeyFrames`, `assembleFreeStory` and `baseSide` in `apps/story/src/lib/server/` passes the layout; kept scenes exact in staged stories; what is sent and stored for an old document.

### Round 1 (`phase-reviewer`)

Nothing blocking. Four points, corrected in RS P3.fix:

1. A pasted script gave layouts back by position only: now by words, title, then position (`import-scenes.ts`, D1).
2. A scene's own layout that equals the usual one was shown as *as the story* and could not be cleared: now it is named and can be (`scene-layout.ts`, D9). The scene list still names only layouts that differ from the usual one.
3. What a model wrote on a frame that the speaker fills (`types`, `areas`, `pin`) held up later runs of scenes: `baseSide` takes it off with `withStagings`, so updates, runs of scenes and new looks all start from the clean answer. The engine needed no change.
4. Editing *What the picture shows* of a scene that the speaker fills ticked it for a paid run: ignored now, and left out of the request (`version-scenes.ts`, `drawnScenes` in `layout-request.ts`).
