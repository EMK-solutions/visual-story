# Storyboard review, one frame at a time (SR): master plan

Plan folder: `docs/product-modules/story/plans/storyboard-review/` (this file is `master-plan.md`)
Status: done
Auto-merge: automatically (user, 2026-12-22): the one pull request merges at the end, after syncing `origin/dev`, `pnpm check` and green CI

## Context

Step 4 of the Storyboard studio is there to collect the author's feedback, but it shows every detail at once. The first frame starts 1450 px down the page and is 378 px wide, and a frame takes one note that cannot say which part it means.

The product owner chose alternative A on 2026-12-22: one large frame that is also the player, a band of frames on the left, one panel with tabs on the right, and notes on a selected part. The spec with user stories and criteria is [storyboard-review.md](../../storyboard-review.md); the mock-up is https://claude.ai/artifact/1bqcfNWQnwpkPEmsUf7juo.

## Scope

- In scope: everything in the spec, US-SR-001 to US-SR-004. The four choices it marks "to be confirmed" are taken as written: a summary before an update, *Approve all frames* skips frames with notes of their own, *Compare* stays, *All* replaces *Sheet* and *Grid*.
- Out of scope: direct edits of a part (the next plan; the selection is built to carry them), a code check that only the selected part changed, scene groups, notes on animated drafts, an update that sends back only the changed frames instead of the whole storyboard (user, 2026-12-22: a separate plan; roadmap), any change to `StoryViewer`'s other users (lab, gallery, player).

## Design decisions

1. **A note has a reach and, optionally, an example.** `scope` and `target` keep their meaning (what may change). New optional field on `StoryboardNote`: `on: { frameId, part?: { kind: 'area' | 'element', id } }`, where it was written. "Orange border", written on a card and applied to the scene, is `scope: 'scene'` with `on` naming the card.
2. **Several notes per place.** A new note gets a random id. Old notes, their ids and old update records still read. Block notes stay one per block, through today's `withNote`, which the test-round runner also uses.
3. **Parts come from the stored project**, from `Snapshot.areas` and `parentId`. No new model output and no new files. An element in no area hangs directly under the frame.
4. **The model is told the part, code checks whole frames.** `fixedInputOf` stays as it is. The request adds the part to the note's place, in ids of the model's own answer.
5. **An ignored note is shown, not resent.** With several notes on a frame, the check "the frame changed" can hide one that was ignored. When the part of a note came back exactly the same and the model did not list the note, the *Update* tab says **"Check: this part looks the same"** instead of *Applied*. It is no fault, because a note can be carried out by moving a neighbour, and a resend is paid.
6. **The studio gets its own player hook**, built on `useStoryClock` (`playTo`), `storylineOutline`, `nextStop` and `stopTime`, with `Stage` and `Captions`. `StoryViewer` is not changed; animated drafts still open in it.
7. **Selection is a layer over `Stage`**, shown only on a still. `Stage` is not changed.

## Execution

- Base: `dev`
- Branch: `feat/storyboard-review`, one branch for all phases
- Worktree: yes, one: `../VisualStory-storyboard-review`, made with `git worktree add -b feat/storyboard-review ../VisualStory-storyboard-review origin/dev`. `apps/story/storyboards/` is git-ignored and per checkout, so it is **copied** there for checks and the trial. Notes written in the trial stay in that copy
- Check: `pnpm check`
- Commits: one per step, `type(story): <what> (SR P<n>.<k>)`, body says why
- Pull request: **one**, opened as a draft after P0: `feat(story): storyboard review, one frame at a time (SR)`; body: summary, changes, test plan, the Claude Code footer. Updated after each phase, marked ready after P5
- End of each phase, in this order: `pnpm check` → review of the phase's commits → fixes → merge `origin/dev` into the branch → `pnpm check` → push → CI on the draft green
- Roles: this session leads; `phase-planner`, `phase-implementer`, `phase-reviewer`, `pr-runner` do the work. One step at a time
- Merge: once, at the end, as the auto-merge answer says; synced with `origin/dev`, green CI, `gh pr merge --squash --delete-branch`
- Checkpoints: blocking findings, and **the trial after P3**
- Release: to `main` is a separate request

All phases share the branch, the worktree and the pull request, so *Delivery* is not repeated below.

## Phases

### P0 — Docs and decisions

- Status: done · Phase file: `P0-decisions.md`
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions: none

Steps:
- P0.1 Bring the spec and the two linking docs from the main checkout (`storyboard-review.md`, `storyboard-studio.md`, `README.md` in `docs/product-modules/story/`), with this plan as `master-plan.md`. Mark the four choices in the spec as decided. After the push, and only when the branch holds the same content, restore the three files in the main checkout, so `dev` can be pulled there.
- P0.2 ADR-012 "Notes on parts of a frame" (decisions 1 to 5) and its line in the ADR index; *Check* added to the *Update* states in the spec; roadmap line *Direct edits* points to this selection.
- P0.3 Draft pull request.

