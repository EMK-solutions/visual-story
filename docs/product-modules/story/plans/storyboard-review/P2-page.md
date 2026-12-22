# P2 — The page

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

Step 4 becomes the page of [storyboard-review.md](../../storyboard-review.md): one large frame that is also the player, a band of frames on the left, a panel with tabs on the right. Notes and approvals still go through today's actions (one note per place); P3 brings the selection and several notes, P4 the update summary and the *Update* tab.

- Criteria this phase must meet: AC-SR-001-1 to 001-5. Decisions 6 and 7 of the master plan.
- Rules: root `AGENTS.md` (strict TypeScript, no mutation, named exports, one component per file, functions under 50 lines). Files here stay under 400 lines.
- Not changed: `StoryViewer`, `Stage`, `Captions`, `use-story-clock.ts`, `CompareView`, `AnimatedDraftView`, `lib/`, `packages/`, any API route.
- Look: today's studio (Tailwind, slate, `border-slate-300`, `rounded-md`, dark = `bg-slate-900 text-white`). No new colours, no icon library: signs such as `✓`, `▾`, `‹` are text with `aria-hidden`, beside words or an `aria-label`.

Paths: `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`.

Facts about stored storyboards (all 16 versions of round 1): no voice; every key frame has exactly one beat, one hold and one stop; no interim frames; the first hold starts at 0, the last ends with the story. A frame with several speech segments has `stopTime` at the **end** of its hold, so the page rests on `stillTime` (the start): *Play* then speaks all of its words.

## Design

### Who owns what

| State | Owner |
|---|---|
| Open step, storyboard | `StoryboardStudio` (as today) |
| Viewed version, run, actions | `StudioWorkspace` (as today) |
| Loaded version, *Compare* | `ReviewStep` |
| Playback, *One frame* or *All*, *Enlarge*, chosen tab | `ReviewBoard`, mounted with `key={version.id}`: another version starts at its first frame. `ReviewStep` keeps the frame and the tab last shown in each version, so *Compare* and back, or a version seen before, opens there |
| Folded scenes | `FrameBand` |
| Menu open or closed | `TopBarMenu` |

### Page layout

```
body (flex column, 100dvh)      SiteBar, then:
main.review-page                 max-w-[120rem] px-4 py-3 gap-3
  ReviewTopBar                   one row (wraps when narrow)
  RunProgress                    only while there is a run to show, at most 6rem high
  one of: ReviewBoard | CompareView | AnimatedDraftView | loading | failed | no pictures     (flex-1 min-h-0)

ReviewBoard, One frame:  lg:grid-cols-[11rem_minmax(0,1fr)_20rem]   FrameBand | ReviewFrame | ReviewPanel
ReviewBoard, All:        lg:grid-cols-[11rem_minmax(0,1fr)]         FrameBand | AllFrames
```

At 1440 px: 1440 − 32 (padding) − 32 (gaps) − 176 − 320 = **880 px** for the frame. Below 1024 px wide or 600 px high the page is not locked: the columns stack and the page scrolls. One Tailwind variant, `review-wide` in `globals.css`, holds this condition for the CSS and the classes. Stacked, the band is a row of 9rem tiles that scrolls sideways, and the picture takes what is left of the first screen.

Side by side, the frame's size comes from CSS container units, so no height of a bar is written down (stacked, one number stands for all bars). As first built; see `globals.css` for today's rules:

```css
/* Step 4 of the storyboard studio. The room is what the page leaves for the picture; the picture is the largest 16:9 box in it. */
.review-room { container-type: inline-size; display: grid; place-items: center; }
.review-picture { position: relative; width: min(100cqw, calc(100cqh * 16 / 9)); }
/* After, and as specific as, `main:has(.caption-band) .stage-frame`, which would win otherwise. */
main .review-picture .stage-frame { width: 100%; }
@media (min-width: 64rem) and (min-height: 37.5rem) {
  /* The page has the window's height; only its parts scroll. */
  body:has(.review-page) { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
  .review-room { container-type: size; }
}
.review-enlarged .review-room { container-type: size; }
```

These rules go into `src/app/globals.css` right after `.storyboard-frame .storyboard-still .stage-frame`, before `@media print`. Small stills keep `[&_.stage-frame]:!w-full`.

### Where today's parts sit in P2

| Today | In P2 | Taken over by |
|---|---|---|
| *Update storyboard*, its reason or "Sends …" line, *Animate* (`UpdateBar`, unchanged) | In the menu that opens from **"Update storyboard · 2 notes"** in the top bar (`UpdateMenu`) | P4.2 swaps the content of the menu |
| Result panel (`UpdateNotesPanel`, unchanged) | In the version menu, under the version's data, for an update version | P4.3: *Update* tab; this stays as the place after *Got it* |
| Run progress and result (`CreateProgress`) | A row under the top bar, at most 6rem high, scrolls inside, until *Hide* | P4.2: top bar |
| Version picker, data, contrast warnings, *Restore* (`VersionBar`) | In the version menu, opened by **"Version 3 of 3"** | — |
| *Compare* | Button in the top bar | — |
| Note and *Approve* of a frame, scene note, story note | *Notes* tab, for the frame shown | P3.2, P3.3, P4.1 |
| Building blocks | *Blocks* tab | — |
| *Back: Create* (`StepNav`) | Not on step 4: the steps are in the top bar | — |

### Types

