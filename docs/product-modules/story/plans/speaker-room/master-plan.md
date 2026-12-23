# Room for a speaker (RS): master plan

Plan folder: `docs/product-modules/story/plans/speaker-room/` (this file is `master-plan.md`)
Status: done
Auto-merge: automatically (product owner, 2026-12-23): the one pull request merges after bringing in `origin/dev`, `pnpm check` and green CI

## Context

Authors want animations that share the picture with a talking head. Video is not supported yet, so this plan makes the **animated part** and a **placeholder** for the speaker. The speaker can stand beside the animation (16:9), above or below it (9:16), or on top of it.

Added by the product owner (2026-12-23): **the layout can change during a story, and the change is animated.** Examples: speaker left and content right becomes content only or speaker only, and back; a speaker on the left shrinks into a bottom corner. Existing projects stay as they are. New **test projects** show the capability.

What the check of 2026-12-23 found:

- `Project.frame` exists, and layout, camera and most checks read it. Free scenes still fix 16:9: the literal in `free/assemble.ts`, and `DEMO_FRAME` three times in `free/helpers.ts`. The guides, the player's CSS and the thumbnails fix it too.
- The 12 reference stories, laid out again for 1152×1080, 1080×960 and 1080×1152, all assembled, but none came out without faults. So **a picture is generated for its layout, not reflowed** (as decided on 2026-12-19, TM P9).

## Scope

| In scope | Not in this plan |
|---|---|
| Stories in 16:9 and 9:16; a speaker layout per picture; animated changes between layouts | Video upload and playback, transparent video, video export |
| Five or more hand-written test projects in the player | Any change to existing projects |
| Free scenes (spec v3, key frames) | Spec v2, the verb scripts and the Script lab: they stay 16:9 |
| Studio: shape and layout for the story, another layout per scene | The model choosing layouts; a change of layout inside a scene in the studio (the engine allows it) |
| Guides and checks per layout; vertical timeline | Reflow of an existing story; square and 4:5 |
| Speaker as **a rectangle to keep clear** | **Elements that follow the speaker's hands**: designed for (see *Later*), not built |

## Design

### 1. One output frame, a layout per picture

- `Project.frame` is the **output**: the whole picture, 1920×1080 or 1080×1920. Its meaning for existing projects is the same.
- `Snapshot.staging` says how that picture shares the output with the speaker. Omitted: `content`, the animation fills the frame, as today. (`Snapshot.layout` is taken by grids.)

```ts
// packages/story-core/src/staging/types.ts
type Staging =
  | { kind: 'content' }                                                    // no speaker
  | { kind: 'speaker' }                                                    // the speaker only
  | { kind: 'beside'; side: 'left' | 'right'; share?: 60 | 70 }            // share: the animation's, in %
  | { kind: 'stacked'; speaker: 'top' | 'bottom'; share?: 50 | 60 }
  | { kind: 'over'; corner: 'bottom-left' | 'bottom-right' };
```

`stagingBoxes(staging, frame)` turns it into output boxes. The **viewport** is where the animation shows; the **slot** is where the speaker is:

| Staging | Viewport | Slot |
|---|---|---|
| `content` | the whole output | none |
| `speaker` | the neighbour picture's, covered | the whole output |
| `beside` (16:9) | 1152×1080 (60%, default) or 1344×1080 | the other side |
| `stacked` (9:16) | 1080×960 (50%, default) or 1080×1152 | above or below; below by default |
| `over` | the whole output | a corner: about 28% of the width in 16:9, 45% in 9:16; to tune in P5 |

A picture's camera has the shape of its viewport. Without a camera it shows the viewport's size at scale 1, so readable floors keep their meaning. The animation is cut off at the viewport.

### 2. Changes of layout

A change of layout is part of the ordinary move between two snapshots, not a new kind of transition. Viewport, slot, camera and elements share the move's progress and curve, so they never drift apart. Going back is the same move the other way.

