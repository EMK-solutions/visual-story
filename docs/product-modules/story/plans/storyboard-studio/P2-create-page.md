# P2 — Create page: brief, look, scenes

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P2 gives the Storyboard studio its page: `/create`, first entry of the top bar's *Make* area. The author opens or starts a storyboard, then works through a stepper whose steps 1 (*Brief and look*) and 2 (*Scenes and script*) are built here; steps 3 (*Create*) and 4 (*Review*) are shown disabled until P4. Every change saves itself through the P1 API. No model is called in P2.

What it must follow:
- Product doc [storyboard-studio.md](../../storyboard-studio.md): *User experience*, Step 1 table and wireframe, Step 2 wireframe and bullets; US-SB-001 (AC-SB-001-1, -2 here; -3 and -4 are applied by code in P3/P4) and US-SB-002 (AC-SB-002-1 to -4, all here).
- Master plan decisions: names *Storyboard*, *Key visuals*; storyboards are files behind `/api/storyboards`; **the autosave PUT never carries `currentVersionId`** (the edit schema is strict and refuses it; only a new version or *Restore* changes the current version).
- P1 review nit: *`scenesFromScript` can produce scenes the doc schema refuses; P2 must clip or warn* (settled in Design § Limits).
- Rules: root `AGENTS.md` (strict TS, no `any`, immutable updates, one component per file, files ≤ 800 lines, functions < 50 lines, Zod at boundaries, Testing Library with `user-event`, tests in `__tests__/` beside the code, no `console.log`). `apps/story` has no nested `AGENTS.md` for components; follow what exists there: Tailwind 4 utility classes (slate palette, `rounded-md border border-slate-200`, `text-xs`/`text-sm`), no shadcn, `'use client'` components, routes as in `app/lab/page.tsx` (server page that awaits `searchParams` and renders one client component).
- Test conventions of `apps/story`: Vitest `include` is `src/**/*.test.ts` only, so component tests are `.test.ts` files that build elements with `createElement` (no JSX) and start with `// @vitest-environment jsdom` (see `components/__tests__/font-picker.test.ts`, `components/lab/gallery/__tests__/given-panel.test.ts`: `fetch` stubbed with `vi.stubGlobal`, `cleanup` in `afterEach`, assertions on `textContent`/attributes, no jest-dom).

