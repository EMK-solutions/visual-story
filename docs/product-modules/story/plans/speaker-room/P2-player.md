# P2 — Player and test projects

Master plan: [master-plan.md](./master-plan.md) · Engine: [P1-engine.md](./P1-engine.md) · Status: built, reviewed

## Context

After P1 the engine knows a picture's layout: `FrameState.viewport` says where the animation shows, `speakerAt` where the speaker is. This phase draws it, in the player and wherever a still is shown, and makes five test projects.

**The product owner judges the test projects before anything else is built on them.** So the steps go: stage, projects, *look*, then review tools and thumbnails.

Rules: no existing project, answer or gallery file changes. Existing 16:9 stories keep their picture to the pixel. Paths are relative to `apps/story/` unless they start with `packages/` or `docs/`.

### API used from P1

- From `@visual-flow/story-core`: `FrameState.viewport`, `viewOf`, `viewportOf`, `viewFrame`, `frameOfViewport`, `stagingOf`, `sameStaging`, `stagingBoxes`, `speakerAt`, `speakerOf`, `speakerBetween`, `outputLayers`, `VERTICAL_FRAME`, types `Staging`, `StillView`, `SpeakerView`, `ViewBox`, and the option `frame` of `assembleFreeStory`.
- **P2.3 adds to `packages/story-core/src/index.ts`** what P1 left internal: `isLandscape` (`staging/boxes.ts`), `zoomWidth`, `windowShift` (`staging/viewport.ts`), `isSpeakerOnly` (`staging/types.ts`). Skip any that are there.

### Numbers for tests

| Picture | Viewport | Slot |
|---|---|---|
| 16:9 beside left, 60 | 768, 0, 1152×1080 | 0, 0, 768×1080 |
| 16:9 beside right, 70 | 0, 0, 1344×1080 | 1344, 0, 576×1080 |
| 16:9 over bottom-left | 0, 0, 1920×1080 | 48, 494, 538×538 |
| 9:16 stacked, speaker below, 50 | 0, 0, 1080×960 | 0, 960, 1080×960 |
| 9:16 over bottom-right | 0, 0, 1080×1920 | 546, 1224, 486×648 |

## Design

### D1. The stage's boxes

```
.stage-frame     data-testid="stage"     the output; keeps its class, so today's sizing rules work
  .stage-canvas                          design size of project.frame, scaled by clientWidth / designWidth
    .stage-viewport data-testid="viewport"   FrameState.viewport in output px; cuts off the animation
      div data-testid="camera"           as today, everything in it unchanged
    SpeakerPlaceholder data-testid="speaker" only when outputLayers has 'speaker' and the speaker is not null
```

- `.stage-viewport` is `position: absolute; overflow: hidden; isolation: isolate`, with `left`, `top`, `width`, `height` inline. `isolate` keeps the high z-index of anchored elements (`VIEW_LAYER`) inside, so the speaker is above them.
- It is there **always**, at `0 0 1920 1080` for a story without staging. One path, no special case.
- Layers are drawn by mapping over `outputLayers(project)`.
- The viewport has no background of its own: the stage colour is on `.stage-frame`, so what neither layer covers shows the stage.

Inside the viewport, `shown = frameOfViewport(flat.viewport, project.frame)` replaces `project.frame` as "what the camera fills":

| In `Stage.tsx` | Becomes |
|---|---|
| `cameraView(frame.camera, project.frame)` | `cameraView(frame.camera, shown)` |
| `overFrame(project.frame, frame.camera)` | `overFrame(shown, frame.camera)` |
| `<Strokes>`, `TiltedMapFace`, `TiltedMapRegionFace` | get `frame={shown}` |
| `restingBoxes`: `cameraOrFrame(project.frame, snapshot.camera)`, `project.frame` | `viewOf(project, snapshot).camera`, `viewFrame(project, snapshot)` |
| widths of `frame.camera` that mean zoom (labels that fit, marker ink) | `zoomWidth({ viewport: flat.viewport, camera: frame.camera }, project.frame)` |

`project.frame` stays only for the canvas and its scale. `frameOfViewport` and `zoomWidth` return exactly today's values when the viewport is the whole output, which is why old stories cannot shift.

Speaker shown: `stagePose ? speakerBetween(project, from, to, progress) : speakerAt(project, timeSeconds)`, with the same ids and progress the pose gives to `blendSnapshots`.

### D2. Shape in CSS

`app/globals.css`, on `:root`: `--stage-ratio: 16 / 9; --stage-width: 1920px; --stage-height: 1080px;`. The variable is replaced as text, so `calc((100dvh - 14rem) * var(--stage-ratio))` is today's formula and gives today's value.

New file `src/components/stage-shape.ts`, no React components:

```ts
export const isPortrait: (frame: Frame) => boolean;                 // designHeight > designWidth
export function stageVars(frame: Frame): CSSProperties;             // the three variables; '1920 / 1080' is written '16 / 9' and '1080 / 1920' '9 / 16' (divide by the greatest common divisor)
```

- `Stage` and its waiting state set `stageVars(project.frame)` on `.stage-frame`, **also for 16:9**, so a still never takes the shape of a container of another shape.
- A container that is sized before its stage gets them too: the root of `ReviewBoard`, the lightbox, still tiles (D4).

