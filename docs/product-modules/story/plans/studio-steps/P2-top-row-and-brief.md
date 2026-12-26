# P2 — Top row and Brief

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

All steps get Review's top row, and step 1 becomes the page *Brief* of the mockups: the chosen options are the page, *Change* opens one section in place. Steps 2 and 3 keep their present content inside the new page until P3 and P4.

- Criteria: AC-SB-001-5, and the page part of AC-SB-001-6. AC-SB-001-1 and AC-SB-001-2 must still hold.
- Design 1 and 2 of the master plan. Mockups: from this folder `node mockups/view.mjs mockups`, then `http://localhost:4599/R`, `R-colours`, `R-style`. They decide layout and wording. Two exceptions: no italic text in the font sample, and an empty goal has the button *Add a goal*.
- Rules: root `AGENTS.md` (strict TypeScript, no mutation, named exports, one component per file, functions under 50 lines, files under 400).
- Look: today's studio classes (slate, `rounded-md`, dark is `bg-slate-900 text-white`). No new colours, no icon library.
- Not changed: `lib/storyboard-doc.ts` (no schema change), `goalLines`, `guideRequestOf`, any API route, `packages/`, and Review's own controls and their behaviour.

Paths: `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`, `src/` is `apps/story/src/`.

Facts checked:

- Descriptions of the presets are only shown on the page and returned by `GET /api/storyboard-presets`; no request to a model holds them.
- The order of the goal in the request comes from `goalLines` and from the key order of `StoryGoal`, not from the page.
- At 1280 × 720 Review's top bar has 29 px left with its longest run line, so the shared head must not get wider than today. "Script" and "Saved" are shorter than "Scenes" and "All changes saved".
- `Stage` sits in a `.stage-frame` whose width depends on the window height; a small still overrides it (`FrameStill`: `[&_.stage-frame]:!w-full`).

## Design

### The page of a step

```
body                      SiteBar, then:
main.review-page          as today in step 4, now for every step
  StudioTopBar            head (back, name, steps, save state) | on the right: the step's action, or Review's controls
  steps 1 to 3: section (region "Brief", "Script", "Create"), the height that is left; the step inside it says what scrolls
  step 4: RunProgress and the board, as today
```

- **How a step gives its action to the row.** `StudioTopBar` takes `head` and `children`. For steps 1 and 2 the action is worked out by `nextStep(step)`; `ReviewTopBar` puts its own controls there. No context and no portal. P4 can pass other children for step 3.
- **Step 3 has no action in the row**: *Create storyboard* is on its page, and *Next: Review* and the *Back* buttons are replaced by the steps in the row.
- **Height.** In a window that is `review-wide` the page has the window's height and the row stays in sight, also in Brief. The section does not scroll; each step brings a root that takes its height. In this phase that root is `STEP_SCROLL` for all three steps: one box that scrolls. P3 and P4 take it away from steps 2 and 3 and let their panels scroll. In a smaller window (900 px wide) the whole page scrolls, as in Review today.
- The names `review-page` and `review-wide` stay; only their comments say that they are for all steps.
- **Focus.** After *Next* the focus goes to the section of the new step. After a press on a step in the row it stays there (from and to step 4 the row is mounted anew, as today).

```ts
// create/studio-steps.ts
export interface StudioStepInfo { step: StudioStep; title: string }        // `short` goes
export const STUDIO_STEPS = Brief, Script, Create, Review
/** The way on from steps 1 and 2, in the top row; null: the step has its action on its page. */
export function nextStep(step: StudioStep): { label: string; to: StudioStep } | null;   // 'Next: Script', 'Next: Create'
/** The root of a step that scrolls as a whole. */
export const STEP_SCROLL = 'review-wide:min-h-0 review-wide:flex-1 review-wide:overflow-y-auto';

// create/StudioTopBar.tsx
export interface StudioTopBarProps { head: ReactNode; children?: ReactNode }

// create/StudioStepPage.tsx: the row and the section of steps 1 to 3
export interface StudioStepPageProps { step: StudioStep; head: ReactNode; onStep: (step: StudioStep) => void; children: ReactNode }
```

