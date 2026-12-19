# P4 — Storyboard view and create actions

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P4 opens steps 3 and 4 of `/create`. Step 3 (*Create*) holds the two create actions with what each will about cost and take, and shows the run while it goes. Step 4 (*Review*) shows a kept version: a storyboard as a sheet of key frames (picture | words | hint) by scene, a grid of thumbnails, a strip of key visuals, and *Rough play*; an animated draft in the player. No notes, approvals, update, compare or restore: those are P5. P4 also fixes plan finding PL1 of P2 (product owner, 2026-12-19: "count and note"): a long paste into a scene field is no longer cut silently (P4.5).

What it must follow:
- Product doc [storyboard-studio.md](../../storyboard-studio.md): Step 3 and Step 4 wireframes and bullets, *Rough play*, US-SB-003 (the view side), US-SB-004 (AC-SB-004-1 in the UI), US-SB-006 (AC-SB-006-1: the animated draft opens in the player). Step 4's notes, *Approve*, *Update storyboard*, *Compare* and *Restore* stay out (P5).
- [ADR-010](../../../../technical-architecture/adr-010-key-frames-first.md) Decisions 3 (rough motion by code) and 5 (one-pass stays).
- Master plan decisions: "key visuals"; storyboards are files behind `/api/storyboards`; **the autosave PUT never carries `currentVersionId`** (P4 changes the current version only through a create run, which the route keeps as a version); merges are automatic.
- P3 risk "Document vs request": with a `storyboardId` the route takes every setting from the saved document, so the studio flushes its autosave before *Create* and refuses to run while the last edit is not saved.
- Rules: root `AGENTS.md` (strict TS, no `any`, immutable updates, one component per file, files ≤ 800 lines, functions < 50 lines, Zod at boundaries, API errors `{ error }` with fixed sentences, Testing Library with `user-event`, tests in `__tests__/`). `apps/story` conventions as in P2 (Tailwind slate classes, `'use client'` components, no shadcn); component tests are `.test.ts` files with `createElement`, `// @vitest-environment jsdom`, `fakeApi` from `components/create/__tests__/fake-api.ts`, `cleanup` in `afterEach`, no jest-dom. Tests that render `Stage` or `StoryViewer` stub `ResizeObserver` (as `components/__tests__/story-viewer-font.test.ts`). **Never call a real model in tests or in the preview** (P4.6 says how the preview gets versions without one).

What earlier phases left (verified in this worktree at 8efa55f):
- P1/P2: `/create` (`app/create/page.tsx`, `components/create/`): `StoryboardStudio` (URL by `replaceState`), `StudioEditor` (header, stepper, steps 1–2, nav buttons), `StudioStepper` (steps 3 and 4 disabled through `STUDIO_STEPS.isOpen`), `studio-steps.ts` (`StudioStep`, `OpenStep = 1 | 2`, `parseStudioParams`, `studioUrl`, `stepMeta`: 3 and 4 say "Comes next"), `use-storyboard.ts` (`doc`, `save`, `change`, `retry`, `flush`; `onSaved` merges the server doc under the local edit), `autosave.ts` (`hasUnsaved`), `studio-api.ts` (`json` from `components/lab/lab-api.ts`), `SaveStatus`, `fake-api.ts` (`fakeApi`, `jsonResponse`, `storedDoc`, `DOC_ID`). `lib/storyboard-doc.ts`: `StoryboardDoc`, `StoryboardVersion`, `VERSION_MODES` (`storyboard | animated | update`), the version schema (private `versionSchema`). Store `lib/server/storyboards.ts`: `readStoryboard`, `readVersion` (version, answer text, checked project, prompt). Route `GET /api/storyboards/<id>/versions/<v>` answers `{ version, answer, project, prompt }`.
- P3: `POST /api/storyboard-agent` (`app/api/storyboard-agent/route.ts`) with `{ mode: 'key-frames' | 'animated', storyboardId }`: settings and scenes from the saved doc (`runFromDoc`), up to three answers in one chat, **one synchronous response** `{ ok, done, mode, guideVersion, attempts: [{ seconds, answerChars, faults }], project, projectAttempt, projectAnswer, answer, sheet, provider, model, usage, costUsd, seconds, saved: { doc, version } | null }`; a version is kept when a round built a project (`storyboard` or `animated`); errors 400 (plan problems, `runFromDoc` sentences, a provider without key), 404, 409 (`This storyboard has the most versions it can keep.`), 500, model errors `{ error, kind }`. `lib/server/storyboard-run.ts`: `STORYBOARD_MODES`, `StoryboardMode`, `RUN_LIMITS`, `runFromDoc`, `storyboardPrompt`. The kept project is themed (`withThemePreset`), in the doc's font, and **already rough-timed** (`withRoughTiming` inside `assembleKeyFrames`), so playing it is *Rough play*. The sheet is not stored: it is rebuilt from a version's files with `keyFramesSheet(project, readKeyFramesAnswer(parseAnswer(answer)))` (story-core). Fixture `KEY_FRAMES_FIXTURES.parcel` (two scenes, frames `p1` to `p4`, key visuals `warehouse` and `parcel`).
- Existing rendering reused: `Stage` (`components/Stage.tsx`, `wholeText`), `stopTime`/`storylineOutline` (story-core), the `storyboard-still` class and `[&_.stage-frame]:!w-full` as `StoryboardSheet`/`StoryboardFrame` use them, `StoryViewer` (`components/StoryViewer.tsx`: the player of `/` and the Script lab), `madeBy` (`lib/generation-input.ts`).
- Model prices: `CATALOG` and `priceOf` (`lib/server/models/catalog.ts`, US dollars per million tokens, with their source and date); `resolveChoice`, `defaultChoice`, `defaultModel`.

## Design

### Where the numbers of an estimate come from

The studio shows, under each button, about how long the run takes and what it costs, and says where that comes from. Nothing is made up: three sources, in this order, per mode.

