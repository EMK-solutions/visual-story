# P5 — Clean up and close

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

The new page is built. This phase removes what only the old page used, says in the spec which test covers which criterion, makes the other documents describe the page that is there, and closes the pull request.

- Spec: [storyboard-review.md](../../storyboard-review.md). Decision: [ADR-012](../../../../technical-architecture/adr-012-notes-on-parts-of-a-frame.md).
- Rules: root `AGENTS.md` (*Before you finish*, *Documentation*). Documents are in plain, short English.
- Starts when P4 is `done`: its review fixes are in and the preview of P4.5 is recorded. This file was written while they could still come, so it names files and symbols, no line numbers. **Search again before removing or citing anything**; when a name differs, the code is right.
- **No model call** and no change of behaviour. `apps/story/storyboards/` is the user's data, git-ignored: read only.
- Not changed: `packages/` code, routes, `lib/`, `globals.css`, schemas, plans of other features, test plans.

Paths: `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`, `lib/` is `apps/story/src/lib/`, `story/` is `docs/product-modules/story/`.

## Design

### Remove

Nothing reachable from `src/app/` uses these 11 files (searched on c8d0894a). `StoryboardBoard`, `BoardControls`, `UpdateBar` and `UpdateNotesPanel` have no importer; the others are used only by them, `block-links.ts` also by `BlockTile`.

| File in `create/` | Replaced by |
|---|---|
| `StoryboardBoard.tsx` | `ReviewBoard` |
| `BoardControls.tsx`, `ViewToggle.tsx` | `ReviewTopBar`; the *One frame* and *All* switch in `FrameBand` |
| `SceneRows.tsx`, `FrameRow.tsx` | `FrameBand`, `ScriptTab`, `MotionTab` |
| `FrameReview.tsx` | `ApproveFrame`, `NoteEditor` |
| `FrameGrid.tsx` | `AllFrames` |
| `RoughPlay.tsx` | `ReviewFrame` with `use-review-playback.ts` |
| `UpdateBar.tsx` | `UpdateMenu`, `UpdateMenuBody`, `UpdateSummary`, `update-summary.ts` |
| `UpdateNotesPanel.tsx` | `UpdateTab`, `update-report.ts`, `note-places.ts` |
| `block-links.ts` (`scrollToFrame`) | `onFrame` of `BlockTile`, which opens the frame |

Two names are easy to mix up:

- `BlockLinks.tsx` stays. `BlockTile` uses `BlockLinks` and `LINK`. Only `block-links.ts` goes.
- `FrameReview` in `components/lab/review.ts` is another thing, a type of the lab. It stays.

### Change

| Place | Change |
|---|---|
| `BlockTile.tsx` | `onFrame: (frameId: string) => void` is required; the default, the import of `block-links` and "instead of scrolling to the frame" in its comment go ("Opens a key frame from a link.") |
| `BuildingBlocksPanel.tsx` | `onFrame` is required; "absent: the link scrolls to it on the page" goes from its comment |
| `StepNav.tsx` | `step: Exclude<StudioStep, 4>`; the last `return` of `buttonsOf` (*Back: Create*) goes, step 3 becomes the last case. *Next: Review* stays |
| `StudioWorkspace.tsx` | `{step !== 4 && <StepNav … />}`. Step 4 without a version is there for one moment, until the effect goes to step 3 |
| `storyboard-view.ts` | `segmentRange` goes. Only `FrameRow` used it; `ScriptTab` shows the number of each segment itself |
| `ReviewTopBar.tsx` | `CompareToggle` is no longer exported. Only `BoardControls` imported it |
| `CompareRow.tsx` | `data-snapshot-id` goes. Only `scrollToFrame` read it; the tests read `data-change` |
| `NoteBox.tsx` | The comment of `label` names what is left: "`Note on building block step`" |

### Keep