| Rule | New value |
|---|---|
| `.stage-frame` | `aspect-ratio: var(--stage-ratio)`; width `* var(--stage-ratio)`; the caption rule (19rem) likewise |
| `.stage-canvas` | `width: var(--stage-width); height: var(--stage-height)` |
| `.review-picture` | `min(100cqw, max(calc(11.25rem * var(--stage-ratio)), calc((100dvh - 28.5rem) * var(--stage-ratio))))` (11.25rem × 16/9 is today's 20rem) |
| `.review-picture`, `review-wide` and enlarged | `min(100cqw, calc(100cqh * var(--stage-ratio)))` |

`.storyboard-frame` and the print rules belong to the lab, which stays 16:9: unchanged.

### D3. Proof that 16:9 stories are unchanged

1. **A golden of the camera's content, committed before any change** (P2.1). It holds the markup of everything inside `data-testid="camera"`, the node included, for many stories at stills and in moves. It must not change in this phase.
2. **The boxes around it** are asserted in `stage.test.ts`: for a story without staging the viewport is 0, 0, 1920, 1080, there is no speaker, and the three variables have today's values. Together with 1, no element can have moved.
3. **In a browser** (P2.14): `getBoundingClientRect` of the stage and of every article, before and after, equal to 0.01 px; and screenshots. The "before" numbers are taken from the base commit.

### D4. Vertical stories in lists

| Where | 16:9 | 9:16 |
|---|---|---|
| Player | as today | as high as the window allows, centred |
| Rail of the player (`KeyFrameRail`) | tile `w-36` | tile `w-24` |
| Review band (`FrameBand`, `FrameTile`, `BandPlace`) | full width of the band | tile keeps its width, for its words; the still is 2/3 of it, centred |
| Review *All* (`AllFrames`, `BandPlace` in the grid) | columns from 14rem | columns from 9rem |
| *Create* list (`CreateSceneItem`) | 7rem column | the same column; the still is half of it, centred |
| Gallery stills (`KeyStills`) | columns from 240px | columns from 140px |
| *Compare* and block tiles (`FrameStill`) | full width | at most 18rem, centred |
| **Key frames page** (`FrameCard`), many stories in one grid | as today | the card keeps its 16:9 box; the still stands in it at full height, centred on the grey |
| Lightbox | as today | as high as the window; its head row is at least 28rem wide |

In a list of one story the tile takes the story's shape, but narrower, so a row is not three times as high. In the mixed key-frames grid all cards stay equal, so rows stay even; a vertical still is small there (about 70 px wide in a 220 px card) and the lightbox shows it large.

CSS classes, in `globals.css`:

- `.still-shape { aspect-ratio: var(--stage-ratio); }` replaces `aspect-video` where the tile has the story's shape. Its variables come from `stageVars` on the tile or from `ReviewBoard`.
- `.still-fit` (in `FrameCard`, portrait only): `display: flex; justify-content: center`, and `.still-fit .stage-frame { width: calc(100% * 81 / 256) !important; }` (9/16 of a 16:9 box's height).

### D5. The speaker placeholder

`SpeakerPlaceholder.tsx`: `{ speaker: SpeakerView; project: Project }`. An absolute box at the slot with its opacity, `overflow: hidden`, `role="img"`, `aria-label="Speaker"`, no words.

In it one SVG that fills the box, `preserveAspectRatio="xMidYMid slice"`, `viewBox` **the output's shape**. It behaves as real footage of that shape would: a smaller slot crops, a corner scales, nobody is stretched, and a move between them is smooth.

| | viewBox | Head (ellipse) | Shoulders (path, closed at the bottom edge) |
|---|---|---|---|
| landscape | 1920×1080 | centre 960, 400; radii 130, 160 | from y 640, x 600 to 1320, round at the top |
| portrait | 1080×1920 | centre 540, 820; radii 150, 185 | from y 1090, x 140 to 940, round at the top |

A neck of 100 (120) wide joins them. These places are seen whole in every slot, corners and 60% stacks included. No face, no outline.

- **Colours** follow the theme: backdrop `mixColors(stage, ink, 0.12)`, person `mixColors(stage, ink, 0.6)`, with `stage = stageBackground(project)` and `ink = stageInk(project).strong`. So it is seen on dark and light stages.
- **Corner radius** `28 × clamp(d / 48, 0, 1)`, with `d` the least distance of the slot to an edge of the output (a slot over the edge counts 0). Square when beside, stacked or full; rounded in a corner; it changes evenly in a move. Pure function `slotRadius(slot, frame)` in the same file.

### D6. Selection, pins and pop-up

`SelectionLayer` still covers the whole output, so a click anywhere is answered. New file `src/components/create/picture-place.ts`:

```ts
export interface PicturePlace { viewport: Box; slot: Box | null }   // shares of the output, 0 to 1
export function picturePlace(project: Project, snapshotId: string): PicturePlace;   // viewportOf and speakerOf; unknown id: the whole output, no slot
```

- The layer gets `place`. An inner box `data-testid="parts-view"`, class `review-viewport`, lies at `place.viewport`; `PartBox`es and the children (pins) stand in it in %, as today. It cuts nothing off: name tags may reach out.
- The pointer's share is taken from the inner box. **A point outside the viewport, or inside the slot, is on no part:** no hover, and a click calls `onSelect(null)`, which selects the frame.
- **On a `speaker` picture** `frameParts` is `[]`. The group has no parts; a click selects the frame; notes on the frame, its scene and the story work as before.
- `NotePopup` measures a part in `.review-viewport`, else in `.review-picture`.
- `BeforePicture`: its stage is fitted into the picture box: a centred wrapper of width `min(100cqw, 100cqh * ratio)` in a `container-type: size` box, with the *before* project's `stageVars`. Comparing versions of different shapes in full is P3.5.

### D7. Close-ups and the inspector

- `key-visual-still.ts`: the close-up sets `staging: { kind: 'content' }` beside its `camera`, so it has the output's shape and no speaker.
- `FrameDetails.tsx`: `viewOf(project, snapshot).camera` instead of `snapshot.camera ?? …`; one more line, `Layout`: `Content only`, `Speaker only`, `Speaker left, animation 60%` (`right`, `below`, `above`), `Speaker in the bottom left corner` (`right`). Not shown for a story whose `outputLayers` is `['animation']`. Words from `layoutWords(staging: Staging): string` in `src/lib/layout-words.ts`.
- `lib/frame-layout.ts`: the default band height is the view's camera height, given by the caller, instead of 1080.
- `lib/frame-motion.ts` `cameraMove`: pictures with the same staging as today; with different ones `zoomWidth` instead of `width` and `windowShift` instead of the sum of distances, on `viewOf` of both.
- `lib/server/gallery.ts` and `scripts/run-briefs.ts`: `pictureIssues(…, viewFrame(project, snapshot))`; pictures with `isSpeakerOnly` are skipped.

### D8. Playing, stepping, scrubbing

`viewport` and speaker are functions of the time (or of the pose), so the viewer needs no change:

- **Auto-play and scrubbing:** any time inside a change draws the same picture whichever way it is reached.
- **Step mode:** forward plays the change; back jumps to the still before, as today. No reversed play is added.
- **Poses** (*rearrange* menus) use `speakerBetween`.
- *Motion only* and voice timing pass through `resolveTimeline`, as every move.

Tests prove this; there is no code step for it.

### D9. Where the test projects live

A list of its own, not part of `FRAME_AREA_IDS`: that one is the reference set, tied to the gallery and the parked section.

- Files in **`apps/story/frame-areas/speaker/`**: `<id>.answer.json`, `<id>.narration.md`, `<id>.project.json`. A subfolder, because the panel-type table test lists `frame-areas/*.answer.json`.
- `storedProjects` in `src/lib/__tests__/golden-files.ts` skips `frame-areas/speaker/`: the goldens record stories made before this plan and must stay as they are.
- `src/components/speaker-demos.ts` (no React, no Node), as `frame-area-demos.ts`:

```ts
export const SPEAKER_IDS = ['speaker-split-content', 'speaker-split-corner', 'speaker-open-close', 'speaker-over-camera', 'speaker-vertical'] as const;
export type SpeakerId = (typeof SPEAKER_IDS)[number];
export interface SpeakerStory { label: string; frame: Frame; theme: ThemePresetId }
export const SPEAKER_STORIES: Readonly<Record<SpeakerId, SpeakerStory>>;
export const isSpeakerId: (id: string) => id is SpeakerId;
export function speakerStory(id: SpeakerId): Project;              // parseProject of the imported file
/** Stories whose answer is kept by hand: the browser can lay them out again. */
export type HandAnswerId = FrameAreaId | SpeakerId;
export const isHandAnswerId: (id: string) => id is HandAnswerId;
```

| Id | Label | Theme |
|---|---|---|
| `speaker-split-content` | Speaker beside, then content only | `midnight` |
| `speaker-split-corner` | Speaker moves into a corner | `daylight` |
| `speaker-open-close` | Opens and closes with the speaker | `ocean` |
| `speaker-over-camera` | Speaker in a corner, camera moves | `slate` |
| `speaker-vertical` | Vertical, with a speaker | `sunset` |

Two light and three dark stages, so the placeholder is seen on both.

- **Place in the player:** *Patterns*, last group, title **With a speaker**. *Patterns* holds one capability per group and is the first section, so the group is found at once and the six sections stay six.
- Compiled by `compileSpeakerStory(id, root)` in `lib/server/frame-areas.ts`: `assembleFreeStory(answer, freeSegments(words), id, { frame, theme })`, then `withThemePreset(project, theme)`. Same result type as `compileFrameAreaStory`.
- `/api/frame-areas` and `use-frame-area-answer.ts` accept `HandAnswerId`, and `Player`'s `editKey` too, so inspector, *Measured here* and text edits work.

**The browser lays out again by default** (*Measured here*), so `assembleMeasured` must keep shape and theme or the player would show a vertical story in 16:9:

- `LayoutSource` gets `theme?: ThemePresetId`, filled by `layoutSourceOf` from `themePresetOf(stored.theme)`: new in `packages/story-core/src/theme-presets.ts`, the preset whose background and palette the theme has, else `null`.
- `assembleMeasured` passes `frame: stored.frame` and `theme`, and applies `withThemePreset(project, theme ?? null)` to the result. Nothing changes for a story without a preset.

### D10. The five test projects

Fixed here: words, segments, ids, layouts, which elements stay, and what each picture shows. **Sizes inside panels and drawings are the implementer's**: start from the least readable sizes (text 80 high, panel label 56, icon 96, number 180) and change them until there is no fault and the picture looks good. Do not drop an element, a picture or a change of layout to get rid of a fault.

For all:

- Titles stand in a `header` area, left. Cards are panels from one template per story: `type: card`, `paper: dark` on dark stages (`light` on light ones), icon above its label.
- A change of layout takes 1.2 s, `settle`; another move 1.0 s; a camera move 1.6 s. No `linear`, no cuts.
- **Under a growing speaker the content stands still:** the `speaker` picture repeats the `areas`, `contents` and `states` of the neighbour whose view it takes (before it, or after it for the first picture), without `reveal`.
- One narration paragraph per segment, exactly the words below.

#### `speaker-split-content`: Faster first answers (16:9, about 31 s)

| Segment | Words |
|---|---|
| s1 | Last spring, a customer who wrote to us waited nine hours for a first answer. |
| s2 | Today it takes four. |
| s3 | Here is what changed on the way from question to answer. |
| s4 | A bot reads each request and sorts it by topic. |
| s5 | Each topic goes straight to the team that knows it. |
| s6 | And the team starts from a ready draft. |
| s7 | Next, we bring the same to phone calls. |

Elements: `title`; `hours` (figure, suffix " h", label "to a first answer", tone primary); cards `request` ("Request", mail), `sort` ("Sorted by topic", bot), `team` ("Right team", users), `draft` ("Ready draft", file-text), `phone` ("Phone call", phone, tone accent).

| Picture | Layout | Speaks | Shows |
|---|---|---|---|
| p1 | beside left 60 | s1 | `header-main`. Title "Time to a first answer". Main: `hours`, value 9, as large as the leaf allows |
| p2 | beside left 60 | s2 | the same, value 4: it counts down in the move |
| p3 | content | s3 to s6 | grid `["header hours", "main main"]`, columns `1fr 25%`, rows `22% 1fr`. Title becomes "How a request runs now". `hours` moves to the upper right. Main: flow of `request`, `sort`, `team`, `draft`, `reveal: "one by one"` |
| p4 | beside left 60 | s7 | `header-main`. Title "Next: phone calls". Main: flow of `phone`, `sort`, `team` |

Stays: `title` through all; `hours` p1 to p3, shrinking into the corner while the picture widens; `sort` and `team` p3 to p4, closing up beside the speaker while `phone` takes the place of `request`.

#### `speaker-split-corner`: The Lyon office (16:9, about 34 s)

| Segment | Words |
|---|---|
| s1 | We open our second office in Lyon on the first of June. |
| s2 | The lease is signed. |
| s3 | The first twelve people are hired. |
| s4 | First, in March, we fit out the rooms. |
| s5 | In April the network goes in. |
| s6 | In May the team trains in Paris. |
| s7 | And on the first of June, the doors open. |
| s8 | One thing is still open: who runs the front desk. |

Elements: `title`; `office` (a drawing of a small city building, 600×600: a facade in tone primary, two rows of windows, a door, an awning, a tree beside it; about 25 nodes); cards `lease` ("Lease signed", file-check), `people` ("12 people hired", users), `march` ("March", "Rooms", hammer), `april` ("April", "Network", wifi), `may` ("May", "Training", graduation-cap), `june` ("1 June", "Doors open", door-open, tone positive), `desk` ("Front desk", "Who?", concierge-bell, tone warning). The four months share a template with two labels.

| Picture | Layout | Speaks | Shows |
|---|---|---|---|
| p1 | beside left 60 | s1 | `header-main`. Title "Our office in Lyon". Main: `office`, large |
| p2 | beside left 60 | s2, s3 | grid `["header header", "office facts"]`. `office` moves left; `facts`: column `lease`, `people`, one by one |
| p3 | over bottom-left | s4 to s7 | grid `["header header", "office main", ". main"]`, columns `30% 1fr`, rows `auto 28% 1fr`. `office` small above the speaker; main: timeline `march`, `april`, `may`, `june`, one by one. Title "Three months to go" |
| p4 | beside left 60 | s8 | grid `["header header", "office desk"]`. `office` grows again, `desk` beside it. Title "Still open" |

Stays: `title` and `office` in all four. The speaker shrinks into the corner on their own side in p2 → p3 and grows back in p3 → p4.

#### `speaker-open-close`: A smaller power bill (16:9, about 33 s)

| Segment | Words |
|---|---|
| s1 | Good morning. I have one number for you today. |
| s2 | Our forty shops cut their power bill by eighteen percent. |
| s3 | New fridge doors saved the most. |
| s4 | LED lights came second. |
| s5 | Heating that follows the opening hours did the rest. |
| s6 | That was forty shops. |
| s7 | This year the plan goes to all two hundred. |
| s8 | I will show you the first results in May. Thank you. |

Elements: `title` "Power bill"; `saving` (figure 18, suffix " %", label "less than last year", tone positive); drawings `fridges`, `lights`, `heating` (each 360×620: one bar that stands on the bottom edge, its number above it, its name below; bars 9 : 5 : 4 of one scale, numbers "9", "5", "4", names "Fridge doors", "LED lights", "Heating"); `shop-1` … `shop-20` (icon store); `key` (caption "One mark = ten shops").

| Picture | Layout | Speaks | Shows |
|---|---|---|---|
| p1 | speaker | s1 | under the speaker: the contents of p2 with `saving` at value 0 |
| p2 | beside right 70 | s2 | `header-main`: title, `saving` large, `counting: true` to 18 |
| p3 | content | s3 to s5 | grid `["header header", "total main"]`, columns `30% 1fr`. `total`: `saving`, smaller. Main: row of the three bars, one by one |
| p4 | content | s6 | `header-main-footer`: title "From 40 shops to 200"; main: slots, count 4 of 20, 10 columns, placeholders; footer `key` |
| p5 | content | s7 | the same, count 20: the other sixteen fill in one after another |
| p6 | speaker | s8 | the contents of p5, still, while the speaker fades in over them |

Stays: `title` in all; `saving` p1 to p3; the shops p4 to p6. p1 has value 0, so the number does not jump back when its line starts.

#### `speaker-over-camera`: Our stand at the fair (16:9, over bottom-left throughout, about 26 s)

| Segment | Words |
|---|---|
| s1 | This is our stand at the spring trade fair. |
| s2 | Visitors come in here, past the new machine. |
| s3 | Two people at this desk answer the first questions. |
| s4 | Serious buyers sit down in the quiet room at the back. |
| s5 | From the door to that room it is twenty steps. |

Free pictures (no areas). World boxes:

| Element | Box (x, y, width, height) | What it is |
|---|---|---|
| `floor` | 640, 220, 1200, 780 | drawing: the floor of the stand seen from above, a fine grid of tiles, walls on three sides, open at the lower right |
| `door` | 1560, 880, 160, 110 | drawing: an entrance mat with an arrow in |
| `machine` | 1380, 640, 240, 180 | drawing: a machine from above, tone primary |
| `desk` | 1120, 440, 240, 140 | drawing: a counter with two people behind it, tone accent |
| `room` | 700, 240, 340, 220 | drawing: a room with a table and four chairs, tone positive |
| `route` | path from the door past machine and desk to the room | `draw` 0 until p5 |
| `title` | 80, 80, 1100, 110 | "Our stand" |
| `steps` | 80, 230, 420, 220 | figure 20, label "steps from door to room"; p5 only |
| `machine-name`, `desk-name`, `room-name` | above their thing, 45 high | "New machine", "First questions", "Quiet room"; each only in its close picture |

| Picture | Camera | Speaks | Shows |
|---|---|---|---|
| p1 | whole | s1 | title, floor and the four things |
| p2 | 840, 435, 1000×562.5 | s2 | zoom to `machine`; `door` in view |
| p3 | 690, 230, 1060×596.25 | s3 | pan to `desk`, `machine` and `room` still whole beside it |
| p4 | 246, 80, 960×540 | s4 | pan to `room` |
| p5 | whole | s5 | zoom out; `route` draws itself; `steps` counts to 20 |

Stays: the floor and the four things, always. The corner covers 2.5% to 30.5% of the view's width and 45.7% to 95.6% of its height. In every key picture **only `floor` may reach into it**; every other element that is seen keeps 24 px (output) away. The boxes and cameras above are worked out for that; check again after each change. `title` is seen in p1 and p5 only. Drawings count as backdrops for the engine's checks, so only this phase's own test catches one under the speaker.

#### `speaker-vertical`: Get paid on time (9:16, about 26 s)

| Segment | Words |
|---|---|
| s1 | Half of our invoices were paid late. |
| s2 | An invoice lands in an inbox. |
| s3 | Then it waits for someone to approve it. |
| s4 | Only then does it get paid. |
| s5 | So we now name the approver on every invoice. |
| s6 | Late payments fell from fifty to twelve percent. |
| s7 | Try it with your next invoice. |

Elements: `title`; `invoice` (drawing 300×400: a sheet with a head, three lines, a total); `late` (figure 50, suffix " %", label "paid late", tone negative); wide cards, icon left of the label: `inbox` ("Lands in an inbox", inbox), `approval` ("Waits for approval", hourglass, tone warning), `payment` ("Gets paid", banknote, tone positive), `approver` ("Approver named", user-check, tone primary); drawings `before`, `now` (each 300×620, bars as above on one scale: 50% "Before" negative, 12% "Now" positive).

| Picture | Layout | Speaks | Shows |
|---|---|---|---|
| p1 | stacked, speaker below, 50 | s1 | `header-main`. Title "Paid late". Main: row `invoice`, `late` |
| p2 | content | s2 to s4 | grid `["header", "invoice", "main"]`, rows `auto 28% 1fr`. Title "Where an invoice waits". `invoice` on top; main: flow down `inbox`, `approval`, `payment`, one by one, over the whole height |
| p3 | stacked, speaker below, 50 | s5 | grid `["header header", "invoice main"]`, columns `35% 1fr`. Title "Name the approver". Main: column `approval`, `approver` |
| p4 | over bottom-right | s6, s7 | grid `["header header", "main main", "invoice ."]`, columns `1fr 1fr`, rows `auto 1fr 38%`. Title "From half to one in eight". Main: row `before`, `now`. `invoice` beside the speaker |

Stays: `title` and `invoice` in all; `approval` p2 to p3. p4 has no `reveal`: one picture for two segments.

## Steps

Commits: `feat(story): … (RS P2.n)`. Every step ends with `pnpm check` green and **no change** in `timeline-golden.txt`, `estimate-golden.txt` and, from P2.2 on, `stage-golden.txt`.

### [x] P2.1 A golden of what the stage draws today
Before any change to the stage.
- Files: `src/components/__tests__/stage-golden.test.ts` (create, `// @vitest-environment jsdom`), snapshot `__snapshots__/stage-golden.txt`. Use `storedProjects`, `storedScripts`, `digest`, `attempt`, `goldenText` of `src/lib/__tests__/golden-files.ts`.
- What: each line is one project and the digest of its markups. A markup is `renderToStaticMarkup(<Stage …/>)`, parsed, `outerHTML` of `[data-testid="camera"]`. Times: the middle of every hold (once with `wholeText`), and 0.25 and 0.75 of every move. Per project also one pose at 0.4 of its first transition, forward and backward, through the stage's own prop.
- Which: every stored project of `frame-areas/`, `use-cases/v2/` and `box-demos/`; every `uc-map-*` and `map-*` script, after loading the outlines they need (as `map-stage.test.ts` does).
- Tests: the count of lines is asserted as a minimum. Timeout 180 s. If it takes more than 40 s, take only 0.5 of each move for `use-cases/v2`, and say so in the file.
- Docs: none.
- Acceptance: passes twice without `-u`; a changed digit in `cameraView` makes it fail (then undo). The commit has no change outside tests.
- Parallel: no

### [x] P2.2 The shape as CSS variables
- Files: `src/components/stage-shape.ts` (create, D2). `src/app/globals.css`: D2 and `.stage-viewport`. `src/components/Stage.tsx`: the variables on `.stage-frame`, drawn and waiting; the canvas size only from CSS. `src/components/create/ReviewBoard.tsx`: `style={stageVars(project.frame)}` on its root.
- Tests: `stage-shape.test.ts`: both shapes, the ratio in lowest terms, `isPortrait` of a square is false. `stage.test.ts`: the variables of a 16:9 and a 9:16 project. `stage-shape-css.test.ts`: reads `globals.css`; the rules for `.stage-frame`, `.stage-canvas`, `.review-picture` contain no `16 / 9`, `1920px` or `1080px`; `:root` has the three defaults.
- Docs: none.
- Acceptance: check green. By hand: the player, *Enlarge* and the review at two window sizes look as before.
- Parallel: no

### [x] P2.3 The viewport in the stage
- Files: `packages/story-core/src/index.ts`: the four exports. `Stage.tsx`: D1 without the speaker. The file has 557 lines: move `restingBoxes` and what is new into `src/components/stage-view.ts`, and end with fewer lines than today. `Strokes.tsx`: prop `frame: Frame`.
- Tests: `stage.test.ts`: D3.2. `stage-viewport.test.ts` (projects built in the test with `assembleFreeStory` and `frame`): the viewport box of each row of *Numbers for tests*; the camera's transform uses the viewport's width (beside, no camera: scale 1; a camera of 576×540: scale 2); half-way between beside and content the box is 384, 0, 1536×1080; an anchored element is inside the viewport node; strokes have the viewport's size.
- Docs: none.
- Acceptance: check green, all goldens unchanged.
- Parallel: no

### [x] P2.4 The speaker placeholder
- Files: `src/components/SpeakerPlaceholder.tsx` (create, D5; exports `SpeakerPlaceholder`, `slotRadius`). `Stage.tsx`: layers by `outputLayers`, the speaker from the time or the pose (D1).
- Tests: `speaker-placeholder.test.ts`: place, size and opacity; name "Speaker" and no text; the viewBox of each shape; `slotRadius` is 0 beside, stacked, full and past the edge, 28 in a corner, between in a move; contrast of person to backdrop at least 3 in all six theme presets. `stage-speaker.test.ts`: the speaker comes after the viewport in the DOM; none for a story without staging nor at rest in `content`; the same markup at one time reached forwards and backwards; a pose equals the time with the same progress.
- Docs: `docs/product-modules/story/storyline-playback.md`: output, viewport and speaker in a short paragraph.
- Acceptance: check green, all goldens unchanged.
- Parallel: no

### [x] P2.5 Maps in a viewport
- Files: `src/components/map-view.ts`: `stillZoom(project, still, mapId)` uses `viewOf` and `zoomWidth`; `SeenStill.snapshot` is `Pick<Snapshot, 'id' | 'camera' | 'staging'>` or `Snapshot`; its other uses of `cameraOrFrame` go through `viewOf`. `marker-ink.ts`: the same, and `viewFrame` for `tiltPlane`. `TiltedMapFace.tsx`: prop `frame`. `Stage.tsx`: passes `shown` to both tilted faces. `tilt/tilted-path.ts` and `use-tilted-paths.ts` get their frame as a parameter; change them only if a caller still passes `project.frame`.
- Tests: `map-viewport.test.ts`: the project of `uc-map-001`, and of a tilted one, with `staging` beside left 60 put on one picture in the test: the map's paths are drawn, the tilted map's viewBox is 1152×1080, a zoom of beside and of content without cameras counts as the same zoom for names and flags.
- Docs: none.
- Acceptance: check green, all goldens unchanged. `grep "project.frame" src/components` finds only uses that mean the output; list them in the commit message.
- Parallel: no

### [x] P2.6 Test projects: the list, and the two split stories
- Files:
  - `packages/story-core/src/theme-presets.ts`, `index.ts`: `themePresetOf(theme: Theme | undefined): ThemePresetId | null`.
  - `src/components/speaker-demos.ts` (create, D9), starting with the two ids of this step.
  - `src/lib/server/frame-areas.ts`: `compileSpeakerStory`, `compileHandStory(id: HandAnswerId)`, `readFrameAreaAnswer` for both. `scripts/frame-areas.ts`: takes both lists; no argument compiles both. `src/app/api/frame-areas/route.ts`, `src/components/use-frame-area-answer.ts`, `Player.tsx`: `HandAnswerId`.
  - `src/lib/measure/measured-layout.ts`: D9.
  - `src/lib/__tests__/golden-files.ts`: skips `frame-areas/speaker/`.
  - `demo-stories.ts`: ids and stories, label as in D9. `story-sections.ts`: the group *With a speaker*, last in *Patterns*.
  - `frame-areas/speaker/speaker-split-content.*`, `speaker-split-corner.*`: D10, compiled with the script.
- Tests:
  - `src/lib/server/__tests__/speaker-stories.test.ts`, for each id: no faults; the stored project equals the compiled one; words in the file are those of D10; the layouts in order (a table in the test); length 20 to 40 s by `projectDuration`; the elements under *Stays* are seen in the pictures named there; each change of layout takes at least 0.8 s; in `over`, the seen boxes of all but the allowed elements keep 24 px from `keepClear`.
  - `src/components/__tests__/speaker-playback.test.ts`, for each id: every move at 0.5 seconds before, in and after draws without an error; step forward and back lands on the still with that still's slot; scrubbing into a change, on, and back gives the same markup (D8).
  - `measured-layout.test.ts`: the result keeps frame and theme of a stored speaker story; a reference story's result is as before. `theme-presets.test.ts`: `themePresetOf` for each preset, a changed colour, no theme.
  - `route.test.ts`, `use-frame-area-answer.test.ts`: one speaker id. `story-sections.test.ts`: +2 rows and versions here (112, 118); the group is last in *Patterns*. Adjust counts of demos in other tests only where they count all demos.
- Docs: `docs/product-modules/story/speaker-room.md`: section *Test projects* with the table of ids, what each shows and where it is.
- Acceptance: `pnpm --silent --filter @visual-flow/story exec tsx scripts/frame-areas.ts` prints `ok` for all and changes no `fa-*` file. By hand in the player: both stories, auto-play and step mode; no word is cut, nothing jumps.
- Parallel: no

### [x] P2.7 Test projects: open and close, camera under a corner
- Files: `frame-areas/speaker/speaker-open-close.*`, `speaker-over-camera.*` (D10); `speaker-demos.ts`, `demo-stories.ts`, `story-sections.ts`.
- Tests: the tables of P2.6 get both ids (114 rows, 120 versions). Also: in `speaker-open-close`, for p5 → p6 every element's seen box is the same at 0, 0.5 and 1; `saving` shows 0 until its line starts. In `speaker-over-camera` the slot is the same at every time, also while the camera moves.
- Docs: the table of P2.6.
- Acceptance: as P2.6. By hand: the first picture opens calmly, the shops fill in under no speaker, the corner covers only floor.
- Parallel: no

### [x] P2.8 Test project: vertical
- Files: `frame-areas/speaker/speaker-vertical.*` (D10); the three lists. `StoryViewer.tsx` or its styles only if controls do not fit under a vertical stage.
- Tests: the tables (115 rows, 121 versions); its project has `VERTICAL_FRAME`; *Measured here* keeps 9:16.
- Docs: the table of P2.6; US-SR-102 AC-3 ticked.
- Acceptance: as P2.6. By hand: the whole picture is in the window at 1440×900 and 1280×720, controls below it reachable.
- Parallel: no

**After P2.8: a look by the product owner.** The lead gives the links of the five stories and asks what to change. Work goes on with P2.9 meanwhile; what is asked for becomes a step before P2.14.

### [x] P2.9 Notes on the part that was meant
- Files: `src/components/create/picture-place.ts` (create, D6); `SelectionLayer.tsx` (prop `place`), `OneFrame.tsx` (gets `project`, passes the place), `ReviewBoard.tsx`, `NotePopup.tsx`, `BeforePicture.tsx`; `key-visual-still.ts` (D7).
- Tests: `picture-place.test.ts`: each row of the numbers as shares; a story without staging gives the whole output. `selection-layer.test.ts`: with a viewport at x 0.4, a click at 0.7 of the layer reaches the part at share 0.5; clicks outside the viewport and inside the slot give `null` and no hover; no parts: a click gives `null`, no tab stop; without staging today's cases pass unchanged. `note-places.test.ts`: the pop-up's part is measured in the inner box. `note-pins.test.ts`: pins are inside it. `before-picture.test.ts`: a base of the other shape keeps its own variables. `key-visual-still.test.ts`: a close-up of a beside picture is `content` with a 16:9 camera.
- Docs: `docs/product-modules/story/storyboard-review.md`: one sentence on the speaker's place.
- Acceptance: check green. By hand, with a storyboard whose stored `project.json` is replaced by a **copy in a new storyboard folder**: notes, pins and pop-up fit the parts, enlarged too. Delete that copy afterwards.
- Parallel: yes

### [x] P2.10 Thumbnails and lightbox
- Files: D4: `globals.css`; `KeyFrameRail.tsx`, `create/FrameTile.tsx`, `FrameBand.tsx`, `BandPlace.tsx`, `AllFrames.tsx`, `ScenePlaceView.tsx`, `CreateSceneItem.tsx`, `FrameStill.tsx`, `review/FrameCard.tsx`, `lab/gallery/KeyStills.tsx`, `StillLightbox.tsx`. `BandPlace` and `ScenePlaceView` have no project: they use the variables of `ReviewBoard`, and `BandPlace` gets `isPortrait: boolean`.
- Tests: `vertical-stills.test.ts`, per component: a 9:16 project gives the class and variables of D4, a 16:9 one today's classes with `still-shape` for `aspect-video`. `FrameCard`: `aspect-video` in both, `still-fit` only in 9:16. `StillLightbox`: the ratio in the width; next, previous and close as before.
- Docs: none.
- Acceptance: `grep -rn "aspect-video" src/components` finds only `FrameCard`, the lab and pages without a story. By hand: the player's rail, the key-frames page and its lightbox with `speaker-vertical`.
- Parallel: yes

### [x] P2.11 Stills for the judge
- Files: `src/components/lab/gallery/JudgeStill.tsx`: the wrapper has the project's design size (1920×1080 until it is loaded), the stage `!w-full`. `scripts/run-http.ts` or a new `scripts/still-size.ts`: `stillSize(project): { width: number; height: number }`. `scripts/judge-run.ts`, `scripts/round-judge.ts`: `page.setViewport` before the first still of a version, and the clip, from `stillSize`.
- Tests: `judge-still.test.ts`: both sizes. `still-size.test.ts`.
- Docs: none.
- Acceptance: check green. By hand: `/lab/gallery/still` of one gallery version is 1920×1080. No model call.
- Parallel: yes

### [x] P2.12 The inspector and the counts
- Files: D7: `src/lib/layout-words.ts` (create), `FrameDetails.tsx`, `lib/frame-layout.ts`, `lib/frame-motion.ts`, `lib/server/gallery.ts`, `scripts/run-briefs.ts`.
- Tests: `layout-words.test.ts`: every kind, side and corner. `frame-layout-motion.test.ts`: beside → content without cameras is `still`; the same with a camera that is closer is `zooms in`; bands of a 9:16 frame; today's cases unchanged. `gallery.test.ts`: a speaker picture has no picture faults.
- Docs: none.
- Acceptance: check green; the inspector shows the layout of each picture of `speaker-split-corner`, and no such line for `fa-agenda`.
- Parallel: yes

### [x] P2.13 The drift check in the story's own frame
- Files: `src/lib/measure/drift-dom.ts`: `isSeen` against the rect of `.stage-viewport`, else `.stage-frame`; words under the speaker of a `speaker` picture are not measured. `src/components/lab/drift/DriftStory.tsx`: width `designWidth / 3` (640 or 360) and that scale. `long-texts.ts` (`driftLabel`, `DriftStoryId`), `use-drift-source.ts`, `DriftCheck.tsx`: a button *Speaker stories* that runs the five.
- Tests: `drift-dom.test.ts`: a word outside the viewport but inside the frame is not seen. `drift-check.test.ts`: the button runs five stories. A portrait still is 360 wide.
- Docs: `docs/product-modules/story/text-and-fonts.md`: the drift check covers the speaker stories.
- Acceptance: by hand on `/lab/drift`: the twelve reference stories have the numbers of before; the five have no cut and no new drift. A cut is mended in the answer, then compiled again.
- Parallel: yes

### [x] P2.14 In the browser, and tuning
- Files: whatever the look shows. Expected: `MIN_LAYOUT_CHANGE_SECONDS` in `packages/story-core/src/staging/pace.ts`, durations in the five answers, the placeholder's colours. Corner sizes stay for P5.
- Do:
  1. **Before and after in 16:9** (D3.3): `fa-launch-review`, `beyond-slides`, `uc-map-009`, `boxes-open`, `verb-travel`; three stills and one moment inside a move each; at 1440×900 and 1920×1080. "Before" is a second worktree at the base commit of P2, on another port, removed afterwards. Stop only servers started for this.
  2. **Each test project**: auto-play; step mode forward and back; scrub slowly through every change; *Motion only*; one text edit. Look for a gap between viewport and speaker in `beside`, `stacked` and full moves, a stretched person, text that changes its lines in a visible jump, content that shows outside its room.
  3. Changes at 0.8 s, 1.0 s and 1.2 s: choose, and write the choice and why into the phase file.
  4. `/create` with a stored storyboard, the key-frames page and the gallery: as before.
- Tests: only for what is mended.
- Docs: `speaker-room.md`: US-SR-101 and US-SR-102 ticked as far as seen, status `InProgress`. `AGENTS.md`: a feature-map row *Room for a speaker* with docs, `packages/story-core/src/staging/`, the new files of this phase and tests. `docs/product-modules/story/README.md`: status line.
- **Done (2026-12-23), in Chrome:**
  - *Before and after:* the five 16:9 stories against a4a41b84 at both window sizes, three stills and two moments in a move each. 1,240 boxes, the largest difference 0 px. Screenshots are equal but for two colour values of `boxes-open`, off by 1 of 255. `/create`, the key-frames page and the gallery: all boxes equal at 1440×900 and 1000×700.
  - *Test projects:* the ten changes of layout, read every 0.02 s: no gap between viewport and speaker where both fill the output, no stretched person, no text that changes its lines. Auto-play, step mode forward and back, *Motion only* and one text edit work in all five.
  - *Drift:* the reference stories have the numbers of the base commit (414.8 / 413.9 px mean slack in both), so the difference to the 411.0 / 410.1 of plan TM is older than this plan.
  - *Not from this plan:* a rare warning about an id on the first load of the player (React hydration; also at the base commit), and the 404 of `/favicon.ico`, which the app never had. A step rests a few hundredths of a second after its stop, as before.
- **Time of a change: 1.2 s stays, and 0.8 s stays the least.** Peak speed over the picture, in output px per second:

  | Change | 0.8 s | 1.0 s | 1.2 s |
  |---|---|---|---|
  | beside ↔ content, the title | 2,425 | 1,940 | 1,616 |
  | beside ↔ content, the speaker | 2,726 | 2,181 | 1,817 |
  | stacked ↔ content, the speaker | 3,414 | 2,731 | 2,276 |

  At 0.8 s the title jumps 40 px from one frame to the next (60 a second), at 1.2 s 27 px. The product owner approved 1.2 s. In 9:16, where elements travel further, `speaker-vertical` takes 1.4 s and 1.6 s. The 0.8 s only lengthens an answer that asks for less, so it does not need to be the best value. P4 advises 1.2 s.
- Acceptance: no difference in point 1. Screenshots of the five projects, one per layout, kept outside the repository for the lead's report. `pnpm check` green.
- Parallel: no

## Risks and edge cases

- **Text that is laid out again changes its lines** when the room gets narrower. The projects use one-line titles and cards so it shows little. If it is visible, make the moving text shorter, not the move longer.
- **A step that arrives during a change of layout** (`reveal` right after another layout): the first element comes in while the room still widens. That is wanted; check that it does not cross the slot.
- **Slot over the edge:** beside → content moves the slot outside the output. `.stage-frame` cuts it off (`overflow: hidden`, as today); keep that.
- **Two stages of different shape on one page** (*Compare*, *before*, key-frames grid): each sets its own variables; never rely on inherited ones inside a list of several stories.
- **`!w-full` and `.still-fit`** both set the width with `!important`: `.still-fit` must have the higher specificity.
- **Rounded corner with `overflow: hidden` and a scaled canvas**: look for a light edge in Chrome at small sizes.
- **Goldens:** new files under `frame-areas/speaker/` must not enter them. If a golden changes, the step is wrong, not the golden.

## Deviations from the master plan

1. **Added P2.1**, a golden of the stage's markup before it is changed, and P2.5, P2.12, for readers P1 listed.
2. **Other order and numbers:** the test projects come right after the stage (P2.6 to P2.8), before notes and thumbnails. The master plan's P2.1 is here P2.3 to P2.5; P2.2 is P2.2; P2.3 is P2.6 to P2.8; P2.4 is P2.9; P2.5 is P2.10 to P2.13; P2.6 is P2.14.
3. **Files in `frame-areas/speaker/`**, not directly in `frame-areas/`, with a list of their own: `FRAME_AREA_IDS` is tied to the gallery and the parked section.
4. **Measured layout moved forward** into P2.6: the player lays a story out in the browser by default and would show the vertical one in 16:9.
5. **`speaker-open-close` has two content-only pictures more** (the shops), so there is something to stand still under the speaker at the end.
6. **`scripts/judge-run.ts` and `round-judge.ts`** are changed too: they fix 1920×1080 for their screenshots.
7. **`speaker` picture in review:** no parts can be selected; the frame can.
8. **The key-frames page keeps 16:9 cards** for vertical stories.

## Review

By `phase-reviewer` (opus). To look at closely: goldens unchanged since P2.1; every remaining `project.frame`, `1920`, `1080`, `16 / 9` and `aspect-video` in `src/`; the corner in all key pictures; notes on a picture with a speaker.

**Round 1 (2026-12-23): 0 blocking, 4 nits, fixed in P2.fix; 1 remark.**

1. A pale line at the right edge of a stage whose width has a fraction. The canvas took its scale from whole pixels. A story with a speaker, or in another shape than 16:9, now takes the exact width, and one pixel more when that has a fraction: the exact width alone left a fainter line, because the browser draws the stage up to the next whole pixel. Other stories keep their scale.
2. *No key frames yet* in a vertical story was 101 px wide in a small window. It is now at least 18rem wide, and not higher than its room.
3. The test of the time of layout changes also passed without any change. It now expects their number for each story.
4. The status and one title in this file.

Remark for the product owner, left as it is: in step 4 a vertical picture is small in a low window, for example 82×145 px at 1024×600. *Enlarge* is offered there.