### Sections of Brief

`BriefStep` holds `open: BriefSectionId | null` (`null` at first), so one section at most is open. `BriefSection` draws all of them:

```ts
// create/BriefSection.tsx
export type BriefSectionId = 'goal' | 'colours' | 'font' | 'style' | 'pace' | 'advanced';
export interface SectionToggle { isOpen: boolean; onToggle: () => void }
export interface BriefSectionProps extends SectionToggle {
  /** 'Colours' */
  title: string;
  /** What is chosen: "Colours: Midnight". */
  value?: string;
  /** Grey words beside the heading. */
  hint?: string;
  level: 2 | 3;
  /** The button while closed; default 'Change'. */
  changeLabel?: string;
  className?: string;
  /** Shown while closed; null: nothing under the heading. */
  summary: ReactNode;
  /** All options; mounted only while open. */
  children: ReactNode;
}
```

- `<section aria-labelledby>` with a row (heading, button), then `summary` or `children`. A white card: `rounded-lg border border-slate-300 bg-white px-5 pt-3.5 pb-4 min-w-0`.
- **One button** for both states, the same element, so the focus is never lost: closed it is underlined text *Change*, open a bordered *Done*. `aria-expanded`; `aria-label` is `Change colours`, `Done with colours` (title in lower case), or `changeLabel` when given.
- **Keys.** The options follow the button in the tab order; radios keep arrow keys. *Esc* inside an open section is *Done* and puts the focus on the button (`preventDefault`; ignored when already handled). Every choice is saved as it is made, so *Done* and *Esc* lose nothing.
- **In sight.** Opening a section closes another one, which may move the page. An effect on `isOpen` turning true scrolls the whole section and then its heading row into view with `scrollIntoView?.({ block: 'nearest' })` (jsdom has none).

Order in the page and in the DOM: Goal; heading *Look*; Colours; a `flex flex-wrap gap-3.5` with Font, Style, Pace; Advanced. A closed section of the wrapping row is `flex-1 basis-[300px]`, an open one `basis-full lg:order-first`: at 1024 px and more it stands above the other two, as in the mockup; narrower it opens where it is. The order is CSS only, so nothing is mounted anew.

### What each section shows

| Section | Closed | Open |
|---|---|---|
| Goal | The fields that are not blank, in the order Audience, What it is for, The one takeaway: label 13 px grey, value 17 px medium, `flex-wrap gap-x-10`. All blank: hint "optional", button *Add a goal*, no summary | The three inputs in that order |
| Colours: *title* | P2.2: `ThemeSwatch` of the theme, at most 20rem wide. P2.3: the two samples side by side | P2.2: today's `ThemePicker`. P2.3: samples on the left, six cards and the model's choice on the right |
| Font: *label* | `FontSample`: "Large heading" 34 px bold, "Text and numbers, 0123456789" 19 px, "Small text for labels and captions" 14 px, "Bold text" 17 px bold | Cards, each in its own font, seven first, *Show all 12 fonts* |
| Style: *title* | What the preset means | Four cards (P2.3: with sample), *Edit the style instructions* |
| Pace: *title* | What the preset means | Three cards, *Edit the pace instructions* |
| Advanced | Underlined text button only | The model, and "Frame: 16:9. Other shapes come later." |

- **Let the model choose** (`themeId: 'model'`). The heading reads "Colours: chosen by the model". Instead of samples, closed and on the left when open: "The model picks colours that suit the story. You see them with the first key frames." No theme is shown as if it were the choice. Samples of Style need some theme then: they are drawn in the default theme, with the line "Shown in Midnight. The model picks the colours."
- **Own instructions.** The heading ends with " (custom)", and the summary is "Your own instructions, based on Editorial." in place of the preset's meaning, which may no longer be true. In the options the chosen card says "Custom (from Editorial)", as today, now also for pace. Choosing another preset asks as today.