| Change | What is seen |
|---|---|
| `beside` ↔ `content` | The slot slides out over its edge while the viewport widens |
| `beside` or `stacked` ↔ `speaker` | The slot grows over the animation, which stays still under it |
| `beside` ↔ `over` | The slot shrinks into the corner while the viewport widens; by default the corner on the speaker's own side, so it does not cross the content |
| `content` ↔ `over` | The slot grows and fades in, in its corner |
| `over` ↔ `speaker` | The corner grows to the whole picture |
| `content` ↔ `speaker` | The speaker fades over the whole picture |

- The scale comes from the viewport's width and the camera's width at that moment. Elements move from their old place to their new one as in any move.
- The speaker is drawn as a cover-cropped picture, so a slot of changing shape never stretches a person.
- The output behind both has the stage colour, so no hole shows. It is seen for a moment in moves to or from `over`, and when the speaker changes sides.
- A change of layout takes at least about 0.8 s (to tune in P2).

### 3. One way to ask

`stateAt` returns `viewport` beside `camera`. Checks and the player ask for the frame of a picture or a moment with `viewportOf(project, snapshot)`; they no longer read `project.frame` as "what the camera fills". For the speaker they ask:

```ts
speakerAt(project, timeSeconds): { slot: Box; opacity: number; keepClear: Box[] } | null
```

The answer already changes with time, because layouts do. The player draws an ordered list, `outputLayers(project)`: today `[animation, speaker]`.

### 4. Later: elements in the speaker's hands (not built now)

Example: the speaker stands fairly still and opens a palm, and an icon appears above it.

| What it needs | What this plan leaves ready |
|---|---|
| A silhouette to avoid instead of a box | `keepClear` is a list, separate from `slot`; only `speakerAt` would change |
| Hand positions over time | `speakerAt` answers for a time; it would also return named points, such as `right-palm` |
| An element that sits on a palm | `Element.anchor` has `"view"` (still on screen while the camera moves); a speaker point becomes a second anchor, placed by the same code (`anchor.ts`) |
| Elements in front of the speaker, others behind | `outputLayers` is an ordered list; an animation layer can be added above the speaker |
| A speaker who fills the picture, with elements around | A further `Staging` kind |

No unused fields, kinds or layers are added now. ADR-015 records this table.

### 5. Test projects

Hand-written spec v3 answers in `apps/story/frame-areas/`, assembled without faults, shown in the player as the group *With a speaker*:

| Project | Shows |
|---|---|
| `speaker-split-content` | Speaker left with content → content only → speaker left again |
| `speaker-split-corner` | Speaker left → bottom-left corner → speaker left |
| `speaker-open-close` | Speaker only → beside → content only → speaker only |
| `speaker-vertical` | 9:16: stacked → content only → stacked → corner |
| `speaker-over-camera` | Speaker in a corner while the camera zooms and pans; the corner stays clear |

They come before the studio and before any paid model run.

### 6. Studio and generation

- **The story** has a shape (16:9 or 9:16) and a usual layout, in *Brief*. **A scene** may have another layout, in *Script*. So layouts change where scenes meet.
- The author decides, code writes it: the model is told each scene's layout, and `staging` is set on the scene's snapshots after the answer is read. One snapshot used in scenes of different layouts is a fault.
- A scene whose layout changed counts as *Script changed*, so it is ticked and made again; the others are kept. Only a change of **shape** needs all scenes again, and Create says so.
- Updates and *Apply new look* keep the layouts of their base version.
- The guides get slots for sizes and camera shape, and a section per layout in use. For a 16:9 story of `content` only, the composed guides stay **byte-identical**, proved by a test.

### 7. Checks

- Every size, space and camera check measures a picture in its own viewport.
- `over`: content that covers more than 2% of its own box with `keepClear` is a fault. Backdrops may lie under the speaker, and elements may pass under it while moving. The coverage check leaves the kept-clear place out on both sides; the empty-band check counts it where nothing could stand beside it.
- `speaker`: the picture may be empty.
- "zoom-in" and "zoom-out" hints compare **scale**, not camera width: a narrower viewport is not a zoom.