| What | Used by |
|---|---|
| `NoteBox` | `BlockNote` |
| `BuildingBlocksPanel`, `BlockTile`, `BlockNote`, `KeyVisualNotes` | `BlocksTab` |
| `FrameStill` | `BlockTile`, `CompareRow` |
| `sceneNoteLabel` (`create-outcome.ts`) | `reach-words.ts` |
| `hintWords` | `MotionTab` |
| `setNote` and `noteText` of the review, `withNote` and `noteAt` in `lib/storyboard-notes.ts` | `BlockNote`, `KeyVisualNotes`, the test-round runner |
| `CreateProgress` with its words for an update | `RunProgress`, and step 3 while an update runs or after it |
| `LoadedBoard.answer` | `CompareView` |
| `VersionBar` | `VersionMenu` |
| `frameLabels` of blocks, copies and key visuals in `storyboard-view.ts` | Only tests, on `dev` too. Older than this plan, so not removed here |
| `updateNoteFaults`, `partsAt`, `partIsSame` in the index of story-core | Tests or the engine itself. None was for the old page |
| `lib/`, `key-frames/`, `globals.css` | Nothing in them was only for the old page. `.storyboard-still` and `.storyboard-frame` belong to the tiles, the player's rail, the frame review and the lab |

### Tests

| Test | What happens |
|---|---|
| `tests/update-notes-panel.test.ts` | Goes. *Names the place of a note on a building block*: `tests/note-places.test.ts` has the block, the template that is gone and the element that is gone. *A note the model ignored without a reason*: `tests/update-report.test.ts` has the words "Not applied: …" and two notes not applied; `lib/server/__tests__/storyboard-update.test.ts` has the reason code gives. Nothing to move |
| `tests/block-links.test.ts` | Goes. No case holds: nothing scrolls the page to a frame |
| `tests/building-blocks.test.ts` | Stays. The harness passes `onFrame: vi.fn()`; the `ul` with `data-snapshot-id`, the stub of `scrollIntoView` and `scrolledFrame` go. *Counts the copies of a template and opens the first frame of one*: called with `k1`. *Lists the frames of an element, opens one, and says Drawing for a drawing*: called with `k2`. The mock is cleared after each case |
| `tests/storyboard-view.test.ts` | `describe('segmentRange')` and its import go |
| `tests/review-board.test.ts`, *opens with the player on the first frame, …* | It looks for a region *Notes of this update*, which only the old panel had, so that line can never fail. It goes, and so do the words in the title: *opens with the player on the first frame, on the Notes tab, without building blocks*, with the selected tab checked. The update half of AC-SR-001-2 is in `tests/update-tab.test.ts` |
| `tests/compare-view.test.ts`, *hides the band, frame, panel and Update while comparing, …* | The same line goes; the case already checks that the panel (*Details*) is gone |
| `tests/update-run.test.ts`, *lists the notes it would send …* | The line that no button *Animate* is there goes with the placeholder |
| Test helpers | All are used by tests that stay |

### Criteria and their tests

For the spec. *Check* keeps its word (auto, eye); a new column **Tested by** names the files, with paths as the table in the spec's section says them. The cases are here for the implementer, who checks that each is still there under that name; the spec names files only.