### Default look

The default is the look of a new storyboard, `DEFAULT_STORYBOARD_SETTINGS`. Goal and model are not part of the look.

```ts
// create/brief-look.ts (pure)
/** Style, pace, colours and font as in a new storyboard, with no own instructions. */
export function isDefaultLook(settings: StoryboardSettings): boolean;
/** The default look; goal and model kept. */
export function withDefaultLook(settings: StoryboardSettings): StoryboardSettings;
/** The question before own instructions are dropped; null when there are none. */
export function dropQuestion(settings: StoryboardSettings): string | null;
```

Beside *Look*: "Your default look", or "Changed for this storyboard" and *Back to default*. The question: `Your own style instructions will be dropped. Go back to the default look?`, with `pace` or `style and pace` in place of `style`. *Back to default* also closes the open section (an open text editor would keep showing the dropped text) and puts the focus on the heading *Look* (`tabIndex={-1}`), because the button goes away.

### `StyleSample`, built by P1

P2.1, P2.2 and P2.4 do not use it. P2.3 needs only this:

```ts
// create/StyleSample.tsx
export type StyleSampleId = 'colours-1' | 'colours-2' | StylePresetId;
export interface StyleSampleProps {
  sample: StyleSampleId;
  /** Always a real theme; the caller settles 'model'. */
  theme: ThemePresetId;
  font: FontId;
  /** 'thumb' for option cards; default 'large'. */
  size?: 'large' | 'thumb';
}
```

It fills the width of its container at 16:9, is `aria-hidden` and has no state the page must know. When P1's phase file or code names something differently, P1 wins and only the imports and props in P2.3 change.

## Commands while working

- One test file: `pnpm --filter @visual-flow/story exec vitest run src/components/create/__tests__/brief-step.test.ts`
- The studio: `pnpm --filter @visual-flow/story exec vitest run components/create`
- Types: `pnpm --filter @visual-flow/story typecheck`
- Before each commit the last two, plus the test files named in the step. `pnpm check` at the end of the phase.

Component tests are `.test.ts` with `// @vitest-environment jsdom` first and `createElement` instead of JSX; the pattern is today's `tests/brief-step.test.ts`.

## Steps

### [x] P2.1 One top row and one page for all steps