```ts
// create/review-view.ts
export type ReviewLayout = 'one' | 'all';
export const REVIEW_TABS = [{ id: 'notes', label: 'Notes' }, { id: 'script', label: 'Script' }, { id: 'motion', label: 'Motion' }, { id: 'blocks', label: 'Blocks' }] as const;
export type ReviewTab = (typeof REVIEW_TABS)[number]['id'];

// create/use-review-playback.ts
/** still: rests on a frame. playing: plays on. moving: plays one move to its end and rests there. */
export type ReviewPlayStatus = 'still' | 'playing' | 'moving';
export interface ReviewPlayback {
  stops: readonly ReviewStop[];
  timeSeconds: number;
  durationSeconds: number;
  status: ReviewPlayStatus;
  /** The maps of the story are loaded; before that nothing plays. */
  isReady: boolean;
  /** The frame shown. In a move that will rest: the frame it leads to. In a move while playing on: the frame it leaves. */
  frameId: string | null;
  pick(frameId: string): void;
  step(by: 1 | -1): void;
  toggle(): void;
  /** Plays the move into the frame shown; nothing on the first frame. */
  playMove(): void;
}
```

`pick`, `step`, `toggle`, `playMove` keep their identity while the time runs (they read the latest values from a ref set in render, as `use-create-run.ts` does), so the band and the panel can be `memo`.

### What P3 and P4 find ready

- `ReviewFrame` takes `children`, drawn inside `.review-picture` over the stage. That box is exactly the picture, so shares of the view (`FramePart.box`) are percentages in it. The stage itself is wrapped in a `role="img"`; `children` are its siblings.
- `ReviewBoard` holds `playback.frameId`, `playback.status === 'still'`, `isEnlarged`, `tab` and the `BoardReview`.
- `useReviewKeys` skips events a component has handled (`preventDefault`), and its `onEscape` is the one place for *Esc*.
- A scene's fold button and its title are two elements in the band; P3.3 makes the title a button.
- `BoardReview.noteCount` counts all notes of a place, with or without `on`.

## Commands while working

From the worktree root:

- One or more test files: `pnpm --filter @visual-flow/story exec vitest run src/components/create/__tests__/frame-band.test.ts`
- All of the studio: `pnpm --filter @visual-flow/story exec vitest run components/create`
- Types: `pnpm --filter @visual-flow/story typecheck`
- Before each commit: both of the last two. `pnpm check` at the end of the phase.

Component tests: `.test.ts` with `// @vitest-environment jsdom` first, `createElement` instead of JSX, `ResizeObserver` stubbed, `cleanup` and `vi.unstubAllGlobals` after each (pattern: `tests/review-notes.test.ts`). Data: `tests/parcel-versions.ts`. The parcel's frames: p1 `1.1` held 0 to 2.4 s, p2 `1.2` 4.0 to 7.2, p3 `2.1` 8.4 to 10.8, p4 `2.2` 12.4 to 15.6. Read the numbers from `storylineOutline`, do not write them down. To let time pass: `vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })`, then `act(() => void vi.advanceTimersByTime(ms))`, and `fireEvent` instead of `userEvent` (pattern: `components/__tests__/story-viewer-motion-only.test.ts`).

## Steps

### [x] P2.1 Full width and one top bar

The new shell around today's board. The board itself (sheet, grid, rough play) stays until P2.5.