| ID | Tested by: file, case |
|---|---|
| AC-SR-001-1 | By eye, measured in headless Chrome (P2): picture 880 × 495, bottom of the controls at 888, at 1440 × 900. **Measured again in P5.4**, because P4 added controls |
| AC-SR-001-2 | `review-board.test.ts`: opens with the player on the first frame …; `update-tab.test.ts`: is not open on a stored update version, and comes from the version menu |
| AC-SR-001-3 | `use-review-playback.test.ts`: finishes the first / last move on a pause, showing the frame it leads to; `review-board.test.ts`: ends a pause in a move on the next frame, with its notes |
| AC-SR-001-4 | `review-board.test.ts`: opens Enlarge and closes it with Esc …; `review-selection.test.ts`: takes Esc for a menu, then for each level of the selection, then for Enlarge |
| AC-SR-001-5 | `frame-band.test.ts`: folds a scene into its counts and unfolds it again; unfolds the scene of a new frame by itself …; `review-board.test.ts`: lets the band follow while it plays and unfold a folded scene … |
| AC-SR-002-1 | `selection-layer.test.ts`: selects a card, and its text with a second click; selects the area between its cards …; selects an area, a card and a text with Enter, Down and Up. What can be selected: `key-frames-parts.test.ts` in story-core |
| AC-SR-002-2 | `storyboard-notes.test.ts`: keeps two notes on one part, in order; `use-open-note.test.ts`: can be another one on the same part …; `note-editor.test.ts`: starts another note and deletes one … |
| AC-SR-002-3 | `review-board.test.ts`: shows no pin, list, field or selected scene while it plays; `review-selection.test.ts`: plays on Space after a click on the picture … (no part can be selected while it plays); has no parts to select while a move ends and in All |
| AC-SR-002-4 | `storyboard-update.test.ts`: names the part a note is on in the request, and fixes the same as without it; `key-frames-update.test.ts`: names a numbered text by the id the model wrote; `key-frames-parts.test.ts`: `partInAnswer` |
| AC-SR-002-5 | Read: `storyboard-doc.test.ts`: *where a note was written*, the row without `on`. Shown: `note-list.test.ts`: lists the frame, the scene and the story in order … (three notes without `on`). Sent: `storyboard-notes.test.ts`: carries where a note was written, … and has no `on` without one; `key-frames-update.test.ts`: writes the request of the fixture |
| AC-SR-003-1 | `note-editor.test.ts`: chooses the reach and says which frames may change; `use-open-note.test.ts`: goes from the frame to the scene, the story and back, with its origin |
| AC-SR-003-2 | `note-list.test.ts`: has a scene note on every frame of the scene …; `key-frames-update.test.ts`: frees the frames of a noted scene; `storyboard-update.test.ts`: builds nothing from an answer that changes a fixed frame |
| AC-SR-003-3 | `note-editor.test.ts`: chooses the reach and says which frames may change; `reach-words.test.ts`: names the frames an update with that one note leaves free |
| AC-SR-003-4 | **Open**, see P5.2 |
| AC-SR-004-1 | `update-run.test.ts`: lists the notes it would send and the frames that may change or stay; sends nothing when the menu is opened …; `update-summary.test.ts`: plans what the summary says for … |
| AC-SR-004-2 | `update-run.test.ts`: keeps the tab of a kept update open until Got it … (AC-SR-004-2); `update-tab.test.ts`: closes on Got it …; the menu still has the counts |
| AC-SR-004-3 | `changed-frames.test.ts`: are marked in the band exactly as Compare calls them … (AC-SR-004-3) |
| AC-SR-004-4 | `board-review.test.ts`: never approves a frame with a note of its own … (AC-SR-004-4); `scene-menu.test.ts`: approves the frames without a note of their own and says which it leaves out |

Missing: only AC-SR-003-4. No criterion marked *auto* lacks a test.

### Documents that still describe the old page

Found with a search for the removed names and for *Sheet*, *Grid*, *Rough play*, *update bar*, *version bar* in `story/`, `docs/technical-architecture/`, `packages/story-core/AGENTS.md` and the root `AGENTS.md`; plans and test plans are history and stay.

| Document | Old in it |
|---|---|
| `story/storyboard-studio.md` | *Step 4* (note, sketch, list, five paragraphs), *Rough play* in *Words used*, FR-SB-005, the two rows *Create and review* and *Notes, update, versions* under *Code* |
| `story/roadmap.md` | The row P4 (*sheet, grid*) and the row *Update estimate* (*The update bar*) |
| `story/storyboard-review.md` | *Overview*, *Problem statement*, *What the code does today*: written before the page |
| `story/vocabulary-and-theme.md` | *Colours of a drawing*: the contrast warnings show in *the version bar* |
| Root `AGENTS.md` | The row *Story storyboard studio* of the feature map |
| Correct as they are | `story/authoring-experience.md`, `story/element-library.md`, ADR-010, ADR-011. *Sheet* in `packages/story-core/AGENTS.md` is the engine's `keyFramesSheet` |

