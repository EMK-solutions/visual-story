# P4 — Approve, update and check

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

The author approves the frames of a scene at once, reads what an update may change before the paid run starts, and afterwards sees what became of each note, which frames changed, and how a frame looked before.

- Spec: [storyboard-review.md](../../storyboard-review.md), sections 5 and 6 and *Tabs of the panel*. Criteria: AC-SR-004-1 to 004-4; AC-SR-001-2 and AC-SR-002-3 again. Decision 5 of the master plan (*Check*).
- Rules: root `AGENTS.md`. Files under 400 lines, functions under 50, one component per file, no mutation, named exports. Node 20 (no `Map.groupBy`). No icon library: signs are text with `aria-hidden`.
- From P2 and P3: `ReviewStep`, `ReviewBoard`, `OneFrame`, `ReviewFrame` (`headAction`; `children` lie exactly over the picture), `ReviewPanel`, `FrameBand`, `FrameTile`, `TopBarMenu`, `useReviewKeys`, `boardReview`, `noteGroups`, `frameRanges`, `listed`, `reachLine`.
- **No model call in this phase**, in tests or in the preview. Nobody presses *Start update* in the browser. `apps/story/storyboards/` is the user's data, git-ignored: read only.
- Not changed: `packages/`, `Stage`, `StoryViewer`, routes, everything under `lib/server/`, the document's schema, the request to the model, *Compare*.

Paths: `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`, `lib/` is `apps/story/src/lib/`.

## Design

### Approve a scene

A third button, `⋯`, in the scene's header in the band opens a **block under the title**, not a pop-up: the band is 11 rem wide and scrolls, so it would cut a pop-up off. The block works the same stacked and under *All*.

- *Approve all frames* approves every frame that is not approved and has no note of its own. Notes of the scene or the story do not count.
- **How it is taken back:** *Take back approvals* in the same block takes back every approval of the scene. One frame is taken back in its *Notes* tab, as today.
- One line says what the button will do, and after it what was left out. It is made from the state, so it is never out of date:

| State | Line |
|---|---|
| Some can be approved | "Approves frames 1.1 and 1.3 to 1.5." |
| … and some have notes | "Approves frames 1.1 and 1.3 to 1.5. Leaves out 1.2: it has a note of its own." (several: "Leaves out 1.2 and 1.6: they have notes of their own.") |
| Only frames with notes are left | "1.2 is left out: it has a note of its own." (several: "1.2 and 1.6 are left out: they have notes of their own.") |
| All approved | "All frames are approved." |

### Notes that are not in this version

The server refuses an update when any note names a scene, frame, building block or key visual that the version does not have. P3 lists only the frame notes. Now all four are listed, last, on every frame, in the group **"Not in this version"**, each with *Delete*.

### The summary before an update

It stays in the **present menu** of the top bar. The button *Update storyboard · 2 notes* only opens and closes it. *Start update* inside is the one confirm, so a double click or a held Enter on the menu button never starts a paid run.

```
┌ Update storyboard · 3 notes ▾ ─────────────────────┐
│ Notes on v1                                        │
│  Frame 1.2 · Role brief   Make the card larger     │
│  Scene 1 · Five steps     An orange border         │
│  Building block Step      Rounder corners          │
│    It is in approved frame 1.1, so its look cannot │
│    change.                                         │
│ May change: frames 1.2 to 1.6.                     │
│ Approved, stays as it is: frame 1.1.               │
│ Stays as it is: frame 2.1.                         │
│ [Start update]  Starting it is a paid model run.   │
└────────────────────────────────────────────────────┘
```

The summary is made from `updateRequestOf` and `fixedInputOf`, the two functions the server uses. It makes **no claim about how much is sent** to the model, and gives no time or cost (none is known for updates): a later change will send only what changed.