1. **This storyboard's own last run** (`basis: 'last-version'`): the latest version of the same mode (`storyboard` for key-frames, `animated` for animated; never `update`) that a model made (`input.made === 'model'`) with the model that would answer now (same provider and model id), with segments in its `input.script`. Per answer = its `seconds` and `costUsd` divided by its `input.run.attempts` (1 when missing), scaled by `segments now / segments then`. Its cost is null when the version's `costUsd` is null.
2. **Measured runs** (`basis: 'measured'`), from `ESTIMATE_BASIS`:
   - input tokens = `ceil((system.length + user.length) / CHARS_PER_TOKEN)`, the real prompt of this storyboard built by `storyboardPrompt` (about four characters a token);
   - output tokens = `outputTokensPerSegment × segments`;
   - cost of one answer = `(input × price.input + output × price.output) / 1e6` with `priceOf(choice)` (the catalog's prices); null when the model has no price; 0 for a local model;
   - seconds of one answer = `secondsPerSegment × segments`, only when the model that answers is the basis' model; else null.
   `ESTIMATE_BASIS.animated` is measured: the five GPT-6.2 Sol runs of the spec v3 drafts round, 2026-12-17 (run files `apps/story/test-runs/v3/fa-{four-corners,keep-goal,org-chart,planning-board,quarterly-results}-by-content-gpt-6.2-sol-*.json` in the main worktree; costs also in `test-plans/frame-areas-v3-drafts.md`). Per answer and segment (usage and seconds divided by calls, then by segments): output tokens 534, 550, 520, 822, 466 → median **534**; seconds 7.15, 7.34, 6.56, 9.78, 6.49 → median **7.15**. `ESTIMATE_BASIS['key-frames']` is **null**: no real key-frames run has been measured (P3 deferred it to P6). P6 fills it from its round.
3. **Not measured** (`basis: 'not-measured'`): cost and time null; the studio says "Time and cost not measured yet: the first run shows them."

**One answer and the most**: the route asks up to `MAX_ROUNDS` (3) answers. `seconds.most = 3 × one`. For cost, a retry resends the chat, so the most is `(3 × input + 3 × output) × price.input / 1e6 + 3 × output × price.output / 1e6` (cached input ignored: an upper bound). For `last-version`: `most = 3 × one` for both.

Rounding: cost to 4 decimals (`Math.round(x * 10000) / 10000`, as `costOf`), seconds to whole seconds; `most` is computed from the unrounded `one`.

### Shared types and modes (`lib/storyboard-doc.ts`, `lib/storyboard-estimate.ts`, client-safe)

`lib/storyboard-doc.ts` (change): `STORYBOARD_MODES = ['key-frames', 'animated'] as const` and `StoryboardMode` move here from `lib/server/storyboard-run.ts`, which re-exports them (`export { STORYBOARD_MODES, type StoryboardMode } from '@/lib/storyboard-doc'`), so the route and the runner keep their imports. The private `versionSchema` is exported as `storyboardVersionSchema` (same schema, used by `storyboardDocSchema` as before).

`lib/storyboard-estimate.ts` (new):

```ts
export type EstimateBasis = 'last-version' | 'measured' | 'not-measured';
export interface Span { one: number; most: number }
export interface ModeEstimate {
  mode: StoryboardMode;
  /** The model that would answer now: the doc's, else the app's default. */
  model: { provider: string; id: string; label: string };
  basis: EstimateBasis;
  /** US dollars; null when not known. */
  costUsd: Span | null;
  /** Seconds; null when not known for this model. */
  seconds: Span | null;
  /** Where the numbers come from, one sentence; null for 'not-measured'. */
  basisNote: string | null;
}
export interface EstimateAnswer {
  /** Why no create can run now (a plan problem, too long, an unknown model, a provider without key); null: it can. */
  problem: string | null;
  /** Speech segments of the storyboard; 0 when `estimates` is null. */
  segments: number;
  /** Null only when the storyboard cannot be run at all (`runFromDoc` refused it). */
  estimates: Record<StoryboardMode, ModeEstimate> | null;
}
export const estimateAnswerSchema: z.ZodType<EstimateAnswer>;   // z.strictObject at every level
/** The lines under a create button (exact texts below). */
export function estimateLines(estimate: ModeEstimate): string[];
/** `about 30 s` / `about 2 min`: under 90 s, rounded to 5 s (at least 5); else whole minutes. */
export function aboutSeconds(seconds: number): string;
/** `no cost (local model)` for 0; `under $0.01`; else `about $0.04` (two decimals). */
export function aboutUsd(usd: number): string;
```

`estimateLines`:
- `basis: 'not-measured'` → `['Time and cost not measured yet: the first run shows them.']`.
- else line 1: `<time> · <cost>`, time = `aboutSeconds(seconds.one)` or `time not measured for <model.label>`; cost = `aboutUsd(costUsd.one)` or `cost not known`.
- line 2 (when at least one of `seconds`, a non-zero `costUsd` is known): `up to <parts joined by ' · '> if the model must answer again`, parts: `aboutSeconds(seconds.most)` without `about ` (e.g. `85 s`), and `$<costUsd.most to 2 decimals>` (`under $0.01` below 0.01; left out when 0).
- line 3: `basisNote` when not null.

### The estimate on the server (`lib/server/storyboard-estimate.ts`) and its route

```ts
export const CHARS_PER_TOKEN = 4;
export interface MeasuredBasis {
  /** Output tokens of one answer, per speech segment. */
  outputTokensPerSegment: number;
  /** Seconds of one answer, per speech segment, on `model`. */
  secondsPerSegment: number;
  model: ModelChoice;
  /** Where the numbers were measured. */
  source: string;
}
export const ESTIMATE_BASIS: Readonly<Record<StoryboardMode, MeasuredBasis | null>> = {
  animated: { outputTokensPerSegment: 534, secondsPerSegment: 7.15, model: { provider: 'openai', model: 'gpt-6.2-sol' }, source: 'Median per answer of five GPT-6.2 Sol spec v3 runs, 2026-12-17 (test-runs/v3/fa-*-gpt-6.2-sol-*)' },
  'key-frames': null, // no real key-frames run measured yet; P6 fills it
};
export interface EstimateInput {
  mode: StoryboardMode;
  doc: Pick<StoryboardDoc, 'versions'>;
  segments: number;
  /** `system.length + user.length` of this mode's prompt. */
  promptChars: number;
  choice: ModelChoice;
}
/** One mode's estimate by the three sources in order (Design § Where the numbers come from). Pure. */
export function estimateMode(input: EstimateInput): ModeEstimate;
/** Both modes for a stored document: `runFromDoc`, the model, the prompts. Throws when a guide cannot be loaded. */
export async function estimateStoryboard(doc: StoryboardDoc, env?: Record<string, string | undefined>): Promise<EstimateAnswer>;
```

`estimateStoryboard`:
1. `made = runFromDoc(doc, 'key-frames')`; not ok → `{ problem: made.error, segments: 0, estimates: null }`.
2. `choice = resolveChoice(made.run.model, env)`. Null (the doc names a provider without key) → `problem` = `<CATALOG[provider].label> has no key. Add it to apps/story/.env.local and restart the app.` (the sentence of `chooseModel`), and the estimate is made for `{ provider, model: made.run.model.model ?? defaultModel(provider, env) }`. Else `problem: null`.
3. Per mode: `prompt = await storyboardPrompt({ ...made.run, mode })`, `estimateMode({ mode, doc, segments: made.run.segments.length, promptChars: prompt.system.length + prompt.user.length, choice })`.

Labels: `CATALOG[provider].models.find(id)?.label ?? id`. `basisNote`: `last-version` → `From your version <v> (<label of its model>), for <n> segments.`; `measured` → `From measured runs of <basis model label>, for <n> segments; prices of <label>.` (`prices of …` left out when the price is null). `segments` is singular for 1 (`1 segment`).

Route `GET /api/storyboards/[id]/estimate` (`app/api/storyboards/[id]/estimate/route.ts`, exports only `GET`, `devOnly()` first, no model call): 400 `Not a storyboard id.` (fails `STORYBOARD_ID`); 404 `No such storyboard.`; 500 `The storyboard could not be read.` (store throws); 500 `The guide could not be loaded.` (`estimateStoryboard` throws); 200 `EstimateAnswer`.

### Browser calls (`components/create/studio-api.ts`, change)

```ts
export interface CreateAttempt { seconds: number; answerChars: number; faults: string[] }
export interface CreateResponse {
  ok: boolean; done: boolean; mode: StoryboardMode;
  attempts: CreateAttempt[];
  /** The built round's project as sent; checked with `validateProject` where it is used. */
  project: unknown;
  projectAttempt: number | null;
  model: string; costUsd: number | null; seconds: number;
  saved: { doc: StoryboardDoc; version: StoryboardVersion } | null;
}
export const createResponseSchema: z.ZodType<CreateResponse>;   // z.object (extra keys allowed); saved.doc by storyboardDocSchema, saved.version by storyboardVersionSchema
export interface VersionAnswer { version: StoryboardVersion; answer: string | null; project: Project | null }

/** GET /api/storyboards/<id>/estimate; throws the route's error text, or 'The estimate could not be read.' for a bad answer. */
export async function fetchEstimates(id: string): Promise<EstimateAnswer>;
/** POST /api/storyboard-agent with exactly `{ mode, storyboardId: id }`. A rejected fetch → Error('No connection to the app. Nothing was made.'); non-2xx → Error(route's error text) through `json`; a 2xx that fails the schema → Error('The answer of the run could not be read.'). */
export async function createVersion(id: string, mode: StoryboardMode): Promise<CreateResponse>;
/** GET /api/storyboards/<id>/versions/<v>; route errors through `json` ('No such version.' …); the project through `validateProject` (not ok → Error('The version could not be read.')). */
export async function readVersion(id: string, versionId: string): Promise<VersionAnswer>;
```

All three use `cache: 'no-store'` and `encodeURIComponent` for ids.

### Steps 3 and 4 in the shell (`studio-steps.ts`, `StudioStepper`, `StudioEditor`, `StoryboardStudio`, `page.tsx`)

- `OpenStep` is removed; every user takes `StudioStep` (`1 | 2 | 3 | 4`). `STUDIO_STEPS` loses `isOpen` (titles unchanged: *Brief and look*, *Scenes and script*, *Create*, *Review*).
- `export function isStepOpen(step: StudioStep, doc: Pick<StoryboardDoc, 'versions'>): boolean` — 1, 2, 3 always; 4 when `doc.versions.length > 0`.
- `parseStudioParams`: `?step=` `'2'`, `'3'`, `'4'` give that step, anything else 1. `studioUrl(id, step: StudioStep)`.
- `stepMeta(step, doc: Pick<StoryboardDoc, 'settings' | 'scenes' | 'versions' | 'currentVersionId'>)`: 1 and 2 as today; 3 → `'Add words first'` when every scene's speech is blank (or no scenes), else `'Storyboard or animated draft'`; 4 → `'No versions yet'`, else `Version <n> of <total> · <VERSION_MODE_LABELS[mode]>` for the current version (n = its position in `versions`, from 1), `<total> versions` when `currentVersionId` is null.
- `export const VERSION_MODE_LABELS: Record<VersionMode, string> = { storyboard: 'Storyboard', animated: 'Animated draft', update: 'Update' }`.
- `StudioStepper` disables a step with `!isStepOpen(step, doc)`; any open step's button calls `onStep`.
- `StudioEditor`: step 3 → `CreateStep`, step 4 → `ReviewStep`; when the doc is loaded and `step === 4` with no versions, it calls `onStep(3)` once (an effect). The nav buttons move to `StepNav.tsx` (`{ step, canReview, onStep }`): step 1 *Next: Scenes and script*; step 2 *Back: Brief and look* and *Next: Create*; step 3 *Back: Scenes and script* and, when `canReview`, *Next: Review*; step 4 *Back: Create*.
- State in `StudioEditor` (so it survives step changes): `viewedVersionId: string | null` (null: the current one) and the create run (`useCreateRun`). The version shown in step 4 is `viewedVersionId ?? doc.currentVersionId ?? doc.versions.at(-1)?.id`.

`useStoryboard` (change) gains two members:

```ts
/** Takes a document the server answered (a kept version): its server fields, under the local edit, as `onSaved` does. */
adopt(server: StoryboardDoc): void;
/** The autosave holds an edit that is not on the server (waiting, saving, failed, refused). */
hasUnsaved(): boolean;
```

### Step 3 · Create (`CreateStep`, `CreateAction`, `CreateProgress`, `use-estimates.ts`, `use-create-run.ts`, `create-outcome.ts`)

The route answers once, at the end of the run; it does not stream. So the progress is honest about that:
- **Saving**: `Saving your changes…` while the autosave flushes.
- **Asking**: `The model writes the whole storyboard at once · 0:23 (about 0:30)` (`animated draft` for the other mode; the part in brackets only when the estimate has seconds), the time since the press counting each second, then each scene of the doc as `… Scene <n> · <title or Scene n>` and the line `Each scene is checked when the answer comes.`
- **After the answer**: the answers (`Answer 1: 4 faults, asked again (12 s)`, `Answer 2: passes the checks (10 s)`, `Answer 3: 2 faults (11 s)` for a last faulty one), then each scene of the kept project as `✓ Scene <n> · <title> · <k> key frame(s)` (k = key snapshots of the scene, `keySnapshotGroups` over `storylineOutline`), then `Kept as version <v> · <seconds> s · $<cost, 2 decimals>` (cost part left out when null), and when the kept round had faults: `<count> fault(s) left in it:` with the first three. When nothing was kept: `role="alert"`, `No answer passed the checks in <n> answer(s):` and the first three faults of the last answer, one per line.

```ts
// create-outcome.ts (pure)
export interface CreateOutcome {
  mode: StoryboardMode;
  attempts: { number: number; faults: number; seconds: number }[];
  /** From the kept project; [] when there is none or it does not validate. */
  scenes: { number: number; title: string; frames: number }[];
  versionId: string | null;
  seconds: number;
  costUsd: number | null;
  /** Faults of the kept round (`attempts[projectAttempt - 1]`): the first three and the count. */
  faultsLeft: { shown: string[]; count: number };
  /** Why nothing was kept; null when a version was kept. */
  problem: string | null;
}
export function createOutcome(response: CreateResponse): CreateOutcome;
/** `0:00`, `1:15`, `10:00`. */
export function formatElapsed(seconds: number): string;
/** The lines of the attempts list, as above. */
export function attemptLines(outcome: CreateOutcome): string[];
```

`problem`: no `saved` and `projectAttempt === null` → the "No answer passed the checks" text; no `saved` but a project → `The storyboard was made but not kept.`; `saved` → null.

```ts
// use-estimates.ts
export type EstimatesState = { status: 'loading' } | { status: 'ready'; answer: EstimateAnswer } | { status: 'failed'; message: string };
/** Flushes the autosave, then fetches; again when `refresh` changes. Stale answers are dropped. */
export function useEstimates(storyboardId: string, flush: () => Promise<void>, refresh: number): EstimatesState;

// use-create-run.ts
export type CreateRunState =
  | { kind: 'idle' }
  | { kind: 'saving'; mode: StoryboardMode }
  | { kind: 'asking'; mode: StoryboardMode; startedAt: number }      // Date.now()
  | { kind: 'done'; mode: StoryboardMode; outcome: CreateOutcome }
  | { kind: 'failed'; mode: StoryboardMode; message: string; outcome: CreateOutcome | null };
export interface CreateRunOptions {
  storyboardId: string;
  flush: () => Promise<void>;
  hasUnsaved: () => boolean;
  /** A version was kept: the server's document and the version's id. */
  onKept: (doc: StoryboardDoc, versionId: string) => void;
}
export interface CreateRun { state: CreateRunState; /** How many versions this run kept so far; the estimates refresh on it. */ kept: number; start(mode: StoryboardMode): Promise<void>; clear(): void }
export function useCreateRun(options: CreateRunOptions): CreateRun;
```

`start(mode)`: ignored while `saving` or `asking`. `saving` → `await flush()`; `hasUnsaved()` → `failed` with `Your last changes are not saved, so nothing was made. Save them first (see the top of the page).` and no request. `asking` → `createVersion`; a thrown error → `failed` with its message, `outcome: null`; an answer → `outcome = createOutcome(response)`; `response.saved` → `onKept(saved.doc, saved.version.id)`, `kept + 1`, `done`; else `failed` with `outcome.problem`. After unmount nothing is set and `onKept` is not called (the server keeps the version anyway; it shows on the next open).

`StudioEditor`'s `onKept`: `adopt(doc)`, `setViewedVersionId(versionId)`, and `onStep(4)` **only when step 3 is still shown** (a ref of the step): an author who went back to edit is not pulled away; the stepper's step 4 then says `Version <n> of <n> · …`.

`CreateStep` props: `{ doc: StoryboardDoc; estimates: EstimatesState; run: CreateRun }`. Layout: heading `Create`; two `CreateAction` cards side by side (`<section aria-label="Create storyboard">`, `<section aria-label="Create animated draft">`):

| | Create storyboard (primary: `bg-slate-900 text-white`) | Create animated draft |
|---|---|---|
| line under the button | `Key frames, key visuals and a hint into each frame.` | `Every picture and every move, in one go. Opens in the player.` |
| estimate | `estimateLines(estimates['key-frames'])` | `estimateLines(estimates.animated)` |

Estimates loading: `Estimating…` in each card; failed: the message (the buttons stay usable: the route says what is wrong). `answer.problem` → a `role="note"` paragraph with it above the cards, and both buttons disabled. Both buttons are disabled while estimates load and while the run is `saving` or `asking`. `CreateProgress` (`{ state, sceneTitles, estimateSeconds, onHide? }`, `role="status"`, `aria-label="Progress"`) under the cards shows the run; `failed` without outcome shows its message as `role="alert"`.

### Step 4 · Review (`ReviewStep` and parts, `use-storyboard-version.ts`, `storyboard-view.ts`, `key-visual-still.ts`)

```ts
export interface ReviewStepProps {
  storyboardId: string;
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The version shown. */
  versionId: string;
  onView: (versionId: string) => void;
  /** What the last create run did, shown above the version until hidden. */
  outcome: CreateOutcome | null;
  onHideOutcome: () => void;
}

// use-storyboard-version.ts
export type VersionView = { status: 'loading' } | { status: 'failed'; message: string } | { status: 'ready'; version: StoryboardVersion; answer: string | null; project: Project | null };
export function useStoryboardVersion(storyboardId: string, versionId: string): VersionView & { retry(): void };
```

Top to bottom: the outcome of the last run (`CreateProgress` with *Hide*), `VersionBar`, then by `version.mode`: `storyboard` (and `update`, P5) → `StoryboardBoard`; `animated` → `AnimatedDraftView` (P4.4). Loading: `Loading the version…`; failed: the message and *Try again*; a project that is null: `This version has no pictures.`

**`VersionBar`** (`{ versions, currentVersionId, version, onView, children }`): `Version <n> of <total>` (n: the shown version's position in `versions`, from 1); `<select aria-label="Version">`, options newest first, text `<id> · <VERSION_MODE_LABELS[mode]> · <createdAt by Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })>` plus ` (current)` for the current one; choosing one calls `onView` (**view only**: nothing is sent, the current version does not change; *Restore* is P5); a meta line `versionMeta(version)`; `children` (the view toggle and *Rough play* of a storyboard) at its right.

**`storyboard-view.ts`** (pure):

```ts
export interface FrameSegmentView { number: number; text: string }
export interface FrameView {
  snapshotId: string;
  /** `<scene>.<frame>`, both from 1: '1.2'. */
  label: string;
  title: string;
  /** The still's time: `stopTime` of the outline beat that shows it. */
  seconds: number;
  segments: FrameSegmentView[];
  isFirst: boolean;
  hint: KeyFrameHint | null;
  /** The hint's `keeps`, each as its key visual's name when it is one's element, else the id. */
  keeps: string[];
}
export interface SceneView { sceneId: string; number: number; title: string; frames: FrameView[] }
export interface KeyVisualView extends KeyVisualUse { frameLabels: string[] }
export interface StoryboardView { scenes: SceneView[]; keyVisuals: KeyVisualView[] }
/** `keyFramesSheet(project, readKeyFramesAnswer(answer === null ? {} : parseAnswer(answer) ?? {}))`. */
export function sheetOfVersion(project: Project, answer: string | null): KeyFramesSheet;
export function storyboardView(project: Project, sheet: KeyFramesSheet): StoryboardView;
/** 'move + count'. */
export function hintWords(hint: KeyFrameHint): string;
/** 's3' for one, 's3–s4' for several (first and last), '' for none. */
export function segmentRange(segments: readonly FrameSegmentView[]): string;
/** 'GPT-6.2 Sol · 2 answers · 41 s · $0.04 · no faults left': `madeBy(input)`, answers from `input.run.attempts` (left out when missing), seconds, cost (left out when null), faults from `input.run.faults` ('1 fault left', 'n faults left', 'no faults left'; left out when missing). */
export function versionMeta(version: StoryboardVersion): string;
```

Scenes follow the sheet's rows grouped by `sceneId` in order; a scene's title is `project.story.scenes[sceneId].title`. A segment's text is `project.speech.segments` by id; its number is `n` of an id `s<n>`, else its position in `project.speech.segments` from 1. `seconds`: the first beat of `storylineOutline(project).scenes[].beats` whose `snapshotId` is the frame's, `stopTime(beat)`.

**`key-visual-still.ts`** (pure): a close-up of a key visual for the strip.

```ts
export const KEY_VISUAL_PAD = 0.15;
/** A camera on the element's box in the snapshot: the box grown by KEY_VISUAL_PAD × its larger side on each side, then widened or heightened around its centre to the frame's ratio (`designWidth / designHeight`). Null when the snapshot or the element's state is missing, the element is unseen (opacity ≤ 0.01) or has a `parentId`. */
export function keyVisualCamera(project: Project, snapshotId: string, elementId: string): Camera | null;
/** A copy of the project with that snapshot's `camera` set to `keyVisualCamera`; the input is never changed; null as above. */
export function keyVisualProject(project: Project, snapshotId: string, elementId: string): Project | null;
```

**`StoryboardBoard`** (`{ project, answer, version }` plus the toggle state it owns): `const sheet = useMemo(() => sheetOfVersion(project, answer))`, `view = useMemo(() => storyboardView(project, sheet))`; a view toggle `<div role="group" aria-label="View">` with buttons *Sheet* and *Grid* (`aria-pressed`, Sheet first and chosen at first); `KeyVisualsStrip`; then `SceneRows` (Sheet) or `FrameGrid` (Grid).

**`FrameStill`** (`{ project, seconds, label }`): `<div role="img" aria-label={label} className="storyboard-still overflow-hidden rounded-md [&_.stage-frame]:!w-full"><Stage project={project} timeSeconds={seconds} wholeText /></div>` — the same rendering as `StoryboardSheet`, `StoryboardFrame` and `JudgeStill`.

**`KeyVisualsStrip`** (`{ project, view }`): `<section aria-label="Key visuals">` with heading `Key visuals`; per key visual a card: the close-up (`FrameStill` of `keyVisualProject(project, firstFrame, elementId)` at that frame's `seconds`, label `Close-up of <name>`; no still when null), the name (semibold), the role (small), and `in frames 1.2, 2.1, 2.2` or `not seen in a frame`. No key visuals → `No key visuals in this storyboard.`

**`SceneRows`** (`{ project, view }`): per scene `<section aria-label="Scene <n> · <title>">` with that heading and an `<ol>` of `FrameRow`s.

**`FrameRow`** (`{ project, frame, label }`): `<li data-snapshot-id>`, three columns as the wireframe: the still (`FrameStill`, label `Frame <label> <title>`, about two fifths of the width); the words (`<label> <title>` above, `segmentRange` small, then `<ol aria-label="Speech segments">` with each segment's number and text); the hint (`Start of the story` for the first frame; `No hint that reads: rough play uses move.` for `hint === null`; else `<hintWords>` in semibold, ` · `, the hint's text, and `keeps: <names joined by ', '>` when not empty).

**`FrameGrid`** (`{ project, view }`): `<ol aria-label="Key frames">`, four per row (`grid-cols-4`), each the still, `<label> <title>` and the first segment's text (`line-clamp-2`).

### Rough play and the animated draft (P4.4)

- **`RoughPlay`** (`{ project, versionId }`): `<section aria-label="Rough play">`, the line `Moves made by code from the hints, at no model cost.` and `<StoryViewer key={versionId} project={project} />` (no `frames`, no `layoutAnswer`: the stored layout plays). `StoryboardBoard` gets a button *Rough play* (`aria-pressed`) in the `VersionBar` children; pressed, `RoughPlay` shows above the key visuals; pressed again, it goes.
- **`AnimatedDraftView`** (`{ project, versionId }`): `<section aria-label="Animated draft">`, the line `Every picture and every move from one model call.` and `<StoryViewer key={versionId} project={project} />`, shown as soon as the version loads: the animated draft opens in the player (AC-SB-006-1).
- Both play the kept project as it is: themed, in the doc's font, and (storyboard) with the rough moves P3 put into it. No model or route is called to play.

### Long pastes in scene fields (PL1, P4.5)

Product owner, 2026-12-19: "count and note". The browser's `maxLength` drops the end of a paste without a word; the plan's rule is that words are never cut silently. Typing still stops at the limit (`maxLength` stays); a paste is handled by the studio.

```ts
// paste-fit.ts (pure)
/** The counter shows from this share of the limit on. */
export const COUNTER_SHARE = 0.9;
export interface PasteFit {
  value: string;
  /** Where the caret goes: after the inserted text. */
  caret: number;
  /** Characters of the paste left out (UTF-16 code units, as `maxLength` counts them); 0 when it all fits. */
  cut: number;
}
/** The field after pasting `pasted` over the selection `[start, end)` of `value` with `limit`: room = limit − (value.length − (end − start)), at least 0; the paste is cut to the room, and when its last kept unit is a high surrogate one unit less, so no emoji is split. */
export function fitPaste(value: string, start: number, end: number, pasted: string, limit: number): PasteFit;
/** length >= ceil(COUNTER_SHARE × limit). */
export function showsCounter(length: number, limit: number): boolean;
/** '18,000 / 20,000' (numbers by `toLocaleString('en-GB')`). */
export function counterText(length: number, limit: number): string;
/** 'The paste was cut at the limit of 20,000 characters: 1,234 characters were left out.' ('1 character was left out.' for one). */
export function cutNote(limit: number, cut: number): string;
```

`LimitedField.tsx` (one component for the three fields):

```ts
export interface LimitedFieldProps {
  kind: 'input' | 'textarea';
  value: string;
  limit: number;
  onChange: (value: string) => void;
  /** Passed through: placeholder, rows, className, data-field. */
  placeholder?: string;
  rows?: number;
  className?: string;
  'data-field'?: string;
}
```

- Renders the `<input type="text">` or `<textarea>` with `maxLength={limit}` (the label stays in `SceneCard` around it, as today), then, when `showsCounter(value.length, limit)`, a small `<span>` with `counterText`, and, when a note is set, `<p role="status" aria-live="polite">` with it (amber text).
- `onPaste`: read `event.clipboardData.getData('text')` and the field's `selectionStart`/`selectionEnd` (both `value.length` when null); `fit = fitPaste(…)`; `fit.cut === 0` → clear the note and let the browser paste (no `preventDefault`); else `preventDefault()`, `onChange(fit.value)`, set the note to `cutNote(limit, fit.cut)`, and put the caret at `fit.caret` after the render (`useLayoutEffect` on a pending-caret ref, `setSelectionRange`).
- `onChange` of the field (typing, deleting): clear the note, call `onChange(event.target.value)`.

## Steps

### [x] P4.1 Estimates and the studio's calls

- Files:
  - `apps/story/src/lib/storyboard-doc.ts` (change): `STORYBOARD_MODES`, `StoryboardMode` (moved here); `storyboardVersionSchema` exported (the former `versionSchema`). Nothing else.
  - `apps/story/src/lib/server/storyboard-run.ts` (change): the two names re-exported from `@/lib/storyboard-doc`; its own definitions removed.
  - `apps/story/src/lib/storyboard-estimate.ts` (create): Design § Shared types (`EstimateBasis`, `Span`, `ModeEstimate`, `EstimateAnswer`, `estimateAnswerSchema`, `estimateLines`, `aboutSeconds`, `aboutUsd`).
  - `apps/story/src/lib/server/storyboard-estimate.ts` (create): `CHARS_PER_TOKEN`, `MeasuredBasis`, `ESTIMATE_BASIS`, `EstimateInput`, `estimateMode`, `estimateStoryboard` (Design § The estimate on the server). Imports `CATALOG`, `priceOf`, `defaultModel` from `./models/catalog` and `resolveChoice` from `./models`.
  - `apps/story/src/app/api/storyboards/[id]/estimate/route.ts` (create): `GET` as the Design's route.
  - `apps/story/src/components/create/studio-api.ts` (change): `CreateAttempt`, `CreateResponse`, `createResponseSchema`, `VersionAnswer`, `fetchEstimates`, `createVersion`, `readVersion`.
- Tests:
  - `apps/story/src/lib/__tests__/storyboard-estimate.test.ts`: `aboutSeconds(2)` `about 5 s`, `(29)` `about 30 s`, `(86)` `about 85 s`, `(150)` `about 3 min`; `aboutUsd(0)` `no cost (local model)`, `(0.004)` `under $0.01`, `(0.0414)` `about $0.04`; `estimateLines` of a measured GPT-6.2 Sol estimate `{ one: 29, most: 86 }`, `{ one: 0.0414, most: 0.1369 }` → `['about 30 s · about $0.04', 'up to 85 s · $0.14 if the model must answer again', <basisNote>]`; seconds null → line 1 starts `time not measured for Claude Opus 5.5` and line 2 has only the cost; cost null with seconds `{ one: 20, most: 60 }` → `about 20 s · cost not known` and line 2 `up to 60 s if the model must answer again`; `aboutSeconds(90)` `about 2 min` (90 is no longer under 90); cost `{0, 0}` with seconds null → `time not measured for Qwen 3.5 9B · no cost (local model)` and no line 2; `measured` with both null (a model without a price) → `time not measured for Gemini 2.5 Pro · cost not known`, no line 2, then the note; `not-measured` → the one "not measured yet" line; `estimateAnswerSchema` accepts a problem-only answer and refuses an unknown basis.
  - `apps/story/src/lib/server/__tests__/storyboard-estimate.test.ts` (`estimateMode` with hand-made docs; no files): animated, GPT-6.2 Sol, 4 segments, `promptChars` 40 000 → `basis 'measured'`, `costUsd { one: 0.0414, most: 0.1369 }`, `seconds { one: 29, most: 86 }`, note `From measured runs of GPT-6.2 Sol, for 4 segments; prices of GPT-6.2 Sol.`; the same with `claude-opus-5-5` → cost `one: 0.0827`, `seconds: null`; with `gemini-2.5-pro` (no price) → both null, `basis 'measured'`, note without "prices of"; with Ollama `qwen3.5:9b` → cost `{ 0, 0 }`; key-frames with no versions → `not-measured`, both null, note null; key-frames with a v1 `storyboard` version made by `model` with GPT-6.2 Sol, 4 segments in its input, `costUsd 0.02`, `seconds 30`, `run.attempts 2`, now 8 segments → `last-version`, cost `{ 0.02, 0.06 }`, seconds `{ 30, 90 }`, note `From your version v1 (GPT-6.2 Sol), for 8 segments.`; the latest matching version wins (v3 over v1); a version made by `agent`, by another model, of the other mode, or an `update` is not used; a matching version with `costUsd: null` → cost null, seconds known; `run` missing in its input → one attempt. `estimateStoryboard` (guide files real, env given): a doc with the parcel scenes and model null and `OPENAI_API_KEY` set → no problem, `segments 4`, both modes, `animated.model.id` `gpt-6.2-sol`; a doc without words → `{ problem: 'The storyboard has no words yet.', segments: 0, estimates: null }`; a doc naming `anthropic` with no Anthropic key in the env → the "has no key" problem and estimates still made; two calls give equal answers.
  - `apps/story/src/app/api/storyboards/__tests__/estimate.test.ts` (store mocked with `vi.mock('@/lib/server/storyboards')`, env stubbed): 200 with both estimates; 200 with a problem; 400 for `Q3`; 404 when the store gives null; 500 `The storyboard could not be read.` when it throws (no error text in the body); 500 `The guide could not be loaded.` when the key-frames guide fails (mocked as in the storyboard-agent route test); 404 outside development; no model module function is called (`createChat` mocked to throw).
  - `apps/story/src/lib/server/__tests__/storyboard-run.test.ts` (extend): `STORYBOARD_MODES` from `storyboard-run` is the one of `storyboard-doc`.
  - `apps/story/src/components/create/__tests__/studio-api.test.ts` (extend): `fetchEstimates` parses an answer, throws the route's text on 404, throws `The estimate could not be read.` on a bad body; `createVersion` posts exactly `{ mode: 'key-frames', storyboardId: DOC_ID }` with `POST`; parses a saved answer (doc and version checked); a rejected fetch → `No connection to the app. Nothing was made.`; 409 → the route's sentence; a 200 with `saved: { doc: { nope: true } }` → `The answer of the run could not be read.`; `readVersion` → version, answer and a validated project; `project: null` → null; a project that fails `validateProject` → `The version could not be read.`; 404 → `No such version.`.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: API table row `GET /api/storyboards/<id>/estimate` (what both create actions about cost and take, and why none can run now; no model call). Step 3: a paragraph *Estimates*: the three sources in order (this storyboard's last run of the mode with the same model, scaled by segments; measured runs: the real prompt's length, a measured answer length per segment and the price list of the chosen model, time only on the measured model; else "not measured yet"), one answer and up to three, and that key frames are not measured until the first storyboard (or P6's round).
- Acceptance: `pnpm --filter @visual-flow/story typecheck` and `test` pass; the storyboard-agent route tests pass unchanged. By hand on `pnpm dev:story`: `GET /api/storyboards/<an existing id>/estimate` answers both modes, and a storyboard without words answers the problem.
- Parallel: no

### [x] P4.2 Step 3: the create actions and their progress

- Files:
  - `apps/story/src/components/create/studio-steps.ts` (change): Design § Steps 3 and 4 in the shell (`OpenStep` removed, `isStepOpen`, `VERSION_MODE_LABELS`, `parseStudioParams`, `studioUrl`, `stepMeta`).
  - `apps/story/src/components/create/StoryboardStudio.tsx`, `StudioStepper.tsx`, `apps/story/src/app/create/page.tsx` (change): `StudioStep` instead of `OpenStep`; the stepper uses `isStepOpen`.
  - `apps/story/src/components/create/StudioEditor.tsx` (change): steps 3 and 4, `viewedVersionId`, `useCreateRun`, `useEstimates` (refresh = `run.kept` and every entry to step 3, `entries`), `onKept`, the step-4 fallback effect; the nav buttons through `StepNav`.
  - `apps/story/src/components/create/StepNav.tsx` (create): Design.
  - `apps/story/src/components/create/use-storyboard.ts` (change): `adopt`, `hasUnsaved`.
  - `apps/story/src/components/create/create-outcome.ts`, `use-estimates.ts`, `use-create-run.ts`, `CreateStep.tsx`, `CreateAction.tsx`, `CreateProgress.tsx` (create): Design § Step 3.
  - `apps/story/src/components/create/ReviewStep.tsx` (create, placeholder with the final `ReviewStepProps`): the outcome (`CreateProgress` with *Hide* calling `onHideOutcome`) and `Version <versionId>`; P4.3 replaces the rest.
- Tests:
  - `components/create/__tests__/studio-steps.test.ts` (change): `step` `'3'` → 3, `'4'` → 4, `'5'`, `'x'` → 1; `studioUrl(id, 4)` ends `&step=4`; `isStepOpen(4, …)` false without versions, true with one; 1 to 3 always true; `stepMeta(3, …)` `Add words first` without words, `Storyboard or animated draft` with; `stepMeta(4, …)` `No versions yet`, `Version 1 of 1 · Storyboard` (`storedDoc()`), `Version 1 of 2 · Storyboard` when v2 is animated and v1 current; `STUDIO_STEPS` titles.
  - `components/create/__tests__/create-outcome.test.ts`: a saved response built from `KEY_FRAMES_FIXTURES.parcel` (`assembleKeyFrames` → project, round-tripped through JSON) with attempts `[{ faults: ['a', 'b'] }, { faults: [] }]` and `projectAttempt 2` → attempts `[{1, 2}, {2, 0}]`, scenes `[{1, 'In the warehouse', 2}, {2, 'On the road', 2}]`, `versionId 'v1'`, `faultsLeft { [], 0 }`, `problem null`; `attemptLines` gives `Answer 1: 2 faults, asked again (<s> s)`, `Answer 2: passes the checks (<s> s)`; a kept round with five faults → `shown` three, `count` 5; nothing built (`project null`, `saved null`, three faulty attempts) → `problem` `No answer passed the checks in 3 answers:\n<f1>\n<f2>\n<f3>` from the last attempt and `scenes []`, and the last line `Answer 3: <n> faults (<s> s)`; one answer → `in 1 answer:`; a project but no `saved` → `The storyboard was made but not kept.`; a project that fails `validateProject` → `scenes []`; `formatElapsed(0)` `0:00`, `(75)` `1:15`, `(600)` `10:00`.
  - `components/create/__tests__/use-storyboard.test.ts` (extend): `adopt` of a server doc with a new version and `currentVersionId: 'v2'` takes both and keeps a name typed before it; `hasUnsaved()` true right after a change, false after the save.
  - `components/create/__tests__/create-step.test.ts` (`StoryboardStudio` at `initialStep 3` with `fakeApi`: doc with the parcel scenes, `GET …/estimate`, `POST /api/storyboard-agent`; `user-event`; fake timers where a clock is needed, `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`):
    - both cards with their buttons, lines and `estimateLines` texts from the stubbed estimate; step 3 is `aria-current="step"`, step 4 disabled without versions;
    - an estimate with a problem → the note, both buttons disabled; *Back: Scenes and script* goes to step 2;
    - a failing estimate route → its message in each card, buttons enabled;
    - typing a new storyboard name and pressing *Create storyboard* at once → the calls are `PUT` (the name) then `POST /api/storyboard-agent` with body exactly `{ mode: 'key-frames', storyboardId: DOC_ID }`;
    - while the POST is held open (a deferred promise): `The model writes the whole storyboard at once · 0:00 (about 0:30)`, after `advanceTimersByTime(3000)` `0:03`; both scenes listed as `… Scene 1 · In the warehouse`, `… Scene 2 · On the road`; both buttons disabled;
    - the POST answers a kept version → step 4 is current (`aria-current`), the URL ends `step=4`, the outcome shows the answers, `✓ Scene 1 · In the warehouse · 2 key frames`, `Kept as version v1`; step 4's meta `Version 1 of 1 · Storyboard`; the estimate is fetched again;
    - nothing built → stays on step 3, `role="alert"` with the "No answer passed the checks" text, buttons enabled again;
    - 409 → the alert `This storyboard has the most versions it can keep.`; a model error `{ error, kind }` with 502 → its text;
    - the `PUT` answers 500 → the alert `Your last changes are not saved, so nothing was made. …` and no POST;
    - going to step 2 during the run and the answer arriving then → step 2 stays current, step 4 is enabled with `Version 1 of 1 · Storyboard`; back on step 3 the outcome is shown;
    - *Create animated draft* posts `mode: 'animated'` and, kept, opens step 4.
  - `components/create/__tests__/storyboard-studio.test.ts` (change): the step-3 and step-4 button rules replace "steps 3 and 4 are disabled"; `initialStep 4` on a doc without versions shows step 3 (URL `step=3`).
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: *User experience*: "Steps 3 and 4 are shown but disabled …" becomes "Step 4 opens once a version exists."; Step 3 bullets: the autosave is sent before a run, and a run does not start while the last change is not saved; progress: the model answers the whole story at once, so the studio shows the time since the press and the scenes waiting, then the answers (with their faults) and the key frames of each scene; a kept run opens step 4 (when the author is still on step 3); errors are shown as the route says them; FR-SB-007 `Done` is set in P4.6.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass. By hand on `pnpm dev:story` **without pressing a create button on a paid model**: step 3 shows both cards with their estimates; a storyboard without words shows the problem and disabled buttons.
- Parallel: no

### [x] P4.3 Step 4: the storyboard sheet, grid and key visuals

- Files:
  - `apps/story/src/components/create/storyboard-view.ts`, `key-visual-still.ts`, `use-storyboard-version.ts` (create): Design § Step 4.
  - `apps/story/src/components/create/ReviewStep.tsx` (replace the placeholder), `VersionBar.tsx`, `StoryboardBoard.tsx`, `FrameStill.tsx`, `KeyVisualsStrip.tsx`, `SceneRows.tsx`, `FrameRow.tsx`, `FrameGrid.tsx` (create): Design § Step 4. For an `animated` version this step shows only `VersionBar` and the line `An animated draft.` (P4.4 adds the player).
- Tests:
  - `components/create/__tests__/storyboard-view.test.ts` (the parcel fixture through `assembleKeyFrames`): `storyboardView` gives two scenes, `In the warehouse` (1.1, 1.2) and `On the road` (2.1, 2.2); 1.1 is first, hint null, segments `[{ 1, 'Every order starts in our warehouse.' }]`; 1.2's hint words `build`, keeps `['title', 'The warehouse']`; 2.2's `hintWords` `move + count`; the frames' `seconds` rise strictly and each equals `stopTime` of its beat; the key visual `parcel` has `frameLabels` `['1.2', '2.1', '2.2']`; `sheetOfVersion(project, JSON.stringify(answer))` deep-equals the assembly's sheet; with `null` and with `'not json'` → the same rows with every hint null and no key visuals; `segmentRange` `[]` → `''`, one → `s3`, two → `s3–s4`; a segment id not of the form `s<n>` takes its position; `versionMeta` of a version made by GPT-6.2 Sol in 2 answers, 41 s, $0.04, 0 faults → `GPT-6.2 Sol · 2 answers · 41 s · $0.04 · no faults left`; one answer and 1 fault → `… · 1 answer · … · 1 fault left`; `costUsd null` leaves the cost out; made by agent → `GPT-6.2 Sol (agent) · …`.
  - `components/create/__tests__/key-visual-still.test.ts`: `keyVisualCamera` of `parcel` in `p2` has the frame's ratio (within 1e-9), is centred on the box and holds the box grown by 15 % of its larger side; a box 100 × 400 at (0, 0) in a 1920 × 1080 frame → height 520, width 520 × 16 / 9, centre (50, 200); a box 400 × 100 → width 520, height 520 × 9 / 16; an unseen element, a missing element, an unknown snapshot and an element with `parentId` → null; `keyVisualProject` changes only that snapshot's camera (the others deep-equal) and the input deep-equals a copy taken before.
  - `components/create/__tests__/review-step.test.ts` (`ReviewStep` alone with `fakeApi` for `GET /api/storyboards/<id>/versions/<v>`, the parcel version as JSON; `ResizeObserver` stubbed): `Loading the version…` then the board; viewing v1 of two versions → `Version 1 of 2`, the select lists `v2 · Animated draft · …` then `v1 · Storyboard · … (current)`; the meta line; the key-visuals section with *The warehouse* and *The parcel*, their roles, `in frames 1.2, 2.1, 2.2`, and an image `Close-up of The parcel` that holds a stage; scene sections `Scene 1 · In the warehouse` and `Scene 2 · On the road` with four rows; row 1.1 says `Start of the story`; row 1.2 `build · The warehouse makes room and the parcel appears beside it.` and `keeps: title, The warehouse`; each row's image `Frame 1.2 A parcel leaves the shelf` holds `data-testid="stage"`; *Grid* (`aria-pressed` moves) shows the list `Key frames` with four items and no hint text, *Sheet* brings the rows back; choosing `v2` calls `onView('v2')` and sends no PUT or POST; a 500 on the GET shows the route's text and *Try again* fetches again; `project: null` → `This version has no pictures.`; an `animated` version shows `An animated draft.` and no key visuals.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`, Step 4: the sheet (picture | the words with their segment numbers | the hint: its words, its sentence, what it keeps by key-visual name; the first frame "Start of the story"), the grid, the key-visuals strip with a close-up of each and the frames it is in; the version picker shows any version without changing the current one (*Restore* comes with P5); the wireframe's header line keeps *Compare* marked for P5.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass. By hand: step 4 of a storyboard with a version (seeded as in P4.6) shows the strip, the rows and the grid.
- Parallel: no

### [x] P4.4 Rough play and the animated draft in the player

- Files:
  - `apps/story/src/components/create/RoughPlay.tsx`, `AnimatedDraftView.tsx` (create): Design § Rough play and the animated draft.
  - `apps/story/src/components/create/StoryboardBoard.tsx` (change): the *Rough play* toggle (in the `VersionBar` children) and `RoughPlay` above the key visuals.
  - `apps/story/src/components/create/ReviewStep.tsx` (change): `animated` → `AnimatedDraftView`.
- Tests:
  - `components/create/__tests__/review-step.test.ts` (extend): *Rough play* is `aria-pressed="false"` at first and no player shows; pressed → the section `Rough play` with its line and a `Play` button, the stage drawn in the version's theme (a project made with `withThemePreset(…, 'daylight')`: the stage's background is the daylight background); pressed again → gone; the only fetch while playing is the version GET (no call to `/api/storyboard-agent` or any agent route: AC-SB-004-1 in the UI); pressing `Play` turns it into `Pause` (the story plays); an `animated` version shows the `Animated draft` section with a `Play` button at once, without key visuals and without the *Sheet*/*Grid* toggle (AC-SB-006-1).
  - `components/create/__tests__/create-step.test.ts` (extend): after *Create animated draft* is kept, step 4 shows the `Animated draft` section with a `Play` button (the version GET stubbed).
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: Step 4: *Rough play* plays the kept project with the moves code made from the hints (no model call), in the player of the app; an animated draft opens in the same player.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass. By hand: *Rough play* plays the seeded storyboard start to end with Play all, and steps frame by frame with the arrows.
- Parallel: no

### [x] P4.5 Long pastes in scene fields

- Files:
  - `apps/story/src/components/create/paste-fit.ts` (create): `COUNTER_SHARE`, `PasteFit`, `fitPaste`, `showsCounter`, `counterText`, `cutNote` (Design § Long pastes in scene fields).
  - `apps/story/src/components/create/LimitedField.tsx` (create): Design.
  - `apps/story/src/components/create/SceneCard.tsx` (change): *Title*, *What it shows* and *Speech* are `LimitedField`s with `SCENE_LIMITS.title`, `.shows`, `.speech`; labels, placeholders, rows, `data-field="title"` and the "Never spoken." hint unchanged.
- Tests:
  - `components/create/__tests__/paste-fit.test.ts`: a paste that fits → `cut: 0`, the text inserted at the selection; into a selection (replacing 5 characters) the room counts the selection; `'abc'` + paste `'defgh'` at the end with limit 5 → `'abcde'`, caret 5, `cut: 3`; a paste in the middle keeps the text after the caret; a field already at the limit → nothing inserted, `cut` = the paste's length; an emoji (surrogate pair) at the boundary is not split (the room shrinks by one and `cut` counts it); `showsCounter` false at 179 of 200, true at 180; `counterText(18000, 20000)` `18,000 / 20,000`; `cutNote(20000, 1234)` and `cutNote(200, 1)` (singular "character was") exact sentences.
  - `components/create/__tests__/limited-field.test.ts` (`user-event`, a harness holding the value): pasting 25 characters into an empty field with limit 20 → the field holds the first 20, `onChange` called once with them, the note `The paste was cut at the limit of 20 characters: 5 characters were left out.` in a `role="status"` element; typing one more character afterwards clears the note; a paste that fits → no note, the browser's own insert (the event is not prevented); typing up to 17 of 20 shows no counter, 18 shows `18 / 20`; the textarea variant behaves the same; `maxLength` stays on the field.
  - `components/create/__tests__/scenes-step.test.ts` (extend): pasting a speech of 20 010 characters into scene 1 → the speech is 20 000 characters, the note says 10 characters were left out, and the counter reads `20,000 / 20,000`; a short speech shows no counter; the title field at 190 characters shows `190 / 200`.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`, Step 2: after "Typing stops at the limits …": "A counter shows when a field is near its limit. Words are never cut silently: a paste longer than the room left is cut at the limit, and a note says how many characters were left out."
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass; the P2 tests of step 2 pass unchanged. By hand (in the P4.6 walk-through): paste a text longer than 20 000 characters into a speech: the note and the counter show; type one character: the note goes.
- Parallel: no (P4.6 walks through it)

### [x] P4.6 Preview in the browser pane, then the docs and statuses

- Files: only fixes found in the preview (each named in the commit body), and the docs below.
- Preview (before the commit; no paid model call): start the launch configuration `story` (port 3001; `story-3011` when 3001 is taken) from this worktree and open `/create` in the browser pane.
  1. *New storyboard* "Parcel preview"; step 2: *Paste a whole script* with this text, *Read into scenes* (two scenes):
     ```
     # In the warehouse
     > Where an order starts and its parcel is packed.
     Every order starts in our warehouse. Within an hour, a parcel leaves the shelf.

     # On the road
     > The parcel travels to the customer, nearly always by the next day.
     It travels to the customer's door. Ninety-eight of a hundred arrive the next day.
     ```
     Then the long paste (P4.5): add a third scene, paste a text of more than 20 000 characters into its speech (made in the scratchpad, e.g. one sentence repeated): the speech holds 20 000, the counter reads `20,000 / 20,000`, the note names the characters left out; type a character: the note goes; delete the third scene.
  2. Step 3: both cards and their estimates (key frames "not measured yet"; the animated draft from measured runs or, without an OpenAI key, as the default model gives). Under step 1 *Advanced*, choose the Ollama model; on step 3 press *Create storyboard* once: with no Ollama server the route's error shows and nothing is kept; with one running, a free local run goes through (wait for it). Never press with a paid model.
  3. Seed versions without a model: print the fixture answer with `pnpm --filter @visual-flow/story exec tsx -e "import { KEY_FRAMES_FIXTURES } from '@visual-flow/story-core'; console.log(JSON.stringify(KEY_FRAMES_FIXTURES.parcel.answer))"` into a file in the session scratchpad, then `POST /api/storyboard-agent` `{ "mode": "key-frames", "run": "answers", "storyboardId": "<id>", "answers": ["<that JSON as a string>"], "source": "fixture" }` (kept as v1, `made: agent`); then read `GET /api/storyboards/<id>/versions/v1` and `POST /api/storyboards/<id>/versions` `{ "mode": "animated", "input": { …v1's input, "format": "v3" }, "answer": <v1's answer>, "project": <v1's project>, "costUsd": null, "seconds": 0 }` (v2; a stand-in to see the player path).
  4. Reload `/create?id=<id>&step=4`: v2 (animated) plays in the player; pick v1 in *Version*: the key-visuals strip with close-ups, the sheet rows with words and hints, *Grid*, *Rough play* start to end; the current version stays v2 (`storyboard.json`).
  5. The browser console shows no errors or React warnings; with the network list (`read_network_requests`, filter `/api/`) check that no PUT carries `currentVersionId` and that viewing versions sends only GETs.
  Screenshots: step 3 (both cards), step 4 sheet, step 4 grid, *Rough play*, the animated draft. Then remove the storyboards made in the preview (`apps/story/storyboards/parcel-preview-*`, git-ignored) and stop the server.
- Tests: none new unless a preview fix needs one (then in the file of the component fixed).
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: US-SB-001 `Done` (AC-SB-001-3 by the P3 route test "animated, inline with daylight and lora", AC-SB-001-4 by `theme-presets.test.ts` "holds the contrast rules"); US-SB-004 `Done`; US-SB-006 `Done`; US-SB-003 stays `InProgress` (AC-SB-003-5 and -6 come with the P6 round); FR-SB-005 `Done`, FR-SB-007 `Done`; the *Code* table: a row *Create and review (P4)* with `components/create/` (`CreateStep`, `CreateProgress`, `ReviewStep`, `StoryboardBoard`, `KeyVisualsStrip`, `SceneRows`, `FrameRow`, `FrameGrid`, `RoughPlay`, `AnimatedDraftView`; `create-outcome.ts`, `storyboard-view.ts`, `key-visual-still.ts`, `use-create-run.ts`, `use-estimates.ts`, `use-storyboard-version.ts`; `LimitedField`, `paste-fit.ts` for long pastes in step 2), `lib/storyboard-estimate.ts`, `lib/server/storyboard-estimate.ts`, `app/api/storyboards/[id]/estimate/`.
  - `AGENTS.md`, Feature map row *Story storyboard studio*: status text adds "P4 built: step 3 (*Create storyboard*, *Create animated draft*, estimates, progress) and step 4 (sheet, grid, key visuals, *Rough play*, the animated draft in the player)"; code column: the P4 paths above; tests column: `lib/__tests__/storyboard-estimate.test.ts`, `lib/server/__tests__/storyboard-estimate.test.ts`, `app/api/storyboards/__tests__/estimate.test.ts` (and `components/create/__tests__/` already listed).
  - `docs/product-modules/story/README.md`: the Storyboard studio row stays `InProgress` (check only).
- Acceptance: `pnpm check` passes; the screenshots are shown to the lead; the walk-through's points hold; `git status` shows nothing under `apps/story/storyboards/`.
- Parallel: no

## Risks and edge cases

- **No streaming.** The route answers once, after up to three answers. The studio shows time since the press, the scenes waiting and the estimate, and the per-scene result only after the answer; it never pretends a scene is done before it is. Streaming per scene would need the route to answer in parts; not in this plan.
- **Leaving during a run.** The request goes on in the dev server and keeps its version if it builds a project; the studio ignores the answer after unmount, and the version shows on the next open (step 4 becomes available). The author is not warned on leave, since nothing is lost. Not verified for a production host (the studio is development-only).
- **Estimates are rough.** The animated basis is five GPT-6.2 Sol runs (one story with 13 segments took three answers and $0.45, far above its "one answer" figure; "up to" covers retries but not unusually long answers). Key frames are not measured until a storyboard is made or P6 fills `ESTIMATE_BASIS['key-frames']`; the lead adds that to P6's steps. Time is only given for the measured model. Cached input is ignored, so "up to" is an upper bound.
- **Doc and run disagree.** The run uses the saved doc; the studio flushes first and refuses to run with an unsaved edit. Edits made during a run are kept locally and saved after (`adopt` keeps the local edit), but the version was made from the doc as it was at the press.
- **Version view is not *Restore*.** Picking a version only shows it; the current version (and what P5 will update) is unchanged. A test asserts no PUT or POST.
- **Stored layout only.** The studio plays and draws the stored project (laid out on the server with the estimate measurer in the doc's font), not a browser-measured layout (`layoutAnswer` of TM): a key-frames answer is not a plain v3 answer and the theme is applied after assembly. Small text drift is possible; the TM plan's drift check page applies.
- **`StoryViewer` keys.** The player listens to arrow keys and Space on the window while mounted; step 4 has no text fields in P4 (P5 adds notes; the viewer already ignores keys in inputs).
- **Many stills.** A storyboard of up to 80 segments can have dozens of frames, each a `Stage`; the sheet, grid and strip draw them all (as the lab's sheet does). If the preview shows it slow, the fix is to draw only the chosen view (already so: Sheet or Grid, never both).
- **Close-ups of key visuals** crop the frame on the element's box; other elements near it show too. A key visual that is a child element or unseen gets no close-up (its name and frames still show).
- **Long pastes (P4.5)**: only the paste is handled; a drop of text onto a field or an input method that inserts more than the room still meets the browser's `maxLength` (rare; the counter at the limit shows it). The note counts UTF-16 code units, as `maxLength` does, so an emoji counts two.
- **P5 boundaries.** `ReviewStep`, `VersionBar` and `FrameRow` are where P5 adds *Approve*, notes, *Compare* and *Restore*; their props are kept small so P5 extends them rather than replacing them.

## Deviations from the master plan

Approved by the product owner, 2026-12-19: "P4 approved as planned; PL1: count and note".

1. **Six steps instead of four.** P4.1 is split: P4.1 (estimates and the studio's calls, server and client) and P4.2 (step 3 UI); P4.2 (sheet) becomes P4.3, P4.3 (*Rough play*) becomes P4.4 and also opens the animated draft in the player; P4.5 is new (PL1, item 8); the master plan's P4.4 (preview, component tests) becomes P4.6, with component tests written in each step.
2. **New read-only route `GET /api/storyboards/<id>/estimate`** (`lib/server/storyboard-estimate.ts`): estimates need the catalog's prices and the real prompt, both on the server, and the same route tells before the press why a run cannot start (no words, too long, a provider without key). `ESTIMATE_BASIS.animated` holds measured numbers (cited); `ESTIMATE_BASIS['key-frames']` is null until measured, and P6 should fill it (for the lead to add to P6).
3. **Progress per scene is shown after the answer**, with the wait shown as time and scenes waiting (the route is synchronous; no streaming is added).
4. **The animated draft goes through `/api/storyboard-agent` mode `animated`** (built in P3), not `/api/v3-agent`; it "opens in the player" as the studio's step 4 with `StoryViewer`, the player component of `/` (whose page only plays demo stories).
5. **`StoryboardFrame` and `StoryboardSheet` are not reused as components**: they are bound to the lab's review model (sections, verdicts, comments) and to test-run sets. The studio reuses their still rendering (`Stage` at the frame's stop time with `wholeText`, the `storyboard-still` class) in `FrameStill`; the key-visuals strip adds close-ups made by a camera on the element (`key-visual-still.ts`).
6. **A view-only version picker in step 4**, so the animated draft and the storyboard of one storyboard can both be seen; *Compare* and *Restore* stay in P5.
7. **Small changes to P1–P3 code**: `STORYBOARD_MODES`/`StoryboardMode` move to `lib/storyboard-doc.ts` (re-exported by `storyboard-run.ts`), `storyboardVersionSchema` is exported, `useStoryboard` gains `adopt` and `hasUnsaved`, `OpenStep` gives way to `StudioStep`, the nav buttons move to `StepNav`.
8. **Plan finding PL1 from P2 is fixed here (P4.5), product owner's choice "count and note"**: step 2's scene fields (title, what it shows, speech) show an `n / limit` counter from 90 % of their limit, and a paste longer than the room left is cut at the limit by the studio with a note that says how many characters were left out, instead of the browser cutting it silently. It touches `SceneCard` (P2's step 2), outside the master plan's P4 lines.
9. **`useEstimates` also refreshes on every entry to step 3** (`entries`), not only on `run.kept`. **Files not in the Steps**: `StudioWorkspace.tsx`, `ViewToggle.tsx`, `use-elapsed.ts`, `BoardControls.tsx` (the version bar stays mounted while a version loads, so `ReviewStep` owns the sheet/grid and rough-play state), `create-progress.test.ts`.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (opus)

Round 1 (opus): blocking B1 (cut paste not normalised: CR in textarea state, line breaks lost in the title) fixed; nits 1–6, 8–11 fixed; nit 7 (several components per file, two functions over 50 lines) left. Fix commit: 09a63f4.

### Round 2 (opus, ace058e..09a63f4)

Round 2 (opus, ace058e..09a63f4): no blocking; leftovers (local cost after a run, phase-file record, empty live region gap) fixed in the next commit.

### Preview (lead), 2026-12-19, P4.6

- Step 2: the two-scene script pasted read into two scenes; a 21,580-character paste into a third scene's speech held 20,000, counter `20,000 / 20,000`, note "...1,580 characters were left out."; Backspace cleared the note. **Fixed:** the field's accessible name included the counter and the note (they sat inside its `<label>`): `LimitedField` now takes `label` as `aria-label` and points `aria-describedby` at the counter; `SceneCard` passes it; test in `limited-field.test.ts`.
- The browser pane answers `confirm()` with Cancel, so *Delete scene* could not be walked by hand; the third scene was removed through the API. Step 3 with the 20,000-character scene refused to run ("too long for one run: at most 80 speech segments...") and disabled both buttons.
- Step 3 with two scenes: both cards; *Create storyboard* "Time and cost not measured yet: the first run shows them."; *Create animated draft* "under $0.01 ... From measured runs of GPT-6.2 Sol, for 4 segments; prices of GPT-6 Luna." No create button was pressed (the Ollama press was skipped to avoid any risk of a paid call).
- Seeded v1 (key-frames, from the parcel fixture through `run: "answers"`) and v2 (animated stand-in via the versions route). Step 4: v2 plays in the player; v1 shows the key-visuals strip with close-ups, the sheet rows (picture, words with segment numbers, hint with move words and keeps), *Grid*, and *Rough play* with captions and the storyline strip. The current version stayed v2. Viewing versions sent only GETs. No console errors from the studio page (only HMR websocket noise and an existing hydration mismatch in the Player page's FontPicker at `/`, not the studio).
- Nits left for later: the version select's accessible name is its selected option, not "Version"; each sheet row prints the segment number twice ("s1" line and "s1" before the words); `keeps` mixes a raw element id ("title") with key-visual names; the stepper's step-4 summary names the current version even while another is viewed.