*Rough play* stays a word of the engine (`withRoughTiming`): the moves made from the hints. It is no longer a button.

### Statuses

| Where | Status | Why |
|---|---|---|
| US-SR-001, US-SR-002, US-SR-004 | `Done` | Every criterion holds |
| US-SR-003 | `InProgress` | AC-SR-003-4 is open |
| The spec, its row in `story/README.md` | `InProgress` | The same, as `storyboard-studio.md` does it. A line under the status says that everything is built and only AC-SR-003-4 is open |
| ADR-012 | `Accepted` | The product owner approved the plan with its decisions 1 to 5 on 2026-12-22, and tried the page after P3 without findings. **To be confirmed by the product owner**; without a yes it stays `Proposed`, as ADR-007 to ADR-011 are |

## Commands while working

From the worktree root:

- `pnpm --filter @visual-flow/story exec vitest run components/create`
- `pnpm --filter @visual-flow/story typecheck`
- `pnpm check` before each commit

**Files nobody reaches.** Save this as a file in the scratchpad (never in the repository) and run it with `node` from the worktree root. It follows the imports from `src/app/` and lists the files in `create/` it does not reach, without tests. Today: the ten `.tsx` files of *Remove*. After P5.1: `none`.

```js
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
const src = resolve('apps/story/src');
const files = readdirSync(src, { recursive: true }).map((f) => join(src, f)).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__'));
const known = new Set(files);
const targets = (file) => [...readFileSync(file, 'utf8').matchAll(/(?:from|import\()\s*'((?:@\/|\.)[^']+)'/g)].flatMap(([, to]) => {
  const base = to.startsWith('@/') ? join(src, to.slice(2)) : resolve(dirname(file), to);
  return ['.ts', '.tsx', '/index.ts'].map((end) => join(base + end)).filter((f) => known.has(f));
});
const seen = new Set();
const visit = (file) => { if (!seen.has(file)) { seen.add(file); targets(file).forEach(visit); } };
files.filter((f) => f.startsWith(join(src, 'app'))).forEach(visit);
console.log(files.filter((f) => f.startsWith(join(src, 'components', 'create')) && !seen.has(f)).join('\n') || 'none');
```

**Names that must be gone.** After P5.1 this finds nothing but `components/lab/` (`FrameReview`):

`git grep -nwE 'SceneRows|FrameRow|FrameReview|FrameGrid|RoughPlay|ViewToggle|BoardControls|BoardLayout|UpdateBar|UpdateNotesPanel|StoryboardBoard|scrollToFrame|segmentRange' -- apps packages`

## Steps

Two implementer runs: P5.1, then P5.2 with P5.3 in one run and one commit. P5.4 is the lead's.

### [x] P5.1 Remove the old page

- Files:
  - The 11 files of *Remove* (delete)
  - `create/BlockTile.tsx`, `BuildingBlocksPanel.tsx`, `StepNav.tsx`, `StudioWorkspace.tsx`, `storyboard-view.ts`, `ReviewTopBar.tsx`, `CompareRow.tsx`, `NoteBox.tsx` (change): as in *Change*
- First: run the script and the search above. When a file of the list has a user now, stop and report it. When the script lists another file that a fix of P4 left behind, remove it too and name it in the commit
- Tests: as in *Tests*: `tests/update-notes-panel.test.ts`, `tests/block-links.test.ts` (delete); `tests/building-blocks.test.ts`, `storyboard-view.test.ts`, `review-board.test.ts`, `compare-view.test.ts`, `update-run.test.ts` (change). Before `update-notes-panel.test.ts` goes, check that the cases named there as covering it exist
- Docs: none in this commit
- Acceptance:
  - The script says `none`; the search finds only `components/lab/`; `git grep -n 'data-snapshot-id' -- apps` finds nothing
  - `pnpm check` passes. No other test needed a change
  - By eye (the lead, in P5.4): a link in *Blocks* opens its frame; steps 1 to 3 have their *Back* and *Next* buttons