- Files:
  - `src/app/globals.css` (change): the block above
  - `create/studio-steps.ts` (change): `short: string` in `StudioStepInfo` (`Brief`, `Scenes`, `Create`, `Review`); `export const NARROW_PAGE = 'mx-auto max-w-5xl p-6'`
  - `create/StoryboardStudio.tsx`, `create/StudioEditor.tsx`, `create/StudioWorkspace.tsx` (change): the wrapping `div` of `StoryboardStudio` goes. `NARROW_PAGE` moves to a `div` around the list, around the loading and the error message of `StudioEditor`, and onto the root of `StudioWorkspace` for steps 1 to 3 and while step 4 has no version yet. Step 4 with a version returns `<main className="review-page mx-auto flex w-full max-w-[120rem] flex-col gap-3 px-4 py-3 lg:min-h-0 lg:flex-1">` with only `ReviewStep` in it
  - `create/StudioHead.tsx` (create), taken out of `StudioWorkspace`: name, save state, steps, back to the list.

    ```ts
    export interface StudioHeadProps { doc: StoryboardDoc; step: StudioStep; save: SaveState; onRetry: () => void; onRename: (name: string) => void; onClose: () => void; onStep: (step: StudioStep) => void; isCompact?: boolean }
    ```

    Not compact: today's `<header>` and stepper, unchanged. Compact, a fragment of items for one row: the back button as `←` with `aria-label="All storyboards"`, the name field (`w-44`, same label), the stepper compact, `SaveStatus`
  - `create/StudioStepper.tsx` (change): `isCompact?: boolean`: one row (`flex gap-1`), buttons `px-2 py-1 text-sm` with `4 Review` (`short`); the grey line becomes `sr-only` inside the button, and `title` shows it on hover. Same `nav`, `aria-current`, `disabled`
  - `create/TopBarMenu.tsx` (create): a button that opens a box under it.

    ```ts
    export interface TopBarMenuProps { label: ReactNode; isPrimary?: boolean; children: (close: () => void) => ReactNode }
    ```

    `div.relative` with the button (`aria-expanded`, `aria-controls`; a `▾` that is `aria-hidden`) and, when open, `absolute right-0 top-full z-30 mt-1 max-h-[70dvh] w-[28rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-md border border-slate-300 bg-white p-3 shadow-lg`. Closes on: the button, `close()`, *Esc* anywhere inside (with `preventDefault`), `pointerdown` outside (a `document` listener only while open). `close()` and *Esc* put the focus back on the button; a click outside does not
  - `create/loaded-board.ts` (create):

    ```ts
    /** A loaded storyboard or update version with its sheet. */
    export interface LoadedBoard { version: StoryboardVersion; project: Project; answer: string | null; sheet: KeyFramesSheet; view: StoryboardView }
    /** Null while loading, after a failure, for an animated draft, and for a version without pictures (no project, or no key frame). */
    export function useLoadedBoard(view: VersionView): LoadedBoard | null;
    ```

    `useMemo` on the version, project and answer inside `view`, not on `view` (a new object on every render)
  - `create/VersionBar.tsx` (change): the text "Version n of m" and `children` go (the menu's button says it)
  - `create/VersionMenu.tsx` (create): `TopBarMenu` with the label `<span>Version 3 of 3</span>` and, when it is not the current one, a second `<span> · not current</span>`; inside, `VersionBar`, then `UpdateNotesPanel` when `board` is an update version. Choosing a version keeps the menu open. Props: `versions`, `currentVersionId`, `version`, `board: LoadedBoard | null`, `onView`, `onRestore?`
  - `create/UpdateMenu.tsx` (create): `{ board: LoadedBoard; actions: ReviewActions }`. A primary `TopBarMenu`, label `Update storyboard · 2 notes` (`1 note`, `0 notes`; the count of `updateRequestOf(...).request.notes`), always enabled so that the reason can be read; inside, `UpdateBar` as it is. Its button closes the menu, then calls `actions.run.update(version.id)`
  - `create/ReviewTopBar.tsx` (create): `<header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">`: `head`, a spacer (`ml-auto` on the group after it), `VersionMenu` when a version is known, *Compare* (today's button and `aria-pressed`) when `board` is there, `UpdateMenu` when `board` and `actions` are there and *Compare* is off.

    ```ts
    export interface CompareToggle { isOn: boolean; canCompare: boolean; onToggle: () => void }   // moved from BoardControls, which imports it
    export interface ReviewTopBarProps { head: ReactNode; versions: readonly StoryboardVersion[]; currentVersionId: string | null; shown: StoryboardVersion | null; board: LoadedBoard | null; compare: CompareToggle; onView: (versionId: string) => void; actions?: ReviewActions }
    ```
  - `create/RunProgress.tsx` (create), taken out of `ReviewStep`: same props and rules; nothing at all when there is nothing to show, else `CreateProgress` in `max-h-24 shrink-0 overflow-y-auto`
  - `create/CreateProgress.tsx` (change): *Hide* comes first in the box, `float-right sticky top-0`, so it is seen without scrolling; the line about notes not applied ends with "see the notes of this update in the version menu."
  - `create/ReviewStep.tsx` (change): new prop `head: ReactNode`; renders a fragment: `ReviewTopBar`, `RunProgress`, then the body. `ReviewTopBar` stays mounted while a version loads. The body is one `div.min-h-0.flex-1.overflow-y-auto` around, by case: "Loading the version…", the failure with *Try again*, `CompareView`, the animated draft in `mx-auto max-w-5xl` with today's line, "This version has no pictures.", or, until P2.5, `BoardControls` (with `compare={null}`) and `StoryboardBoard`. `ReviewHead` goes. *Compare* works as today: off when another version is shown
  - `create/StoryboardBoard.tsx` (change): without `UpdateNotesPanel`, `UpdateBar` and the prop `update`
- Tests:
  - `tests/review-page.ts` (create), helpers for all tests of step 4: `openVersions(user)`, `openUpdate(user)` (each opens the menu when it is closed), `pickVersion(user, id)`
  - `tests/top-bar-menu.test.ts` (create): opens and closes by the button with `aria-expanded`; *Esc* inside closes, puts the focus on the button and marks the event as handled; a click outside closes, a click inside does not; `close()` from the content
  - `tests/review-step.test.ts`, `review-notes.test.ts`, `update-run.test.ts`, `compare-view.test.ts`, `storyboard-studio.test.ts` (change): pass `head: null` where `ReviewStep` is rendered; open the menu before reading the picker, *Restore*, the *Update* region or the notes of the update; no other expectation is dropped. New cases: "· not current" shows for an older version only; the count in the *Update* label with two notes, one, none; after *Update storyboard* in the menu the menu is closed; the picker is the same element while another version loads, with the menu still open
  - `tests/storyboard-studio.test.ts`: step 4 has no *Back: Create* and its four steps still name their state (`textContent` of the fourth holds "Version 1 of 1 · Storyboard"); step 3 has the narrow page and step 4 `main.review-page`
  - `tests/studio-steps.test.ts`: the short names
- Docs: none yet (P2.5)
- Acceptance: `components/create` and typecheck pass. By eye at 1440 × 900: one row on top, today's board scrolls under it, the page does not scroll; steps 1 to 3 and the list look as before
- Commit: `feat(story): full width and one top bar for the storyboard review (SR P2.1)`
- Parallel: no

### [x] P2.2 The frame that plays

New components with their own tests, not on the page before P2.5.

- Files:
  - `create/review-time.ts` (create), pure:

    ```ts
    /** One key frame on the time line: its hold, and the moment the page rests on it (`stillTime`). */
    export interface ReviewStop { frameId: string; startSeconds: number; endSeconds: number; stillSeconds: number }
    /** Every stop of the outline, in order. */
    export function reviewStops(project: Project): ReviewStop[];
    /** The last stop whose hold has started; 0 before the first; -1 without stops. */
    export function stopIndexAt(stops: readonly ReviewStop[], seconds: number): number;
    /** Inside a hold, both ends included (tolerance 1e-6). */
    export function isHeldAt(stops: readonly ReviewStop[], seconds: number): boolean;
    /** Where *Play this move* starts: MOVE_LEAD_SECONDS (0.4) before the hold before ends, never before that frame's still. */
    export function moveStart(stops: readonly ReviewStop[], index: number): number;
    ```
  - `create/use-review-playback.ts` (create): `useReviewPlayback(project: Project): ReviewPlayback` on `useStoryClock(null, projectDuration(project), stops[0]?.stillSeconds ?? 0)` and `useMapOutlines(project)`. One more state: `aim: number | null`, the stop a move will rest on. `status` is `still` when the clock does not play, `moving` when it plays with an `aim`, else `playing`. The index shown is the `aim` while `moving`, else `stopIndexAt`

    | Call | Does |
    |---|---|
    | `pick(id)` | `aim` off, clock off, time = `stillSeconds`. An unknown id: nothing |
    | `step(1)` | `pick` of the next frame; on the last frame it rests there |
    | `step(-1)` | `pick` of the frame before; in a move while `playing`: back to the frame it leaves; on the first it rests there |
    | `toggle()` while `playing`, in a hold | clock off, the time stays |
    | `toggle()` while `playing`, in a move | `aim` = the next stop, `playTo(its stillSeconds)` |
    | `toggle()` while `still` or `moving` | `aim` off; at the end of the story time = 0; plays on |
    | `playMove()` | index 0: nothing. Else time = `moveStart`, `aim` = index, `playTo(stillSeconds)` |

    `toggle` and `playMove` do nothing before `isReady`. The arrows jump to the still: the spec says they *pick* a frame; *Play this move* shows the motion
  - `create/use-review-keys.ts` (create):

    ```ts
    export interface ReviewKeys { onStep: (by: 1 | -1) => void; onToggle: () => void; /** True when it did something. */ onEscape: () => boolean }
    /** Arrow keys, Space and Esc on the window, while `isOn`. */
    export function useReviewKeys(keys: ReviewKeys, isOn: boolean): void;
    ```

    `keydown` on `window`. Ignored: `defaultPrevented`; with Ctrl, Alt or Meta (Alt+← is the browser's *Back*); a target in `input, textarea, select, [contenteditable="true"]`; with Shift (it selects text); Space on `button, a, summary` (it presses them), but on a tile of the band, a dot of the time line, `‹` and `›` Space plays or pauses and Enter presses; held down, it counts once. `ArrowRight` / `PageDown`: `onStep(1)`, `ArrowLeft` / `PageUp`: `onStep(-1)`, Space: `onToggle`, *Esc*: `onEscape`. `preventDefault` when something was done
  - `create/focus-trap.ts` (create): `keepTabInside(event: React.KeyboardEvent, root: HTMLElement): void`: Tab on the last focusable element goes to the first, Shift+Tab on the first to the last; other keys nothing. Focusable: enabled `button`, `input`, `select`, `textarea`, `a[href]`, `[tabindex="0"]`, without `tabindex="-1"`
  - `create/ReviewTimeline.tsx` (create): `{ stops, labels: ReadonlyMap<string, string>, frameId, timeSeconds, durationSeconds, onPick }`. `div.relative.h-6.flex-1` with `role="group"` and `aria-label="Time line"`: a grey line, its played part in `bg-blue-600`, one round button per stop at `startSeconds / durationSeconds` (`left` in %, `-translate-x-1/2`, `size-4`), current: filled blue with `aria-current="true"`, else white with a slate border. `aria-label="Go to frame 1.2 A parcel leaves the shelf"`, `title` with the same frame. `tabIndex={-1}`: by keyboard the arrows and the band do this
  - `create/ReviewFrame.tsx` (create):

    ```ts
    export interface ReviewFrameProps {
      project: Project;
      /** All key frames in story order, for their labels. */
      frames: readonly FrameView[];
      playback: ReviewPlayback;
      isEnlarged: boolean;
      onEnlarge: (isEnlarged: boolean) => void;
      /** Drawn over the picture, in a box that is exactly the picture. */
      children?: ReactNode;
    }
    ```

    A `<section aria-label="Frame" className="flex min-h-0 min-w-0 flex-col gap-2">`, top to bottom:
    1. row `h-8 shrink-0`: `h2` "1.2 A parcel leaves the shelf" (truncated, `title` with all of it), at the right the button *Enlarge* (`⤢`)
    2. `div.review-room.min-h-0.flex-1` > `div.review-picture` > `div role="img" aria-label="Frame 1.2 …"` with `<Stage project timeSeconds wholeText={status === 'still'} />`, then `children`
    3. `<Captions caption={captionAt(project, timeSeconds)} />`
    4. row `h-9 shrink-0 flex items-center gap-3`: *Play* / *Pause* (dark, `w-20`, *Pause* only while `playing`), `‹` (`aria-label="Previous frame"`), `›` (`aria-label="Next frame"`), `ReviewTimeline`, the time `0:09 / 0:41` (`formatElapsed`, `tabular-nums`). *Play*, *Pause* disabled until `isReady`

    Enlarged: the **same** elements stay mounted (time, focus and the picture are kept). The section gets `review-enlarged fixed inset-0 z-50 bg-stone-200 p-4`, `role="dialog"`, `aria-modal`, `aria-label="Frame, enlarged"` and `onKeyDown` with `keepTabInside`; the button reads *Close* (`✕`). Split the controls into a small component of their own (`create/ReviewControls.tsx`) to stay under 50 lines a function
- Tests:
  - `tests/review-time.test.ts` (create): the four stops of the parcel; index before, in a hold, in a move, at the end; held at both ends of a hold, not in a move; `moveStart` with a hold shorter than the lead; a frame with two segments (no fixture has one: copy the parcel project and give the beat of p2 `moreSegmentIds` with one more segment) rests at the start of its hold
  - `tests/use-review-playback.test.ts` (create, `renderHook`): opens still on the first frame; plays through and rests at the end on the last frame, *Play* then starts at 0; **pause in a hold** keeps the time and is still; **pause in the first move and in the last move** goes `moving`, shows the frame the move leads to at once and rests on its still; *Play* during `moving` plays on past that frame; `step` from a still, at both ends, in a move while playing (forward and back), while `moving`; `pick` while playing; an unknown id; `playMove` on the third frame starts in the hold before, shows the third frame all the way and rests on it; `playMove` on the first frame does nothing; the four functions are the same after the time has moved
  - `tests/use-review-keys.test.ts` (create): each key; a text field, Alt+←, a handled event and `isOn: false` do nothing; Space on a button does nothing, on the page it toggles; *Esc* that does nothing is not prevented
  - `tests/review-frame.test.ts` (create; a small host with the real hook and `isEnlarged` in state): title, caption and stage of the first frame; *Play* reads *Pause* and back; the time line's dots name their frames, mark the current one and pick; `children` are inside `.review-picture` beside the `img`; *Enlarge*: the dialog role, the stage is the **same element** as before, the button reads *Close* and has the focus, Tab from the last control goes to the first
- Docs: none yet
- Acceptance: tests and typecheck pass
- Commit: `feat(story): the frame that plays and rests on its stills (SR P2.2)`
- Parallel: no

### [x] P2.3 The band and *All*

- Files:
  - `create/review-view.ts` (create): `ReviewLayout`, `REVIEW_TABS`, `ReviewTab`
  - `create/board-review.ts` (change): `noteCount(place: NotePlace): number` in `BoardReview`: the notes of the version with this scope and target and text that is not blank, with or without `on` (`notesOf` in `lib/storyboard-notes.ts`)
  - `create/frame-states.ts` (create), pure:

    ```ts
    export interface FrameState { isApproved: boolean; notes: number }
    export interface BoardStates { frames: ReadonlyMap<string, FrameState>; sceneNotes: ReadonlyMap<string, number> }
    /** Without a review: no approvals, no notes. `notes` of a frame are its own, not those that reach it. */
    export function boardStates(view: StoryboardView, review: BoardReview | undefined): BoardStates;
    export interface SceneSummary { frames: number; approved: number; notes: number }
    /** `notes`: those of its frames and its own. */
    export function sceneSummary(scene: SceneView, states: BoardStates): SceneSummary;
    /** '', 'approved', '1 note', '2 notes'. */
    export function stateWords(state: FrameState): string;
    ```
  - `create/FrameTile.tsx` (create, `memo`), used by the band and by *All*:

    ```ts
    export interface FrameTileProps { /** Null: the still is drawn later. */ project: Project | null; frame: FrameView; state: FrameState; isCurrent: boolean; hasTitle: boolean; onOpen: (frameId: string) => void }
    ```

    One `button` with `aria-label="Frame 1.2 A parcel leaves the shelf, 2 notes"` (the state only when there is one) and `aria-current`; in it the still, as `KeyFrameRail`'s `Thumb` draws it (or a grey `aspect-video` box), then a line `1.2`, with `hasTitle` also the title (`truncate`), and at the right `✓` (emerald) or the number of notes with `✎`. Current: `ring-2 ring-slate-900`, else `ring-1 ring-slate-200 hover:ring-slate-400`; `focus-visible:outline-2`
  - `create/FrameBand.tsx` (create, `memo`):

    ```ts
    export interface FrameBandProps { project: Project; view: StoryboardView; states: BoardStates; frameId: string | null; layout: ReviewLayout; onLayout: (layout: ReviewLayout) => void; onOpen: (frameId: string) => void }
    ```

    `<nav aria-label="Frames" className="flex min-h-0 flex-col gap-2 max-lg:max-h-64">`: a group `aria-label="View"` with *One frame* and *All* (`aria-pressed`, the look of `ViewToggle`), then the list, `relative min-h-0 flex-1 overflow-y-auto`. Per scene `<section aria-label={sceneLabel(...)}>`: a row with the fold button (`▾` / `▸`, `aria-expanded`, `aria-label="Fold scene 1"` / `"Unfold scene 1"`) and, apart from it, the title as text (`1 In the warehouse`, truncated with `title`); then the tiles in an `ol`, or, folded, one line: "5 frames · 2 approved · 1 note" (zero parts left out)
    - all scenes start unfolded. When `frameId` changes, its scene unfolds. The author may fold the scene of the frame shown; it stays folded until the frame changes
    - the tile shown is scrolled into the list by `scrollTop` (a helper in this file: up or down just as far as needed); never `scrollIntoView`, which would also scroll the page
    - stills: `useDeferredValue<Project | null>(project, null)`, so they are drawn after the large frame
  - `create/AllFrames.tsx` (create): `{ project, view, states, frameId, onOpen }`: `<section aria-label="All key frames" className="min-h-0 overflow-y-auto">`, per scene an `h3` (`sceneLabel`) and an `ol` `grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3` of `FrameTile` with `hasTitle`, the same deferred project
- Tests:
  - `tests/frame-states.test.ts` (create): approved, two notes on a frame (one with `on`), a scene note counts for its scene and for no frame, block and story notes count nowhere, notes of another version count nowhere, no review; the summary; the words
  - `tests/frame-band.test.ts` (create): scenes with their tiles, names with the state; fold and unfold with `aria-expanded`, the counts of a folded scene; **the scene of a new `frameId` unfolds by itself, the others stay folded**; folding the current scene lasts until the frame changes; a click calls `onOpen`; *All* calls `onLayout`; `aria-current` on one tile
  - `tests/all-frames.test.ts` (create): four frames under two headings, with states; a click opens
- Docs: none yet
- Acceptance: tests and typecheck pass
- Commit: `feat(story): the band of frames and the grid of all frames (SR P2.3)`
- Parallel: no

### [x] P2.4 The panel with its tabs

- Files:
  - `create/ReviewPanel.tsx` (create, `memo`):

    ```ts
    export interface ReviewPanelProps {
      project: Project; view: StoryboardView; scene: SceneView; frame: FrameView;
      /** Absent: view only. */
      review?: BoardReview;
      status: ReviewPlayStatus;
      tab: ReviewTab; onTab: (tab: ReviewTab) => void;
      onOpen: (frameId: string) => void;
      onPlayMove: () => void;
    }
    ```

    `<section aria-label="Details" className="flex min-h-0 flex-col rounded-md border border-slate-200 bg-white">`: a `tablist` (`aria-label="Review"`) and one `tabpanel` (`min-h-0 flex-1 overflow-y-auto p-3`, `aria-labelledby`, `tabIndex={0}`). Tabs are buttons with `role="tab"`, `aria-selected`, `aria-controls`; only the chosen one is in the Tab order; ←, →, Home, End choose and focus a tab, with `preventDefault` so that the player does not step
  - `create/NotesTab.tsx` (create): `{ scene, frame, review?, isStill }`
    - without `review`: "Notes are off in this view." While not still: "Pause to read and write notes."
    - else, in this order: the note on the frame, *Approve frame*, a line, the note on the scene, the note on the story: `NoteBox` with today's labels (`Note on frame 1.2`, `Note on scene 2 · On the road`, `Note on the story`) through `noteText` and `setNote`; `key` by place, so a "paste was cut" line does not move to another frame
    - *Approve frame*: `aria-pressed`, `disabled` when `isLocked` or the frame has notes (`noteCount > 0`), then with "Remove the note to approve this frame.". Approved: "✓ Approved. An update cannot change this frame." instead of the frame's note box
    - `isLocked`: every field and button disabled
  - `create/ScriptTab.tsx` (create): `{ frames: readonly FrameView[]; frame: FrameView }`: headings *Before*, *On this frame*, *After* with the segments of the frame before, this one and the next (`s3` and its text); before and after in `text-slate-500`; a part without a frame is left out; a frame without words: "No words on this frame."
  - `create/MotionTab.tsx` (create): `{ frame, onPlayMove }`: first frame "Start of the story", no button. Else the hint's words (`hintWords`) and text, or "No hint that reads: the player uses a plain move."; "Stays: title, The warehouse" when `keeps` has any; *Play this move*
  - `create/BlocksTab.tsx` (create): `{ project, view, frame, review?, onOpen }`: a button *Show all* (`aria-pressed`, own state) over `BuildingBlocksPanel` with either all blocks or those whose `block.frames` has the frame (`useMemo`). The older notes on key visuals show in both
  - `create/BuildingBlocksPanel.tsx`, `create/BlockTile.tsx` (change): `onFrame?: (frameId: string) => void`, used by the frame links instead of `scrollToFrame` when given; `emptyText?: string` in the panel ("No building blocks in this frame.")
  - In `ReviewPanel`, the blocks get `review` only while still: no note shows while the story plays
- Tests:
  - `tests/review-panel.test.ts` (create; a host with real `withNote` and `withApproval`, as in `review-notes.test.ts`):
    - tabs: roles, one selected, arrow keys, Home and End, the event is handled; the tab stays when the frame changes
    - notes: write and clear a note on the frame, scene and story, each at its place; a note disables *Approve frame* with its reason; approve hides the box, again brings it back; a note with `on` on the frame disables *Approve frame* too; another frame shows its own text; locked: all disabled; while `playing` and `moving` no field, only the line; without a review
    - script: first, middle and last frame, a frame without words
    - motion: first frame, a hint with `keeps`, no hint, the button calls `onPlayMove`
    - blocks: only those of the frame, *Show all*, none in the frame, a frame link calls `onOpen` with the id, no note button while playing
  - `tests/building-blocks.test.ts`: unchanged and green
- Docs: none yet
- Acceptance: tests and typecheck pass
- Commit: `feat(story): notes, script, motion and blocks in one panel (SR P2.4)`
- Parallel: no

### [x] P2.5 The page put together

- Files:
  - `create/ReviewBoard.tsx` (create): `{ board: LoadedBoard; actions?: ReviewActions }`. Holds the playback, `layout`, `tab`, `isEnlarged`; `review = boardReview(actions, version.id)` and `boardStates` in `useMemo`; the frame shown and its scene from `playback.frameId` (else the first frame)
    - `lg:grid-rows-[minmax(0,1fr)]` with the columns of *Page layout*, `grid min-h-0 flex-1 gap-4`
    - *One frame*: `FrameBand`, `ReviewFrame`, `ReviewPanel`. *All*: `FrameBand`, `AllFrames`
    - `openFrame(id)` (band, *All*, block links): `playback.pick(id)` and layout `one`. To *All*: first `playback.pick` of the frame shown, so nothing plays unseen. Both in `useCallback`
    - `useReviewKeys`: on in *One frame* only; *Esc* closes *Enlarge* and says whether it did
    - pass the panel and the band single values (`frame`, `status`, `frameId`), never `playback`: it is new on every tick
  - `create/ReviewStep.tsx` (change): `<ReviewBoard key={version.id} …>` in place of `BoardControls` and `StoryboardBoard`, outside the scrolling `div`; the layout and rough-play state goes. `CompareView`, the animated draft and the messages stay in the scrolling `div`
  - Left in the repository without a user until P5.1: `StoryboardBoard`, `SceneRows`, `FrameRow`, `FrameReview`, `FrameGrid`, `RoughPlay`, `ViewToggle`, `BoardControls`
- Tests:
  - `tests/review-board.test.ts` (create): opens with the player on the first frame, **no building blocks and no notes of the last update**; the band, a dot, `‹ ›` and the arrow keys show the same frame in the title, band and panel; the band follows while it plays (fake frames) and unfolds a folded scene; no text field while it plays; **pausing in a move ends on the next frame, with its notes**; Space in a note types and does not play; ← in the tabs changes the tab, not the frame; *All* while playing rests, shows four frames, keys do nothing there, a click opens that frame; ***Enlarge* opens and *Esc* closes it**, with time and frame kept; *Play this move*; the band's stills are not drawn again while the story plays (mock `Stage` with a counter, as `components/__tests__/story-viewer-renders.test.ts`)
  - `tests/review-step.test.ts` (change): sheet, grid and rough-play cases are replaced by: words in *Script*, hint in *Motion*, blocks in *Blocks*; the theme of the kept project on the stage; playing asks for nothing but the version. Kept: loading, failure and *Try again*, no pictures, another version, animated draft (player, no band, no panel, no *Compare*, no *Update*). New: another version starts at its first frame
  - `tests/review-notes.test.ts` (change): each case moves to the *Notes* and *Blocks* tab, after opening the frame in the band; approvals are read from the tile's name. Marks "in the grid" become states in *All*. No case is dropped but "rough play is left as it was", which `review-board.test.ts` now has
  - `tests/update-run.test.ts`, `compare-view.test.ts`, `storyboard-studio.test.ts`, `create-step.test.ts` (change): frame notes and approvals through the band and the panel. *Compare* hides band, frame, panel and *Update* and brings them back. While a run asks: progress shows, the frames can still be opened and played, notes are disabled. A kept update shows its version at the first frame, its notes in the version menu, the carried approvals in the band
  - `tests/review-page.ts`: add `openFrame(user, '1.2')` and `openTab(user, 'Notes')`
- Docs:
  - `docs/product-modules/story/storyboard-review.md`: status `InProgress`, US-SR-001 `InProgress`; in *Tabs of the panel* one line: until P3 the *Notes* tab holds one note each for the frame, its scene and the story
  - `docs/product-modules/story/storyboard-studio.md`, the note under *Step 4*: the page is built (frame, band, panel, menus); the text below it describes the page before, until SR P5
  - `docs/product-modules/story/README.md`: the row *Storyboard review* `InProgress`
- Acceptance: `pnpm check` passes. By eye: the page works for a storyboard, an update version, an animated draft and *Compare*
- Commit: `feat(story): the storyboard review page (SR P2.5)`
- Parallel: no

### [x] P2.6 Preview (the lead, in the browser)

No code. Findings become one fix commit (`fix(story): … (SR P2.6)`).

- Start: `story` in `.claude/launch.json` (port 3001), **from the worktree**: first check that no other checkout holds the port. No model call: do not press the *Update storyboard* button inside the menu, nor the buttons of step 3
- Pages: `/create?id=sb-round-1-hiring-steps-24d229&step=4` and `/create?id=sb-round-1-monthly-planning-board-c4ba1a&step=4`, each at 1440 × 900 and 1280 × 720
- Measure in the page: `document.querySelector('.review-picture').getBoundingClientRect()` (at least 850 wide at 1440 × 900; about 720 at 1280 × 720) and `document.documentElement.scrollHeight <= innerHeight`, also with each tab open and in *All*. The controls and the note box are inside the window
- Look at:
  - play through; pause in the first move, in a hold and in the last move; *Play* again right after a pause; the arrows in quick succession
  - planning board, first frame (two speech segments): *Play* from it speaks both; many elements still move smoothly
  - *Enlarge* at both sizes, *Esc*; nothing of the page shows through
  - fold all scenes, then step: the scene unfolds and the tile is in view; the page itself never moves
  - version menu over the picture: another version, "not current", back; the notes of v3 in it; *Compare* and back
  - *Update storyboard* menu with and without notes: the reason, the "Sends …" line
  - keyboard only: a visible focus on every control, from the band to the panel, in the menus and in *Enlarge*
  - steps 1 to 3 as before; a window of 900 px: stacked and usable; a window of 2560 px: limited and centred
- Afterwards remove any note written while looking. Screenshots of both storyboards at both sizes, of *All* and of *Enlarge* go to the user
- Parallel: no

## Risks and edge cases

- **`main:has(.caption-band) .stage-frame`** sizes every stage in a `main` with captions by the window's height. The rule for `.review-picture` must stay after it in the file, with `main` in front, or the picture is too small.
- **`container-type: size` needs a height from outside.** Every box from `main` to `.review-room` therefore has `min-h-0`, and the grid row `minmax(0,1fr)`; one that is missing gives a picture of height 0 or a page that scrolls.
- **A run while the author looks.** The progress row takes up to 6rem: the picture gets smaller, the page does not scroll. When an update is kept, the page changes to the new version at its first frame, as today.
- **Figures that count during a hold** are drawn whole on a still (`wholeText`), at any moment of the hold.
- **`moving` and the button.** After *Pause* in a move the button reads *Play* while the move ends (at most 1.6 s). Pressing it plays on.
- **Old notes on a frame that is not in the version** show nowhere, as today; the count in the *Update* label still has them.
- **Two *Update storyboard* names.** The menu's button always has the count (`· 0 notes`), so it never has the name of the button inside.

## Deviations from the master plan

Nothing in or out of scope changes. Moved between steps, for commits that each leave a working page:

- *Enlarge* is built in P2.2 with `ReviewFrame`; P2.5 connects it and puts the page together. P2.2 to P2.4 add components that are not on the page yet.
- The *Notes* tab also holds the scene note and the story note of today, not only the frame's. Without them, notes that exist could not be read or changed until P3.
- `StoryboardBoard` also has no user after P2.5, as have `scrollToFrame` (`block-links.ts`), its fallback in `BlockTile`, and step 4 in `StepNav`. They belong on the list of P5.1.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1: review and the lead's preview

Fixed in the commit of P2.6, `fix(story): findings of the review page's preview and review (SR P2.6)`.

| Finding | Done |
|---|---|
| B1 (blocking) In a window of at least 1024 px but under 600 px high the classes were for the locked page and the CSS was not: the picture began below the fold | One variant, `review-wide`, for the CSS and the classes |
| L1 Stacked, a tile of the band took the full width | The band is a row of 9rem tiles that scrolls sideways, with the current tile in view, also after a change of size. *One frame* and *All* stand beside it. The picture is sized by the height of the window, at least 20rem wide |
| N1 *Enlarge*: Tab from the page's body reached a note behind the overlay | The rest of the page is `inert` while enlarged (`inert-rest.ts`). *Esc* also works in a text field |
| N2 *Compare* and back lost the frame and the tab | `ReviewStep` keeps both per version |
| N3 Version and update menu: keys after a click on text acted on the frame behind | The box can have the focus, and its keys stay inside |
| N4 Shift with an arrow changed the frame; Space held down went on and off | Shift is left to the browser; Space counts once |
| N5 Space on a tile, a dot, `‹` or `›` did not play | It plays and pauses there; Enter presses. *Enlarge* puts the focus on *Play* |
| N6 A frame opened from *All* by keyboard lost the focus | The focus goes to its tile in the band |
| N7 Old name of a test, and half a case dropped in P2.5 | Renamed; the case switches to *All* and back again |
| L2 The button of an approved frame still read *Approve frame* | *Take back approval*, in the look of a plain button |
| L3 The badge of the dev server covered *Play* and the band | At the bottom right, the only corner without a control under it, on the page and in *Enlarge*. In *Enlarge* it lies over the time |

Measured in headless Chrome, the same for both storyboards (picture; bottom of the controls):

| Window | Picture | Its top | Bottom of the controls |
|---|---|---|---|
| 1440 × 900 | 880 × 495 | 208 | 888 |
| 1280 × 720 | 720 × 405 | 163 | 708 |
| 1280 × 590, stacked | 320 × 180 | 288 | 584 |
| 900 × 900, stacked | 789 × 444 | 326 | 885 |

### Round 2: the fixes

No blocking findings. Two nits, fixed in `fix(story): focus in menus and folded scenes (SR P2.6)`:

| Finding | Done |
|---|---|
| N8 After *Restore this version* the focus fell to the page's body with the menu open; a menu left by Tab stayed open. The player's keys then acted behind it | The box takes the focus when the control that had it goes away or is switched off. The menu closes when the focus moves outside |
| N9 A frame of a folded scene, opened from *All* by keyboard, lost the focus | The scene of the frame shown unfolds when *All* closes |

Known limit: in low windows such as 1024 × 576 the *Play* row ends about 45 to 100 px below the first screen. The picture is fully visible.
