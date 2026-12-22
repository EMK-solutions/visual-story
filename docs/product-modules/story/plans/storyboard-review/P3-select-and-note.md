# P3 — Select and write notes

Master plan: [master-plan.md](./master-plan.md) · Status: done, open for findings of the trial

## Context

The author selects a part of the still frame and writes notes on it, several per frame, each with its reach. After this phase the user tries the page: writing, changing, moving and deleting notes and an update with today's menu must all work.

- Spec: [storyboard-review.md](../../storyboard-review.md), sections 2.5, 3, 4 and 5.3. Criteria: AC-SR-002-1 to 002-5, AC-SR-003-1 to 003-3, and AC-SR-001-4 again. Decisions 1, 2, 3 and 7 of the master plan, [ADR-012](../../../../technical-architecture/adr-012-notes-on-parts-of-a-frame.md).
- Rules: root `AGENTS.md`. Files under 400 lines, functions under 50, one component per file, no mutation.
- From P1 (story-core): `frameParts`, `partPath`, `outerPart`, `clickedPart`, `isSamePart`, types `FramePart`, `FramePartRef`, `NoteOrigin`. From P1 (`lib/storyboard-notes.ts`): `newNoteId`, `addNote`, `changeNote`, `removeNote`, `notesReaching`, `noteLimit`, `NoteReach`, `NewNote`.
- From P2: `ReviewBoard` (state), `ReviewFrame` (`children` lie exactly over the picture), `ReviewPanel`, `NotesTab`, `FrameBand`, `useReviewKeys` (skips handled events, one `onEscape`).
- P2 fixes land meanwhile (label of the approve button, the frame shown after *Compare*, the band in narrow windows). Start each step from the code as it is then, and keep those changes.
- Not changed: `packages/`, `Stage`, `StoryViewer`, routes, the document's schema, `UpdateBar`, `BlockNote`, `KeyVisualNotes`.

Paths: `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`, `lib/` is `apps/story/src/lib/`.

Look: today's studio (slate). The selection alone is teal, as in the approved mock-up: solid `border-2 border-teal-400` for selected, dashed for hover and keyboard focus, both with `ring-1 ring-slate-900/60` so that they show on light and dark pictures. Name tags and pins are `bg-teal-400 text-slate-950`.

## Design

### Two states, kept apart

| State | Owner | Holds |
|---|---|---|
| Selection | `use-selection.ts` | which frame, and what on it. Knows nothing of notes, so direct edits can use it later |
| Open note | `use-open-note.ts` | the note in the field: its id, origin and reach. Its text lives in the document |

Both are called in `ReviewBoard`, because the band, the picture and the panel use them.

```ts
// create/selection.ts (pure)
export interface FramePlace { frameId: string; sceneId: string }
/** What is selected. 'story' only for an opened note that was written on no frame. */
export type SelectionTarget = { kind: 'frame' } | { kind: 'part'; part: FramePartRef } | { kind: 'scene' } | { kind: 'story' };
/** `isChosen`: the author chose it. False for the frame when nothing is selected. */
export interface Selection extends FramePlace { target: SelectionTarget; isChosen: boolean }
/** Frame and target as one string; `isChosen` is not in it. */
export function selectionKey(selection: Selection): string;
/** All parts, in tree order. */
export function flatParts(parts: readonly FramePart[]): FramePart[];
/** The next or previous part of the same level; null at its ends. */
export function siblingPart(parts: readonly FramePart[], ref: FramePartRef, by: 1 | -1): FramePart | null;

// create/use-selection.ts
export interface SelectionOptions {
  place: FramePlace; parts: readonly FramePart[]; isStill: boolean;
  /** Rests on the frame, in *One frame*. */
  openFrame: (frameId: string) => void;
  /** The author selected something: the panel shows *Notes*. */
  onSelect: () => void;
}
export interface SelectionState {
  selection: Selection;
  /** From the outermost part to the selected one; [] without a part. */
  path: readonly FramePart[];
  /** On the frame shown. Null: nothing is selected. The same target again keeps everything as it is. */
  select(target: SelectionTarget | null): void;
  /** On any frame, which is opened first. */
  selectIn(place: FramePlace, target: SelectionTarget): void;
  /** One level out; false when nothing was selected or the story plays. */
  goOut(): boolean;
}
```

Rules:

- The selection ends when the frame shown changes, by the "set state in render" pattern of `useFoldedScenes`. It survives *Play* and *Pause* on the same frame.
- `goOut`: part → `outerPart`, or nothing at a root; frame, scene or story that was chosen → nothing; nothing → `false`.
- Functions keep their identity (ref pattern of `use-review-playback.ts`), and each hook returns a `useMemo` object, so the memo of the band and the panel holds while the time runs.

