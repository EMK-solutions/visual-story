# P0 — Motion only

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

A checkbox **Motion only** in the story viewer plays a story without the waits for the speech. *What it does* in the master plan is the behaviour to build. Rules: root `AGENTS.md`, `packages/story-core/AGENTS.md` (pure functions of time, public exports through `src/index.ts`).

## Design

```ts
// packages/story-core/src/motion-only.ts
/** How long a picture stands when nothing in it moves. */
export const MOTION_REST_SECONDS = 0.4;
/** The project without the waits for its speech: no voice, and every hold as short as its own motion allows. */
export function motionOnly(project: Project): Project;
```

- Base: `silent = withoutVoice(project)`, `segments = resolveTimeline(silent).segments`. The holds, by `beatId`, give today's length and the first segment's seconds (`moreStartSeconds[0]`, else the whole hold).
- Per hold: `rest = MOTION_REST_SECONDS`; the first time its snapshot is held, `typing` in any state of the snapshot needs `first`, and `counting` needs `min(first, COUNTING_SECONDS / COUNTING_SHARE)`. The hold is `min(today's hold, max(of these))`.
  The engine types over `TYPING_SHARE` of the first segment and counts for `min(COUNTING_SECONDS, COUNTING_SHARE * first)` (`frame-sample.ts`), so these lengths leave the speed of both unchanged.
- Every beat of every scene gets a segment of its own: id `motion-only:<beatId>`, text `''`, explicit `durationSeconds`; `speechSegmentId` points to it and `moreSegmentIds` is removed. A joined beat has no hold; it gets the rest (its segment is never played, but must exist). `speech.segments` is the new list.
- Empty text means `captionAt` returns null.
- Viewer: `isMotionOnly` state. `isOnVoice = project.voice !== undefined && source === 'voice' && !isMotionOnly`. One helper gives the project a base plays as (`motionOnly(base)`, `base`, or `withoutVoice(base)`), used by `played`, `changeTiming`, `changeLayout` and the new `changeMotionOnly`, so outlines are always compared in the right mode.

## Steps

### [x] P0.1 Engine: `motionOnly`
- Files: `packages/story-core/src/motion-only.ts` (create); `packages/story-core/src/index.ts` (change): export both names.
- Tests: `packages/story-core/src/__tests__/motion-only.test.ts` (create; build small projects inline as `timeline.test.ts` does): a 10 s line becomes the rest; moves keep their length, also with `via`; a count has the same `counted` at the same seconds into the hold as in the original and reaches its value before the hold ends; typing has the same `letters` at the same seconds; a return to a typed picture only rests; several segments; one segment used by two beats with different needs; a scene join; a hold already shorter than the rest stays; a voice is removed; the input is unchanged (deep-frozen or compared with a clone); the state of the elements in the held pictures equals the original's.
- Acceptance: story-core test, typecheck and lint pass.
- Parallel: no

### [x] P0.2 Player: the checkbox
- Files, in `apps/story/src/components/`:
  - `use-motion-only.ts` (create): `useMotionOnly(): [boolean, (isOn: boolean) => void]`. State of this viewer, opened with the last choice made on the page (kept in the module, written only by the setter). Other open viewers do not change.
  - `MotionOnlySwitch.tsx` (create): label and checkbox styled as *Captions* in `ViewerControls`, text "Motion only", title "Plays the animation only: no voice, and no waiting for the speech".
  - `ViewerControls.tsx` (change): optional prop to disable the captions checkbox, with a dimmed label.
  - `StoryViewer.tsx` (change): as in Design. While on: `TimingSwitch`, `SoundSwitch` and `Captions` are not drawn; the captions checkbox is disabled and keeps its value. Switching pauses on the same picture through `timeInOther`. The `<audio>` element stays mounted. Update the component's doc comment. The switch stands first among the children of `ViewerControls`.
- Tests: `__tests__/story-viewer-motion-only.test.ts` (create; set-up as in `story-viewer-voice.test.ts`): off at first; on shortens the total time to `projectDuration(motionOnly(...))`; the same key snapshot in both directions; the sound pauses, the timing and sound switches go and return with their value; captions go and return; → rests on the next key snapshot; with estimated time chosen before, off returns to estimated time; a new viewer opens with the last choice (reset it at the end of each test).
- Acceptance: story test, typecheck and lint pass; existing viewer tests are not changed.
- Parallel: no

### [x] P0.3 Docs
- Files: `docs/product-modules/story/storyline-playback.md` (section *Motion only* after *Playing with a voice*; code table), `packages/story-core/AGENTS.md` (file table), root `AGENTS.md` (Feature map row *Story web player*: code and tests).
- Acceptance: the docs say what the code does.
- Parallel: no

## Risks and edge cases

- Interim snapshots rest 0.4 s too.
- The playhead must not lie past the end after switching to the short version.
- Page-wide choice and server rendering: the first render on the server is always off.

## Deviations from the master plan

None.

## Review

Round 1 (range `origin/dev..069696a`): no blocking findings.

- nit, fixed: the controls moved when *Motion only* was clicked, because the caption band went. The band now stays, empty.
- nit (`plan`), open, for the user: with *Play all* off, a step into a picture with several speech segments that counts or types no longer plays that motion (2 stories). Documented in `storyline-playback.md`.
