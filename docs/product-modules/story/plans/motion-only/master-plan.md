# Motion only in the story player: master plan

Plan folder: `docs/product-modules/story/plans/motion-only/` (this file is `master-plan.md`)
Status: done
Auto-merge: all automatically (answered 2026-12-21)

## Context and goal

When you review a story's animation, most of the playback is a still picture waiting for the speech to end. A 10 s line has about 1 s of motion. A new checkbox **Motion only**, in the row below the stage, plays the same story without those waits: the pictures animate in and move on.

## What it does

- **On**: every move plays at its authored speed. Each picture then stands for a short rest of **0.4 s**, so the eye can tell one picture from the next, and the next move starts.
- **Motion inside a picture is kept**:
  - A number that counts finishes its count (1 s), then moves on. The picture stands for at most 1.67 s.
  - A text that types itself keeps its typing speed. Typing takes 85% of its line, so the last 15% still stands.
  - Further speech segments of the same picture have no motion, so they are dropped.
- A picture never stands longer than it does today.
- **With a voice**, the story plays silently on estimated time, where moves have their authored speed, not stretched to the words. The timing and sound switches are hidden while it is on, and come back as they were.
- **Captions** are hidden while it is on, because they would only flash. Their checkbox is disabled and keeps its value.
- The time, slider and strip show the short version, with its real length. *Play all*, steps, jumps and Restart work as usual.
- Switching it pauses on the same picture, as the timing and layout switches do.
- Off by default. The choice carries over to the next story you open, until the page is reloaded.

## Scope

- In scope: the shared `StoryViewer`, so it appears in the player, the Script lab, the pattern gallery, and the studio's *Rough play* and animated draft.
- Out of scope: video export, a setting for the length of the rest, changes to stored stories.

## Approach

A pure function in the engine returns the project with short holds, the way `withoutVoice` returns it without a voice. The viewer plays that project. The clock, slider, strip and steps read the project's timeline, so they need no change. Skipping in the clock instead would make the time jump, and moving dashes and photos would jump with it.

## Execution

- Base: `dev`
- Branch: `feat/story-motion-only`
- Worktree: yes, `../VisualStory-motion-only` (the main folder has your uncommitted files, which stay untouched)
- Check: `pnpm check`
- Commits: Conventional Commits, one per step
- Pull request: one, as in `.claude/skills/ship-to-dev/SKILL.md`
- Merge: squash after green CI, after syncing with `dev`
- Checkpoints: blocking findings only
- Release: not part of this plan

## Phases

### P0 — Motion only

- Status: done
- Phase file: `P0-motion-only.md`
- Delivery: branch `feat/story-motion-only`, plan worktree, PR "feat(story): Motion only, playback without the waits for speech" into `dev`, one commit per step
- Detail: ready · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:

- **P0.1 Engine: `motionOnly(project)`**
  - New `packages/story-core/src/motion-only.ts`, exported from `index.ts`. Exports `MOTION_REST_SECONDS = 0.4` and `motionOnly(project: Project): Project`. Never changes its input.
  - Starts from `withoutVoice` (`voice/project-voice.ts`). Reads the holds from `resolveTimeline`.
  - Gives each beat its own speech segment (id from the beat id, empty text, explicit `durationSeconds`) and drops `moreSegmentIds`. A segment used by two beats can then have two lengths.
  - Length of a hold, with `first` = its first segment's seconds: the largest of the rest, `first` if the picture types, and `min(first, COUNTING_SECONDS / COUNTING_SHARE)` if it counts; never more than today's hold. Typing and counting count only the first time a snapshot is held, as in `timeline.ts` (`isShownBefore`). Constants come from `frame-sample.ts`.
  - Tests, `src/__tests__/motion-only.test.ts`: a long line becomes the rest; moves keep their length, also with `via`; counting ends at its value at an unchanged speed; typing keeps its speed; a return to a typed picture only rests; several segments; a shared segment; a scene join; a hold already shorter than the rest; a voice is removed; the input is unchanged; still pictures equal the original's.
- **P0.2 Player: the checkbox**
  - `StoryViewer.tsx`: the choice is part of `played`; `isOnVoice` is false while it is on, so the frame clock takes over and the audio pauses. The change handler follows `changeLayout` and uses `timeInOther` (`viewer-time.ts`). The timing and layout handlers compare outlines in the current mode.
  - New `MotionOnlySwitch.tsx`: a checkbox like *Captions*, tooltip "Plays the animation only: no voice, and no waiting for the speech".
  - New `use-motion-only.ts`: the last choice is kept outside the viewer, as in `use-sound-choice.ts`, but only read when a viewer opens. Several viewers on one page do not switch each other.
  - `ViewerControls.tsx`: the captions checkbox can be disabled.
  - Tests, `__tests__/story-viewer-motion-only.test.ts`: off by default; on shortens the total time; the picture stays the same in both directions; the sound pauses and its switches hide and return; captions hide and return; a step rests on the next key snapshot; a new viewer opens with the last choice.
- **P0.3 Docs**
  - `storyline-playback.md` (new section *Motion only*, code table), the `packages/story-core/AGENTS.md` file table, and the Feature map row *Story web player* in the root `AGENTS.md`.

## Verification

1. `pnpm check` passes.
2. In the browser, on the worktree's story app (its own port): play a story without a voice, one with a voice, one with a counting number and one with typed text, with the checkbox on and off. Check that motion looks the same and only the waits are gone.
3. Check steps, the slider, a jump on the strip, and switching while playing.

## Open questions

None.

## Progress log

- 2026-12-21: P0 in progress
- 2026-12-21: P0 in review; commits 24b46f4, 069696a, 7983f04 and the review fix; no blocking findings; checked in the browser
- 2026-12-21: P0 done with the merge of its pull request