```ts
// create/use-open-note.ts
/** What the document does not have while the text is blank. */
export interface NoteDraft { id: string; on?: NoteOrigin; reach: NoteReach }
export interface OpenNote {
  draft: NoteDraft;
  /** From the document; '' for a new note. */
  text: string;
  isNew: boolean;
  /** Why the field is off; null when it is on. */
  blocked: 'running' | 'approved' | 'limit' | null;
  /** The field should take the focus; it calls `fieldReady` once it has it. */
  asksField: boolean;
  fieldReady(): void;
  askField(): void;
  write(text: string): void;
  setReach(scope: NoteReach['scope']): void;
  /** A new, empty note on the same selection; asks for the field. */
  addAnother(): void;
  /** Removes it and leaves an empty new note on the same selection; asks for the field. */
  remove(): void;
  /** Selects the note's frame and part, opens it and asks for the field. */
  open(note: StoryboardNote): void;
}
```

### Which note is open

- A new selection opens the **last** note written there, as in the mock-up; without one, a new empty note. "Written there" (`notesOn` in `note-draft.ts`):
  - part: `on` names this frame and this part, whatever the reach;
  - frame: `on` names this frame without a part, or a frame note without `on` on this frame;
  - scene, story: a note of that scope and target without `on`.
- A new note reaches *This frame*; on a scene *This scene*. `on` is `{ frameId, part? }` for a frame or a part, also with nothing selected, and absent for a scene.
- The draft keeps its id while the text is cleared and typed again: `write('')` removes the note, the next letter adds it again with the same id, origin and reach.
- `setReach`: *This frame* is the frame of the selection, *This scene* its scene. `on` follows `originFor` (below). A note without `on` changes its selection with its reach (scene, story; on *This frame* it gets `on` and the frame is selected).
- `open`: the frame is `on.frameId`, else a frame note's `target`, else the frame shown. A part that is not in the frame's tree selects the frame, `on` stays. A frame that is not in the version: nothing happens; the list has *Delete* in the row of such a note, instead of opening it.
- A click on the tile of the frame shown selects that frame, so a selected scene or part ends (the lead, 2026-12-22). The tile of another frame only opens it.

### Approved frames

A frame is approved or has notes of its own, never both. The approval is never taken back silently.

| Case | What happens |
|---|---|
| A new note is started on an approved frame or its part | The frame can be selected as any other. In place of the field: "✓ Approved. An update cannot change this frame." and the button *Take back approval* (then the field is there, with the cursor in it). Under it "For a note on other frames, choose This scene or Whole story." and *Applies to*, without its line on frames. *This scene* or *Whole story* brings the field. The approval stands once: the block at the bottom of the tab is left out then, and stays for a scene, a story note or a wider reach. After *Approve frame* the focus goes on to *Take back approval*. *N* puts the focus on that button, *Esc* there leaves it like the field (the lead, 2026-12-22) |
| A scene or story note is moved to an approved frame | *This frame* is disabled, with the line "Frame 1.2 is approved, so the note cannot be on it alone." |
| Old data with both | The approval can be taken back, the note can be changed and deleted. Cleared in the field, it can be typed again |
| The frame has own notes | *Approve* is disabled: "Remove the note to approve this frame." or "Remove the 2 notes to approve this frame." Notes with a wider reach do not block it |

`boardReview.writeNote` refuses the same cases, so no control can make them.

### Data

`lib/storyboard-notes.ts`:

```ts
/** The origin of a note with this reach: on another key frame than the one it was written on, that frame. */
export function originFor(on: NoteOrigin | undefined, reach: NoteReach): NoteOrigin | undefined;   // the rule of today's `withReach`, which now uses it
/** The note as the author has it now: added when its id is new, else its text and reach changed; blank text removes it. The same array when nothing changes. */
export function writeNote(notes: readonly StoryboardNote[], note: NewNote, now: Date): StoryboardNote[];
```

`ReviewActions` gets `writeNote(note: NewNote): void` and `removeNote(id: string): void`; `setNote` stays for building blocks and older key-visual notes (and, until P5.1, the components without a user). `BoardReview` gets:

```ts
/** The version's notes, in stored order. */
notes: readonly StoryboardNote[];
/** `noteLimit`. */
limit: string | null;
/** Nothing while a run is under way, for a new note past the limit, or for one that would start on or move to an approved frame alone. */
writeNote(note: Omit<NewNote, 'versionId'>, isKept?: boolean): void;
/** Nothing while a run is under way. */
removeNote(id: string): void;
```