## Execution

- Base: `dev` (`origin/dev`) · Branch: `feat/speaker-room` · Worktree: yes, `../VisualStory-speaker-room`
- Check: `pnpm check`
- Commits: one per step, Conventional Commits, e.g. `feat(story): … (RS P1.2)`
- Pull request: **one for the whole plan**, "feat(story): room for a speaker (RS)", opened after P6. No pull request between phases
- Before merging: bring in `origin/dev`, `pnpm check` again, green CI. Merge: squash, then delete the branch
- Checkpoints: blocking findings, blocking questions, and paid model calls beyond the agreed cap
- Release to `main`: a separate request

Phases run one after another on the branch. Each ends with a green check and a review of its own commits.

## Phases

### P0 — Decision and docs

- Status: done · Phase file: `P0-docs.md`
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions: none

Steps:
- P0.1 Master plan; ADR-015 *Speaker layouts per picture* with the *Later* table; row in `architecture-decisions.md`
- P0.2 Product doc `docs/product-modules/story/speaker-room.md` (layouts, changes, user stories, acceptance criteria); links in the story README, `roadmap.md` (S1, *Other aspect ratios*) and `model.md` (Frame, Snapshot)

### P1 — Engine: layouts and their changes

- Status: done · Phase file: `P1-engine.md`
- Detail: ready · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P1.0 Golden record of today's playback and faults of every stored story, committed before any engine change
- P1.1 `staging/types.ts`, `staging/boxes.ts`; `Snapshot.staging` in `types.ts` and `validate.ts` (`beside` only in 16:9, `stacked` only in 9:16)
- P1.2 `viewportOf`, and the viewport in `camera.ts` and `timeline.ts` (`moveCameras`, `cameraAt`, `blendSnapshots`, `stateAt`)
- P1.3 `staging/speaker.ts`: `speakerAt` with the changes of section 2, and `outputLayers`
- P1.4 Free scenes: `staging` in an answer's snapshots and the output frame as an option of `expandFreeScene`, `assembleFreeProject`, `assembleFreeStory` and `assembleKeyFrames`; `DEMO_FRAME` only as the default; areas laid out in the viewport
- P1.5a Still and motion checks in the viewport: `design-faults`, `still-faults`, `motion-lint`, `lint`, `drawing-contrast`
- P1.5b Key frames: `checks`, `compare`, `parts`, `part-change`, and the three app files that compare cameras
- P1.5c Frame labels, `maps/tilt.ts`, voice arrivals
- P1.6 Tests: existing stories give the same states and faults; every pair of layouts in both directions has no jump at the start or end, and no gap or stretch between

### P2 — Player and test projects

- Status: done · Phase file: `P2-player.md`
- Detail: ready · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P2.1 Golden record of what the stage draws today
- P2.2 The story's shape as CSS variables (`--stage-ratio`, `--stage-width`, `--stage-height`)
- P2.3 The viewport in the stage, which cuts off the animation
- P2.4 `SpeakerPlaceholder.tsx` (a quiet silhouette, no words)
- P2.5 Maps in a viewport
- P2.6 Test projects in the group *With a speaker* of *Patterns*, laid out in their own frame: `speaker-split-content`, `speaker-split-corner`
- P2.7 `speaker-open-close`, `speaker-over-camera`
- P2.8 `speaker-vertical`. **The product owner sees the five stories here, before the studio is built.** Work goes on meanwhile; changes asked for become a step before P2.14
- P2.9 Selection layer, pins, pop-up, before picture and close-ups on the viewport
- P2.10 Thumbnails and lightbox
- P2.11 Judge stills at the output's size
- P2.12 Inspector and counts
- P2.13 Drift page in the story's own frame
- P2.14 Browser check of every test project, tuning of the 0.8 s, docs

### P3 — Studio