### P1 — Parts and notes

- Status: done · Phase file: `P1-parts-and-notes.md`
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P1.1 Engine: `packages/story-core/src/key-frames/parts.ts`. The tree of a frame (area → group → element) with a name for people and a box in the view; the way in and out of a part; only parts that are seen. Tests `key-frames-parts.test.ts`: nested cards, elements in no area, a camera that is not the whole frame, engine-made backdrops left out, a tilted map as one part.
- P1.2 Document: `on` in `StoryboardNote` and its schema (`lib/storyboard-doc.ts`); `addNote`, `changeNote`, `removeNote`, `notesReaching(frame)` in `lib/storyboard-notes.ts`, immutable. Tests: old documents and update records read; two notes on one part; a changed reach; the limits of 200 and 2000 notes are named to the author.
- P1.3 Update: `UpdateNote` carries the part; `notePlace` names it (`update.ts`); `updateRequestOf` keeps the order of several notes; a line in the request says that a part of a scene or story note is an example. Tests in `key-frames-update.test.ts`, `storyboard-update.test.ts`; with no `on`, the request is word for word today's.
- P1.4 *Check*: whether a note's part came back the same, from `compareKeyFrames`; kept on the version's update record as an optional field. Tests: one of two notes ignored, a neighbour moved, a part removed.

### P2 — The page

- Status: done · Phase file: `P2-page.md`
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps (in `apps/story/src/components/create/`):
- P2.1 Full width for step 4 with a limit on large screens; one top bar with name, steps, version menu, *Compare* and *Update storyboard*. The frame's size follows the window's height too, so nothing scrolls at 1440 × 900 or 1280 × 720.
- P2.2 `use-review-playback.ts`, `ReviewFrame` and its *Enlarge*: play, step, time line, caption; *Pause* finishes the move; the shown frame can be read and set. Tests for pausing in a hold, in a move, in the first and in the last move.
- P2.3 `FrameBand`: scenes that fold, states per frame and per folded scene, follows the player. *All* (`AllFrames`): the grid with the same states, a click opens the frame.
- P2.4 `ReviewPanel` with tabs *Notes*, *Script*, *Motion*, *Blocks*. *Notes* holds today's note boxes (frame, scene, story) for now; *Blocks* shows those of the frame, and *Show all* today's `BuildingBlocksPanel`.
- P2.5 `ReviewBoard` puts the page together (P2.2 to P2.4 add parts that are not on the page yet). Animated drafts, *Compare*, loading and failed versions and the progress of a run work in the new page.
- P2.6 Preview: checked in the browser with hiring-steps and planning-board, at both window sizes; screenshots to the user.

### P3 — Select and write notes

- Status: done · Phase file: `P3-select-and-note.md`
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P3.1 `SelectionLayer`: hover, click, click again goes in, *Esc* goes out, empty space selects the area; the same by keyboard, without a clash with the player's arrow keys and Space. Off while playing.
- P3.2 The note editor: the path of the selection, the text, *Applies to*, the line that names the frames that may change and the approved ones that stay. Saved as typed; an empty note is not kept.
- P3.3 The list in three groups (*This frame*, *All of this scene*, *Whole story*) and the pins; a click selects the part. A click on a scene's title in the band selects the scene.
- P3.4 The same in *Enlarge*, with the note as a pop-up beside the part.
- P3.5 Preview: the user's own notes on hiring-steps written again, on parts; screenshots.

