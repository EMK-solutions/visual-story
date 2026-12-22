# P3 — Script

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

Step 2 shows every scene as an open card, with every button. After this phase it shows one scene at a time: the scenes in a list on the left, the words and the description of the chosen one side by side. Everything else stays reachable, but is not in the way.

- Design 1 and 3 of the master plan. Criteria AC-SB-002-1 to 5 in [storyboard-studio.md](../../storyboard-studio.md).
- Mockup: `node mockups/view.mjs mockups` in this folder, then `http://localhost:4599/R-script`. It decides layout and wording. **Leave out** *Describe this scene in parts*: later work.
- Rules: root `AGENTS.md` (strict TypeScript, files under 400 lines, functions under 50, one component per file, never mutate).
- Starts when P2.1 is done. It does not need the sample pictures (P2.3).
- Not touched: the document (`storyboard-doc.ts`), the script format, routes, `LimitedField`, `paste-fit.ts`, `import-scenes.ts`. Speech stays **one plain text**: the paragraphs in the mockup are its lines.

Paths: `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`, `lib/` is `apps/story/src/lib/`.

### Needed from the page of P2

[P2](./P2-top-row-and-brief.md#the-page-of-a-step) gives all of this (`StudioStepPage`). P4 needs the same. When the code differs, follow the code and keep this behaviour.

1. Steps 2 and 3 are drawn in `main.review-page`: first the top row, then a `section` named after the step, which has the rest of the window's height in `review-wide`. That section would scroll. The steps give their root `review-wide:h-full`, so that it never has to: their own panels scroll.
2. *Next: Create* is in the row at step 2, nothing at step 3. The step draws neither.
3. After *Next* the focus is on the section. A step takes no focus when it opens.
4. P2.1 puts steps 2 and 3 in a box (`mx-auto w-full max-w-5xl px-1 pb-6`). **P3.1 takes step 2 out of it, P4.1 step 3**: both have the full width.
5. The section carries the step's name, so names inside it differ from "Script" and "Create".

## What step 2 does today, and where it goes

| # | Today | After P3 | Test |
|---|---|---|---|
| 1 | *Add scene*, focus on its title | *Add scene* under the list; the new scene opens, focus on its title | scenes-step: *opens an added scene* |
| 2 | *Duplicate*: copy right after, title "… (copy)", focus on it | Scene menu `⋯`; the copy opens | scenes-step: *duplicates, and moves with buttons and the live line* |
| 3 | *Delete*: asks when there are words; focus on the next scene, else the one before | Scene menu; the next scene opens, else the one before; after the last one the empty page | scenes-step: *asks before deleting a scene with words …*, *opens the next scene after a delete …*, *deletes an empty scene without asking* |
| 4 | *Up*, *Down*, off at the ends | *Move up*, *Move down* in the scene menu, which stays open for the next press | scenes-step: *moves two places with the menu open …*, *duplicates, and moves …* |
| 5 | Alt+↑ / Alt+↓ in a card; the focus stays | The same in the scene's page **and** on a scene of the list | scenes-step: *moves with Alt+ArrowDown and keeps focus in the speech box*, *moves a scene with Alt+ArrowDown in the list …* |
| 6 | "Scene 2 moved to position 1." read out, also twice in a row | The same, for screen readers | scenes-step: *duplicates, and moves … the live line*, *says a move again when the same one is made twice in a row* |
| 7 | 40 scenes at most, with a sentence; *Add* and *Duplicate* off | The same, sentence under *Add scene* | scenes-step: *stops adding at 40 scenes* |
| 8 | Number and title; placeholder "Scene n" | Number and title in the list; the title is the large field on top of the page | scenes-step: *writes the first scene …* (placeholder), *shows one scene at a time …*, *opens an added scene* |
| 9 | Limits of the three fields, counter near the limit | The same (`LimitedField`) | scenes-step: *limits the three fields*, *shows a counter only near the limit* |
| 10 | A paste that does not fit is cut, with a note | The same (`LimitedField`) | scenes-step: *cuts a speech at the limit …*; limited-field |
| 11 | "Never spoken." | In the column's head: "optional, never spoken" | scenes-step: *shows the words and the description of the open scene at once* |
| 12 | Words, time and number of segments of a scene | Time in the list and beside the title; words and segments in one line under "What is said" | scenes-step: *shows words, time, segments and totals* |
| 13 | *Show the segments* | That line opens them | scenes-step: *shows words, time, segments and totals* |
| 14 | Totals of the story | Last line of the list | scenes-step: *shows words, time, segments and totals* |
| 15 | Note above 360 words (generated voice) | Under the totals | scenes-step: *shows the voice note above 360 words only*, *counts the words of all scenes …* |
| 16 | *Check the words*: speech lines read as scene lines | On the page of that scene; the list marks the scene, also when it is collapsed | scenes-step: *lists speech lines …*, *marks a scene with words to check …* |
| 17 | *Check the words*: "The scene … has no words to speak" | *No words yet* in the list and beside the title. The full sentence is on Create, where it matters | scenes-step: *says No words yet for a scene without words*, *says No words yet beside the title …* |
| 18 | "No scenes yet. …" | The empty page offers all three ways to start | scenes-step: *offers the three ways to start …* |
| 19 | *Paste a whole script*, *Open a file*, refusals (blank, too long, too many scenes, file too large or unreadable), question before replacing, ids kept by position | *Import or copy the script* under the list | script-import (all); scenes-step: *opens from the link …*, *opens the first scene after an import …* |
| 20 | Notices after an import (shortened title) | Above the scene, with *Hide* | scenes-step: *opens the first scene after an import, with a notice until Hide*, *drops the notice of the import before* |
| 21 | *Start from an example*; an untitled storyboard takes its title | *Import or copy the script*, and the empty page | example-picker (all); scenes-step: *starts an empty storyboard from an example* |
| 22 | *Copy as text*, with a box to copy from when the browser refuses | *Import or copy the script* | copy-script (all); scenes-step: *opens from the link …* |
| 23 | Saved without a button | Unchanged (workspace) | autosave, use-storyboard (unchanged) |

## Design

### Layout

- From 900 px (`min-[56.25rem]:`): list on the left, 13 rem, collapsed 2.75 rem; the scene's page takes the rest: white, `rounded-lg border border-slate-300`, its content at most 70 rem wide and centred.
- In `review-wide` both have the window's height. The list scrolls. The two text fields fill the page and **each scrolls inside**, so the description stays beside a long speech.
- 900 px and wider but not `review-wide` (a low window): side by side, the page scrolls. The list stays in sight at the top and is at most as high as the window: its scenes scroll inside, *Add scene* stays in reach, so a click on scene 30 shows its page.
- Under 900 px: list on top (at most 16 rem high, it scrolls), then the page with its two columns one under the other. The fields are at least 15 rem high and grow with the text (`field-sizing-content`; where the browser lacks it they scroll).

### Which scene is open

```ts
// create/use-script-place.ts
/** Where the author is in step 2. Lives in the workspace, so it survives a change of step; not stored. */
export interface ScriptPlace {
  sceneId: string | null;
  select(sceneId: string | null): void;
  isListOpen: boolean;
  setListOpen(isOpen: boolean): void;
}
export function useScriptPlace(): ScriptPlace;

// create/scene-list.ts
export type ScenesUpdate = (change: (scenes: StoryboardScene[]) => StoryboardScene[]) => void;   // moves here from ScenesStep
/** The place of the open scene: that of `sceneId`, 0 when it is null or gone, -1 without scenes. */
export function openIndex(scenes: readonly StoryboardScene[], sceneId: string | null): number;
```

A reload opens the first scene. The id is not in the URL. P6 opens a scene from Review with `place.select(id)` and step 2.

### Words and problems of one scene

```ts
// lib/storyboard-scenes.ts
/** What `storyboardPlan` would say about this scene's lines; [] for a scene without words (the page says *No words yet*). `position` from 0, for a blank title. */
export function sceneProblems(scene: StoryboardScene, position: number): string[];
```

It is `storyboardPlan([{ ...scene, title }]).problems` with the title filled in (`Scene <n>` when blank). All problems of the plan belong to one scene, so nothing is lost.

`formatDuration` drops the tilde, as in the mockup: `0 s`, `38 s`, `1:26`. The totals say "about": `2 scenes · 214 words · about 1:26`.

### Focus and keys

| After | The focus is on |
|---|---|
| Add, *Write the first scene*, duplicate, delete, import, example | The title of the scene that is open now |
| Delete of the last scene | *Write the first scene* |
| A click on a scene in the list | That scene in the list |
| A move by key | Where it was (a moved element can lose it: it is put back) |
| *Move up* / *Move down* in the menu | The menu (`TopBarMenu` keeps it inside) |
| «, » | The button that took its place |
| *Import or copy the script* | The heading of that page; *Done*: back on the link |

The list is a list of buttons: Tab, Enter, Space. No other keys. *Esc* closes the menu (exists in `TopBarMenu`), and does nothing in *Import or copy the script*, so that a pasted text is not lost by accident.

## Steps

### [x] P3.1 The scene list, one scene open

- Files:
  - `create/use-script-place.ts` (create): as above
  - `create/scene-list.ts` (change): `ScenesUpdate`, `openIndex`, `formatDuration` without the tilde. `ScriptImport.tsx`, `ExamplePicker.tsx`: import `ScenesUpdate` from here
  - `lib/storyboard-scenes.ts` (change): `sceneProblems`
  - `create/use-scene-actions.ts` (create): add, duplicate, remove, move, the focus after them and the announcement, taken out of `ScenesStep` with their words unchanged:
    ```ts
    export interface SceneActions {
      /** On the step's root: the focus is looked for in it. */
      root: RefObject<HTMLDivElement | null>;
      announcement: string;
      add(): void;
      duplicate(index: number): void;
      remove(index: number): void;
      move(index: number, delta: -1 | 1): void;
      /** After an import: opens the first scene, focus on its title. */
      openFirst(): void;
    }
    export function useSceneActions(scenes: StoryboardScene[], update: ScenesUpdate, place: ScriptPlace): SceneActions;
    ```
    Add and duplicate select the new scene; remove selects the neighbour when the removed scene was the open one. The title is found by `[data-field="title"]`, the way out without scenes by `[data-first-scene]` (until P3.3 on *Add scene*).
  - `create/SceneList.tsx` (create): `nav aria-label="Scenes"`; head "Scenes" and « (`Hide the scene list`); an `ol` of `SceneListItem`; then *Add scene*, the sentence at 40 scenes, a slot `children` for the tools; last the totals and the note above 360 words. Collapsed: » (`Show the scene list`) and the numbers only.
    ```ts
    export interface SceneListProps {
      scenes: StoryboardScene[];
      /** The open scene's place; -1: none (the import page shows). */
      current: number;
      isOpen: boolean;
      onOpen: (isOpen: boolean) => void;
      onSelect: (sceneId: string) => void;
      onMove: (index: number, delta: -1 | 1) => void;
      onAdd: () => void;
      children?: ReactNode;
    }
    ```
  - `create/SceneListItem.tsx` (create): one button, `aria-current="true"` when open, border 2 px (`border-slate-900` open, `border-slate-300` else): number and title (a blank title reads "Scene n", without the number before it), under it the time or *No words yet*, and *Check the words* (`text-amber-800`) when `sceneProblems` finds something. Collapsed: the number, `title` with the scene's title, an accessible name "Scene 2 November: the plan" plus ", check the words", and an amber dot. Alt+↑ / Alt+↓ call `onMove`
  - `create/SceneTotals.tsx` (change): the line and the voice note only; *Check the words* leaves
  - `create/SceneCard.tsx` (change, goes in P3.2): shows `sceneProblems` of its scene under "Check the words", with the box that was in `SceneTotals`
  - `create/ScenesStep.tsx` (change): new prop `place: ScriptPlace`. List and **one** `SceneCard`, keyed by the scene's id. `ScriptImport`, `CopyScript`, `ExamplePicker` stand in the list's slot until P3.3. The root is `review-wide:h-full`. The announcement in an `sr-only` live line
  - `create/StudioWorkspace.tsx` (change): `const script = useScriptPlace()`, passed as `place`; step 2 leaves its box
- Tests:
  - `tests/scene-list.test.ts`: `openIndex` (found, gone, null, no scenes); durations `0 s`, `38 s`, `1:26`, `10:00`
  - `lib/__tests__/storyboard-scenes.test.ts`: `sceneProblems`: a `#` line and a `>` line in the speech; a blank title at position 2 says "Scene 3"; no words gives `[]`; for scenes with words, the scenes' problems in order equal those of `storyboardPlan`; two scenes with the same title
  - `tests/scenes-step.test.ts`: the harness holds `useScriptPlace`; helper `open(n)` clicks the scene in the list. Every test of today stays, on the open scene. New: only the open scene's fields are on the page; a click opens another one and the focus stays on the list; adding opens the new scene; deleting the open scene opens the next, deleting the last in the list opens the one before; Alt+↓ on a scene of the list moves it and keeps the focus and the open scene; collapse shows numbers, keeps the open scene, and the focus goes to »; a scene without words reads *No words yet*; a scene with a `# ` line is marked in the list, open and collapsed, and its sentence shows only on that scene; 361 words in two scenes together show the voice note
  - `tests/storyboard-studio.test.ts`: open scene 2, collapse the list, go to step 1 and back: scene 2 is open and the list collapsed
- Docs: none yet
- Acceptance: `pnpm --filter @visual-flow/story test`, `typecheck` and `lint` pass
- Commit: `feat(story): a scene list with one scene open (SS P3.1)`
- Parallel: no

### [x] P3.2 The page of one scene

- Files:
  - `create/TopBarMenu.tsx` (change): two optional props, nothing else changes for Review: `name?: string` (the button's accessible name; `label` is then decoration, no ▾, no border, 44 px square) and `isNarrow?: boolean` (box `w-44` instead of `w-[28rem]`)
  - `create/ScenePage.tsx` (create): replaces `SceneCard`, with the same props:
    ```ts
    export interface ScenePageProps {
      scene: StoryboardScene;
      position: number;
      count: number;
      canAdd: boolean;
      onChange: (patch: Partial<Omit<StoryboardScene, 'id'>>) => void;
      onMove: (delta: -1 | 1) => void;
      onDuplicate: () => void;
      onDelete: () => void;
    }
    ```
    `section aria-label="Scene n"` with Alt+↑ / Alt+↓. Top: the title (`LimitedField` input, label "Title", `data-field="title"`, placeholder `Scene n`, 24 px semibold), the time or *No words yet*, the menu. Then the two columns, the note "Check the words" under the columns' heads when there is something to check
  - `create/ScenePageMenu.tsx` (create): `TopBarMenu` with `label="⋯"`, `name="Move, duplicate or delete this scene"`, `isNarrow`; buttons *Move up*, *Move down*, *Duplicate*, *Delete*, off as today. *Duplicate* and *Delete* call `close()` first, then act, so the focus of `useSceneActions` comes last
  - `create/SceneColumn.tsx` (create): one column: head (`h2`, an optional grey hint), a line under it, the `LimitedField` textarea, `children` under it. Fields look like text on the page: 16 px, line height 1.6, a transparent border that shows on hover and focus, a visible focus ring, no resize handle in `review-wide`
    - "What is said": label "What is said", placeholder "Write what the voice says."; under it `<details>` with the summary `96 words · 7 segments` (nothing without words) and the numbered segments, at most 10 rem high, scrolling
    - "What the picture shows", hint "optional, never spoken": placeholder "Describe the picture, or leave it to the model."
  - `create/ScenesStep.tsx` (change): `ScenePage` for `SceneCard`; `create/SceneCard.tsx` (delete)
- Tests:
  - `tests/scenes-step.test.ts`: labels "Speech" → "What is said", "What it shows" → "What the picture shows"; the moves, *Duplicate* and *Delete* through the menu. New: the menu closes after *Duplicate* and the focus is on the copy's title; *Delete* answered with no: nothing changes, focus on the menu button; *Move up* pressed twice moves two places with the menu open; Esc in the menu closes it; both fields of the open scene are there at once (AC-SB-002-5); no `details` without words; the paste and counter tests as they are
  - `tests/top-bar-menu.test.ts`: `name` gives the button's name and no ▾; without it all as before
- Docs: none yet
- Acceptance: as P3.1. By hand (`/create`, port 3001, with a copied storyboard): 1440 × 900 like the mockup; a speech of 60 lines scrolls in its field and the description stays; 1280 × 720; 880 px wide stacks
- Commit: `feat(story): words and description of a scene side by side (SS P3.2)`
- Parallel: no

### [x] P3.3 Import, copy, examples and the empty storyboard

- Files:
  - `create/ScriptTools.tsx` (create): a page in the place of the scene:
    ```ts
    export interface ScriptToolsProps {
      scenes: StoryboardScene[];
      update: ScenesUpdate;
      name: string;
      rename: (name: string) => void;
      /** After an import or an example, with what to say about it. */
      onImported: (notices: string[]) => void;
      /** *Write the first scene*: only for an empty storyboard. */
      onFirstScene: () => void;
      /** *Done*: only when there are scenes. */
      onClose: () => void;
    }
    ```
    With scenes: heading "Import or copy the script" (`tabIndex={-1}`, gets the focus), *Done*; sections *Paste or open a script*, *Start from an example*, *Copy as text*. Without scenes: heading "Start the script"; first the primary button *Write the first scene* (`data-first-scene`), then the first two sections; no *Done*, the focus is not taken
  - `create/ScriptImport.tsx` (change): no button that opens it, always open; the placeholder of the box shows the format in three lines (`# Title of a scene`, `> what the picture shows`, `The words to say.`); `onNotices` becomes `onImported`. Messages, limits and the question unchanged
  - `create/ExamplePicker.tsx` (change): the same; the list loads on mount (stale answers dropped after unmount); when it fails, its message and *Try again*
  - `create/CopyScript.tsx` (change): only the look of the button
  - `create/ImportNotices.tsx` (create): the notices above the scene, in a live region (`aria-live="polite"`) that is always mounted, *Hide*. They stay until *Hide*, the next import or the delete of the last scene, also through a change of step (`ScriptPlace`)
  - `create/ScenesStep.tsx` (change): state `isImporting` and `notices`. The link *Import or copy the script* in the list's slot (`aria-expanded`). Choosing or adding a scene closes the page. While it shows, no scene of the list is current. After an import: close, `openFirst()`. Without scenes: only `ScriptTools`, no list
- Tests:
  - `tests/scenes-step.test.ts`: the empty storyboard shows the three ways at once, no list and no *Done*; *Write the first scene* opens scene 1 with the focus on its title; the link opens the page, *Done* brings the scene and the focus on the link; a scene chosen in the list closes it; after an import the first scene is open, focus on its title, a notice shows and *Hide* removes it; *Copy as text* only with scenes; deleting the last scene puts the focus on *Write the first scene*
  - `tests/script-import.test.ts`, `tests/example-picker.test.ts`, `tests/copy-script.test.ts`: every test stays, without opening first; new: the examples fail, *Try again* loads them
  - Go through the table above, rows 1 to 22: each has a test. Write the test's name beside the row in this file
- Docs:
  - `storyboard-studio.md`, *Step 2*: the drawing and the list as built (from the table); tests of AC-SB-002-1 to 4 named; the *Code* table (`SceneList`, `SceneListItem`, `ScenePage`, `ScenePageMenu`, `SceneColumn`, `ScriptTools`, `ImportNotices`, `use-script-place.ts`, `use-scene-actions.ts`; without `SceneCard`)
- Acceptance: `pnpm check` passes. By hand: a new storyboard, the example *Monthly review and planning board*; then only the keyboard: add a scene, write, move it with Alt+↑ from the text and from the list, duplicate, delete, collapse and open the list, copy the script, paste it back
- Commit: `feat(story): import, copy and examples in one place (SS P3.3)`
- Parallel: no

## Risks and edge cases

- **The open scene is gone** (deleted, or a script with fewer scenes read in): `openIndex` falls back to the first. Nothing needs to clean up the id.
- **A moved list item loses the focus** when the browser moves its element: `useSceneActions` puts it back, as today.
- **Alt+↑ in the menu** does nothing: the open menu keeps keys to itself.
- **Very long title** (200 characters): it breaks over lines in the list (`break-words`), and scrolls inside the field.
- **Typing in a long story**: list and totals are worked out from `scenes` in one `useMemo`. Today all 40 cards are drawn; now one page.

## Decided here

| Question | Decision | Why |
|---|---|---|
| Import page instead of a dialog or menu | It takes the place of the scene | Room for a long text; no second layer; the same page serves the empty storyboard |
| One field that scrolls, or a page that grows | Each field scrolls | With a page that grows, the short description leaves the screen beside a long speech |
| Two fields look like text | Border on hover and focus only | As the mockup; the placeholder and the ring say that they can be edited |
| *Add* and *Import* when the list is collapsed | Not shown | As the mockup; one click opens the list |

## Deviations from the master plan

None.

## Review

Review of P3, fixed in 1f2816d1.

- A pasted script that was not read yet was lost on the way to a scene or another step: the text stays with `ScriptPlace`.
- The import notice sat in a box that was not always there: one live region stays for the step, and the notice survives a change of step.
- Alt+↑ / Alt+↓ moved a scene also with Shift, Ctrl or Meta, and while a word was being composed: now only Alt.
- The list scrolled the page to show the open scene, and in a low window left the screen: the list scrolls by itself and stays in sight.
- Tests added for typing after a duplicate and after a move (only the right scene changes).
- Long hooks and components split (`OpenScene`, `use-script-tools.ts`, `use-script-reader.ts`, `use-example-import.ts`).