- Commit: `refactor(story): remove the old storyboard page (SR P5.1)`
- Parallel: no

### [x] P5.2 AC-SR-003-4 stays open

- Files: `story/storyboard-review.md` (change), the row AC-SR-003-4 of US-SR-003: Check "eye, a paid run"; Tested by "**Open.** No model was run in this plan (product owner, 2026-12-22): how the model answers change notes changes in a separate plan, [Updates that send only what changed](./roadmap.md#storyboard-studio-later), which tests it. What code does for such a note is tested (AC-SR-002-4, AC-SR-003-2)."
- The roadmap row *Updates that send only what changed* already names the criterion: check that it does, change nothing there
- Acceptance: the link opens the section *Storyboard studio, later*
- Commit: with P5.3
- Parallel: no

### [x] P5.3 The documents

- Files:
  - `story/storyboard-review.md` (change):
    - Head: status `InProgress`, and a line under *Overview*: "Built in phases SR P1 to P5 (2026-12-22). Open: AC-SR-003-4."
    - *Overview* in the present: "Step 4 of the studio is a page for writing feedback."
    - *Problem statement*: "The page before this one showed everything at once"; the measured lines in the past
    - *How it works* 1.1: "Step 4 opens paused on the first frame. The frame is the player: it plays the storyboard with the moves made from the hints (*rough play*)."
    - *User stories*: the column **Tested by** from *Criteria and their tests* (files only), one line above the tables that says where they are: `apps/story/src/components/create/__tests__/`; `storyboard-doc.test.ts` and `storyboard-notes.test.ts` in `lib/__tests__/`; `storyboard-update.test.ts` in `lib/server/__tests__/`; `key-frames-*.test.ts` in `packages/story-core/src/__tests__/`. Statuses as in *Statuses*
    - *What the code does today* → *What the code did before*, its column *Today* → *Before*, and a line: "Kept to explain the decisions; [ADR-012](…) and the code say what holds now." The table stays
    - A section **Code** before *Related*, in the form of `storyboard-studio.md`: page (`ReviewStep`, `ReviewBoard`, `ReviewTopBar`); player (`OneFrame`, `ReviewFrame`, `use-review-playback.ts`, `review-time.ts`); band and *All* (`FrameBand`, `BandScene`, `FrameTile`, `AllFrames`, `SceneMenu`, `frame-states.ts`, `scene-approval.ts`); selection (`SelectionLayer`, `use-selection.ts`, `use-frame-parts.ts`, story-core `parts.ts`); notes (`NoteEditor`, `NoteList`, `NotePins`, `NotePopup`, `use-open-note.ts`, `note-list.ts`, `note-places.ts`, `reach-words.ts`, `lib/storyboard-notes.ts`); update (`UpdateMenu`, `UpdateSummary`, `update-summary.ts`, `UpdateTab`, `update-report.ts`, `use-update-tabs.ts`, `HoldBeforeButton`, `use-hold-before.ts`, `use-base-version.ts`, story-core `part-change.ts`); keys (`use-review-keys.ts`); CSS (`.review-page`, `.review-room`, `.review-picture`, `review-wide` in `globals.css`)
  - `story/storyboard-studio.md` (change), *Step 4 · Review and update*:
    - The note at the top goes. First line instead: "One large frame that is also the player, a band of frames on the left, one panel with tabs on the right. How the page works, its keys and its criteria: [Storyboard review, one frame at a time](./storyboard-review.md). Below: the rules of notes, updates and versions."
    - The sketch goes; the one in the spec is the only one
    - The list: frames are watched and noted on one by one, *All* shows them as a grid; the frame plays the kept project with the moves code made from the hints, with no model call, and an animated draft opens in the app's player as soon as its version is shown; *Approve frame* locks a frame, a note says what should change, on a frame or a part of it, a scene, the story or a building block. The lines about *Update storyboard* (it sends the notes of the version shown) and about versions, *Compare* and *Restore* stay
    - "Built in P4 and P5 …": only what the spec does not say stays: the building blocks (their three groups, the links *Used by* and *In frames*, which **open** the frame; when a drawing or an icon is a recurring element; a block is drawn in its own look), in the *Blocks* tab, of the frame shown or, with *Show all*, of the storyboard; the version menu shows any version without changing the current one
    - "Notes and approvals …": the page's controls go (link to the spec, sections 4 and 5). These rules stay: a frame is approved or has notes of its own, never both; several notes per place, **one per building block**; the warning on a block in approved frames, with its date; older notes on key visuals; blank text removes a note; 2 000 characters; notes and approvals belong to their version; read-only during a run; the sentence about animated drafts
    - "*Update* (the route …)": stays word for word
    - "*Update storyboard* in step 4 …": the summary before the run instead of the update bar (link to the spec, section 6); notes are saved first, and nothing is asked when the save fails; off when the words changed or no frame may change; no estimate of cost or time; no word of *Animate* or of the panel above the building blocks. *Applied*, *Partly applied*, *Not applied* and *Check* in the *Update* tab, with the reason code gives. The rules at the end stay: carried approvals; when no answer kept the fixed input, the faults are shown and the base version stays with its notes
    - *Restore*: "the version bar has" → "the version menu has". *Compare*: "in the version bar" → "in the top bar"; what is hidden while it is on: the band, the frame, the panel and *Update storyboard*; add *Hold to see before* as the quick check of one frame
  - `story/storyboard-studio.md`, elsewhere:
    - *Words used*, *Rough play*: add "; step 4 plays it in the large frame"
    - AC-SB-004-1: Check "auto: `components/create/__tests__/use-review-playback.test.ts`, `review-step.test.ts`"; AC-SB-005-3: add `update-tab.test.ts`
    - FR-SB-005: "The storyboard in step 4: frames, building blocks, rough play". FR-SB-006 stays
    - *Code*, the two rows: remove the 11 files and `block-links.ts`; the first row keeps step 3, `ReviewStep`, `BuildingBlocksPanel`, `BlockTile`, `BlockNote`, `KeyVisualNotes`, `AnimatedDraftView` and the `.ts` files; the second keeps `NoteBox`, `CompareView`, `CompareRow`, `board-review.ts`, `review-actions.ts`, `storyboard-compare.ts`. A third row: "The page of step 4 (SR) | see [Storyboard review](./storyboard-review.md#code)"
  - `story/README.md` (change): the row *Storyboard review*: add "a summary before an update and what became of each note after it", the links to the plan and to ADR-012, as the row above it has them; status `InProgress`
  - `story/roadmap.md` (change): the row SB names the review page and links it; row P4: "Storyboard view: key frames, key visuals, rough play (since SR the [review page](./storyboard-review.md)); …"; *Update estimate*: "The summary before an update shows time and cost …". New row in *Storyboard studio, later*: "**A text that changes its number** | An update can number the texts of a card or a heading anew. The comparison then finds no match: a note on it gets no *Check*, and an unchanged fixed frame can be refused, which costs a paid resend | `matchKey` in `key-frames/compare.ts`; found in the review of SR P1 (findings 4 and N2), older than that plan"
  - `story/vocabulary-and-theme.md` (change), *Colours of a drawing*: "the version bar" → "the version menu"
  - `packages/story-core/AGENTS.md` (check): the row `key-frames/` already has `parts.ts`, `part-change.ts`, `noteOriginFaults` and `notesToCheck`. Add only `isSamePart` to the list of `parts.ts`
  - `docs/technical-architecture/adr-012-notes-on-parts-of-a-frame.md` (change): status `Accepted` when the lead has the product owner's yes, else unchanged; first consequence: "and `key-frames/part-change.ts`: whether a part came back the same". `architecture-decisions.md` (change): the same status in its line
  - Root `AGENTS.md` (change), the feature-map row *Story storyboard studio*:
    - Text: "step 4 (sheet, grid, building blocks, *Rough play*, the animated draft in the player)" → "step 4 (building blocks, the animated draft in the player)"; at the end: "; SR built: step 4 as a review page: one frame that is the player, notes on parts with a reach, approvals per scene, a summary before an update, the *Update* tab, *Hold to see before*; open: AC-SR-003-4"
    - Docs: add `docs/product-modules/story/storyboard-review.md`, ADR-012, `docs/product-modules/story/plans/storyboard-review/`
    - Code: from P4 remove `StoryboardBoard`, `block-links.ts`, `SceneRows`, `FrameRow`, `FrameGrid`, `RoughPlay`; from P5 `FrameReview`, `UpdateBar`, `UpdateNotesPanel`; `NoteBox` stays. Add "SR: `packages/story-core/src/key-frames/parts.ts`, `part-change.ts`, `components/create/` (`ReviewBoard`, `ReviewTopBar`, `OneFrame`, `ReviewFrame`, `FrameBand`, `AllFrames`, `SceneMenu`, `ReviewPanel`, `SelectionLayer`, `NoteEditor`, `NoteList`, `NotePopup`, `UpdateMenu`, `UpdateSummary`, `UpdateTab`, `HoldBeforeButton`; `use-review-playback.ts`, `use-review-keys.ts`, `use-selection.ts`, `use-open-note.ts`, `use-hold-before.ts`, `note-list.ts`, `update-summary.ts`, `update-report.ts`), `app/globals.css` (`review-wide`)"
    - Tests: remove `block-links.test.ts` from P3; `building-blocks.test.ts` stands there among the files of story-core but is in `components/create/__tests__/`: move it to P4 with that folder. Add "SR: `packages/story-core/src/__tests__/key-frames-parts.test.ts`, `key-frames-part-change.test.ts`, `components/create/__tests__/` (`review-*.test.ts`, `selection-layer.test.ts`, `note-*.test.ts`, `update-*.test.ts`, `changed-frames.test.ts`, `hold-before.test.ts`; table of criteria and tests in the spec)"