- Status: done · Phase file: `P3-studio.md`
- Detail: ready · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P3.0 Golden record of today's requests and version records
- P3.1 `settings.format` (shape, usual layout) and an optional `staging` per scene in the document; the layouts in a version's input record (`input.layout`)
- P3.2 Engine: write layouts onto an answer, comparison across shapes, two small findings from the P1 review
- P3.3 Create and animated draft with layouts, and a *Layouts* block in the request
- P3.4 Updates, scene runs, *Apply new look*, estimates, a change of shape
- P3.5 Scene states: a changed layout ticks its scene
- P3.6 *Format* in Brief. Preview before the commit
- P3.7 *Layout* in Script and in the scene list. Preview before the commit
- P3.8 A changed layout or shape in *Create* and *Review*. Preview before the commit
- P3.9 *Compare* between shapes and layouts. Preview before the commit
- P3.10 Browser check with hand-written answers, docs

### P4 — Generation for beside and stacked

- Status: done · Phase file: `P4-generation.md`
- Detail: ready · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P4.1 Timeline diagram with `"direction": "down"`, as `flow` has
- P4.2 Slots in `mixed/v3/core.md` and `key-frames.md` for frame, camera and layouts, filled in `composeL0Guide`; byte-identical for 16:9 without a speaker
- P4.3 `mixed/v3/layouts/`: `intro.md`, `beside.md`, `stacked.md`, `vertical.md`; every example checked by the engine
- P4.4 `changes*.md` for stories with several layouts, and a shorter *Layouts* block in the request
- P4.5 Faults for narrow and tall pictures say one thing more, so that a model can repair them
- P4.6 An optional `layout` in the bodies of `storyboard-agent` and `v3-agent`; `--shape` and `--layout` in `mixed-run`
- P4.7 `storyboard-round` with layouts, the brief of the P6 trial (free dry run), docs

### P5 — Speaker over the animation

- Status: done · Phase file: `P5-over.md`
- Detail: ready · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P5.1 Engine: `keepClearFaults` through `speakerAt` for pictures at rest (more than 2% of an element, or deeper than 24 px both ways; a ground drawing by its words and shapes); coverage and empty bands as in section 7
- P5.2 Guide: `over.md` with an example per shape, and their place in `guide-layouts.ts`
- P5.3 Browser look at the corner, free dry run of the trial brief, docs. Slot sizes stay

### P6 — Trial and close