**Trial.** Execution stops here. The page can be watched, noted on and updated (with today's button and result panel). The user tries it in the worktree's app; findings become fix steps of P3, or change P4 before it starts.

### P4 — Approve, update and check

- Status: done · Phase file: `P4-approve-update.md`
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P4.1 *Approve frame* in the panel; *Approve all frames* in a scene's menu, skipping frames with notes of their own and naming them, and *Take back approvals*. Notes on something that is no longer in the version are listed with *Delete*.
- P4.2 The summary before an update: the notes sent, the frames that may change, the frames that stay; a confirm starts the run. The words-changed and no-notes reasons of today's `UpdateBar` stay. Progress in the top bar, notes read-only meanwhile.
- P4.3 The *Update* tab: *Applied*, *Partly applied*, *Not applied*, *Check*; open once per new version, *Got it*, then in the version menu.
- P4.4 The band marks the frames that changed or are new. *Hold to see before*: the same frame in the version it was made from, by pointer and by key; a frame that is new says so.
- P4.5 Preview, with a stored update version (no model call); screenshots.

### P5 — Clean up and close

- Status: done · Phase file: `P5-close.md`
- Detail: needed · Review: opus (the whole branch against `origin/dev`) · Implementer: sonnet
- Blocking questions: answered (user, 2026-12-22): no paid run. How the model answers change notes will change in a separate plan (only the changed frames come back), so AC-SR-003-4 stays open here.

Steps:
- P5.1 Remove what nothing uses any more (`SceneRows`, `FrameRow`, `FrameReview`, `FrameGrid`, `RoughPlay`, `ViewToggle`, `BoardControls`, `UpdateBar`, `UpdateNotesPanel`, `StoryboardBoard`, `scrollToFrame` in `block-links.ts` with its fallback in `BlockTile`, step 4 in `StepNav`), each after a search for its users; move their tests' cases that still hold.
- P5.2 AC-SR-003-4 marked open in the spec, with the reason and the plan that will test it (no model call here).
- P5.3 Docs: criteria with their tests and statuses in the spec, the *Step 4* part of `storyboard-studio.md`, the story `README.md`, `packages/story-core/AGENTS.md`, the feature map in the root `AGENTS.md`.
- P5.4 Review of the whole branch, fixes, sync, pull request marked ready.

## Critical files

- Engine: `packages/story-core/src/key-frames/` (`update.ts`, `compare.ts`, `sheet.ts`, new `parts.ts`), `nesting.ts` (`resolveWorldStates`), `outline.ts`
- Data and route: `apps/story/src/lib/storyboard-doc.ts`, `lib/storyboard-notes.ts`, `lib/server/storyboard-update.ts`
- Page: `apps/story/src/components/create/` (`StoryboardStudio`, `StudioWorkspace`, `ReviewStep`, `VersionBar`, `review-actions.ts`, `board-review.ts`), `src/app/globals.css` (`.stage-frame`)
- Reused as they are: `Stage`, `Captions`, `use-story-clock.ts`, `CompareView`, `BuildingBlocksPanel`, `use-create-run.ts`, `use-storyboard-version.ts`

## Risks

- **Old documents.** Strict schemas refuse unknown fields, so `on` and the *Check* field are optional and old files are tested. A document with new notes cannot be opened by an older checkout; the worktree therefore uses its own copy.
- **A long branch.** `origin/dev` is merged after every phase; `create/` and `key-frames/` are where a parallel session would clash.
- **Speed.** The band, *All* and the large frame each draw `Stage`; stills are drawn after the large frame (`useDeferredValue`, as the player's rail does).

## Verification

- Each phase: `pnpm check`, the named tests, CI on the draft.
- P2 to P4 in the browser at `/create?id=sb-round-1-hiring-steps-24d229&step=4` (one layout, nested cards) and the monthly planning board (many elements in no area).
- At the end: watch, pause in a move, note on a card for the whole scene, approve a frame, update, read the *Update* tab, hold to see before, restore. Every criterion of the spec has a test or a noted check by eye.

## Open questions

none

## Progress log

- 2026-12-22 plan approved; worktree `../VisualStory-storyboard-review` made from `origin/dev` f225412; P0 started.
- 2026-12-22 P0 done: 5b18bd4, 66ec874; draft pull request https://github.com/EMK-solutions/visual-story/pull/98. Review: verify-only, by the lead. P1 planning started.
- 2026-12-22 P1 steps done: 9ba4cae, adc43bb, 3090383, 3ed7202, 266a5ac; `pnpm check` passes; in review. P2 planned.
- 2026-12-22 P1 done: review found 2 blocking, fixed in 81327871; re-review 1 blocking, fixed in 57f8ea77 (checked with the reviewer's scripts and by the lead). Left: the numbered headings of finding 4, for a separate change. P2 in progress: 28b66ff.
- 2026-12-22 P2 built: 28b66ff, 5d1bae7, 9572180, 985a014, 7a40bc1; review 1 blocking and 7 nits, preview 3, all fixed in ff8d3cd; `pnpm check` passes. P3 planned.
- 2026-12-22 P2 done: re-review without blocking findings, nits fixed in be9d1ffc. P3 built: 824b4aa3, 240ad780, aa0243fc, 0bfebf7d, e68d5673; review 2 blocking and 7 nits, fixed in 832bf39f; re-review clean; `pnpm check` and CI pass. Stopped for the product owner's trial.
- 2026-12-22 P3 done: trial by the product owner without findings. P4 planned; the marks in the band moved from P4.3 to P4.4, lost notes of all kinds are listed in P4.1.
- 2026-12-22 P4 done: 1d43655a, 0bce5e2b, 1ad70199, d4566fca; review without blocking findings, 1 plan finding (a paid run that cannot be kept; now refused by the server) and 5 nits, fixed in 6c91c79f. P5 planned and started; P5.2 and P5.3 are one commit.
- 2026-12-22 P5 done: 61c06cf2, 9fc4a6e2; review of the whole branch without blocking findings, nits fixed in 2fa7672c. Pull request 98 ready, merged into `dev` after green CI. Open: AC-SR-003-4 (needs a model run; a separate plan).