- Tests: none
- Acceptance:
  - Every test file named in the spec exists, and each case of *Criteria and their tests* is found in it
  - `git grep -nE 'SceneRows|FrameRow|FrameReview|FrameGrid|RoughPlay|ViewToggle|BoardControls|UpdateBar|UpdateNotesPanel|StoryboardBoard|block-links|update bar|version bar|Sheet \| Grid' -- AGENTS.md packages/story-core/AGENTS.md docs ':!docs/product-modules/story/plans' ':!docs/product-modules/story/test-plans'` finds nothing (`KeyFrameRow` is no match to change)
  - `git grep -nE '\*Sheet\*|\*Grid\*' -- docs/product-modules/story ':!docs/product-modules/story/plans' ':!docs/product-modules/story/test-plans'` finds only the dated decision in the spec
  - Links resolve, also `storyboard-review.md#code`; no table is broken (each row of the feature map is one line). `pnpm check` passes
- Commit: `docs(story): the review page in the documents, criteria with their tests (SR P5.3)`
- Parallel: no

### [x] P5.4 Close (the lead)

1. **Check by eye**, in the worktree's app, without *Start update*: at 1440 × 900 measure `.review-picture` (at least 850 wide), the bottom of the controls and of the note field against the window, on a storyboard and on an update version (*Hold to see before* is there); the same at 1280 × 720. Write the numbers into the row AC-SR-001-1. A link in *Blocks*; *Back* and *Next* in steps 1 to 3; *Compare*; an animated draft
2. **Review of the whole branch** against `origin/dev`, by `phase-reviewer` (opus). The phases were reviewed one by one, so it looks at what lies between them:
   - Data: documents and update records from before the plan read (`on`, `toCheck` optional); nothing writes a note or an approval the server refuses; the limits of 200 and 2000 notes
   - Money: a paid run starts from *Start update* only, once for each press; the summary says what the server does (`updateRequestOf`, `fixedInputOf`)
   - The request to the model without `on` is word for word the one of `origin/dev`
   - One path for each thing after five phases: approval, writing a note, the words for a place, the keys. Nothing left that only one phase needed
   - Keys and focus together: fields, open menus, *Enlarge*, the pop-up, `inert`, the held B, Space on a part and on a button
   - Drawing: the stills of the band and the summary are not made again while the story plays or the author types
   - Late answers and state when the version changes: `use-base-version.ts`, `use-storyboard-version.ts`, places kept per version, `use-update-tabs.ts`
   - Outside the page: `globals.css` (`body:has(.review-page)`, `review-wide`) and `devIndicators: false` change nothing in the player, the lab and the gallery; the engine changes in `areas/checks.ts`, `areas/drawn.ts`, `blocks.ts` and `compare.ts` change no other result
   - Repository rules: files under 400 lines, functions under 50, Node 20, no `any`, no mutation
   - The documents say what the code does: spec, `storyboard-studio.md`, feature map