- Status: done · Phase file: `P6-trial.md`
- Detail: ready · Review: opus · Implementer: sonnet
- Blocking questions: none. Answered by the product owner, 2026-12-23:
  1. Trial cost: up to USD 3. Two scripts, each as storyboards in beside, stacked, over, and one with a change of layout, plus two animated drafts.
  2. Buttons of vertical apps (roughly the top 14% and bottom 35% of the picture): after the trial, "leave it as is for now". How to add it later is in [`speaker-room.md`](../../speaker-room.md#not-covered).

Steps:
- P6.1 Trial, with a report in `test-plans/speaker-room-trial.md`: faults left, rounds, cost, stills
- P6.2 Fixes to the guides and checks from the trial, within the cap
- P6.3 Docs, statuses, the feature map in `AGENTS.md`, ADR-015 accepted; then the pull request

## Verification

- `pnpm check` after every phase. Tests prove that existing projects and the 16:9 `content` guides are unchanged.
- In the browser (`pnpm dev:story`): play the five test projects in auto-play and step mode, forward and back. No jump, no gap, no stretched speaker, and nothing of the world outside the viewport.
- In `/create`: pick a shape and layouts, open a storyboard, play it, select a part and write a note, change a scene's layout and make only that scene again.
- Trial target: at least 7 of 8 storyboards finish without faults in the usual three rounds, and nothing lies under the speaker in any key frame.
- The product owner looks at the test projects after P2 and at the trial stories after P6. That is the real test of whether they look good.

## Risks

- **Changes of layout touch the timeline**, the core of playback. So P1 proves existing stories unchanged, and P2 shows the result before anything builds on it.
- **Elements must be laid out again at a change.** A dense picture that goes from 1920 to 1152 wide can look restless. The test projects show how much can move at once, and the guide takes its advice from them.
- **Stacked is tight.** 1080×960 holds about half of what a 16:9 frame does. If stories look crowded, 60% becomes the default.
- **One large pull request.** Reviews run per phase, and the branch takes in `dev` after each phase to keep conflicts small.

## Open questions

None that block the plan.

## Progress log

<!-- one line per phase event -->
- 2026-12-23: approved by the product owner, with animated changes of layout and test projects added; merge automatically; trial up to USD 3.
- 2026-12-23: P0 done. P1 being planned.
- 2026-12-23: P1 planned; its deviations accepted by the lead (golden record first, P1.5 in three commits, `content` ↔ `speaker` added, elements move in step with a viewport that changes size). P1 started.
- 2026-12-23: P1.0 to P1.6 built (51baed43 to 89ee1458), stored stories unchanged; in review. P2 planned, its deviations accepted by the lead (test projects before notes and thumbnails, files in `frame-areas/speaker/`). P2 started.
- 2026-12-23: P1 done. Review: two blocking findings fixed in 65e77137, the second round clean with two nits (one to P3, one to look at in P6). P2.1 to P2.4 built (bb36f9b7 to e39f12d9).
- 2026-12-23: P3 planned; its deviations accepted by the lead (golden record first, eleven steps, layouts of a version only in its input record, no paid run with a speaker or in 9:16 before P4). It starts after P2.
- 2026-12-23: P2.5 to P2.8 built (81046c0f to e09e29d1). The product owner watched the five test projects: "Looks good", no changes asked for. P2.9 to P2.13 in progress.
- 2026-12-23: P2 done. Review: 0 blocking, 4 nits fixed in 21152950. `pnpm check` green; existing stories compared in the browser with a4a41b84: 1,240 boxes, 0 px difference. P3 started.
- 2026-12-23: P4 planned; its deviations accepted by the lead (seven steps, timeline first, `layout` in two routes for the runners). Expected cost of the P6 runs: USD 1.5 to 2.4. It starts after P3.
- 2026-12-23: P3.0 to P3.7 built; *Format* and *Layout* approved by the product owner ("Keep them"). P4.1 to P4.3 built (f4c94861, 500407ff and the next one). P5 planned; its deviations accepted by the lead (valid grids with an empty cell, a finer 2% rule, no change of slot sizes). It starts after P3 and P4.
- 2026-12-23: P4 built; review: 1 blocking (stacked advice gave figures that are too small), 11 nits, being fixed. The cap of USD 3 holds over all rounds of the trial. P5.1 and P5.2 built (468588b0, e52f279d).
- 2026-12-23: P4 done (review rounds 1 and 2 fixed in ed4c3432 and 3ec1f6e7). P5 review: 5 blocking, fixed in 213a9df3, re-review running; D1, D2 and D4 made stricter by the lead. P3.8 to P3.10 built; *Create*, *Review* and *Compare* approved by the product owner ("Keep them"); `pnpm check` green; review running.
- 2026-12-23: P3 done (review: 0 blocking, 4 points fixed in 1da18389, `pnpm check` green). P5 done after three rounds of fixes (213a9df3, 95978d9c, e92e4d97); the third was the lead's decision, a tried change of one rule. P6 started.
- 2026-12-23: P6.1 and P6.2 done: trial (8 of 8 storyboards and 2 drafts without faults), four fixes (d6c8903f, 388964e9, 39214054, ee8b5c76), repeat; USD 2.10 of 3 in all. Report: `test-plans/speaker-room-trial.md`.
- 2026-12-23: P6 reviewed (2 blocking fixed in 06528d8b, 3 nits left in the phase file). Pull request EMK-solutions/visual-story#103.