- Files:
  - `create/studio-steps.ts` (change): as in Design; `nextStep` builds its label from `STUDIO_STEPS`. Comment of `NARROW_PAGE`: the list, the loading and the error messages. `stepMeta` unchanged
  - `create/StudioHead.tsx` (change): `isCompact` goes, only the compact form stays. Name field: `w-44`, no border and no background until hover or focus (`border-transparent bg-transparent hover:border-slate-400 focus:border-slate-400 focus:bg-white`). Back button on white
  - `create/StudioStepper.tsx` (change): `isCompact` goes; `4 Review` from `title`; the grey line stays `sr-only` and as `title` on hover. The current step has a white background and a dark border, the others none (`border-transparent hover:bg-white/60`)
  - `create/SaveStatus.tsx` (change): "Saved" for "All changes saved"; other texts stay
  - `create/StudioTopBar.tsx` (create): the `<header>` with today's classes of `ReviewTopBar`; `children` in the `ml-auto` group, no group without children
  - `create/ReviewTopBar.tsx` (change): uses `StudioTopBar`; its controls stay as they are
  - `create/StudioStepPage.tsx` (create): `StudioTopBar` with the primary button of `nextStep(step)` (`rounded-md border border-slate-900 bg-slate-900 px-3 py-1 text-sm font-medium text-white hover:bg-slate-700`), then `<section key={step} ref aria-label={title} tabIndex={-1}>` with `flex flex-col outline-none review-wide:min-h-0 review-wide:flex-1`. The key makes each step start at its top. A ref remembers that *Next* was pressed; an effect on `step` then focuses the section and clears it
  - `create/StudioWorkspace.tsx` (change): always returns `<main className="review-page …">` (today's classes of step 4) with `ReviewStep` or `StudioStepPage`. Steps 2 and 3 stand in `<div className={STEP_SCROLL}><div className="mx-auto w-full max-w-5xl px-1 pb-6">`, Brief in the same boxes until P2.2. Step 4 without a version shows an empty `StudioStepPage` until the effect has moved on to step 3
  - `create/StepNav.tsx` (delete)
  - `src/app/globals.css` (change): comments only
- Tests:
  - `tests/studio-steps.test.ts`: titles Brief, Script, Create, Review; `nextStep` for all four steps
  - `tests/studio-step-page.test.ts` (create): *Next: Script* and *Next: Create* call `onStep`; none in step 3; the focus is on the section after *Next* and is not moved when `step` changes otherwise or on the first render; pressing Enter twice on *Next* moves on one step only
  - `tests/storyboard-studio.test.ts`: "Saved" for the old text (3 places). The test of the narrow and the full page becomes: `main.review-page` at each of the steps 1 to 4, the same head in each (back, name, steps, save state), and step 4 opened from the row. All other cases stay
  - `tests/create-step.test.ts`: the two uses of `Back: Scenes and script` press the step `/^2 Script/`
- Docs: `storyboard-studio.md`: the save state's new word in *User experience*
- Acceptance: checks green; no `isCompact`, `StepNav` or `short` left. In the browser at 1440 × 900, 1280 × 720 and 900 × 800: each step has one row; steps 2 and 3 can be used to their last button and scroll inside at the two larger sizes; the frame in Review has the size it had before (measure `.review-picture` before and after at 1280 × 720); a run in step 3 still opens Review
- Parallel: no
- Commit: `feat(story): one top row and one page for all studio steps (SS P2.1)`

### [x] P2.2 Brief as sections

- Files:
  - `create/BriefSection.tsx` (create): as in Design
  - `create/GoalSection.tsx`, `ColoursSection.tsx`, `FontSection.tsx`, `StyleSection.tsx`, `PaceSection.tsx` (create): each a `BriefSection` with its summary and options. Props: `SectionToggle`, the value, `onChange`, and `presets: PresetTextsState` for style and pace
  - `create/BriefStep.tsx` (change): the root `STEP_SCROLL`, in it a heading `<h1 className="sr-only">Brief</h1>` and the page `mx-auto flex w-full max-w-[70rem] flex-col gap-3.5 px-1 pb-7`, the open section, the heading *Look* (`h2`, 20 px) with "Your default look" left out until P2.4. The `<form>`, the frame radio and the font select go. `BriefStepProps` and `SettingsUpdate` stay; `StudioWorkspace` no longer puts Brief in boxes
  - `create/GoalFields.tsx` (change): order audience, purpose, takeaway; export the list of fields so that `GoalSection` shows the same labels and order. Legend `sr-only`. `{ ...goal, [key]: value }` stays: it keeps the key order
  - `create/StylePicker.tsx`, `create/PacePicker.tsx` (change): options only, as radio cards (`grid-cols-2 md:grid-cols-4` and `grid-cols-1 md:grid-cols-3`), chosen one with a 2 px dark border and no jump in size; legend `sr-only`; the question before own text is dropped stays word for word; pace gets the "Custom (from …)" line
  - `create/PresetInstructions.tsx` (create): the button *Edit the style instructions* or *Edit the pace instructions* (`aria-expanded`) and `PresetTextEditor`, for both pickers.

    ```ts
    export interface PresetInstructionsProps { kind: 'style' | 'pace'; presetTitle: string; presetText: string | null; ownText: string | undefined; loadError: string | null; onChange: (text: string | undefined) => void }
    ```

    Used with `key={presetId}`. `PresetTextEditor` is unchanged
  - `create/preset-words.ts` (create): `presetHeading(title, ownText)` ("Editorial (custom)") and `presetMeaning(preset, ownText)`; `studio-steps.ts` uses the first in place of `withCustom`
  - `create/FontSample.tsx` (create): the four lines in `fontStack(FONT_CATALOGUE[id])`, no italic
  - `create/FontOptions.tsx` (create): radio cards, name 24 px bold and "Small text, **bold**, 0123" in the card's font, `grid-cols-2 md:grid-cols-3 lg:grid-cols-4`. First Inter, IBM Plex Sans, Manrope, Montserrat, Source Serif 4, Lora, JetBrains Mono, and always the chosen font, in the order of `FONT_IDS`. A toggle *Show all 12 fonts* / *Show fewer fonts* (number from `FONT_IDS.length`), one element, so it keeps the focus
  - `create/ThemePicker.tsx` (change): legend `sr-only`; else as today until P2.3
  - `create/StudioAdvanced.tsx` (change): `SectionToggle` props; a text button *Advanced* (`aria-expanded`) in place of `<details>`; inside, the model as today and the line on the frame. The pace editor goes from here; `presets` goes from its props. The models are asked for only when it opens
  - `src/lib/guide-presets.ts` (change): the descriptions say what a preset means, in the words of the mockup:

    | Preset | Description |
    |---|---|
    | Business presentation | Clean shapes and icons in a few colours. At most about six things in a picture, and one of them leads. People are symbols, nothing is cartoon-like. |
    | Explainer | Friendly and clear, with drawn objects that show how a thing works. |
    | Editorial | Calm and led by type: large words, few shapes, lots of space. |
    | Data story | Numbers and charts lead every picture. Words explain what the figures mean. |
    | Calm | Quiet motion. Only what the line is about moves, and the camera mostly keeps still. |
    | Balanced | Chosen scene by scene: calm for figures and status, lively for change, flow and plans. |
    | Lively | Every picture grows out of the one before, and things that are alike arrive one after another. |
  - `src/components/FontPicker.tsx` (change): `label`, `withOwnOption` and `footnote` go; only Brief used them. The inspector's picker looks as before
- Tests:
  - `tests/brief-section.test.ts` (create): closed shows the summary and no options; the button is the same element before and after with `aria-expanded` and its names; *Esc* closes and focuses the button; an *Esc* already handled does nothing; `changeLabel`
  - `tests/brief-step.test.ts` (rewrite; keep the harness and every behaviour of today's cases, opened through *Change* first):
    - nothing open at first: no radio and no text field on the page; the chosen goal, theme, font, style and pace are named (AC-SB-001-5)
    - opening Style closes Colours; *Done* shows the new choice; the focus is on the button after *Change* and after *Done*; by keyboard alone: Tab to *Change style*, Enter, Tab, arrow, *Esc*
    - goal: fields in the order audience, purpose, takeaway; a blank field is not shown; blank goal gives *Add a goal*; a goal of spaces counts as blank; limit 300
    - own style and own pace text: marked in heading and summary, kept after *Done* and opening again; the question before switching, kept on cancel; a failing presets route
    - `themeId: 'model'`: heading and sentence, no swatch in the summary; back to a theme
    - fonts: 7 cards, all 12, fewer again; Roboto chosen is shown among the first; no `<em>` and no `italic` on the page
    - Advanced: no `GET /api/models` before it opens; model, default and "not available" as today
  - **The request stays the same**, in the same file: the three goal fields typed on the page in the new order, then `JSON.stringify(guideRequestOf(latest))` equals the literal `{"style":"business","pace":"by-content","goal":{"audience":"Board","takeaway":"Payments first","purpose":"A decision"},"theme":"midnight"}`
  - `src/lib/server/__tests__/mixed-guide.test.ts`: `composeL0Guide('{{AUTHOR}}', parts, undefined, goal)` with all three fields equals the whole goal section as a literal text, takeaway before purpose. Written and green before the other changes of this step
  - `src/lib/__tests__/guide-presets.test.ts`: descriptions at most 160 characters; `goalLines` cases untouched
  - `tests/studio-steps.test.ts` as it is; `tests/theme-picker.test.ts` as it is
  - `src/components/__tests__/font-picker.test.ts`: the case of the removed props goes
- Docs: none (P2.4)
- Acceptance: checks green. By eye against `R` and `R-style` (without pictures) at 1440 × 900, 1280 × 720 and 900 × 800: nothing cut off, no sideways scrolling, font names inside their cards; at 900 px Font and Style stand side by side and Pace below; the section just opened has its heading in sight, also when a tall one above it closes
- Parallel: no
- Commit: `feat(story): Brief shows the choices, Change opens one section (SS P2.2)`

### [x] P2.3 The samples in Colours and Style

Starts when P1's `StyleSample` is in the branch with the chosen pictures. P2.4 does not need this step and goes first when P1 waits.

- Files:
  - `create/sample-theme.ts` (create): `sampleTheme(choice: ThemeChoice): ThemePresetId`: the theme, or `DEFAULT_THEME_PRESET` for the model's choice
  - `create/ColourSamples.tsx` (create): samples `colours-1` and `colours-2`, or for `'model'` the sentence of Design in a dashed box.

    ```ts
    export interface ColourSamplesProps { themeId: ThemeChoice; font: FontId; layout: 'row' | 'column' }
    ```

    `row`: `grid-cols-2`, one column under `sm`. Each in a box with `overflow-hidden rounded` and a thin outline, so that a light stage has an edge on white
  - `create/ColoursSection.tsx` (change): summary `ColourSamples` as a row; new prop `font`
  - `create/ThemePicker.tsx` (change): new prop `font`. Left (`flex-[3_1_420px]`) `ColourSamples` as a column; right (`flex-[2_1_340px]`) the cards in `grid-cols-2`, each with `colours-1` as `thumb` and its title, the preset's description `sr-only`; below, the radio "Let the model choose the colours" as one dashed line. All seven are one radio group
  - `create/StylePicker.tsx`, `create/StyleSection.tsx` (change): props `themeId`, `font`; each card starts with its sample as `thumb`; the line "Shown in Midnight. The model picks the colours." for `'model'`, the title taken from `THEME_PRESETS`
  - `create/BriefStep.tsx` (change): passes them on
  - `create/ThemeSwatch.tsx` (delete)
- Tests (`StyleSample` replaced with `vi.mock` by an element with `data-sample`, `data-theme`, `data-font`, `data-size`; its drawing is tested in P1):
  - `tests/theme-picker.test.ts`: seven radios in order; each card's sample has its own theme and the chosen font; the swatch cases go; report and follow the value as today
  - `tests/colour-samples.test.ts` (create): both samples in theme and font; `'model'` shows the sentence and no sample
  - `tests/brief-step.test.ts`: closed, exactly two samples; a new theme and a new font reach them; the four style samples only after *Change*, in the chosen theme; in the default theme with the line for `'model'`
- Docs: none (P2.4; when P2.4 is done already, its Colours and Style rows are updated here)
- Acceptance: checks green. By eye against `R`, `R-colours`, `R-style` at the three sizes of P2.2, in *Midnight*, *Daylight* and with *Let the model choose*; the page answers at once when the arrow keys run through the six themes (else reported with the measured time to the lead)
- Parallel: no
- Commit: `feat(story): sample pictures in Colours and Style of the Brief (SS P2.3)`

### [x] P2.4 Default look, documentation, check of the page

- Files:
  - `create/brief-look.ts` (create): as in Design
  - `create/LookHeading.tsx` (create): the heading *Look*, the line beside it and *Back to default*.

    ```ts
    export interface LookHeadingProps { settings: StoryboardSettings; onReset: () => void }
    ```

    Asks `dropQuestion` with `window.confirm`, calls `onReset`, focuses the heading. Nothing happens on cancel
  - `create/BriefStep.tsx` (change): uses it; `onReset` is `update(withDefaultLook)` and closes the open section
- Tests:
  - `tests/brief-look.test.ts` (create): a new storyboard is the default; each of style, pace, theme, font and an own text on a default preset is not; `withDefaultLook` keeps goal and model, drops own texts and does not change its input; the three questions and null
  - `tests/brief-step.test.ts`: "Your default look" for a new storyboard; after another font "Changed for this storyboard" and *Back to default*; no question without own texts; with own texts the question, cancel keeps everything, yes drops them; the open section closes and the focus is on *Look*; a goal or a model alone changes nothing here
- Docs: `storyboard-studio.md`: *Step 1 · Brief* as built (sketch, field table: goal order, *Change*, pace instructions in Pace, frame and model under *Advanced*, default look), the first two points of *Pages to come* removed, one line on the shared top row and *Next* in *User experience*; AC-SB-001-5 met. `storyboard-review.md`: the steps' names in its sketch. The Feature map follows in P4.2
- Acceptance: `pnpm check` green. In the browser with the keyboard only: from an empty storyboard, add a goal, choose another style, colour theme and font, *Back to default*, *Next: Script*; a reload shows what was saved. At 1280 × 720 and 900 × 800 nothing is cut off. A storyboard of round 1 (`apps/story/storyboards/`) opens in Brief with its own look, and opening it saves nothing
- Parallel: no
- Commit: `feat(story): default look and Back to default in the Brief (SS P2.4)`

## Risks and edge cases

| Risk | Answer |
|---|---|
| A long save error in the row ("Not saved: …") | The row wraps, as in Review today |
| Closed cards load no font file but the chosen one; opening Font loads up to 7, then 12 | Files are served by the app; only while the section is open |
| Radios change a value with each arrow key, so an own text could be dropped by a key | The question is asked each time, as today |
| `scrollIntoView` scrolls the page as well | Wanted here: at 900 px the page is what scrolls |
| Keyboard order differs from the picture when Style or Pace is open at 1024 px and more | The three sections are independent; the open one keeps the focus and its options follow at once |

## Deviations from the master plan

Small, none changes the scope:

0. **P2.3 as built:** `sample-theme.ts` was not needed (`sampleProject` settles the model's choice), `StyleSample` has no size, and the theme cards show the second picture (`money-flow`), which says more about colours when small. `colour-samples.test.ts` was not needed: `theme-picker.test.ts` and `brief-step.test.ts` cover its cases.
1. **Default look moves from P2.3 to P2.4**, so that it does not wait for the pictures. The tests the master plan lists as P2.4 are written with the step they belong to.
2. **In Brief the part under the top row scrolls, not the whole page**, in windows of at least 1024 × 600. The row with *Next* stays in sight, as on the other steps. Smaller windows scroll as a whole.
3. **Step 3 has no *Next: Review***: the mockup has none, and the step *4 Review* is in the row.
4. **"Saved"** replaces "All changes saved" on every step, Review too (mockup).
5. **The frame (16:9)** is no longer a field but a line under *Advanced*; the mockup leaves it out.

## Review

Review of P2.1, P2.2 and P2.4, fixed in bdcfd2fa. P2.3 is not built yet and was not reviewed.

- Opening a section brought only its heading into sight: now the whole section and then the heading.
- The preset instructions closed when another preset was chosen: they stay open and show its text.
- The focus was lost after *Reset* of an instructions text and after *Use the default model*: it goes to the text box and to *Advanced*.
- A double click on *Next* could press the *Next* of the following step: only the first click counts.
- The page moved sideways when the scrollbar came or went: the gutter is stable.
- A long storyboard name was cut: from a wide window the field grows with it, and hover shows it.
- Comments still said *Customise*.