3. **Fix**: blocking findings in one commit, `fix(story): findings of the branch review (SR P5.fix)`; review again of that range only
4. **Sync**: merge `origin/dev`, then `pnpm check`. Other sessions may have changed `create/`, `key-frames/`, the feature map or the roadmap: read those conflicts by hand
5. **Status**: this file, the master plan (`Status: done`, P5 `done`, log line), committed with the last step
6. **Pull request** (`pr-runner`): body with summary, changes, test plan, what is open (AC-SR-003-4) and what no one has seen in a real run (below); ready; CI green; `gh pr merge --squash --delete-branch`, as the user allowed for this plan (master plan, *Auto-merge*)
7. **After the merge**: tell the user that notes written in the trial are in the worktree's copy of `storyboards/`, before the worktree is removed; removing it is a separate question. A document with new notes does not open in an older checkout

## Risks and edge cases

- **A fix of P4 uses a file on the list.** The search comes first in P5.1.
- **Case.** `block-links.ts` and `BlockLinks.tsx` differ by a hyphen: delete by the full name, and run the typecheck.
- **Rules lost in the rewrite.** The paragraphs of *Step 4* mix controls with rules of the server. The list above names the rules that stay; compare old and new side by side.
- **Never seen with a real model:** the *Update* tab opening by itself, *Check*, the time counting in the top bar, and what the model does with a note on a part. The tests cover the code. The first paid run of the user or of the next plan shows them.

## Deviations from the master plan

- **P5.2 and P5.3 are one run and one commit**: both change the same tables of the spec.
- **Also removed**, only the old page used them: `block-links.ts` as a whole, `segmentRange`, `data-snapshot-id` in `CompareRow`, the export of `CompareToggle`, and three lines in tests that can never fail any more.
- **`StepNav` stays** for steps 1 to 3; only its case for step 4 goes.
- **Added to P5.3**: a roadmap row for finding 4 and N2 of the review of P1, which were left "for a separate change" and are written down nowhere else.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

## Review

### Round 1: the whole branch against origin/dev, at 9fc4a6e2

No blocking findings. Nits: approved frames marked *Changed* when the base was laid out by an earlier engine; block notes past the note limits; N and B on a non-Latin keyboard (all fixed in `fix(story): findings of the branch review (SR P5.fix)`); status lines and the measurement of AC-SR-001-1 (done with the close).

Left as it is: the *Play* button of an animated draft lies at or below the edge of the first screen; the spec claims nothing there.