In `StudioWorkspace` both go through `change((edit) => …)` with the pure functions on `edit.notes`, after today's check that something changes. So the autosave works as for every other edit.

### Keys

| Where | Key | Does |
|---|---|---|
| Anywhere but a field | ← → PageUp PageDown | The frame, as today, also with the focus on a part (the focus then goes to a part of the new frame) |
| Anywhere but a field or button | Space | Plays, as today. A click by pointer does not focus the part, so Space still plays after it |
| On a part | Enter, Space | Selects it; when it is selected, its first part inside; without one nothing |
| On a part | ↑ ↓ | Selects the part before or after on the same level |
| Anywhere but a field or an open menu, on a still frame | N | Puts the cursor into the note field of the selection, or on *Take back approval* when that stands in its place. In *Enlarge* with nothing selected: the note on the frame. A part that has the focus but is not selected is selected first, so that the note is on it (the lead, 2026-12-22) |
| In the note field | Esc | Leaves the field: the focus goes to the selected part, else to the first one |
| In another field | Esc | Nothing on the page |
| Menu open | Esc | Closes the menu |
| Else | Esc | One level out, the tab stays; with nothing selected, closes *Enlarge*. Held down, it counts once |

The parts are real buttons, one Tab stop for all (roving `tabIndex`): screen readers list them, and the arrows ← → stay with the player.

### Where things go

```
ReviewBoard      playback, layout, tab, review, states, selection, open note, groups of notes
├ FrameBand      + scene titles that select
├ AllFrames
└ OneFrame       (new; takes both columns out of ReviewBoard)
  ├ ReviewFrame  children: SelectionLayer (with NotePins) · popup: NotePopup, only enlarged
  └ ReviewPanel → NotesTab: NoteEditor (not while enlarged) · NoteList · ApproveFrame
```

## Commands while working

From the worktree root:

- Named files: `pnpm --filter @visual-flow/story exec vitest run src/components/create/__tests__/selection-layer.test.ts`
- The studio: `pnpm --filter @visual-flow/story exec vitest run components/create storyboard-notes`
- Types and lint: `pnpm --filter @visual-flow/story typecheck`, `pnpm --filter @visual-flow/story lint`
- Before each commit: the last two lines. `pnpm check` at the end of the phase