*Start update* is disabled with **one** reason, the first in this order (the server's order, then one more):

| Case | Text |
|---|---|
| Words changed | "The words changed since this version, and an update keeps them. Make a new storyboard in step 3." (as today) |
| No notes | "Write a note on a frame, a scene, a building block or the story first." (as today) |
| More than `MAX_UPDATE_ITEMS` notes | "Version v1 has 201 notes; one update takes at most 200. Delete some first." |
| A note whose place, or whose frame it was written on, is not in the version | "A note is for something that is not in this version. Delete it in the Notes tab." |
| An approved frame with a note of its own | "Frame 1.2 is approved and has a note of its own. Take back the approval or delete the note." Several: "Frames 1.2 and 1.4 are approved and have notes of their own. Take back the approvals or delete the notes." |
| A part that is not found | "A note was written on a part that is not in frame 1.2. Open it in the Notes tab and delete it." |
| Any other fault of `updateRequestFaults` or `noteOriginFaults` | The fault as the engine says it |
| Every frame stays fixed | "No frame may change: every frame the notes reach is approved. Take back an approval first." |

The last one is stricter than the server. The server would start the run, but its check could not keep any answer, so the money would be lost.

### Progress in the top bar

While a run saves or asks, a chip stands in the place of the update menu: "Saving your changes…", then "Updating the storyboard… 0:12". The row under the bar (`RunProgress`) is left for results: a failure, faults left in a kept version, a finished create run. A kept update without faults shows no row, because the *Update* tab opens. Frames can be watched meanwhile; notes and approvals are read-only through `isLocked`, as today.

### The *Update* tab

Which versions have the tab open is kept in `StudioWorkspace`, **in memory only**: it survives a change of step, not a reload. It opens by itself for a version that was just kept. A stored update version opens without it (AC-SR-001-2); *Show this update* in the version menu opens it at any time.

```ts
// create/use-update-tabs.ts
export interface UpdateTabs {
  /** 0: closed. Else a number that is new each time the tab is asked for. */
  asksOf(versionId: string): number;
  open(versionId: string): void;
  close(versionId: string): void;
}
```

| Outcome | When | Colour |
|---|---|---|
| "Not applied: reason" | in `notApplied`, not `partly` | amber |
| "Partly applied: reason" | in `notApplied`, `partly` | amber |
| "Check: this part looks the same" | id in `toCheck` | sky |
| "Applied" | else | emerald |

Listed in this order, so that what needs attention is first; within one outcome in the order they were sent. Records from before P1 have no `toCheck`: nothing says *Check*, no line explains it. Notes without `on` are named by their scope.

A click on a note only **opens its frame**. It does not select the part: selecting changes to the *Notes* tab, and the author would lose the list.

### The version before

`ReviewStep` loads the version the shown update was made from (`basedOn`). It is used for the marks in the band, for the line of changes in the tab, and for *Hold to see before*. The marks are the rows of `compareVersions`, the function *Compare* uses, so the two cannot differ. They show **while the *Update* tab is there**. *Hold to see before* is on every update version, also after *Got it*.

| Held by | Ends on |
|---|---|
| Pointer on the button | `pointerup` or `pointercancel` anywhere |
| Key B on the page; Space or Enter on the button | `keyup` of that key |
| A press without pointer or key, by a screen reader (`click` with `detail === 0`) | The next such press (`aria-pressed`) |
| Any of the first two | Also: the window loses the focus, the page is hidden |
| All | Another frame, *Play* |

B is free in the table of keys of P3. Like N it does nothing in a field, with Ctrl, Alt or Meta, under *All*, or inside an open menu of the top bar.

### Components of today

| Component | In P4 |
|---|---|
| `UpdateBar` | Replaced by `UpdateSummary` (P4.2); its file has no user any more and goes in P5.1 |
| `UpdateNotesPanel` with `tests/update-notes-panel.test.ts` | Replaced by `UpdateTab` and the line in the version menu (P4.3); both files go in P5.1 |
| `UpdateMenu`, `VersionMenu`, `RunProgress` | Changed, stay |
| `CreateProgress` | Not changed; step 3 uses it |
| The rest of the P5.1 list | Not touched |

## Commands while working

From the worktree root:

- Named files: `pnpm --filter @visual-flow/story exec vitest run src/components/create/__tests__/scene-approval.test.ts`
- The studio: `pnpm --filter @visual-flow/story exec vitest run components/create storyboard-notes`
- Types and lint: `pnpm --filter @visual-flow/story typecheck`, `pnpm --filter @visual-flow/story lint`
- Before each commit: the last two lines. `pnpm check` at the end of P4.4

Component tests follow `tests/review-notes.test.ts` and `tests/compare-view.test.ts` (jsdom, `createElement`, `ResizeObserver` stubbed, `fakeApi`). Fixtures: `tests/parcel-versions.ts` (v1 with frames p1 to p4 = 1.1, 1.2, 2.1, 2.2; v2 is an update in which *Compare* finds only 2.1 changed), `tests/steps-parts.ts` and `STEPS_VIEW` of `tests/note-host.ts` (nested parts; blocks `template:step`, `template:ring`, `element:heading`, `element:pen`, `element:star`; key visual `brief-step`).

Order: P4.1 to P4.4, one after the other. One agent may do P4.1 and P4.2 in a row, another one P4.3 and P4.4. P4.5 is the lead's.

## Steps

### [x] P4.1 Approve all frames of a scene; notes that are not in this version

- Files:
  - `create/scene-approval.ts` (create), pure:

    ```ts
    /** Frame ids in story order. */
    export interface SceneApproval {
      /** Not approved, no note of their own. */
      open: string[];
      /** Not approved, with notes of their own. */
      noted: string[];
      approved: string[];
    }
    export function sceneApproval(scene: SceneView, states: BoardStates): SceneApproval;
    /** The line in the scene's menu; see the table in *Approve a scene*. */
    export function sceneApprovalLine(view: StoryboardView, approval: SceneApproval): string;
    ```

    Frames are named with `frameRanges`; "frame" for one, "frames" for more. An approved frame that also has a note (old data) counts as approved
  - `create/board-review.ts` (change): new in `BoardReview`

    ```ts
    /** Nothing while a run is under way. Approving leaves out frames with a note of their own. */
    setAllApproved(frameIds: readonly string[], approved: boolean): void;
    ```

    It calls `actions.setApproved` per frame that changes; `setApproved` stays as it is
  - `create/SceneMenu.tsx` (create): the opened block, no button `⋯` in it

    ```ts
    export interface SceneMenuProps {
      view: StoryboardView;
      scene: SceneView;
      states: BoardStates;
      /** A run is under way. */
      isLocked: boolean;
      onApprove: (sceneId: string, approved: boolean) => void;
      /** *Esc* inside. */
      onClose: () => void;
    }
    ```

    `role="group"`, `aria-label="Approvals of scene 1"`, `rounded-md border border-slate-200 bg-slate-50 p-2 text-xs`. *Approve all frames* (disabled when `open` is empty or locked), *Take back approvals* (disabled when `approved` is empty or locked), the line in a `p role="status"`. *Esc* on it: `preventDefault`, `stopPropagation`, `onClose`. After a press that disables its own button, the focus goes to the other button when that one is enabled (in a layout effect, only when the focus was on the pressed button)
  - `create/FrameBand.tsx` (change): props `isLocked?: boolean` (default false) and `onApproveScene?: (sceneId: string, approved: boolean) => void` (absent: view only, no `⋯`). Which scene's menu is open is state of `FrameBand`, one at a time. The button: `aria-label="Menu of scene 1"`, `aria-expanded`, sign `⋯`, last in the header, `shrink-0 rounded px-1 hover:bg-slate-100`. Closing by *Esc* puts the focus back on it. The block stands between header and tiles, also when the scene is folded. Move `BandScene` and `SceneTitle` to `create/BandScene.tsx`, so that `FrameBand.tsx` does not grow; `summaryWords` moves to `create/frame-states.ts`
  - `create/ReviewBoard.tsx` (change): `onApproveScene` in a `useCallback` over `review` and `view` (all frame ids of the scene to `setAllApproved`), only with a review; `isLocked={review?.isLocked}`
  - `create/note-list.ts` (change): `isForLostFrame` becomes

    ```ts
    /** Why a note's place is not in the version, in words; null when it is there. The place it was written on (`on`) does not count. */
    export function lostPlace(note: StoryboardNote, view: StoryboardView): string | null;
    ```

    "frame not found", "scene not found", "building block not found" (`view.blocks`, by `block.id`), "key visual not found" (`view.keyVisuals`), null for the story. `noteGroups`: the last group has the title "Not in this version" and holds every note of the version with a `lostPlace`; `where` of its notes is that text, also when they have an `on`; `isLost` is true. `NoteList.tsx` needs no change but its comment on `LostNote`
- Tests:
  - `tests/scene-approval.test.ts` (create): each row of the table, one and several frames, a range; notes on the scene do not count; an approved frame with a note is approved; a scene with one frame
  - `tests/board-review.test.ts` (create): **`setAllApproved` never approves a frame with a note of its own (AC-SR-004-4)**, also when it is asked for by id; a note with only blanks does not count; a frame that is approved is not sent again; taking back does not look at notes; nothing at all while `saving` and `asking`
  - `tests/scene-menu.test.ts` (create, on `useNoteState` with parcel): opens and closes by its button; approves 1.1 and leaves 1.2 with its note, with the line before and after; *Take back approvals* takes back also one given singly in *Notes*; a frame approved in the menu says "✓ Approved" in its *Notes* tab; one menu at a time; *Esc* closes only the menu (the selection stays), focus on `⋯`; works folded and under *All*; both buttons disabled while a run asks; no `⋯` without actions
  - `tests/note-list.test.ts` (change): the group's new title; a lost scene, block and key-visual note, one with an `on` whose frame exists; the case "leaves out … notes on blocks and key visuals" now uses `element:heading` (its `element:brief` is not a block of the fixture)
  - `tests/review-notes.test.ts` (change): the scene note of a scene that is gone is listed on a frame and *Delete* removes it. The file has 372 lines: put this case and the existing lost-frame case into `tests/lost-notes.test.ts` (create)
- Docs: `docs/product-modules/story/storyboard-review.md`: section 4.5, the last sentence (group *Not in this version*, for frames, scenes, building blocks and key visuals); section 5.2 (where the menu is, *Take back approvals*); US-SR-004 to `InProgress`
- Acceptance: tests, typecheck and lint pass. By eye: the header with `⋯` still shows the scene's title in 11 rem
- Commit: `feat(story): approve all frames of a scene (SR P4.1)`
- Parallel: no

### [x] P4.2 A summary before an update

- Files:
  - `create/note-places.ts` (create), pure; P4.3 uses it too:

    ```ts
    export interface NotePlaceWords {
      where: string;
      /** The frame a click opens; null when there is none in this version. */
      frameId: string | null;
    }
    export function notePlaceWords(note: StoryboardNote, view: StoryboardView, partsOf: (frameId: string) => readonly FramePart[]): NotePlaceWords;
    ```

    | Note | `where` |
    |---|---|
    | with `on`, frame note | "Frame 1.2 · The brief step"; without a part "Frame 1.2" |
    | with `on`, scene or story note | the same, then ", for all of scene 1" or ", for the whole story" |
    | `on` a part that is not found | "Frame 1.2 · part not in this version" |
    | `on` a frame that is not found | `Frame "k9" (not in this version)` |
    | no `on`, frame | "Frame 1.2" |
    | no `on`, scene | `sceneLabel(number, title)` |
    | no `on`, story | "Whole story" |
    | block | "Building block Step"; gone: "Building block step-border (not in this version)", the name from its id without `template:` or `element:` |
    | key visual | "Key visual The parcel" |
    | frame, scene or key visual without `on` that is not found | `Frame "k9" (not in this version)`, `Scene "x" (…)`, `Key visual "x" (…)` |

    A scene note with an `on` whose scene is not found ends with ", for a scene that is not in this version". `frameId`: the frame of `on` when it is in the view; else the target frame; else the first frame of the scene; for a block the first of `block.frames`, for a key visual the first of `visual.frames`; else null
  - `create/update-summary.ts` (create), pure:

    ```ts
    export interface SummaryNote { id: string; where: string; text: string; /** Why it cannot do what it asks; null when it can. */ warning: string | null }
    export interface UpdateSummary {
      notes: SummaryNote[];
      /** The three lines; null when there is no such frame. */
      mayChange: string | null;
      approved: string | null;
      stays: string | null;
      /** Why the update cannot start; null when it can. */
      reason: string | null;
    }
    export function updateSummary(board: LoadedBoard, actions: Pick<ReviewActions, 'notes' | 'approvals' | 'scenes'>, partsOf: (frameId: string) => readonly FramePart[]): UpdateSummary;
    ```

    - The request comes from `updateRequestOf`; `notes` in the order of its `noteIds`. `fixed = fixedInputOf(sheet, request)`. May change: the view's frames that are not in `fixed.frames`. Approved: `fixed.approved`. Stays: `fixed.frames` without `fixed.approved`
    - Lines, with `frameRanges`: "May change: frames 1.2 to 1.6." · "Approved, stays as it is: frame 1.1." / "Approved, stay as they are: frames 1.1 and 2.1." · "Stays as it is: frame 2.1." / "Stay as they are: frames …". Without notes the three lines are null
    - `warning`, first that holds: a block note whose `block.reaches`, or a key-visual note whose `visual.frames`, has approved frames: "It is in approved frame 1.1, so its look cannot change." / "It is in approved frames 1.1 and 2.1, …"; a note that alone frees no frame (`fixedInputOf` with only that note and the same approvals fixes every row): "Every frame it reaches is approved."
    - `reason` as in the table of *The summary before an update*, in a function of its own. Faults: `updateRequestFaults(sheet, request)`, then `noteOriginFaults({ project, sheet }, request)`; only when there is one, the author's words are chosen: a note with `lostPlace` or with an `on.frameId` that is not in the view; then approved frames with a frame note; then a part with no `partPath`; else the first fault
    - The two old texts are constants of this file (copied; `UpdateBar.tsx` goes in P5.1)
  - `create/UpdateSummary.tsx` (create):

    ```ts
    export interface UpdateSummaryProps { summary: UpdateSummaryData; versionId: string; isLocked: boolean; onStart: () => void }
    ```

    (import the type as `type UpdateSummary as UpdateSummaryData`). `section aria-label="Update"`, heading `h3` "Notes on v1". The notes as `ol aria-label="Notes sent"` in a box `max-h-60 overflow-y-auto` with `tabIndex={0}`; each `where` in `text-xs text-slate-500`, the text whole (`break-words`), the warning in `text-amber-800`. The lines; the reason in `text-amber-800` with an `id` that the button names in `aria-describedby`; the button *Start update* (primary) disabled with a reason or when locked; beside it "Starting it is a paid model run.". The notes and lines show also when there is a reason
  - `create/UpdateMenuBody.tsx` (create): `{ board: LoadedBoard; actions: ReviewActions; onStart: () => void }`. Calls `useFrameParts(board.project, board.sheet)` and `updateSummary` in a `useMemo`, and draws `UpdateSummary`. A component of its own, because the content of a `TopBarMenu` is mounted only while it is open, so the summary is not made while the author types notes
  - `create/UpdateMenu.tsx` (change): label and count as today; its content is `UpdateMenuBody`. `onStart`: `close()`, then `void actions.run.update(version.id)`
  - `create/RunStatus.tsx` (create): `{ state: Extract<CreateRunState, { kind: 'saving' | 'asking' }> }`. A chip `rounded-md border border-slate-300 bg-slate-50 px-3 py-1 text-sm`, `tabIndex={-1}`. `role="status"` around the words, the clock outside it (else it is read out each second): "Saving your changes…"; "Updating the storyboard…", "Creating a storyboard…", "Creating an animated draft…" with `formatElapsed(useElapsed(startedAt))`. When it appears and the focus is on the page's body, it takes it, because the menu button it replaces had it
  - `create/ReviewTopBar.tsx` (change): with `actions` and a run that saves or asks: `RunStatus`, also during *Compare* and while a version loads; `UpdateMenu` only without it
  - `create/RunProgress.tsx` (change): null while saving or asking; null for `done` of mode `update` with `faultsLeft.count === 0`; else as today
- Tests:
  - `tests/note-places.test.ts` (create): each row of the table, with `frameId`
  - `tests/update-summary.test.ts` (create, no jsdom): **the frames of the lines are those of `fixedInputOf`** for a frame, a scene, a story, a block and a key-visual note, each with no, one and all reached frames approved; for frame, scene and story notes the warning is there exactly when `reachLine(...).isIdle`; each reason, and the order when several hold; the notes in the order of `updateRequestOf`, blank ones and those of other versions left out; no text contains "sent to the model", "whole" or a time or price
  - The same file, `describe('as the server')`: with documents as `lib/server/__tests__/storyboard-update.test.ts` builds them, `planUpdate` refuses whenever `reason` is set, except for "No frame may change…"; and when `reason` is null, `planUpdate` is ok, its `plan.fixed.frames` are the frames of the lines *Approved* and *Stays*, and its `plan.notes` are the summary's notes
  - `tests/run-status.test.ts` (create): saving; asking for each mode with the clock counting (fake `Date` and interval); the clock is not in the live region; takes the focus only from the body
  - `tests/update-run.test.ts` (change): "Sends 2 notes…" becomes the notes and the three lines; no *Animate*; opening the menu, and a double click on its button, sends nothing; *Start update* sends one PUT and one POST; while it asks the chip shows "Updating the storyboard…" and "0:00" and there is no button *Update storyboard*; frames open and play; fields disabled; after a failure the menu is back and the row shows the message. The panel in the version menu stays until P4.3. Keep the file under 400 lines: the cases of *Restore this version* move to `tests/restore-version.test.ts`
  - `tests/review-page.ts` (change): `startUpdate(user)`: opens the menu and presses *Start update*
- Docs: `storyboard-review.md`, 6.1 (the button opens the summary, *Start update* starts the run; what stops it) and 6.2 (the chip)
- Acceptance: tests, typecheck and lint pass. `UpdateBar` has no import left
- Commit: `feat(story): a summary before an update (SR P4.2)`
- Parallel: no

### [x] P4.3 The *Update* tab

- Files:
  - `create/use-update-tabs.ts` (create): `useUpdateTabs(): UpdateTabs` as in *Design*. State `{ count: number; asks: ReadonlyMap<string, number> }`; `open` sets the version to `count + 1`, `close` deletes it. The object is memoised, `open` and `close` keep their identity
  - `create/StudioWorkspace.tsx` (change): holds it; in `onKept`, when the version kept has mode `update` (looked up in the server's document), `open(versionId)`; passes `updateTabs` to `ReviewStep`
  - `create/review-view.ts` (change): `REVIEW_TABS` gets `{ id: 'update', label: 'Update' }` last; `ReviewPlace` gets `asks: number` ("what `asksOf` gave when it was left")
  - `create/use-board-view.ts` (create): `useBoardLayout` moves here with the tab state

    ```ts
    export interface BoardView {
      layout: ReviewLayout; chooseLayout: (layout: ReviewLayout) => void;
      openFrame: (frameId: string) => void;
      isEnlarged: boolean; setEnlarged: (isEnlarged: boolean) => void;
      tab: ReviewTab; setTab: (tab: ReviewTab) => void;
    }
    export function useBoardView(playback: Pick<ReviewPlayback, 'pick' | 'frameId'>, start: ReviewPlace | undefined, asks: number): BoardView;
    ```

    First tab: `update` when `asks > 0` and it is not `start?.asks`; `notes` when `asks === 0` and the start's tab is `update`; else the start's tab, else `notes`. When `asks` changes later: to a number above 0, tab `update` and layout `one`; to 0, `notes` when the tab was `update`. Set in render with a remembered `asks`, as `useFoldedScenes` does
  - `create/update-report.ts` (create), pure:

    ```ts
    export type NoteOutcome = 'not-applied' | 'partly' | 'check' | 'applied';
    export interface ReportNote extends NotePlaceWords { id: string; text: string; outcome: NoteOutcome; /** 'Applied', 'Not applied: …', 'Check: this part looks the same'. */ words: string }
    export interface UpdateReport { notes: ReportNote[]; /** '4 notes sent: 2 applied, 1 not applied, 1 to check'. */ counts: string; /** 'Stayed as they were: frames 1.1 and 1.2.' */ stayed: string | null }
    /** Null: the version has no record of its notes. */
    export function updateReport(version: StoryboardVersion, view: StoryboardView, partsOf: (frameId: string) => readonly FramePart[]): UpdateReport | null;
    ```

    Counts in the order applied, partly applied, not applied, to check; zero parts left out; "1 note sent". `stayed`: "Stayed as it was: frame 1.1." for one, null for none; only frames, no key visuals. A note that is in both `notApplied` and `toCheck` is not applied
  - `create/UpdateTab.tsx` (create):

    ```ts
    export interface UpdateTabProps { basedOn: string; report: UpdateReport | null; isStill: boolean; onOpen: (frameId: string) => void; onClose: () => void }
    ```

    - Playing or moving: only "Pause to read what the update did." (AC-SR-002-3)
    - Heading `h3` "Update of v1", the counts, `ol aria-label="Notes of this update"`. A note with a `frameId` is a button (like a row of `NoteList`), without one a plain box; `where`, text, outcome in its colour (`text-emerald-700`, `text-amber-800`, `text-sky-800`), the outcome as part of the button's name
    - When a note says *Check*, one line under the counts: "Check means that the part came back exactly as it was. The change may be beside it: look and decide."
    - `stayed`; the button *Got it*. Without a report: "No record of the notes of this update." and *Got it*
  - `create/ReviewPanel.tsx` (change): prop `update: UpdateTabInfo | null`, with `export interface UpdateTabInfo { basedOn: string; report: UpdateReport | null; onClose: () => void }` in `update-report.ts`. The tabs shown are `REVIEW_TABS` without `update` when it is null; arrow keys, Home and End go over the tabs shown (`tabAt` gets the count). With five tabs `gap-0.5` and `px-2`, so that the row fits 20 rem. *Got it* first focuses the tab *Notes*, then calls `onClose`
  - `create/ReviewBoard.tsx`, `create/OneFrame.tsx` (change): props `updateTabs?: UpdateTabs`; `asks = updateTabs?.asksOf(version.id) ?? 0`; the info in a `useMemo`, null when `asks` is 0; `onPlace` gets `asks`. `onOpen` of the tab is `openFrame`
  - `create/ReviewStep.tsx` (change): `updateTabs?: UpdateTabs` (not part of `ReviewActions`); passes it on; `onShowUpdate` for the version menu: `compare.choose(null)`, `updateTabs.open(versionId)`
  - `create/ReviewTopBar.tsx`, `create/VersionMenu.tsx` (change): in place of `UpdateNotesPanel`, for an update version with a board: "Update of v1", the counts (or "No record of the notes of this update."), and with `onShowUpdate` the button *Show this update*, which closes the menu and calls it
- Tests:
  - `tests/update-report.test.ts` (create): each outcome; the order; counts with one, several and no parts; **an old record without `toCheck` and notes without `on`**; a note in both lists; a gone frame, scene, block; no record; nothing fixed
  - `tests/use-update-tabs.test.ts` (create, `renderHook`): open, close, open again gives a new number; two versions; identity
  - `tests/use-board-view.test.ts` (create, `renderHook`): each rule of the first tab; opening from `all`; closing on another tab keeps that tab
  - `tests/update-tab.test.ts` (create, `ReviewStep` with `useUpdateTabs` in a harness): a stored update version opens on *Notes* with four tabs (AC-SR-001-2); *Show this update* from the menu opens the tab, also from *All* and from *Compare*, with the menu closed; a click on a note opens its frame, the tab stays and nothing is selected; a note for a gone frame is no button; *Got it* closes the tab, focus on *Notes*, and the menu still has the counts; a *Check* note and its line; playing hides it; the arrow keys go through five tabs, then four; *Compare* and back keeps the tab; view only (no actions) has the tab too
  - `tests/update-run.test.ts` (change): **after a kept update the tab is open once; after *Got it* it is gone, and the version menu brings it back (AC-SR-004-2)**; to step 2 and back before *Got it*: still open; the row *Progress* is not there, but is when `faultsLeft` is not 0; a failed update opens no tab
  - `tests/review-page.ts` (change): `openTab` also takes `'Update'`. `tests/review-panel.test.ts` (change): `update: null` in its host
- Docs: `storyboard-review.md`, 6.3 (*Check* first in the list, the click opens the frame) and 6.5 (*Show this update*; after a reload the tab is found there)
- Acceptance: tests, typecheck and lint pass. `UpdateNotesPanel` has no import left but its own test
- Commit: `feat(story): the Update tab (SR P4.3)`
- Parallel: no

### [x] P4.4 The changed frames and *Hold to see before*

- Files:
  - `create/use-storyboard-version.ts` (change): `versionId: string | null`; null asks for nothing and stays `loading`
  - `create/use-base-version.ts` (create):

    ```ts
    export type BaseVersion =
      | { status: 'loading'; versionId: string }
      | { status: 'failed'; versionId: string; message: string; retry: () => void }
      | { status: 'ready'; versionId: string; board: LoadedBoard; comparison: VersionComparison };
    /** The version the shown update was made from; null for any other version. */
    export function useBaseVersion(storyboardId: string, shown: LoadedBoard | null): BaseVersion | null;
    ```

    `useStoryboardVersion`, `useLoadedBoard`, `compareVersions(base, shown)` in `useMemo`; the result memoised. Loaded without pictures: failed, "Version v1 has no pictures."
  - `create/ReviewStep.tsx` (change): calls it and passes `base` to `ReviewBoard` (optional prop there). It stays loaded during *Compare*
  - `create/change-marks.ts` (create): `CHANGE_MARKS: Readonly<Record<KeyFrameChangeKind, { text: string; className: string }>>`, the constant of `CompareRow.tsx`, which imports it
  - `create/frame-states.ts` (change): `FrameState.change?: 'changed' | 'new'`; `boardStates(view, review, changes?: ReadonlyMap<string, 'changed' | 'new'>)`; `frameChanges(comparison: VersionComparison): ReadonlyMap<string, 'changed' | 'new'>`; `SceneSummary` gets `changed` and `added`, `summaryWords` "2 changed" and "1 new" after the frames; `stateWords` puts the change first: "changed, 2 notes"
  - `create/FrameTile.tsx` (change): after the label a pill (`rounded px-1 text-[0.65rem] font-semibold`, `CHANGE_MARKS`, `aria-hidden`; the name of the tile already says it), before the title and the state
  - `create/ReviewBoard.tsx` (change): the changes only when `asks > 0` and `base` is ready, in the `useMemo` of the states, so *All* has them too
  - `create/update-report.ts` (change): `changeLines(comparison: VersionComparison, view: StoryboardView, basedOn: string): string[]`: "Changed: frames 1.3 to 1.5." · "New: frame 1.2." · "Gone: 1.4 The offer (in v1)." (listed with `listed`) · only "No frame changed." when nothing did. `UpdateTabInfo` gets `base: BaseVersion | null`
  - `create/UpdateTab.tsx` (change): prop `base`; under the counts the lines; loading: "Looking for the changed frames…"; failed: "The changed frames cannot be marked: " and the message, with *Try again* (`retry`)
  - `create/use-hold-before.ts` (create):

    ```ts
    export type HeldBy = { kind: 'pointer' } | { kind: 'key'; key: string } | { kind: 'press' };
    export interface HoldBefore { isOn: boolean; start: (by: HeldBy) => void; /** A press without pointer or key: on, or off again. */ toggle: () => void }
    export function useHoldBefore(frameId: string, canHold: boolean): HoldBefore;
    ```

    State: `{ frameId, by } | null`. `isOn` only when `canHold` and the frame is the one it was started on; when either is no longer so, the state is cleared in render, so that it does not come back by itself. `start` does nothing without `canHold`. While something is held, an effect listens on the window as the table in *Design* says: `keyup` compares the keys in lower case; `press` listens to nothing
  - `create/HoldBeforeButton.tsx` (create): `{ base: BaseVersion; isStill: boolean; hold: HoldBefore }`. Text "Hold to see before", look of *Note on this frame*, plus `touch-none select-none`. `aria-pressed={hold.isOn}`; `title`: "Hold this button or the key B". `onPointerDown` (button 0 only): `start` pointer. `onKeyDown` Space or Enter: `preventDefault`, and when not `repeat`, `start` key. `onKeyUp` Space or Enter: `preventDefault`. `onClick` with `detail === 0`: `toggle`. `onContextMenu`: `preventDefault`. No `setPointerCapture`. Disabled with a `title`: playing "Pause to see the frame before.", loading "Version v1 is loading.", failed the message
  - `create/BeforePicture.tsx` (create): `{ base: Extract<BaseVersion, { status: 'ready' }>; frameId: string; shownId: string }`. `absolute inset-0 z-30` over the pins, opaque (`bg-slate-200`). The row of `comparison.rows` with this frame; `row.left`: `Stage` of the base's project at `row.left.seconds`, `wholeText`, in `role="img"` named "Before, v1: Frame 1.2 Title"; tag at the top left "Before · v1", for `same` "Before · v1 · no change" (`bg-slate-900 text-white text-xs rounded px-2 py-0.5`). Without `row.left`: "This frame is new in v3." in the middle, no stage
  - `create/use-review-keys.ts` (change): `onBefore: (key: string) => boolean` in `ReviewKeys`; `b` and `B` like N, also allowed with Shift; on `event.repeat` it is handled without a new call
  - `create/OneFrame.tsx`, `create/ReviewBoard.tsx` (change): `useHoldBefore(frameId, status === 'still' && base?.status === 'ready')`; `onBefore` starts a key hold and returns whether it can; the button in `headAction`, also enlarged, there before *Note on this frame*; `BeforePicture` as last child of `ReviewFrame`, also view only. Without `base` no button
- Tests:
  - `tests/use-base-version.test.ts` (create, `renderHook`, `fakeApi`): null for a storyboard; ready; failed and *retry*; another version drops the late answer; no request for null
  - `tests/frame-states.test.ts`, `tests/frame-band.test.ts` (change): the words with a change; the summary of a folded scene
  - `tests/changed-frames.test.ts` (create, `ReviewStep` with v1 and v2): **the tiles marked are exactly the rows *Compare* shows as changed or new (AC-SR-004-3)**: read from the band, then turn *Compare* on and read `data-change`; the same under *All*; a second case with an update version whose answer has one frame more and one less (made in the test from `PARCEL_ANSWER`): "new" marked, the gone frame named in the tab; no marks before the tab opens, none after *Got it*, marks again after *Show this update*; the base fails: no marks, the line, *Try again* brings them
  - `tests/use-hold-before.test.ts` (create, `renderHook`): each row of the table; the `keyup` of another key does not end it; a `pointerup` does not end a key hold; another frame and back does not bring it back; not started when it cannot
  - `tests/hold-before.test.ts` (create): button by pointer (`fireEvent.pointerDown`, `pointerUp` on the window; the click that follows with `detail: 1` does nothing), Space, Enter, B; `click` with `detail: 0` twice; held B with `repeat` starts once; B in the note field types, in an open menu and with Ctrl does nothing; the picture has the name of the version before, the notes tab and the selection stay; `same` and new frame; disabled while playing, loading, failed; in *Enlarge*; → while B is held shows the next frame as it is now; no button on a storyboard that is no update
  - `tests/use-review-keys.test.ts` (change): `onBefore` in `start()`; B, Shift+B, `repeat`, in a field
  - Existing tests that show an update version without a route for its base must pass unchanged: a failed base shows only the disabled button, and the line in the tab while that is open
- Docs:
  - `storyboard-review.md`: 6.3 (*Changed* and *New*, while the tab is there), 6.4 (button and key B, new frames), the row for B in the table of keys: "B, held, on a still frame of an update | The same frame in the version before, as *Hold to see before*"
  - `docs/product-modules/story/storyboard-studio.md`, the note under *Step 4*: the summary, the *Update* tab and *Hold to see before* are built
- Acceptance: `pnpm check` passes. The stills of the band are not drawn again while something is held (the case in `tests/review-board.test.ts` still passes)
- Commit: `feat(story): changed frames and the version before (SR P4.4)`
- Parallel: no

### [x] P4.5 Preview (the lead, in the browser)

No code. Findings become one fix commit (`fix(story): … (SR P4.5)`).

- Start `story` from the worktree (port 3001; first check that no other checkout holds it). **Never press *Start update*.** Copy each `storyboard.json` used to the scratchpad first and put it back at the end; close the page before that, or its autosave writes over it
- Stored versions (sheet and changes as measured on 2026-12-22):

  | Storyboard | Version | Shows |
  |---|---|---|
  | `sb-round-1-hiring-steps-24d229` | v2, v3 (both of v1) | 4 notes applied; all 7 frames changed |
  | `sb-round-1-monthly-planning-board-c4ba1a` | v3 (of v1) | a frame note and a key-visual note; 1.3 to 1.5, 2.3 and 2.4 changed |
  | `sb-round-1-weekly-warehouse-status-62692d` | v4 (of v3) | 1 of 3 notes not applied; 1.2, 1.3 and 3.1 changed |
  | `sb-round-1-project-status-erp-4315d8` | v3 (of v1) | 1 of 2 not applied; only 1.4 changed |

- For each: *Show this update*, the notes and reasons, a click on each note, the marks against *Compare*, *Got it*, the version menu
- *Check*: no stored record has it. In the copy of the planning board write `"toCheck": ["<id of its first note>"]` into the `update` of v3, reload, look, put the file back
- *Hold to see before* by pointer, B, and Space on the button; on a changed and an unchanged frame; in *Enlarge*; let go outside the window; Alt+Tab while holding
- Approve: *Approve all frames* on a scene with one noted frame; the line; *Take back approvals*; the summary before and after, against the line under *Applies to*
- The summary: with several notes, with a long note, with every reached frame approved, with no notes. The menu button pressed twice fast sends nothing (network list)
- 1440 × 900 and 1280 × 720, stacked below 1024 px; keyboard only; the five tabs in one row
- Not seen here: the chip during a real run and the tab opening by itself; the tests cover them. The first paid run of the user or of the next test round shows them
- Screenshots of the scene menu, the summary, the *Update* tab with marks, and the frame before go to the user
- Parallel: no

## Risks and edge cases

- **The summary and the server disagree.** Both use `updateRequestOf`, `fixedInputOf`, `updateRequestFaults` and `noteOriginFaults`, but the server assembles the stored answer again and the page reads the stored project. The test against `planUpdate` guards it; when the server still refuses, its sentence shows in the row under the bar and nothing was paid.
- **An approval of a frame that is not in the version** also stops an update and cannot be taken back in the page. The page cannot write one; the engine's sentence shows. Left as it is.
- **All frames changed** (hiring-steps): every tile is marked. That is what *Compare* says; the notes were on the whole scene.
- **A changed title or hint** counts as changed in *Compare*, also on an approved frame, because the check allows it. The mark then stands beside ✓. *Hold to see before* shows the same picture and does not say "no change".
- **Frame labels move** when an update adds a frame: labels in the *Update* tab are those of the version shown. Only gone frames carry the label of the version before.
- **`onKept` runs on step 1 to 3**: the tab waits and shows when the author comes to step 4.
- **Memo.** `states`, the info of the tab, `base` and `updateTabs` must stay the same objects while the time runs.
- **A lost `pointerup`** (let go outside the window): the browser still sends it to the window in Chrome; else the next focus loss, frame change or *Play* ends it.

## Deviations from the master plan

- **The marks in the band move from P4.3 to P4.4.** Marks and *Hold to see before* both need the version before; loading it belongs in one step.
- **Added to P4.1** (the lead, from the re-review of P3): notes whose scene is not in the version are listed with *Delete*. The same goes for notes on building blocks and key visuals that are gone: they stop an update in the same way and were listed nowhere.
- **Stricter than the server:** an update that no frame may change for cannot be started.
- **The placeholder *Animate (next plan)* goes** with `UpdateBar`.
- The *Update* tab is remembered in memory only. After a reload it is found in the version menu, which the spec already allows after *Got it*.
- P5.1 stays as listed; `UpdateBar` and `UpdateNotesPanel` have no users after this phase.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1: review

Reviewed: 1d43655a, 0bce5e2b, 1ad70199, d4566fca. Fixed in `fix(story): findings of the approve-and-update review (SR P4.fix)`.

| Finding | Done |
|---|---|
| P-1 (plan) A paid run could start whose answer could never be kept: every frame fixed (frames approved in another tab), or a storyboard with `MAX_VERSIONS` versions | Both refused before any model call; the lead lifted "no change under `lib/server/`" for this. One rule for the summary and the server (`leavesNoFrameFree`); the server's words ask to reload the page. The limit of versions is checked by the route for every run that asks a model: update, storyboard and animated draft |
| N1 A fixed frame with a new title or hint stood in *Changed* and in *Stayed as they were* | Frames that *Compare* calls changed are left out of *Stayed* |
| N2 *Esc* right after opening a scene's menu went to the selection | The button `⋯` handles *Esc* while its menu is open |
| N3 A held key was released only when the letter matched | Matched by `event.code` of the key-down |
| N4 A kept update sent to "the version menu" for the notes not applied | Sends to the *Update* tab |
| N5 Five behaviours without a test | Tests for: the moment `BeforePicture` draws, B while playing, no *Update* tab for a new storyboard, the run chip during *Compare*, a block's approved frames reached through a shared icon |

Preview by the lead: scene menu, summary, marks, *Update* tab with and without *Check* and *Hold to see before* in screenshots of the implementers' runs; the *Update* tab, *Blocks* links and *Compare* by hand on the stored warehouse version 4.
