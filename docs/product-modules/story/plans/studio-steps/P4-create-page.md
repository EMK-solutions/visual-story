# P4 — Create page

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

Step 3 shows two equal cards with a button each. After this phase it shows the scenes in the middle, and on the right one action with its time and cost, the look, and the animated draft under *Other options*. A run still makes key frames for the **whole story**: ticks and scene states come in P6, on the server in P5. The last step closes PR 1.

- Design 1 and 4 of the master plan. Criterion AC-SB-003-7 stays true; AC-SB-003-8 and 9 are for P5 and P6.
- Mockups: `node mockups/view.mjs mockups` in this folder, then `R-create` (nothing made yet) and `R-more` (key frames exist). They decide layout and wording. **Leave out** the ticks, *New and changed*, *None*, *Script changed*, *All approved*, the line on what is kept, and the *Key frames / Animation* switch.
- Rules: root `AGENTS.md`. P4.1 starts when P3 is done. P4.3 is the last step before PR 1, so it waits for P1, P2.3 and P2.4. The page of P2 must give what [P3](./P3-script.md#needed-from-the-page-of-p2) lists.
- Not touched: routes, the estimate's numbers, `use-create-run.ts`, `use-estimates.ts`, `run-view.ts`, `RunNow`, `RunSteps`, `create-outcome.ts`, Review.
- **No model call** in this phase, not in the checks either.

Paths: `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`, `lib/` is `apps/story/src/lib/`.

## What step 3 does today, and where it goes

| Today | After P4 |
|---|---|
| *Create storyboard* | The main button: *Create key frames for 2 scenes* |
| *Create animated draft*, "Every picture and every move, in one go. Opens in the player." | *Other options*: the button and "Every picture and every move of the whole story in one go." |
| First estimate line per action | Under each button: `About 30 s, about $0.04` |
| "up to … if the model must answer again" and where the numbers come from | *About this estimate*, closed, under the main action; the same for the animated draft |
| *Estimating…*; the message when the estimate fails, buttons stay on | The same, in the place of the estimate |
| The problem that stops a run ("The storyboard has no words yet."), both buttons off | Above the main button; both off |
| Steps of the run, clock, estimate of the first answer | In the place of the buttons |
| Failure, or the outcome when the author was elsewhere, with *Hide* | Under the main button |
| A kept run opens Review when the author is still here | Unchanged (workspace) |
| *Next: Review* | Gone (P2): *Review* is in the top row |

## Design

### Layout

From 900 px (`min-[56.25rem]:`): the scenes take the rest, at most 56 rem wide and centred; the panel is 20 rem wide, white, `rounded-lg border border-slate-300`. In `review-wide` both have the window's height and scroll by themselves. From 900 px without `review-wide` the page scrolls and the panel is sticky, at most as high as the window. Under 900 px the panel stands under the scenes.

### The storyboard whose pictures are shown

```ts
// create/create-scenes.ts, pure
/** The storyboard or update whose pictures *Create* shows: the version shown in Review, or the newest one when that is an animated draft; null without any. */
export function keptStoryboard(versions: readonly StoryboardVersion[], shownVersionId: string | null): StoryboardVersion | null;

/** One scene of the script on the page. P6 adds its state and its tick. */
export interface CreateSceneRow {
  sceneId: string;
  number: number;
  /** 'Scene 3' for a blank title. */
  title: string;
  /** The first line of its words; '' without words. */
  first: string;
  /** Its scene in the storyboard; null: none was made from this scene. */
  made: SceneView | null;
}
export function createSceneRows(scenes: readonly StoryboardScene[], view: StoryboardView | null): CreateSceneRow[];
```

This is the base of design 10, so P5 and P6 use `keptStoryboard` too. A version does not know its scenes before P5, so `createSceneRows` matches them itself, each scene of the storyboard at most once:

1. first all scenes with the same words **and** the same title. Words: the segments of its frames, joined with a space, against `sceneStats(scene).segments` joined the same way;
2. then, among those left, the same words;
3. then the same title that is not blank.

So a copy moved above its original gets none, and the original keeps its key frames. Two scenes with the same words and title are matched in order. P5 replaces this rule by `scenesOfVersion`; keep it in one function.

The version is read with `useStoryboardVersion` and `useLoadedBoard`, as Review does.

### A row

| Part | Content |
|---|---|
| Picture, 7 rem wide, 16:9, `aria-hidden` | The first key frame of the scene (`Stage`, `wholeText`, as in `FrameTile`); grey while the version loads or cannot be read; a dashed empty box when there are no key frames |
| Words | `1 October: planned against done`, under it the first line, cut with "…" |
| State, right, 12.5 rem | `6 key frames`; else *No words yet* or *No key frames yet*; nothing while loading or when the version cannot be read |

The row is a grid. P6 puts the tick in a column before the picture, and its state above the number of key frames. The stills are drawn after the page (`useDeferredValue`, as in `FrameBand`), and a row is a `memo`.

Heading (`h2`): **Every scene gets key frames**. The mockup's *Which scenes need key frames?* comes with the ticks: without them it asks something nobody can answer.

### The panel

Top to bottom:

1. The problem, when there is one (`role="note"`).
2. **Create key frames for 2 scenes** (all scenes of the script; "1 scene"). Without scenes: *Create key frames*, disabled.
3. The estimate, *About this estimate*.
4. When a storyboard exists: "This makes a new version of the whole story. The version you have stays." P6 replaces this line.
5. The last failure or outcome (`CreateProgress` with *Hide*).
6. *Look*: `Business presentation, Balanced, Midnight, Inter`.
7. *Other options*.

During a run, 1 to 5 and 7 give way to: the title, the steps (`CreateProgress`), and "You can go on with the script. This run uses the words as they were when it started." Titles: *Creating the key frames*, *Creating the animated draft*, *Updating the storyboard* (an update started in Review). No number of scenes yet: the author can add one meanwhile, and the run does not say how many it has. P6 adds it with the scenes that were ticked.

```ts
// lib/storyboard-estimate.ts, instead of estimateLines (used nowhere else)
/** `short`: 'About 30 s, about $0.04'. `more`: what up to three answers take, and where the numbers come from; [] when not measured. */
export function estimateWords(estimate: ModeEstimate): { short: string; more: string[] };

// create/studio-steps.ts
/** Style, pace, colours and font in words; own instructions as '(custom)', colours by the model as "Model's colours". */
export function lookNames(settings: StoryboardSettings): string[];
```

The stepper's line for step 1 uses `lookNames` too. Own instructions are marked by `presetHeading` of P2.2 (`create/preset-words.ts`).

**Focus.** The pressed button goes away when the run starts: the focus goes to the run's title. When the run ends here without a version, it goes to the result box if it is still nowhere (on `body`) or on that title; it is never taken from another place, and **never put on a button that costs money**: a second *Enter* must not start a run. *Hide* puts it on the panel, *Try again* on the heading of the scenes, *Go to Script* on the Script section, as *Next* does. After a failed animated draft *Other options* is open.

## Steps

### [x] P4.1 The scenes

- Files:
  - `create/create-scenes.ts` (create): as above
  - `create/CreateSceneItem.tsx` (create): one row; `{ row: CreateSceneRow; still: Project | null; status: 'none' | 'loading' | 'failed' | 'ready' }`. `none`: there is no storyboard
  - `create/CreateScenes.tsx` (create): `{ storyboardId: string; scenes: StoryboardScene[]; version: StoryboardVersion | null; onScript: () => void }`. Heading, an `ol aria-label="Scenes"`. When the version cannot be read: its message and *Try again* above the list. Without scenes: "No scenes yet." and the button *Go to Script*
  - `create/CreateStep.tsx` (change): the layout; `CreateScenes` on the left; the two `CreateAction` and `CreateProgress` stacked in the panel until P4.2. New props `storyboardId`, `scenes`, `version`, `onScript`; the `h2` goes
  - `create/StudioWorkspace.tsx` (change): passes them; `version` is `keptStoryboard(doc.versions, shownVersionId)`, `onScript` goes to step 2 the way *Next* goes on; step 3 leaves its box, its root is `review-wide:h-full`
- Tests:
  - `tests/create-scenes.test.ts` (create): `keptStoryboard`: a storyboard shown; an update shown; an animated draft shown gives the newest storyboard or update; only animated drafts, and no versions: null; an unknown id: the newest. `createSceneRows` on the parcel storyboard (`parcel-versions.ts`): both matched by words; the scenes in the other order; a new scene between them has none; changed words with the same title still match; changed words and title: none; two scenes with the same words and title take one each, in order; the same words with other line breaks match; no view gives rows without `made`; blank title; no words; inputs never changed
  - `tests/create-step.test.ts`: before the first version both rows say *No key frames yet*, with no request for a version; with the parcel version `2 key frames` in each row and a still; an animated draft as the current version shows the storyboard before it; the version route fails: message, *Try again* loads it, the main button works meanwhile; no scenes: *Go to Script* opens step 2. Add the version route to `baseRoutes` where a stored version is there. The tests of today stay
  - `tests/storyboard-studio.test.ts`: two tests look for the heading "Create"; they look for the page's section "Create" instead
- Docs: none yet
- Acceptance: `pnpm --filter @visual-flow/story test`, `typecheck` and `lint` pass
- Commit: `feat(story): the scenes on the create page (SS P4.1)`
- Parallel: no

### [x] P4.2 One action, look, other options, progress

- Files:
  - `lib/storyboard-estimate.ts` (change): `estimateWords` for `estimateLines`
  - `create/studio-steps.ts` (change): `lookNames` (with `presetHeading`), used by `briefMeta`
  - `create/CreatePanel.tsx` (create): `section aria-label="Key frames"` (the page's section is already named "Create"); `{ settings: StoryboardSettings; sceneCount: number; hasStoryboard: boolean; estimates: EstimatesState; run: CreateRun }`. Order and focus as in the design. `isDisabled` as today: while estimating, with a problem, during a run
  - `create/EstimateNote.tsx` (create): `{ estimates: EstimatesState; mode: StoryboardMode }`: *Estimating…*, the failure's message, or the short words with `<details>` *About this estimate*. Nothing when `estimates` in the answer is null
  - `create/OtherOptions.tsx` (create): the button with `aria-expanded`, then *Create animated draft*, its line and its `EstimateNote`; `{ estimates; isDisabled; onAnimated: () => void }`
  - `create/CreateRunning.tsx` (create): title (`tabIndex={-1}`), `CreateProgress`, the line about the script; `{ state; titleRef }`, the estimate of the run's start is in `state`
  - `create/CreateStep.tsx` (change): `CreatePanel` on the right; `create/CreateAction.tsx` (delete)
- Tests:
  - `lib/__tests__/storyboard-estimate.test.ts`: the cases of `estimateLines` for `estimateWords`: measured, no seconds (`Time not measured for Claude Opus 5.5, about $0.04`), no cost (`About 20 s, cost not known`), a local model, nothing known, not measured (`more` is `[]`)
  - `tests/studio-steps.test.ts`: `lookNames`: presets, own style and pace, colours by the model; the stepper's line as it was
  - `tests/create-step.test.ts`: the button names change (*Create key frames for 2 scenes*; the animated draft after *Other options*); all tests of today stay. New: the animated draft is not on the page before *Other options*; *About this estimate* holds the two other lines; a failed estimate shows once, and again under *Other options*; the look of the settings; the line about a new version only when a storyboard exists; "for 1 scene"; during a run no create button is on the page, the title has the focus, look stays; the title of an animated draft and of an update; after a failure the alert is under the button, the focus is on the result, *Hide* removes it; the focus stays in the name field when the author went there during the run
- Docs: none yet
- Acceptance: as P4.1. By hand with a copied storyboard, **starting nothing**: like the mockups `R-create` and `R-more` at 1440 × 900, without the parts left out. For the look of a run, use the tests' fake API or delay the route in the browser's tools; do not call a model
- Commit: `feat(story): one create action with its cost and look (SS P4.2)`
- Parallel: no

### [x] P4.3 Browser check, documents, PR 1

- Check (`/create`, port 3001, storyboards copied into the worktree's `apps/story/storyboards/`), at **1440 × 900 and 1280 × 720**, once at 880 px wide, with no console errors:

  | Step | What to look at |
  |---|---|
  | All | One top row, the same in all steps; the page does not scroll at steps 2 to 4; the name, the steps and the action do not jump between steps |
  | 1 | As P2 says |
  | 2 | The three-scene storyboard (*weekly-warehouse-status*): choose, add, move, delete; long speech; collapsed list; go to step 3 and back: the same scene |
  | 3 | Stills of the current version; the monthly planning board with its animated draft shown still has the stills of its storyboard; *Other options*; no scenes; 12 scenes scroll and the button stays |
  | 4 | Review as before: one frame, *All*, a note, *Compare* |
  | Keyboard | Steps 1 to 4 without a mouse; the focus is always visible |

  Small faults are fixed in this step, each with a test when a test can see it. Larger ones go to the lead.
- Files (search again before citing; when a name differs, the code is right):
  - `docs/product-modules/story/storyboard-studio.md`: *The workflow*, *Step 3 · Create* and *Estimates* as built; *Step 2* read once more; AC-SB-001-5, AC-SB-001-6 and AC-SB-002-5 with their tests, eye criteria open until the product owner looks; *Code* (`CreateScenes`, `CreateSceneItem`, `CreatePanel`, `EstimateNote`, `OtherOptions`, `CreateRunning`, `create-scenes.ts`; without `CreateAction`, `StepNav`). Status stays `InProgress`
  - `docs/product-modules/story/README.md`, `authoring-experience.md`, `roadmap.md`: step names and what is built; the plan stays in progress
  - `docs/product-modules/story/storyboard-review.md`: only where it names steps 1 to 3 or their buttons ("Make a new storyboard in step 3" stays true)
  - `AGENTS.md`, Feature map, row *Story storyboard studio*: SS P1 to P4 in the status; entry points and tests of P1 to P4
  - `master-plan.md` is the lead's: status, log
- Tests: `pnpm check` for the whole workspace. Search for leftovers of `SceneCard`, `CreateAction`, `estimateLines`, `StepNav`, "Scenes and script", "Brief and look" in `apps/story/src` and in the documents above (plans and test plans of other features stay as they are)
- Acceptance: the check above written into *Review* with what was found; `pnpm check` passes; then PR 1 by the *Execution* block (sync `origin/dev` first)
- Commit: `docs(story): studio steps 1 to 3 as built (SS P4.3)`
- Parallel: no

## Risks and edge cases

- **A storyboard with more than 12 scenes** cannot be run in one go; the route's problem says so. Unchanged until P5.
- **A scene without words** stops the whole run, as today; the row says *No words yet* and the panel gives the sentence. P5 changes it.
- **Matched to the wrong scene** (same title, other words): the picture is only a hint here. Nothing is sent or kept by it.
- **The still is not of the current look**: after a change in Brief it shows the colours it was made with. *Apply new look* is P6.
- **A run started in Review** (an update) shows its title here, and its notes not applied without their texts, as today.

## Decided here

| Question | Decision | Why |
|---|---|---|
| Heading without ticks | *Every scene gets key frames* | The mockup's question comes with P6 |
| What happens to the version that exists | One line in the panel | Before P5 a run makes everything new. The number on the button alone could be read as "only what is missing" |
| Two more estimate lines | Behind *About this estimate* | The mockup shows one line; the upper limit must stay findable before a paid run |
| Estimate for the animated draft | Under *Other options* | It costs more, so its price is shown before the press |

## Deviations from the master plan

- The step P4.1 of the master plan is split in two (scenes; panel and progress), so its P4.2 (P2.4 still says P4.2) is **P4.3** here. Nothing added or left out.

## Review

Review of P4.1 and P4.2, fixed in a2d8d8df.

- After a failed run the focus went to the paid button, so a second *Enter* would start a run: it goes to the result box. *Hide* puts it on the panel, *Try again* on the heading of the scenes.
- A failure did not say which run failed: it does now, and *Other options* stays open after a failed animated draft.
- The estimate in the progress was lost after a change of step: it is kept in the run's state.
- Without scenes the button said "for 0 scenes": it reads *Create key frames* and is off, as is the animated draft.
- A copy of a scene moved above its original took the original's key frames: words and title are matched first.
- In a low window the panel left the screen: it is sticky.
- *Go to Script* did not move the focus as *Next* does.
- The stepper still named two actions for step 3.

Browser check (P4.3, 2026-12-22, port 3012, copies of round 1 storyboards, no model call), at 1440 × 900, 1280 × 720 and 880 × 800:

- All steps: one top row; back, name and steps stand in the same place on every step; the page does not scroll at steps 2 to 4 at the two larger sizes; no sideways scrolling; no console errors. At 880 the page scrolls, and in Review the row's controls wrap to a second line.
- Step 1: as P2 says, without the sample pictures (P2.3). *Daylight* and *Sunset* stages have hardly any edge on white until then.
- Step 2: choose, add, move, duplicate, delete, a 60-line speech, collapsed list, to step 3 and back, import and copy, the empty page: as described.
- Step 3: stills of the current version; with the animated draft shown, the stills of its storyboard; *Other options*; no scenes; 12 scenes scroll and the button stays.
- Step 4: one frame, *All*, a note (kept after a reload), *Compare*.
- Keyboard: steps 1 to 4 were walked with key presses. Found: the headings *Look* and *Import or copy the script* and the example box took the focus without showing it: fixed, with tests. The step's section after *Next* shows no ring, as P2 describes.
- Not checked in the browser: the look of a run (covered by `create-step.test.ts`), a screen reader, and all eye criteria.