Component tests follow `tests/review-notes.test.ts` (jsdom, `createElement`, `ResizeObserver` stubbed). Nested parts: `KEY_FRAMES_BLOCKS_FIXTURE`, frame `k2` (area Rail holds the card `brief`, "The brief step", with `brief--number` and `brief--label`; `brief-ring` has the card's box). For pointer cases stub `getBoundingClientRect` of the layer as 1000 × 562.5 and take points from `frameParts(...)`, not from numbers written down.

## Steps

### [x] P3.1 Select parts of a still frame

- Files:
  - `create/selection.ts`, `create/use-selection.ts` (create): as in *Design*
  - `create/use-frame-parts.ts` (create): `useFrameParts(project: Project, sheet: KeyFramesSheet): (frameId: string) => readonly FramePart[]`; each frame's tree is made once (a `Map` inside `useMemo` on both)
  - `create/PartBox.tsx` (create): one part as a `button type="button"`, `absolute`, `pointer-events-none`, its box in %. `aria-label`: name, then ", area" for an area, then ", 3 parts inside"; `aria-pressed`. Its name tag (`aria-hidden`, truncated at `max-w-60`) shows when selected, hovered or `focus-visible`: above the box, inside it at the top when `box.y < 0.06`; from the box's right edge when `box.x > 0.7`

    ```ts
    export interface PartBoxProps { part: FramePart; isSelected: boolean; isHovered: boolean; isTabStop: boolean; onPress: (part: FramePart) => void; onFocus: (part: FramePart) => void }
    ```
  - `create/SelectionLayer.tsx` (create):

    ```ts
    export interface SelectionLayerProps {
      frameId: string;
      /** '1.2'. */
      label: string;
      parts: readonly FramePart[];
      selected: FramePartRef | null;
      /** Null: a place outside every part. */
      onSelect: (part: FramePartRef | null) => void;
      /** N on a part. */
      onWriteNote: () => void;
      ref?: Ref<HTMLDivElement>;
      /** Drawn over the parts. */
      children?: ReactNode;
    }
    ```

    - `div.absolute.inset-0` with `role="group"`, `aria-label="Parts of frame 1.2"`, `aria-describedby` a `sr-only` line: "Enter selects a part, and goes into a selected one. Up and down: the parts beside it. Escape: one level out. N: write the note."
    - pointer: the point as a share of the layer's own rectangle (nothing when its width is 0). Move: hovered = `clickedPart(parts, point, selected)`, state set only when the part changes; leave: none. Click: `onSelect` of the same answer. `cursor-pointer` over a part
    - one `PartBox` per part of `flatParts`. A press stops the event, so the layer does not take it for a click at a point. The Tab stop: the selected part, else the one focused last, else the first
    - keys as in the table, `preventDefault` for ↑ ↓ N; none with Ctrl, Alt or Meta. When the selection changes while a part has the focus, the focus goes to the selected part (`preventScroll`). ← → and Page keys are left to the window; the layer remembers that they were pressed on a part and focuses the new frame's Tab stop once `frameId` changes. That memory ends on blur
  - `create/OneFrame.tsx` (create): `ReviewFrame` and `ReviewPanel` as they stand in `ReviewBoard`, in a fragment; `SelectionLayer` as child of `ReviewFrame` only when `status === 'still'` and there is a `review`
  - `create/ReviewBoard.tsx` (change): `useFrameParts`, `useSelection` (`onSelect`: tab `notes`), `OneFrame`; `onEscape` asks `goOut()` first, then closes *Enlarge*. Hooks run before the `return null` without a frame
  - `create/TopBarMenu.tsx` (change): while open, *Esc* is heard on `document` (not when `defaultPrevented`) instead of only inside the box, so that an open menu closes before the selection ends, wherever the focus is
- Tests:
  - `tests/selection.test.ts` (create): `flatParts`; `siblingPart` among roots, areas and texts of a card, at both ends, an unknown part; `selectionKey` differs by frame, kind and id (an area and an element of one name), not by `isChosen`
  - `tests/use-selection.test.ts` (create, `renderHook`): starts with the frame, not chosen; select a part, its path; the same part again gives the same object; `goOut` from text to card to area to nothing to `false`; false while playing; a new frame ends the selection and going back does not bring it back; play and pause on one frame keep it; `selectIn` opens the frame and keeps the target; a part that is not in the tree gives an empty path; the functions keep their identity
  - `tests/selection-layer.test.ts` (create): **an area, a card and a text each by pointer** (card, again: its text; between cards: the area; outside: null) **and each by keyboard** (Enter, ↓, ↑, Enter goes in); hover names the part and shows after a click what the next click reaches; leaving clears it; one Tab stop; names of an area, a card with parts, a text; ↑ and ↓ are handled, ← and → are not; Space presses the part; N; the focus follows the selection only when it was on a part; after → the focus is on a part of the new frame
  - `tests/review-board.test.ts` (change): selecting changes to *Notes* from another tab; Space after a click on the picture plays; no layer while playing, while a move ends and in *All*; ***Esc*: field untouched by the window hook, then an open menu, then text → card → area → nothing, then *Enlarge***; without actions no layer
  - `tests/top-bar-menu.test.ts` (change): *Esc* with the focus outside closes an open menu; a handled *Esc* does not
- Docs: none yet (P3.4)
- Acceptance: tests, typecheck and lint pass. By eye on hiring-steps v3, frame 1.2: card, text, area; the outline fits the part at both window sizes
- Commit: `feat(story): select a part of the frame (SR P3.1)`
- Parallel: no

### [x] P3.2 The note editor

The *Notes* tab gets one editor instead of the three boxes. Until P3.3 an older note on the story has no way to be opened; that is only between these two commits.

- Files:
  - `lib/storyboard-notes.ts` (change): `originFor`, `writeNote`
  - `create/review-actions.ts`, `create/board-review.ts`, `create/StudioWorkspace.tsx` (change): as under *Data*
  - `create/note-draft.ts` (create), pure:

    ```ts
    /** The notes written on this selection, in stored order. */
    export function notesOn(notes: readonly StoryboardNote[], selection: Selection): StoryboardNote[];
    export function draftOf(note: StoryboardNote): NoteDraft;
    export function newDraft(selection: Selection, id: string): NoteDraft;
    export function reachOf(scope: NoteReach['scope'], place: FramePlace): NoteReach;
    /** What a note with this origin and scope selects. */
    export function targetOf(on: NoteOrigin | undefined, scope: NoteReach['scope']): SelectionTarget;
    ```
  - `create/use-open-note.ts` (create): `useOpenNote(selection: SelectionState, review: BoardReview | undefined, view: StoryboardView, partsOf: (frameId: string) => readonly FramePart[]): OpenNote | null` (null without a review). State: the draft with the `selectionKey` it was made for; another key makes a new one in render. `open`, `setReach` set selection and draft together, with the key of the new selection
  - `create/reach-words.ts` (create), pure:

    ```ts
    /** '1.2 to 1.6', '1.1 and 1.3', '1.2 to 1.6 and 2.1': three or more in a row within a scene as a range; ids in story order. */
    export function frameRanges(view: StoryboardView, ids: readonly string[]): string;
    /** The line under *Applies to*; `isIdle`: no frame may change. */
    export function reachLine(view: StoryboardView, reach: NoteReach, isApproved: (frameId: string) => boolean): { text: string; isIdle: boolean };
    /** 'Note on frame 1.2', 'Note on Role brief, frame 1.2', `sceneNoteLabel`, 'Note on the story'. */
    export function noteLabel(selection: Selection, path: readonly FramePart[], scene: SceneView, frame: FrameView): string;
    ```

    Lines: "Only frame 1.2 may change." · "May change frames 1.2 to 1.6. 1.1 is approved and stays." · "… 1.1 and 1.3 are approved and stay." · "No frame may change: 1.1 and 1.2 are approved."
  - `create/NotePath.tsx` (create): `<nav aria-label="Selected">` with an `ol`: *Scene 1 › Frame 1.2 › Rail › Role brief*, each step a button that selects it, the selected one with `aria-current="true"`. A scene ends at *Scene 1*; an older story note shows only *Whole story*, as text. Props: `{ scene, frame, selection: SelectionState }`
  - `create/AppliesTo.tsx` (create): `role="group"` named *Applies to* with *This frame*, *This scene*, *Whole story* (`aria-pressed`), the line under it (`aria-describedby`; amber when `isIdle`), and the reason when *This frame* is disabled. Props: `{ view, frame, note: OpenNote, review }`
  - `create/NoteEditor.tsx` (create), used by the panel now and the pop-up in P3.4:

    ```ts
    export interface NoteEditorProps { view: StoryboardView; scene: SceneView; frame: FrameView; selection: SelectionState; note: OpenNote; review: BoardReview; /** *Esc* in the field. */ onLeave: () => void }
    ```

    `NotePath`; the field (`LimitedField`, `textarea`, 4 rows, `NOTE_TEXT_LIMIT`, placeholder "What should change?", name `noteLabel`, `key={draft.id}`); `AppliesTo`; for a note that exists *Add another note* and *Delete note*. *Esc* in the field, not while an input method composes: `preventDefault`, `onLeave`. Focus on `asksField`: in an effect, cursor at the end, then `fieldReady`. When blocked the field is disabled with its reason: `running` "Notes cannot be changed while the update runs.", `approved` as under *Approved frames* (`ApproveFrame` in place of the field), `limit` the text of `review.limit`. While running every button of the editor but the path is disabled
  - `create/ApproveFrame.tsx` (create): the approval out of `NotesTab`, with the line for several notes; at the bottom of the tab, as in the mock-up
  - `create/NotesTab.tsx`, `create/ReviewPanel.tsx`, `create/OneFrame.tsx`, `create/ReviewBoard.tsx` (change): pass `selection`, `note`, `onLeave`; the three `PlaceNote` boxes go. `onLeave` focuses the layer's Tab stop (`button[tabindex="0"]` in its ref), or takes the focus off the field when there is none. N on a part is `askField`
- Tests:
  - `tests/note-state.ts` (create): `useNoteState(initial: { notes?; approvals?; runState? })` gives real `ReviewActions` on React state (as the hosts in `review-notes.test.ts`, `review-panel.test.ts`), used by them and the new tests; the other `ReviewActions` literals get the two functions as `vi.fn()`
  - `tests/review-page.ts` (change): `noteField()` (`textbox`, `/^Note on /`), `applyTo(user, 'This frame' | 'This scene' | 'Whole story')`
  - `lib/__tests__/storyboard-notes.test.ts` (change): `originFor`, all cases; `writeNote`: adds, changes text, changes reach, removes on blank, adds again under the same id with its `on`; an existing note without `on` gets none from a change of text; the same array when nothing changes; results pass `storyboardEditSchema`'s `notes`
  - `tests/note-draft.test.ts` (create): `notesOn` for each kind of selection, with a scene note written on the part, an old frame, scene and story note, a note of another frame; the drafts; `targetOf`
  - `tests/reach-words.test.ts` (create): ranges (one, two, three in a row, across scenes, a gap); each line; **for every reach and several approvals the frames named are those of `fixedInputOf`** with one note of that reach (parcel sheet)
  - `tests/use-open-note.test.ts` (create): each new note has another id, and `on` with the frame, with the part, none for a scene; **two notes on one part** by *Add another note*; selecting the part again opens the last; clear and type again keeps the id; the reach goes frame → scene → story → frame and keeps `on`; an old frame, scene and story note opens, is changed and moved; a note on another frame opens there; an unknown part, an unknown frame; blocked by a run, by the limit (a new note only), by an approval; nothing is written in any of them, also when called directly
  - `tests/note-editor.test.ts` (create): path steps select; typed text is in the document at once; blank only is not kept; the three reaches with their lines; approved frame: no field, *Take back approval* brings it with the focus in it, *This scene* brings it too; a scene note on an approved frame cannot become *This frame*; delete; paste over the limit says it was cut; *Esc* in the field focuses the selected part, and while composing does nothing
  - `tests/review-panel.test.ts`, `review-notes.test.ts`, `review-board.test.ts`, `update-run.test.ts`, `storyboard-studio.test.ts` (change): cases with the scene box and the story box now choose the reach; every other expectation stays. New in `update-run.test.ts`: a note written on a part is saved with `on` and the request is sent after it
- Docs: none yet
- Acceptance: tests, typecheck and lint pass. `withNote` is called only through `setNote`; `NotesTab` does not use `setNote`
- Commit: `feat(story): write notes on a part, with their reach (SR P3.2)`
- Parallel: no

### [x] P3.3 The list, the pins and the scene

- Files:
  - `create/note-list.ts` (create), pure:

    ```ts
    /** `number`: 1, 2, … through all groups of the frame shown; the pins use it too. `where`: 'Role brief', 'Frame 1.3 · Offer', 'Scene 1'. */
    export interface ListedNote { number: number; note: StoryboardNote; where: string }
    export interface NoteGroup { scope: NoteReach['scope']; title: string; notes: ListedNote[] }
    /** *This frame*, *All of scene 1*, *Whole story*, without empty groups (`notesReaching`). */
    export function noteGroups(notes: readonly StoryboardNote[], versionId: string, scene: SceneView, frame: FrameView, view: StoryboardView, partsOf: (frameId: string) => readonly FramePart[]): NoteGroup[];
    /** One per noted part of the frame shown. `x`, `y`: its top right corner, kept 2 % inside the picture. `shift`: how many pins already stand there. */
    export interface NotePin { part: FramePart; notes: ListedNote[]; x: number; y: number; shift: number }
    export function notePins(groups: readonly NoteGroup[], frameId: string, parts: readonly FramePart[]): NotePin[];
    ```

    `where`: the part's name, or *Frame 1.2* without a part, with the frame in front when it is not the one shown; "part not found" for a part that is not in its frame; a note without `on`: *Frame 1.2*, *Scene 1*, *Whole story*. A note written on another frame has no pin here. Two pins stand at one place when both corners are within 0.02
  - `create/NoteList.tsx` (create): per group an `h3` and an `ol`; each note a button with its number, `where` and text (`line-clamp-3`), `aria-current="true"` with a thicker border when it is open; a click calls `note.open`. Without any note: "No notes on this frame yet. Click a part of the picture to write one on it, and click it again to go one level in."
  - `create/NotePins.tsx` (create): the children of `SelectionLayer`. A round button per pin with its numbers ("1", "1, 3"), named "Note 1 on Role brief" / "Notes 1 and 3 on Role brief", moved left by `shift` pin widths. A click opens its first note, or the next one when one of them is open, and does not reach the layer
  - `create/board-review.ts` (change): `versionId: string` in `BoardReview`, for `noteGroups`
  - `create/NotesTab.tsx`, `create/OneFrame.tsx`, `create/ReviewBoard.tsx` (change): the groups in `useMemo`, to the list and the pins
  - `create/FrameBand.tsx` (change): new props `selectedSceneId: string | null`, `onScene?: (sceneId: string) => void` (absent: view only, the title stays text). The title becomes a button beside the fold button: its text `1 In the warehouse`, the scene's own notes as `1 ✎` (`aria-hidden`) with ", 1 note" as `sr-only`, `aria-pressed`, `title="Write a note on this scene"`; selected: teal ground and `ring-2 ring-slate-900`
  - `create/ReviewBoard.tsx`: `onScene` calls `selectIn` with the frame shown when it is in that scene, else the scene's first frame. It rests the player and leaves *All*
- Tests:
  - `tests/note-list.test.ts` (create): the three groups in order with numbers through them; no empty group; old notes without `on`; **a scene note is in the list of every frame of the scene**, with the frame it was written on; block and key-visual notes and other versions are not; "part not found"; pins: one for two notes on a part, none for notes on the frame or another frame, a scene note has one on its own frame, the card and its ring do not cover each other, a part at the edge stays inside
  - `tests/note-pins.test.ts` (create): names, numbers, a click opens, again the next, the layer's `onSelect` is not called
  - `tests/review-notes.test.ts` (change): a click on a note opens its frame and part, with the focus in the field and the text in it; an old note of each scope shows and can be changed, moved and deleted, and keeps its id; the numbers in list and pins agree; after a delete they close up; at the limit of 200 notes a new one is refused and the others can still be changed
  - `tests/frame-band.test.ts` (change): the title selects, the fold button does not and still folds; `aria-pressed`; the count; without `onScene` it is text
  - `tests/review-board.test.ts` (change): a scene of another frame opens its first frame and selects the scene, also from *All* and while playing; no pins, no list, no field while playing; the band's stills are still not drawn again (the existing case)
- Docs: none yet
- Acceptance: tests, typecheck and lint pass
- Commit: `feat(story): the notes that reach a frame, with pins (SR P3.3)`
- Parallel: no

### [x] P3.4 Notes in *Enlarge*

- Files:
  - `create/popup-place.ts` (create), pure:

    ```ts
    export interface Rect { left: number; top: number; width: number; height: number }
    /** Beside the part, wholly inside the room: right, left, below, above, the first that fits, 12 px away; else, and without a part, at the top right of the room. Its other axis is centred on the part and pushed inside. */
    export function popupPlace(part: Rect | null, size: { width: number; height: number }, room: Rect): { left: number; top: number };
    ```
  - `create/NotePopup.tsx` (create): `role="group"`, `aria-label="Note"`, `absolute z-30 w-80 max-w-full` (above the pins), white, border, shadow, with `NoteEditor` and *Done* (nothing selected, focus to the layer). When a key closes it with the focus inside, the focus goes to the layer too. Props: those of `NoteEditor` and `box: FramePart['box'] | null`, `onDone`. In a `useLayoutEffect` it measures itself, `.review-room` and `.review-picture` (found in its `section`), sets the place relative to that section, and again from a `ResizeObserver` on itself and the room; state is set only when the place changes. Highest height: the room's, then it scrolls inside. The room ends above the caption, so the player's controls are never covered
  - `create/ReviewFrame.tsx` (change): `headAction?: ReactNode` before *Close*, `popup?: ReactNode` after `.review-room` and **outside** it: `container-type` would make `.review-room` the box of its placed children. The pop-up is `absolute` in the section, which is `fixed inset-0`
  - `create/OneFrame.tsx` (change): enlarged, still and with a review: `popup` when `selection.isChosen`; `headAction` the button *Note on this frame*, which selects the frame and asks for the field. The panel's *Notes* tab has no editor while enlarged (prop `hasEditor`), so there is one field at a time
  - Docs:
    - `docs/product-modules/story/storyboard-review.md`: the table *Keys* of this file, shortened, under section 3; in section 4: selecting a place opens its last note, *Add another note*, one number for list and pin; in section 5: the first two rows of *Approved frames*; the line "Until P3 …" under *Tabs of the panel* goes; US-SR-002 and US-SR-003 `InProgress`
    - `docs/product-modules/story/storyboard-studio.md`, the note under *Step 4*: notes on parts are built, the update summary is not yet
- Tests:
  - `tests/popup-place.test.ts` (create): each side in turn; a part over the whole width; no part; a part in each corner; the result is always inside the room, also for a pop-up as high as the room
  - `tests/review-frame.test.ts` (change): `popup` is in the section and not in `.review-room`; Tab stays inside with it
  - `tests/review-board.test.ts` (change): *Enlarge* with a part selected shows the pop-up with its note; one field in the page; a note typed there is in the list after closing; *Note on this frame*; *Done* and *Esc* close the pop-up, ***Esc* with nothing selected closes *Enlarge***; ← → change the frame and close the pop-up; no pop-up while playing
- Acceptance: `pnpm check` passes
- Commit: `feat(story): notes in the enlarged frame (SR P3.4)`
- Parallel: no

### [x] P3.5 Preview (the lead, in the browser)

No code. Findings become one fix commit (`fix(story): … (SR P3.5)`).

- Start `story` from the worktree (port 3001; first check that no other checkout holds it). No model call: do not press *Update storyboard* inside the menu. Copy `storyboard.json` of the two storyboards to the scratchpad first, and put them back at the end
- `/create?id=sb-round-1-hiring-steps-24d229&step=4`, at 1440 × 900 and 1280 × 720:
  - version 1: the user's four older notes (frames p1, p2, p7 and the scene) show, open and keep their text
  - on version 3, the same four written again on parts: the icon and the caption of 1.2, the row of steps of 1.1, the card of the active step with *This scene*, the "4 weeks" of the last frame. Read `storyboard.json`: `on`, reach, ids; no doubled id
  - move one to the scene and back; two on one card; approve a frame and try to write on it; take the approval back
  - each line under *Applies to* against the approvals; the *Update* menu counts the notes and names the same frames
- Monthly planning board (`sb-round-1-monthly-planning-board-c4ba1a`): `customer-portal` in frame p3 with the overlay on it, small texts, many parts; pins near the edges and on each other
- *Enlarge* at both sizes: the pop-up beside parts in the four corners and beside a full-width area, with a long text in it
- Keyboard only: from the band into the picture, into a card, out, into the note and back, the list, *Enlarge*. A visible focus everywhere. The selection shows on a light theme too
- Play from a selected part: picture only. Nothing scrolls at 1440 × 900 with an empty list
- Screenshots of both storyboards, the pop-up and the list go to the user; then the trial starts
- Parallel: no

## Risks and edge cases

- **A note's text blank for a moment.** The document has no blank notes. Only the draft keeps id, origin and reach then; a frame change drops the draft, which is right, because nothing was written.
- **Two updates in one event** (`openFrame` with a selection): the frame shown and the selection must change in the same render, or the new selection is dropped as belonging to another frame. Tested by `selectIn`.
- **Memo.** `selection`, the open note and the groups must stay the same objects while the time runs; the P2 test on drawn stills guards the band only, so check the panel with the profiler or a counter once.
- **Focus on a part that goes away** (frame change, *Play*): handled for ← → and Page keys; *Play* is pressed on its own button or on the page.
- **A scene whose frames are all approved** can still get a note; the line says that no frame may change. The summary of P4.2 will say it again before a paid run.
- **A part that is not found** can only come from an older engine. The update refuses such a note before any model call; the list says "part not found", and the author opens and deletes it. For a frame that is not found the row itself has *Delete*.

## Deviations from the master plan

Nothing in or out of scope changes. Choices the spec left open:

- What happens on an approved frame: see *Approved frames*. The approval is never taken back without a press.
- Selecting a place that has notes opens the last one, as the mock-up does for its single note; *Add another note* starts a new one.
- *Enlarge* has a button *Note on this frame*, because nothing selected shows no pop-up there.
- `TopBarMenu` hears *Esc* anywhere while open, for the order field, menu, selection, *Enlarge*.
- For P5.1: narrow `setNote` and `noteText` to building blocks and key visuals once the unused components are gone.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1: review and the lead's preview

Fixed in `fix(story): findings of the select-and-note review (SR P3.fix)`.

| Finding | Done |
|---|---|
| B1 (blocking) `Map.groupBy` needs Node 21, CI has Node 20 | Grouped with a `reduce`. The tests of `create/` also pass with `Map.groupBy` and `Object.groupBy` deleted |
| B2 (blocking) *Esc* in the name or in a block's note changed the selection; *Esc* on another tab opened *Notes* | The page's keys leave *Esc* to every field. The note field leaves itself, so the next *Esc* goes on, also in *Enlarge*. Going out is no choice of the author: the tab stays |
| N1 Old data with an approval and a note: clearing the text took the field away | The field stays, and the same note can be typed again. Another note there starts with the approval |
| N2 A frame note whose frame is not in the version showed nowhere, and blocked every update | On every frame, in a last group *Frames not in this version*, with *Delete* |
| N3 *Add another note* at the limit led to a field that is off | Disabled, with the line about the limit |
| N4 With the first letter the field of the pop-up moved under the cursor | *Add another note* and *Delete note* are always there, disabled for a new note, in the panel too |
| N5 *Esc* held down ran through all levels | It counts once |
| N6 Six behaviours without a test | Tests for: the line about a cut paste goes with its note, the cursor at the end, N from another tab with a selected part, no selected scene under *All*, Shift with a frame key, the groups not made again while the time runs. Each fails without its code |
| N7 Three functions over 50 lines, a test file of 460 | Split: `useBoard`, `useBoardKeys`, `handleLayerKey`, `useClosing`; `review-selection.test.ts` and `board-host.ts` |
| L1 N did nothing after a click by pointer, which does not focus the part | N works on the page while a still frame is shown, also in *Enlarge*; see *Keys* |
| L2 The badge of the dev server covered the time in *Enlarge* | `devIndicators: false` in `apps/story/next.config.ts` |

### Round 2: re-review of 832bf39f

No blocking findings. Left for P4: a scene note whose scene is not in the version blocks every update and is listed nowhere (old data or changed ids only; the page cannot write one). It goes into the group of lost notes, with *Delete*.

Preview by the lead at 1440 × 900: notes on a card and on its text, for a frame and a scene, *Enlarge*, N and *Esc* on hiring-steps; selecting a part on the planning board. The older notes of version 1 and the other window sizes were checked by the reviewer and the implementers in headless Chrome. Not checked by eye: the selection on a light theme.