What P1 left (merged, #79), used as is:
- `apps/story/src/lib/storyboard-doc.ts`: `StoryboardDoc`, `StoryboardEdit` (`name`, `settings`, `scenes`, `notes`), `StoryboardSettings`, `StoryboardScene`, `StoryboardSummary`, `storyboardDocSchema`, `storyboardEditSchema`, `STORYBOARD_ID`, `SCENE_ID`, `THEME_CHOICE_MODEL`, `ThemeChoice`, `PresetChoice`, `DEFAULT_STORYBOARD_SETTINGS`.
- `apps/story/src/lib/storyboard-scenes.ts`: `newSceneId`, `scenesToScript`, `scenesFromScript(text, keepIds?)`, `sceneStats`, `storyboardTotals` (`isOverVoiceLimit` above 360 words), `storyboardPlan` (problems, including speech lines that start with `#` or `>`).
- `apps/story/src/lib/guide-presets.ts`: `STYLE_PRESETS`, `PACE_PRESETS` (titles, one-line descriptions, display order), `PART_TEXT_LIMIT` 4000, `GOAL_FIELD_LIMIT` 300, `StoryGoal`.
- Routes: `GET`/`POST /api/storyboards`, `GET`/`PUT /api/storyboards/[id]` (PUT answers `{ doc }`; 400 bad id/body, 404 missing, 500 fixed sentence), `GET /api/storyboard-presets` (`{ styles, paces }`, each preset with `text`).
- story-core: `THEME_PRESETS`, `THEME_PRESET_IDS`, `COLOUR_TONES`, `TONE_ROLES`, `themeOfPreset`, `stageLook`, `FONT_CATALOGUE`, `FONT_IDS`, `fontStack`.
- Existing UI to reuse: `components/FontPicker.tsx` (extended here), `components/lab/ModelPicker.tsx` (takes a `ModelChoiceState`), `components/lab/lab-api.ts` (`fetchProviders`, `json`, `ModelChoice`, `ProviderStatus`), `components/site-areas.ts`.

Business examples: `apps/story/gallery/business/<id>/` has `pattern.json` (`title`, `words`) and `words.narration.md`; only `monthly-planning-board` also has `words.scenes.md` (two scenes with `>` lines). The gallery API (`/api/gallery`) compiles every version of every pattern, too heavy for a picker, so P2 adds a small read-only route.

## Design

### Page and files

```
apps/story/src/app/create/page.tsx                 server page: parses ?id=&step=, renders <StoryboardStudio>
apps/story/src/components/create/
  studio-steps.ts          steps, URL parse/build, stepper meta text (pure)
  studio-api.ts            browser calls: storyboards, presets, examples (zod-checked answers)
  autosave.ts              debounced, one-at-a-time saver (pure TS, no React)
  use-storyboard.ts        the open doc + autosave as a hook
  use-preset-texts.ts      GET /api/storyboard-presets once per mount
  use-studio-model.ts      ModelChoiceState over the doc's model (no localStorage)
  scene-list.ts            add/duplicate/remove/move/update scenes, fitScenes, formatDuration (pure)
  StoryboardStudio.tsx     root: list or editor; writes the URL
  StoryboardList.tsx       storyboards newest first + New storyboard
  StudioEditor.tsx         header (name, save status, All storyboards), stepper, the current step
  StudioStepper.tsx        steps 1–4, 3 and 4 disabled
  SaveStatus.tsx           the save state in words, Retry
  BriefStep.tsx            step 1
  GoalFields.tsx           three goal inputs
  StylePicker.tsx          four style cards + Customise
  PresetTextEditor.tsx     the editable instructions of a style or pace preset, Reset
  PacePicker.tsx           segmented Calm | Balanced | Lively
  ThemePicker.tsx          six swatches + Let the model choose
  ThemeSwatch.tsx          one swatch (stage, six tone dots, paper with ink)
  StudioAdvanced.tsx       <details> Advanced: pace instructions, model
  ScenesStep.tsx           step 2
  SceneTotals.tsx          totals, voice note, plan problems
  SceneCard.tsx            one scene: fields, stats, segments, actions
  ScriptImport.tsx         Paste a whole script / open a file
  CopyScript.tsx           Copy as text
  ExamplePicker.tsx        Start from an example
apps/story/src/lib/storyboard-examples.ts          EXAMPLE_ID, StoryboardExample types (client-safe)
apps/story/src/lib/server/storyboard-examples.ts   listExamples, readExample
apps/story/src/app/api/storyboard-examples/route.ts, [id]/route.ts
```

### URL and steps (`studio-steps.ts`)

```ts
export type StudioStep = 1 | 2 | 3 | 4;
export type OpenStep = 1 | 2;                       // the steps P2 builds; 3 and 4 open in P4
export interface StudioStepInfo { step: StudioStep; title: string; isOpen: boolean }
export const STUDIO_STEPS: readonly StudioStepInfo[] = [
  { step: 1, title: 'Brief and look', isOpen: true },
  { step: 2, title: 'Scenes and script', isOpen: true },
  { step: 3, title: 'Create', isOpen: false },
  { step: 4, title: 'Review', isOpen: false },
];
/** `?id=` that matches STORYBOARD_ID (first value of an array), else null; `?step=` '2' → 2, anything else → 1. */
export function parseStudioParams(params: Record<string, string | string[] | undefined>): { id: string | null; step: OpenStep };
/** '/create' without an id; '/create?id=<id>&step=<n>' with one. */
export function studioUrl(id: string | null, step: OpenStep): string;
/** The grey line under a step's title: 1 → 'Business presentation · Balanced · Midnight' ('(custom)' after a style or pace with own text; 'Model's colours' for 'model'); 2 → 'No scenes yet' | '1 scene · 96 words' | '3 scenes · 214 words'; 3, 4 → 'Comes next'. */
export function stepMeta(step: StudioStep, doc: Pick<StoryboardDoc, 'settings' | 'scenes'>): string;
```

The client writes the URL with `window.history.replaceState(null, '', studioUrl(id, step))` on every open, new, close and step change (no history entries: Back leaves the page; a reload restores the storyboard and step). No `next/navigation` in the studio (keeps components testable without a router).

### Browser calls (`studio-api.ts`)

```ts
export type SaveResult =
  | { kind: 'ok'; doc: StoryboardDoc }
  | { kind: 'missing' }                       // 404
  | { kind: 'refused'; message: string }      // 400: the route's error text
  | { kind: 'failed'; message: string };      // 5xx, a bad answer, or no connection
export interface PresetWithText<Id extends string> extends GuidePreset<Id> { text: string }
export interface PresetTexts { styles: PresetWithText<StylePresetId>[]; paces: PresetWithText<PacePresetId>[] }

export async function listStoryboards(): Promise<StoryboardSummary[]>;
export async function createStoryboard(name?: string): Promise<StoryboardDoc>;          // POST { name } only when not blank
export async function readStoryboard(id: string): Promise<StoryboardDoc | null>;        // 404 → null; answer checked with storyboardDocSchema, else throws 'The storyboard could not be read.'
export async function saveStoryboard(id: string, edit: StoryboardEdit, options?: { keepalive?: boolean }): Promise<SaveResult>;
export async function fetchPresetTexts(): Promise<PresetTexts>;                          // checked with a zod schema (ids from STYLE_IDS/PACE_IDS, strings)
export async function listExamples(): Promise<StoryboardExample[]>;
export async function readExample(id: string): Promise<StoryboardExampleText>;
```

- Every call uses `cache: 'no-store'`; errors throw `Error(route's error text)` through `json` from `components/lab/lab-api.ts`, except `saveStoryboard`, which never throws (network failure → `{ kind: 'failed', message: 'No connection to the app. Your changes are kept here.' }`, 5xx → `failed` with the route's text, an answer that fails `storyboardDocSchema` → `failed`, 'The saved storyboard could not be read back.').
- `saveStoryboard` sends exactly `JSON.stringify(edit)` with `PUT`; `keepalive: true` is passed to `fetch` only when asked **and** the body is under 60 000 bytes (the browser's keepalive cap is 64 KiB).

### Autosave (`autosave.ts`)

```ts
export const AUTOSAVE_DELAY_MS = 800;
export type SaveState =
  | { kind: 'saved' }                         // nothing waits
  | { kind: 'waiting' }                       // an edit waits for the delay
  | { kind: 'saving' }
  | { kind: 'failed'; message: string }       // kept; sent again on the next edit or Retry
  | { kind: 'refused'; message: string }      // not valid (client check or 400); sent again on the next edit
  | { kind: 'gone' };                         // 404: never sent again
/** The four fields PUT may change, picked by name: never `currentVersionId`, `versions`, `id` or times. */
export function editOf(doc: StoryboardEdit): StoryboardEdit;
/** A plain sentence for the first issue of a refused edit: path 'name' → 'Give the storyboard a name to save it.'; else 'Not saved: <path joined by "."> is not valid.' */
export function refusalOf(error: z.ZodError): string;
export interface AutosaveOptions {
  save: (edit: StoryboardEdit, options: { keepalive: boolean }) => Promise<SaveResult>;
  onState: (state: SaveState) => void;
  onSaved: (doc: StoryboardDoc) => void;
  delayMs?: number;                           // default AUTOSAVE_DELAY_MS
}
export interface Autosave {
  push(edit: StoryboardEdit): void;           // the latest whole edit; (re)starts the delay
  flush(options?: { keepalive?: boolean }): Promise<void>;   // sends a waiting edit now; resolves when nothing is in flight
  retry(): void;                              // sends the last unsent edit now (after failed/refused)
  hasUnsaved(): boolean;                      // waiting, saving, failed or refused
  dispose(): void;                            // clears the timer; a waiting edit is sent at once (result ignored); no more onState/onSaved
}
export function createAutosave(options: AutosaveOptions): Autosave;
```

Rules:
1. At most one save in flight. An edit pushed while one is in flight becomes the next one, sent as soon as the first returns (no new delay); edits in between collapse to the latest.
2. Before sending, `editOf(edit)` is checked with `storyboardEditSchema.safeParse`; a failure sets `refused` with `refusalOf(...)` and sends nothing.
3. Results: `ok` → `onSaved(doc)`, state `saved` unless a newer edit waits; `missing` → `gone` (later pushes are ignored); `refused` → `refused` with the message; `failed` → `failed` with the message. No automatic retry loop.
4. The body is always `editOf(...)`: a doc object with `currentVersionId`, `versions` or other keys passed by mistake still sends only the four fields.

### The open doc (`use-storyboard.ts`)

```ts
export interface StoryboardState {
  doc: StoryboardDoc | null;                  // server fields + the local edit
  loadError: 'missing' | string | null;       // 'missing' → "No such storyboard."
  save: SaveState;
  change(update: (edit: StoryboardEdit) => StoryboardEdit): void;
  retry(): void;                              // after a failed load: load again; after a failed save: autosave.retry()
  flush(): Promise<void>;
}
export function useStoryboard(id: string): StoryboardState;
```

- Loads with `readStoryboard(id)` on mount and when `id` changes (stale answers of a previous id are dropped).
- `change` applies the updater to `editOf(doc)`, sets `doc = { ...doc, ...next }` at once (the screen never waits for the server) and `push`es `next`.
- `onSaved(serverDoc)`: `doc = { ...serverDoc, ...editOf(localDoc) }`: the server's own fields (`updatedAt`, `versions`, `currentVersionId`) are taken, the local edit is never overwritten (typing during a save is not lost).
- Listeners while mounted: `beforeunload` calls `event.preventDefault()` when `hasUnsaved()`; `pagehide` and `visibilitychange` to `hidden` call `flush({ keepalive: true })`. Unmount → `dispose()`.

### Step 1 · Brief and look (`BriefStep.tsx` and parts)

```ts
type SettingsUpdate = (change: (settings: StoryboardSettings) => StoryboardSettings) => void;
export interface BriefStepProps { settings: StoryboardSettings; update: SettingsUpdate }
```

`StudioEditor` passes `update = (change) => state.change((edit) => ({ ...edit, settings: change(edit.settings) }))`. One `<form>` (no submit; `onSubmit` prevents default) with fieldsets in this order:

| Fieldset (legend) | Component | Behaviour |
|---|---|---|
| Goal (optional) | `GoalFields` | Three labelled `<input>`s *Audience*, *The one takeaway*, *What it is for*, `maxLength={GOAL_FIELD_LIMIT}`, placeholders "e.g. Leadership team", "e.g. Payments come first", "e.g. Quarterly update". Stored as typed (the route trims). |
| Style | `StylePicker` | Four cards from `STYLE_PRESETS`, each a `<label>` around a native `<input type="radio" name="style">` (keyboard and arrows for free), title, description; the chosen card is outlined (`border-slate-900`) and, when it has own text, shows the badge "Custom (from <title>)". Under the cards a toggle button *Customise* (`aria-expanded`) opens `PresetTextEditor` for the chosen style. |
| Pace | `PacePicker` | Segmented control from `PACE_PRESETS` (order Calm, Balanced, Lively): native radios styled as one row of buttons; the chosen one's description below; "(custom)" after the row when pace has own text. Its own text lives under *Advanced*. |
| Colours | `ThemePicker` | Radio cards: the six `THEME_PRESETS` in `THEME_PRESET_IDS` order, each a `ThemeSwatch` + title + description, then *Let the model choose* (dashed card, no colours, line "The model picks the colours of each story."). Value is a `ThemeChoice`. |
| Font | `FontPicker` (extended) | `own = FONT_CATALOGUE[settings.font]`, `chosen = settings.font`, `issues = []`, `label = 'Font'`, `withOwnOption = false`, `footnote = null`; `onChange(id)` sets `font` when `id` is not null. |
| Frame | inline | A disabled checked radio "16:9" and the line "Other shapes come later." |
| Advanced | `StudioAdvanced` | `<details>` "Advanced": a `PresetTextEditor` for the chosen pace ("Pace instructions"), then "Model" with `ModelPicker` over `useStudioModel` and a button *Use the default model* (shown when the doc has a model). |

Switching style or pace preset while the current one has own text asks `window.confirm('Your own instructions for <title> will be dropped. Switch to <new title>?')`; on cancel nothing changes; on OK the new `{ presetId }` (no `text`).

**`PresetTextEditor`** (one component for style and pace; keyed by `presetId` so a switch starts fresh):

```ts
export interface PresetTextEditorProps {
  label: string;                  // 'Style instructions' | 'Pace instructions'
  presetTitle: string;            // 'Business presentation'
  presetText: string | null;      // from /api/storyboard-presets; null while loading or after an error
  ownText: string | undefined;    // the doc's text
  loadError: string | null;
  onChange: (text: string | undefined) => void;
}
```

- A `<textarea>` (`maxLength={PART_TEXT_LIMIT}`, 12 rows, monospace) whose draft starts as `ownText ?? presetText ?? ''`. While `presetText` is null and there is no own text: textarea disabled, "Loading the instructions…" (or the load error).
- On each edit: `onChange(draft.trim() === '' || draft.trim() === presetText?.trim() ? undefined : draft)`: a blank or unchanged text is not custom. A blank draft shows "Empty: the preset's own instructions are used."
- Header line: "<label> · Custom (from <presetTitle>)" when `ownText` is set, else "<label> · as in <presetTitle>"; a counter "<n> / 4000".
- *Reset* (disabled when `ownText` is undefined): draft = `presetText`, `onChange(undefined)`.

**`ThemeSwatch`** (`{ preset: ThemePreset }`): a 16:9 box (`aspect-video`, rounded) filled with `preset.background`; inside, a row of six dots in `COLOUR_TONES` order (`data-tone=<role>`, `style.backgroundColor`), and a small paper chip in `palette.surface` with "Aa" in `palette.ink`: all eight roles and the stage are visible. Under the box: title, and "Light stage" / "Dark stage" from `stageLook({ theme: themeOfPreset(id) })`.

**`useStudioModel`**:

```ts
export interface StudioModelState extends ModelChoiceState {
  /** The doc names no model: the route's default is used. */
  isDefault: boolean;
  /** The doc's model is not offered (unknown provider or no key): 'openai · gpt-x'; the picker shows the default. */
  unavailable: string | null;
  useDefault: () => void;                          // onChange(null)
}
export function useStudioModel(model: StoryboardSettings['model'], onChange: (next: StoryboardSettings['model']) => void): StudioModelState;
```

Providers from `fetchProviders()` once per mount; `choice` = the doc's model when its provider is listed with a key, else `defaultChoice` (null until loaded); `setChoice(next)` → `onChange({ provider: next.provider, model: next.model })`. Writes no `localStorage` (the lab's choice stays the lab's). The picker shows "Default: <provider> · <model>" under it when `isDefault`, and "<unavailable> is not available; the default is used." when set.

**`usePresetTexts`**: `{ texts: PresetTexts | null; error: string | null }`, fetched once per mount of `BriefStep`.

**`FontPicker` change** (no change for `FrameInspector`): three optional props, defaults keep today's output.

```ts
export interface FontChoice {
  own: ProjectFont; issues: readonly string[]; chosen: FontId | null; onChange: (id: FontId | null) => void;
  /** The select's label; default 'Project font'. */
  label?: string;
  /** Offer "As in the project (…)" first; default true. */
  withOwnOption?: boolean;
  /** The grey line under the picker; default 'For this session only; not saved.'; null: none. */
  footnote?: string | null;
}
```

### Step 2 · Scenes and script (`ScenesStep.tsx` and parts)

```ts
type ScenesUpdate = (change: (scenes: StoryboardScene[]) => StoryboardScene[]) => void;
export interface ScenesStepProps {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  /** The storyboard's name and a rename, for *Start from an example*. */
  name: string;
  rename: (name: string) => void;
}
```

Layout top to bottom: `SceneTotals`; the scene cards; a toolbar *Add scene* · *Paste a whole script* · *Copy as text* · *Start from an example*; an `aria-live="polite"` line for moves ("Scene 2 moved to position 1.").

**`scene-list.ts`** (pure, every function returns a new array and never mutates):

```ts
export function canAddScene(scenes: readonly StoryboardScene[]): boolean;                  // length < SCENE_LIMITS.scenes
export function addScene(scenes: readonly StoryboardScene[], id: string): StoryboardScene[];  // appends { id, title: '', shows: '', speech: '' }
export function duplicateScene(scenes: readonly StoryboardScene[], index: number, id: string): StoryboardScene[];  // copy after it; title '<title or Scene n> (copy)', cut to SCENE_LIMITS.title
export function removeScene(scenes: readonly StoryboardScene[], index: number): StoryboardScene[];
export function moveScene(scenes: readonly StoryboardScene[], index: number, delta: -1 | 1): StoryboardScene[];  // out of range → a copy, unchanged order
export function updateScene(scenes: readonly StoryboardScene[], id: string, patch: Partial<Omit<StoryboardScene, 'id'>>): StoryboardScene[];
export interface FittedScenes { scenes: StoryboardScene[]; notices: string[]; problems: string[] }
export function fitScenes(scenes: readonly StoryboardScene[]): FittedScenes;              // § Limits
/** '~0 s', '~38 s' (under 60, rounded), '~1:26' (m:ss). */
export function formatDuration(seconds: number): string;
```

New ids come from `newSceneId(new Set(scenes.map((scene) => scene.id)))`.

**`SceneCard`** (`<section aria-label="Scene <n>">`, `data-scene-id`):

```ts
export interface SceneCardProps {
  scene: StoryboardScene; position: number; count: number; canAdd: boolean;
  onChange: (patch: Partial<Omit<StoryboardScene, 'id'>>) => void;
  onMove: (delta: -1 | 1) => void; onDuplicate: () => void; onDelete: () => void;
}
```

- Header "Scene <n>" and buttons with labels *Move scene <n> up* (disabled at the top), *Move scene <n> down* (disabled at the bottom), *Duplicate scene <n>* (disabled when `!canAdd`), *Delete scene <n>*.
- Fields: *Title* `<input>` (`maxLength` 200, placeholder `Scene <n>`), *What it shows* `<textarea>` (optional, `maxLength` 3000, 2 rows, hint "Never spoken."), *Speech* `<textarea>` (`maxLength` 20000, 6 rows).
- Stats line from `sceneStats` (memoised on `scene.speech`): "96 words · ~38 s · 7 segments" ("1 segment"), and a `<details>` "Show the segments" with an `<ol>` of the segments as the engine cuts them.
- Keyboard: `Alt+ArrowUp` / `Alt+ArrowDown` anywhere in the card (`onKeyDown` on the section) calls `onMove(-1 | 1)` and `preventDefault()`.

**`ScenesStep` behaviour**:
- *Add scene* (disabled when `!canAddScene`, then the line "A storyboard holds at most 40 scenes."): appends and focuses the new card's title.
- *Duplicate*: inserts after and focuses the copy's title.
- *Delete*: when the scene has non-blank `shows` or `speech`, `window.confirm('Delete scene <n> "<title or Scene n>"? Its words go with it.')`; then removes it and focuses the next card's title, else the previous one's, else *Add scene*.
- Move (button or keys): before the update, remember `document.activeElement`; after the render (`useLayoutEffect` on a move counter), focus it again when it is still connected and enabled, else the moved card's title input. Announce in the live line.
- No scenes: an empty-state paragraph "No scenes yet. Add one, paste a script or start from an example."

**`SceneTotals`** (`{ scenes }`): "3 scenes · 214 words · ~1:26" from `storyboardTotals`; when `isOverVoiceLimit`, a `role="note"` (amber) "<words> words: a generated voice takes at most 360. The storyboard can still be made."; when there are scenes and `storyboardPlan(scenes).problems` is not empty, a `role="note"` list headed "Check the words" with each problem.

### Limits (the P1 nit)

`storyboard-doc.ts` exports the limits its schema already uses, so inputs, imports and the schema agree:

```ts
export const SCENE_LIMITS = { scenes: 40, title: 200, shows: 3000, speech: 20000 } as const;
export const STORYBOARD_NAME_LIMIT = 120;
export const DEFAULT_STORYBOARD_NAME = 'Untitled storyboard';
```

`sceneSchema`, `scenesSchema` and `nameSchema` use them (no behaviour change); `app/api/storyboards/route.ts` imports `DEFAULT_STORYBOARD_NAME` and `STORYBOARD_NAME_LIMIT` instead of its literals.

- **Typing** cannot exceed a limit: `maxLength` on every field; *Add scene* and *Duplicate* are disabled at 40 scenes.
- **Import** (paste, file, example) goes through `fitScenes(scenesFromScript(text, keepIds))`:
  - more than 40 scenes → problem "The script has <n> scenes; a storyboard holds at most 40.";
  - a speech over 20 000 characters → problem "Scene <n> (\"<title>\") has <count> characters of speech; at most 20000.";
  - `shows` over 3000 → problem "Scene <n> (\"<title>\") has <count> characters in what it shows; at most 3000.";
  - a title over 200 characters → cut to 199 characters + "…", notice "The title of scene <n> was shortened to 200 characters.".
  - Any problem: **nothing is imported**; the problems are listed (`role="alert"`) and the pasted text stays in the box. Words are never cut (the words are the source of truth). Notices are shown after a successful import.

### Paste, copy, examples

**`ScriptImport`** (`{ scenes, update }`): a toggle *Paste a whole script* opens a region with a `<textarea aria-label="Script text">`, a file input *Open a file* (`accept=".md,.txt,text/markdown,text/plain"`; a file over 200 000 bytes → "This file is too large for a script."; else its text, CRLF → LF, goes into the textarea, nothing is imported yet), and *Read into scenes*. *Read into scenes*: blank text → "Paste a script first."; when scenes exist, `window.confirm('This replaces the <n> scenes. Scene ids are kept by position.')`; then `fitScenes(scenesFromScript(text, scenes.map((scene) => scene.id)))`; on success `update(() => fitted.scenes)`, the region closes, notices shown.

**`CopyScript`** (`{ scenes }`): *Copy as text* writes `scenesToScript(scenes)` with `navigator.clipboard.writeText`; success → "Copied as text." for 3 s; no clipboard or a rejection → a read-only `<textarea aria-label="Script as text">` with the text, selected, and "Copy it from here.". Disabled with no scenes.

**Examples** (`lib/storyboard-examples.ts`, client-safe):

```ts
export const EXAMPLE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
export interface StoryboardExample { id: string; title: string; hasScenes: boolean }
export interface StoryboardExampleText extends StoryboardExample { text: string }
```

`lib/server/storyboard-examples.ts`:

```ts
/** `path.join(process.cwd(), 'gallery', 'business')`, computed on each call. */
export function examplesRoot(): string;
/** Folders with a `pattern.json` that passes `galleryPatternSchema` and a readable words file; those with `words.scenes.md` first, then by title (`localeCompare`). No root → []. */
export async function listExamples(root?: string): Promise<StoryboardExample[]>;
/** The id must match EXAMPLE_ID and name a listed folder, else null. `text`: `words.scenes.md` when there, else the pattern's words file; CRLF → LF. */
export async function readExample(id: string, root?: string): Promise<StoryboardExampleText | null>;
```

Routes (`devOnly()` first; errors `{ error }` with fixed sentences, never an error's text):

| Route | Answer | Errors |
|---|---|---|
| `GET /api/storyboard-examples` | `{ examples: StoryboardExample[] }` | 500 "The examples could not be read." |
| `GET /api/storyboard-examples/[id]` | `{ example: StoryboardExampleText }` | 400 "Not an example id." (fails `EXAMPLE_ID`); 404 "No such example."; 500 "The example could not be read." |

**`ExamplePicker`** (`{ scenes, update, name, rename }`): a toggle *Start from an example* loads the list once and shows a `<select aria-label="Example">` (option text: title, plus " (with scenes)" when `hasScenes`) and *Use this example*. Using: confirm as in paste when scenes exist; `readExample(id)`; `fitScenes(scenesFromScript(text, keepIds))`; on success replace the scenes, and when `name === DEFAULT_STORYBOARD_NAME` call `rename(example.title)`. A narration without scene lines opens as one scene `Scene 1` (by `scenesFromScript`).

### Editor shell (`StudioEditor.tsx`, `StoryboardStudio.tsx`, `StoryboardList.tsx`)

- `StoryboardStudio({ initialId, initialStep })`: state `{ id: string | null; step: OpenStep }`; `id === null` → `StoryboardList`, else `StudioEditor` keyed by id. Writes the URL on every state change (`replaceState`).
- `StoryboardList({ onOpen(id), onCreated(doc) })`: heading "Storyboard studio", one line "Set the look, write the scenes, then get a storyboard of key frames."; a form with *Name* (optional, `maxLength` 120, placeholder "Untitled storyboard") and *New storyboard* (POST, then opens it at step 1); the list (`<ul>`; each row a button with the name and "3 scenes · 1 version · updated <date>", date by `Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })`); "No storyboards yet." when empty; "Loading…"; the error text with *Try again*.
- `StudioEditor({ id, step, onStep(step), onClose() })` uses `useStoryboard(id)`:
  - load states: "Loading the storyboard…"; `loadError === 'missing'` → "No such storyboard." + *All storyboards*; other → the error + *Try again*.
  - header: *All storyboards* (button: `await flush()`, then `onClose()`), the name `<input aria-label="Storyboard name">` (`maxLength` 120), `SaveStatus`.
  - `StudioStepper`: `<nav aria-label="Steps"><ol>`; per step a button "<n> <title>" with `stepMeta` below; the current one `aria-current="step"`; steps 3 and 4 `disabled`. Click → `onStep`.
  - main: step 1 → `BriefStep`, step 2 → `ScenesStep`; under each, a button *Next: Scenes and script* (step 1) or *Back: Brief and look* (step 2).
- `SaveStatus({ save, onRetry })` (`role="status"`): saved "All changes saved"; waiting/saving "Saving…"; failed "Not saved: <message>" + *Retry*; refused "<message>"; gone "This storyboard no longer exists. Changes here are not saved."

### Tests and tools

- `@testing-library/user-event` (`^14.6.1`, the version `apps/web` uses) is added as a devDependency of `apps/story` (`pnpm --filter @visual-flow/story add -D @testing-library/user-event@^14.6.1`): the root rule asks for it, and keyboard reordering needs real key events. Existing `fireEvent` tests stay as they are.
- In tests: `const user = userEvent.setup()`; long text goes in with `await user.click(box); await user.paste(text)` (typing thousands of characters is slow); with fake timers use `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`. `window.confirm` is stubbed with `vi.spyOn(window, 'confirm')`; `fetch` with `vi.stubGlobal('fetch', …)` through a small fake that answers by method and URL (a helper `components/create/__tests__/fake-api.ts`, not a test file); `navigator.clipboard` with `Object.defineProperty`.

## Steps

### [x] P2.1 The page, the stepper and autosave

- Files:
  - `apps/story/package.json` (change): devDependency `@testing-library/user-event` `^14.6.1` (and `pnpm-lock.yaml` by the add command).
  - `apps/story/src/lib/storyboard-doc.ts` (change): export `SCENE_LIMITS`, `STORYBOARD_NAME_LIMIT`, `DEFAULT_STORYBOARD_NAME`; the schemas use them (Design § Limits); nothing else changes.
  - `apps/story/src/app/api/storyboards/route.ts` (change): use `DEFAULT_STORYBOARD_NAME` and `STORYBOARD_NAME_LIMIT`.
  - `apps/story/src/components/site-areas.ts` (change): `{ href: '/create', label: 'Storyboard studio' }` first in *Make*.
  - `apps/story/src/app/create/page.tsx` (create): `metadata = { title: 'Storyboard studio' }`; default export `async function CreatePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> })` → `<StoryboardStudio initialId={id} initialStep={step} />` from `parseStudioParams(await searchParams)`.
  - `apps/story/src/components/create/studio-steps.ts`, `studio-api.ts` (without the example calls, which P2.4 adds), `autosave.ts`, `use-storyboard.ts` (create): Design.
  - `apps/story/src/components/create/StoryboardStudio.tsx`, `StoryboardList.tsx`, `StudioEditor.tsx`, `StudioStepper.tsx`, `SaveStatus.tsx` (create): Design § Editor shell. Steps 1 and 2 render `BriefStep` and `ScenesStep`, created here as placeholders with their final props (`BriefStepProps`, `ScenesStepProps`) that show the step title and "Built in the next step." (P2.2 and P2.3 replace them).
  - `apps/story/src/components/create/__tests__/fake-api.ts` (create): `fakeApi(routes: Record<string, (init: RequestInit | undefined, url: string) => Response | Promise<Response>>)` keyed `'<METHOD> <path>'` (path without query), unknown → 404 `{ error }`; records the calls; `jsonResponse(body, status = 200)`.
- Tests:
  - `components/__tests__/site-areas.test.ts` (extend): `currentPage('/create')` is `'/create'`; the first page of *Make* is `/create` labelled "Storyboard studio".
  - `components/create/__tests__/studio-steps.test.ts`: `parseStudioParams` with `{}` → `{ id: null, step: 1 }`; a valid id and `step: '2'` → both; `step: '3'`, `'4'`, `'x'`, `undefined` → 1; arrays use their first value for both keys (`step: ['2', '1']` → 2, `id: ['q3-review-1a2b3c']` → that id); `id: '../x'`, `'Q3'`, `''` → null; `studioUrl(null, 2)` → `/create`; `studioUrl('q3-review-1a2b3c', 2)` → `/create?id=q3-review-1a2b3c&step=2`; `stepMeta(1, …)` for the defaults → `'Business presentation · Balanced · Midnight'`, with own style text → `'Business presentation (custom) · Balanced · Midnight'`, `themeId 'model'` → ends `'Model's colours'`; `stepMeta(2, …)` → `'No scenes yet'`, `'1 scene · 3 words'`, `'2 scenes · 7 words'`; `stepMeta(3, …)` → `'Comes next'`; `STUDIO_STEPS` has 3 and 4 not open.
  - `components/create/__tests__/autosave.test.ts` (fake timers, a `save` mock): one push → no save before 800 ms, one save after, state `waiting` → `saving` → `saved`, `onSaved` with the doc; three pushes within the delay → one save with the last edit; a push while saving → a second save right after the first resolves, with the latest edit, and no third; the body passed to `save` has exactly the keys `name, notes, scenes, settings` when the pushed object also carries `currentVersionId`, `versions`, `id`; a blank name → `refused` 'Give the storyboard a name to save it.' and no save; a scene title of 201 characters → `refused` naming `scenes.0.title`; `failed` → state `failed`, nothing sent again until `retry()` or a new push, then sent; `missing` → `gone`, later pushes send nothing; `flush()` sends a waiting edit at once and resolves after it; `flush({ keepalive: true })` passes `keepalive: true`; `hasUnsaved()` true while waiting, saving, failed, refused, false when saved; `dispose()` with a waiting edit calls `save` once at once and never calls `onState` afterwards.
  - `components/create/__tests__/studio-api.test.ts` (fetch stubbed): `saveStoryboard` → `ok` with the parsed doc on 200, `refused` with the route's text on 400, `missing` on 404, `failed` on 500 and on a rejected fetch and on a 200 whose doc fails the schema; sends `PUT` with `JSON.stringify(edit)`; `keepalive` true only when asked and the body is short (a 70 000-character speech → no keepalive); `readStoryboard` → null on 404, throws 'The storyboard could not be read.' on a doc that fails the schema; `createStoryboard('  ')` posts `{}`, `createStoryboard('Q3')` posts `{ name: 'Q3' }`.
  - `components/create/__tests__/use-storyboard.test.ts` (`renderHook`, fake timers, `fakeApi`): loads the doc; `change` shows at once and PUTs after the delay with the four fields only, never `currentVersionId` (the loaded doc has `currentVersionId: 'v1'` and one version); a server answer with a newer `updatedAt` and another `currentVersionId` updates those, while an edit made during the save stays on screen and is sent next; 404 on load → `loadError 'missing'`; 500 on load → the route's text, `retry()` loads again; unmount and mount again with the same id → the saved values come back from GET (AC-SB-002-4); a `beforeunload` event while waiting is `defaultPrevented`, after saving it is not.
  - `components/create/__tests__/storyboard-studio.test.ts` (`fakeApi`, `user-event`, `history.replaceState` spied): no id → the list with two storyboards (names, "2 scenes · 1 version"); empty list → "No storyboards yet."; *New storyboard* with name "Q3 review" posts it, opens the editor with the name in the *Storyboard name* box, URL `/create?id=<id>&step=1`; a click on a row opens that storyboard; step buttons 3 and 4 are disabled, 1 is `aria-current="step"`; *Scenes and script* switches (URL `step=2`, `aria-current` moves); `initialId` of a missing storyboard → "No such storyboard." and *All storyboards* back to the list (URL `/create`); renaming in the header shows "Saving…" then "All changes saved" and PUTs the new name; a 500 on PUT shows "Not saved: …" and *Retry* sends again.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`, *User experience*: after the first paragraph, a short paragraph: the page opens on the list of storyboards (newest first) with *New storyboard*; the URL keeps the storyboard and step (`/create?id=…&step=2`); the header shows the save state ("Saving…", "All changes saved", "Not saved" with *Retry*); steps 3 and 4 are shown but disabled until the create actions arrive. *Code* table row *Route / URL*: drop "(P2)" planned wording, add `apps/story/src/components/create/`.
- Acceptance: `pnpm --filter @visual-flow/story typecheck` and `pnpm --filter @visual-flow/story test` pass with the new tests; `pnpm check` passes. By hand on `pnpm dev:story`: `/create` lists storyboards, *New storyboard* opens one, renaming saves (the file `apps/story/storyboards/<id>/storyboard.json` changes, its `currentVersionId` untouched), reload returns to the same storyboard and step; the top bar shows *Storyboard studio* first under *Make*, highlighted on `/create`.
- Parallel: no

### [x] P2.2 Step 1: brief and look

- Files:
  - `apps/story/src/components/FontPicker.tsx` (change): optional `label`, `withOwnOption`, `footnote` (Design); defaults keep today's output.
  - `apps/story/src/components/create/BriefStep.tsx` (replace the placeholder), `GoalFields.tsx`, `StylePicker.tsx`, `PresetTextEditor.tsx`, `PacePicker.tsx`, `ThemePicker.tsx`, `ThemeSwatch.tsx`, `StudioAdvanced.tsx`, `use-preset-texts.ts`, `use-studio-model.ts` (create): Design § Step 1.
  - `apps/story/src/components/create/studio-api.ts` (change): `fetchPresetTexts` and its zod schema.
- Tests:
  - `components/__tests__/font-picker.test.ts` (extend): `withOwnOption: false` → 12 options and none starts "As in the project"; `label: 'Font'` → the combobox is named "Font"; `footnote: null` → no "For this session only"; the defaults still give today's label, 13 options and footnote.
  - `components/create/__tests__/preset-text-editor.test.ts`: draft starts with the preset text and the header says "as in Business presentation"; typing an extra line calls `onChange` with the whole text and (re-rendered with it as `ownText`) shows "Custom (from Business presentation)"; editing back to the preset text → `onChange(undefined)`; clearing → `onChange(undefined)` and "Empty: the preset's own instructions are used."; *Reset* restores the preset text and calls `onChange(undefined)`, disabled when not custom; `presetText: null` with no own text → textarea disabled and "Loading the instructions…"; `loadError` shown; the counter reads "<n> / 4000"; `maxLength` is 4000.
  - `components/create/__tests__/theme-picker.test.ts`: seven radios in order Midnight, Daylight, Slate, Ocean, Forest, Sunset, Let the model choose; each preset swatch's background is the preset's `background` and has six dots whose colours are the preset's tone colours in `COLOUR_TONES` order, and the paper chip uses `surface` and `ink`; Daylight and Sunset say "Light stage", the others "Dark stage"; choosing Ocean calls `onChange('ocean')`, *Let the model choose* `onChange('model')`; the checked radio follows `value`.
  - `components/create/__tests__/brief-step.test.ts` (a harness component holding the settings in state, `fakeApi` for `/api/storyboard-presets` and `/api/models`): the goal fields write `goal.audience` etc., `maxLength` 300; four style cards with titles and descriptions of `STYLE_PRESETS`, Business checked; choosing Editorial sets `style: { presetId: 'editorial' }`; *Customise* shows the preset text from the route; editing it sets `style.text` and the card badge "Custom (from Editorial)"; choosing Data story while custom asks confirm: cancel keeps Editorial and the text, OK gives `{ presetId: 'data-story' }` without text; the pace row lists Calm, Balanced, Lively with Balanced checked and its description shown; choosing Lively sets `pace.presetId`; *Advanced* holds "Pace instructions" (editing sets `pace.text`, the pace row shows "(custom)") and the model picker: choosing another model sets `settings.model`, *Use the default model* sets it to null; a doc model with an unknown provider shows "… is not available; the default is used."; the font select lists 12 fonts and choosing Lora sets `font: 'lora'`; the frame shows a disabled checked "16:9"; a failing presets route shows its error inside *Customise* and the rest of the step still works.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: Step 1: one sentence that *Advanced* holds the pace instructions and the model; switching a preset with own text asks first; FR-SB-001 → `Done`.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass; `font-picker.test.ts` and `frame-inspector`-related tests unchanged in outcome. By hand on `pnpm dev:story`: step 1 shows every control of the wireframe; Customise shows the real part text; a custom text survives a reload; switching steps keeps everything.
- Parallel: no

### [x] P2.3 Step 2: scene cards, stats and totals

- Files:
  - `apps/story/src/components/create/scene-list.ts` (create): all functions of Design § Step 2 except `fitScenes` (P2.4).
  - `apps/story/src/components/create/ScenesStep.tsx` (replace the placeholder), `SceneCard.tsx`, `SceneTotals.tsx` (create): Design § Step 2, without the paste, copy and example tools (P2.4 adds them to the toolbar).
- Tests:
  - `components/create/__tests__/scene-list.test.ts`: `addScene` appends an empty scene with the given id and leaves the input unchanged (deep-equal to a copy taken before); `duplicateScene` inserts after, title "Plan (copy)", a blank title at position 2 → "Scene 2 (copy)", a 200-character title stays at 200; `removeScene` first, middle, last; `moveScene` up and down, at the ends → same order (a new array); `updateScene` changes one field of one scene only; `canAddScene` false at 40; `formatDuration(0)` '~0 s', `(37.6)` '~38 s', `(86)` '~1:26', `(600)` '~10:00'.
  - `components/create/__tests__/scenes-step.test.ts` (a harness holding the scenes, `user-event`): no scenes → the empty-state text and *Add scene*; *Add scene* adds "Scene 1" (placeholder) and focuses its title; typing a title and pasting a speech of three sentences shows "… words · ~… s · 3 segments" and *Show the segments* lists the three; totals read "2 scenes · <n> words · ~<m>"; a 361-word speech shows the voice note, 360 words does not; a speech line "# not a heading" shows "Check the words" with that line; *Duplicate scene 1* inserts "… (copy)" as scene 2; *Move scene 2 up* swaps them and the live line says "Scene 2 moved to position 1."; *Move scene 1 up* is disabled, the last card's *Move … down* is disabled; `Alt+ArrowDown` in scene 1's speech box moves it down and focus stays in that speech box; *Delete* of a scene with words asks confirm: cancel keeps it, OK removes it and focuses the next title; delete of an empty scene asks nothing; with 40 scenes *Add scene* and every *Duplicate* are disabled and the limit line shows; `maxLength` 200, 3000, 20000 on the three fields.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`, Step 2: "Add, duplicate, delete, drag to reorder" → "Add, duplicate, delete, and move up or down (buttons, or Alt+↑ / Alt+↓ in a card)"; the same in the wireframe line if it says drag; one line that typing stops at the limits (40 scenes; title 200, what it shows 3000, speech 20 000 characters).
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass. By hand: step 2 with three scenes, reorder by keys and buttons, reload keeps the order (the file's `scenes` in the new order).
- Parallel: no

### [x] P2.4 Paste, copy as text, and examples

- Files:
  - `apps/story/src/components/create/scene-list.ts` (change): `fitScenes` (Design § Limits).
  - `apps/story/src/lib/storyboard-examples.ts`, `apps/story/src/lib/server/storyboard-examples.ts` (create): Design § Paste, copy, examples.
  - `apps/story/src/app/api/storyboard-examples/route.ts`, `apps/story/src/app/api/storyboard-examples/[id]/route.ts` (create): the table; route files export only `GET`; `{ params }: { params: Promise<{ id: string }> }`.
  - `apps/story/src/components/create/studio-api.ts` (change): `listExamples`, `readExample` (answers checked with zod).
  - `apps/story/src/components/create/ScriptImport.tsx`, `CopyScript.tsx`, `ExamplePicker.tsx` (create); `ScenesStep.tsx` (change): the three tools in the toolbar, notices of an import shown under it.
- Tests:
  - `components/create/__tests__/scene-list.test.ts` (extend) `fitScenes`: within limits → same scenes, no notices or problems; 41 scenes → one problem naming 41; speech of 20 001 characters → a problem naming the scene and 20000, scenes unchanged; `shows` of 3001 → a problem; a 250-character title → cut to 200 ending "…" and one notice; `scenesFromScript` of the business `monthly-planning-board/words.scenes.md` passes unchanged.
  - `lib/server/__tests__/storyboard-examples.test.ts`: on the real `gallery/business` (19 folders): `monthly-planning-board` is first with `hasScenes: true` and title "Monthly review and planning board", every other example has `hasScenes: false` and a title, the rest sorted by title; `readExample('monthly-planning-board').text` starts "# October: planned against done" and has no `\r`; `readExample('budget-vs-actual').text` equals its `words.narration.md` with CRLF → LF; `readExample` of `'../x'`, `'A'`, `''`, `'nope'` → null. In a temp folder: a folder without `pattern.json`, one with broken JSON and one whose words file is missing are left out; no root → `[]`.
  - `app/api/storyboard-examples/__tests__/routes.test.ts` (lib mocked): list → 200 `{ examples }`; one → 200 `{ example }`, 400 for `'..%2Fx'` (lib not called), 404 when the lib gives null; 500 with the fixed sentence and without the thrown error's text; 404 for both outside development.
  - `components/create/__tests__/script-import.test.ts` (harness, `user-event`): pasting `monthly-planning-board/words.scenes.md` and *Read into scenes* gives two scenes with the titles and `shows` lines; with two scenes already there it asks confirm, keeps their ids by position, and cancel changes nothing; a narration without headings becomes one scene "Scene 1"; blank text → "Paste a script first."; a script of 41 headings lists the problem, imports nothing and keeps the text; a 250-character heading imports with the notice; opening a small `.md` file (`user.upload`) fills the box without importing; a 200 001-byte file → "This file is too large for a script.".
  - `components/create/__tests__/copy-script.test.ts`: with a clipboard stub, *Copy as text* writes exactly `scenesToScript(scenes)` and shows "Copied as text."; without a clipboard, or when `writeText` rejects, the read-only box shows the text; disabled with no scenes.
  - `components/create/__tests__/example-picker.test.ts` (`fakeApi`): lists examples with " (with scenes)" on the first; using `monthly-planning-board` gives two scenes and renames an "Untitled storyboard" to "Monthly review and planning board"; a storyboard named "Q3 review" keeps its name; a narration example gives one scene; with scenes it asks confirm first; a failing route shows its error.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: Step 2 bullets: a pasted or opened script, or an example, that breaks a limit is refused with the reason, nothing is cut but a too-long title; *Start from an example*: only *Monthly review and planning board* has scenes, the others open as one scene; API table: `GET /api/storyboard-examples`, `GET /api/storyboard-examples/<id>`; FR-SB-003 → `Done`; *Code* table: `lib/storyboard-examples.ts`, `lib/server/storyboard-examples.ts`, `app/api/storyboard-examples/`.
- Acceptance: `pnpm check` passes. By hand: paste `apps/story/scripts/script-warehouse.narration.md`'s text → one scene; *Start from an example* → the planning board's two scenes; *Copy as text* → the text pasted elsewhere equals the scene list's script.
- Parallel: no

### [x] P2.5 Preview in the browser pane, then the docs

- Files: only fixes found in the preview (each named in the commit body), and the docs below.
- Preview (before the commit): start the launch configuration `story` (port 3001; `story-3011` when 3001 is taken by the P3 worktree's server) from this worktree, open `/create` in the browser pane, and walk through:
  1. the list, empty or with storyboards; *New storyboard* "Q3 review";
  2. step 1: goal fields; Editorial; *Customise* (the real part text), one line added → "Custom (from Editorial)"; Ocean; then Daylight and Sunset (swatches only; frames in these themes come in P4); font Lora; *Advanced*: pace instructions and the model list;
  3. reload: every choice is back, "All changes saved";
  4. step 2: *Start from an example* → Monthly review and planning board (two scenes, the name changes); add a scene, duplicate, move with the buttons and with Alt+↑/↓, delete; *Show the segments*; paste `apps/story/scripts/script-warehouse.narration.md` → one scene after confirm; *Copy as text*; a speech over 360 words shows the voice note;
  5. with the browser pane's network list (`read_network_requests`, filter `/api/storyboards/`), check that every PUT body has only `name`, `settings`, `scenes`, `notes`, and that `storyboard.json` on disk keeps its `currentVersionId`;
  6. the browser console shows no errors or React warnings.
  Screenshots: the list, step 1 (with *Customise* open), step 2 (with three scene cards and totals). Then remove the storyboards made in the preview (`apps/story/storyboards/q3-review-*`, git-ignored) and stop the server.
- Tests: none new unless a preview fix needs one (then in the file of the component fixed).
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: US-SB-002 → `Done`; US-SB-001 → `InProgress` (AC-SB-001-3 and -4 come with P3/P4); the *Code* table complete for P2.
  - `AGENTS.md`, Feature map row *Story storyboard studio*: status text "P1 built: …; P2 built: the page `/create` with the brief and look and the scenes (autosave, paste, copy, examples)"; code column: `apps/story/src/app/create/`, `apps/story/src/components/create/`, `lib/storyboard-examples.ts`, `lib/server/storyboard-examples.ts`, `app/api/storyboard-examples/` (and drop `apps/story/src/app/create/` from "planned"); tests column: `apps/story/src/components/create/__tests__/`, `lib/server/__tests__/storyboard-examples.test.ts`, `app/api/storyboard-examples/__tests__/`.
  - `docs/product-modules/story/README.md`: the Storyboard studio row stays `InProgress` (check only).
- Acceptance: `pnpm check` passes; the three screenshots are shown to the lead; the walk-through's points all hold; `git status` shows nothing under `apps/story/storyboards/`.
- Parallel: no

## Risks and edge cases

- **A late autosave and the current version.** The PUT body is built by `editOf` (four named fields) and checked by the strict edit schema before it leaves; the server refuses `currentVersionId` too. Tests assert the body's keys with a doc that has a current version.
- **Typing during a save** must not be lost: the server's answer only replaces server-owned fields; the edit made meanwhile is sent next.
- **Two tabs on one storyboard**: the last PUT wins (no version check in v1, as P1 decided). Not handled in P2; noted in the product doc only if the lead wants it.
- **Leaving the page**: `beforeunload` asks while something is unsaved; `pagehide` sends with `keepalive` when the body is under 60 000 bytes, else the prompt is the only guard.
- **Import limits**: speech and `shows` over the limit refuse the import (words are never cut); only a title is shortened. 40 scenes is the doc's limit; the agent routes' own limit (12 scenes, 80 segments) is P4's to show before *Create*.
- **Speech lines starting with `#` or `>`** in a card would become scene lines in the script text; `SceneTotals` lists them from `storyboardPlan` ("Check the words").
- **Blank name**: not saved, the status says why; the input keeps the blank so the author can type a new name.
- **Presets route failing**: *Customise* shows the error; picking presets still works (titles come from the client-side catalogue).
- **A saved model that is no longer offered** (no key, provider gone): shown as not available; the default is used; the doc keeps it until the author picks another or *Use the default model*.
- **Light themes** (Daylight, Sunset) are not tuned in the player yet (lines, group edges, lanes, shadows). P2 shows swatches only; frames in these themes first appear in P4.
- **jsdom gaps**: no `navigator.clipboard`, `window.confirm` not implemented, no `scrollIntoView`; tests stub what they use, and components call `scrollIntoView` only through optional chaining.
- **Parallel P3** (`../VisualStory-sb-key-frames`) touches `packages/story-core/src/key-frames/`, `app/api/storyboard-agent/` and the same docs (`storyboard-studio.md` *Code* table, the `AGENTS.md` Feature map row). P2 edits only its own lines; whichever phase merges second syncs `dev` and resolves the doc lines. P2 changes `storyboard-doc.ts` (exports only); if P3 changes it too, keep both.
- **`next/navigation` not used**: the URL is written with `history.replaceState`, which Next 16 keeps in step with its router; the server page reads `searchParams` on a reload.

## Deviations from the master plan

1. **P2.3 is split in two, and the preview becomes P2.5.** P2.3 (scene cards, stats, totals, reorder) and P2.4 (paste a whole script, copy as text, *Start from an example* with its route) are each one implementer run; together they were too large for one commit. The master plan's P2.4 (preview, component tests) becomes P2.5; component tests are written with each step (P2.1 to P2.4), and P2.5 keeps the browser walk-through, screenshots, fixes and the closing docs.
2. **New read-only route `GET /api/storyboard-examples` and `/[id]`** (with `lib/server/storyboard-examples.ts`) for *Start from an example*: the gallery API compiles every version of every pattern, too heavy for a picker, and no route returns `words.scenes.md`.
3. **Reorder by *Move up* / *Move down* buttons and Alt+↑ / Alt+↓, not drag** (the master plan and the product doc say "drag to reorder"): no drag library is a dependency; buttons and keys are accessible and testable. The product doc is updated in P2.3.
4. **Small changes to P1 code**: `storyboard-doc.ts` exports `SCENE_LIMITS`, `STORYBOARD_NAME_LIMIT`, `DEFAULT_STORYBOARD_NAME` (the schema and the create route use them; no behaviour change). `FontPicker` gains three optional props (defaults unchanged).
5. **New devDependency `@testing-library/user-event`** in `apps/story` (the root testing rule; `apps/story` had only `fireEvent`).

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

- Preview (lead, 2026-12-19): walk-through held; fix: example button width

- Round 1 (opus): blocking B1 CRLF preset text, B2 autosave test timeout — fixed; nits 1,4,5,6,7,8,9,10,13 fixed; nits 2 (pagehide during a save sends the newer edit without keepalive; beforeunload is the guard), 3 (leaving after a refused/failed save loses edits silently), 11 (totals recomputed per key press), 12 (ScenesStep/ExamplePicker/StoryboardList over 50 lines) left; plan PL1 (scene field maxLength cuts a paste silently) to the user. Fix commit: this commit.

Round 2 (opus, fix range 4b279e6..07a8bf6): no blocking findings; B1 and B2 confirmed fixed. Nits fixed by the lead in the next commit: a failed list load resets the create-retry flag (StoryboardList race), "1 scenes" in the replace confirm, the presets route test checks for no `\r`, "bytes" in this file. Nits left: the editor test does not pin B1 (the route and client tests do); no test pins confirm-before-read in ExamplePicker or *Try again* after a failed create; the autosave tests' wait limit equals the 5 s test limit; no multibyte case for the keepalive byte limit; `plural` and `lf` defined twice.
