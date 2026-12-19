# P1 — Settings, presets and the storyboard document

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

P1 lays the data under the Storyboard studio, with no UI and no model call: the six colour themes, the style and pace presets the author picks (and may edit), the guide that reads them, the **storyboard document** (settings, scenes, versions, notes) and its storage as files behind an API. P2 (create page) builds the UI on it; P3 (key-frames mode) and P4 (create actions) send its settings to the model and apply its theme and font to what comes back.

What it must follow:
- Product doc: [storyboard-studio.md](../../storyboard-studio.md), Step 1 table, US-SB-001 (AC-SB-001-1 to 4), US-SB-002 (AC-SB-002-2, -3; -4 is P2's autosave on this API). Decision record: [ADR-010](../../../../technical-architecture/adr-010-key-frames-first.md) ("a storyboard is a document of its own … kept as files, not a project: projects are made from its versions").
- Decisions of the master plan: storyboards are git-ignored files under `apps/story/storyboards/<id>/`, written through an API route; "key visuals"; actions *Create storyboard* / *Create animated draft*.
- Rules: root `AGENTS.md` (coding standards, Zod at boundaries, no `any`, immutable updates, files under 800 lines, API errors `{ error }` without internals), `packages/story-core/AGENTS.md` (no Node or DOM in `src/`, everything public through `src/index.ts`, tests in `src/__tests__/`, pure functions).
- Patterns to copy: `apps/story/src/lib/server/scripts-store.ts` (name regex, ENOENT vs. other errors, per-name queue on `globalThis`, rename retry on Windows), `apps/story/src/app/api/scripts/route.ts` and its test (`devOnly`, generic 500 messages, store mocked), `apps/story/src/lib/server/__tests__/voice-store.test.ts` (store tests in a temp folder by mocking `process.cwd()`), `app/api/use-cases/v2/[id]/route.ts` (Next 16 dynamic params are a `Promise`).

What earlier phases left: P0 wrote the docs only (product doc, ADR-010, roadmap, Feature map row with "planned" paths). No code exists for the studio yet.

What exists and is reused (verified):
- `packages/story-core/src/theme.ts`: `DEFAULT_PALETTE` (8 tone roles), `DEFAULT_BACKGROUND = '#0b1220'`, `stageBackground`, `stageLook` (light from relative luminance 0.18). `relativeLuminance` in `maps/colors.ts` (exported). `fonts.ts`: `FONT_IDS`, `FontId`, `withFont(project, id)`. `types.ts`: `Theme { palette, background?, font? }`, `ToneRole`, `TONE_ROLES`.
- `apps/story/src/components/theme.ts`: `INK` (`dark.strong '#f8fafc'`, `light.strong '#0f172a'`) and `stageInk(project)`: the colour of words on the stage.
- `apps/story/src/lib/server/mixed-guide.ts`: `GUIDE_PARTS`, `GuideSettings`, `DEFAULT_GUIDE_SETTINGS` (pace `calm`, kept for the runners), `composeL0Guide(core, parts, author?)`, `readGuideParts(settings)`; parts in `apps/story/mixed/l0/parts/{style,pace,colours}/*.md`; both cores (`mixed/l0/core.md` line 45, `mixed/v3/core.md` line 176) carry the same fixed sentence "An element has an `id` … The stage is dark navy; words are drawn light unless …". `v3-guide.ts` `loadV3Guide`. `agent-fields.ts` `guideSettingsField` (used by `/api/v3-agent` and `/api/mixed-agent`).
- `apps/story/src/lib/generation-input.ts` (`generationInputSchema`, `promptRecordSchema`; params already carry an optional own `text`) and `lib/server/generation-input.ts` (`v3Input`, `authorNotes`).
- `packages/story-core/src/voice/scene-notes.ts` (`scenePlan(text, split)`, `SceneNote`), `voice/narration.ts` (`splitSegments`), `speech.ts` (`estimateSpeechSeconds(text, { minSeconds })`, 150 words a minute). `apps/story/src/lib/narration.ts` (`MAX_SCRIPT_WORDS = 360`).

## Design

### Data flow

```
StoryboardDoc.settings ──guideRequestOf()──▶ route body `guide` (P3/P4) ──▶ readGuideParts() ──▶ composeL0Guide()
        │                                                                     style/pace: own text or part file
        │                                                                     {{COLOURS}}: colours part + theme rule
        │                                                                     {{STAGE}}: tones and stage of the theme
        │                                                                     {{AUTHOR}}: goal, then author notes
        └── themeId, font ──▶ after assembly (P3/P4): withThemePreset(project, id) then withFont(project, font)
StoryboardDoc.scenes ──storyboardPlan()──▶ { segments, scenes: SceneNote[], problems } ──▶ route body (P3/P4)
```

**Colours are applied by code.** When a theme is chosen, code sets `project.theme.palette` (all eight roles) and `project.theme.background` after assembly; the guide tells the model the stage's look, the tones and what each means, and not to write a `palette` (one it writes anyway is replaced). With *Let the model choose* (`'model'`) nothing is overridden: the answer's `palette` is used and the stage stays the default dark one, as today. The font is set by `withFont` (exists). So the theme and font of every frame are the author's (AC-SB-001-3) and a light theme gives dark words (AC-SB-001-4, through `stageLook`).

### P1.1 — theme presets (`packages/story-core/src/theme-presets.ts`)

```ts
export const THEME_PRESET_IDS = ['midnight', 'daylight', 'slate', 'ocean', 'forest', 'sunset'] as const;
export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];
/** The tones that carry a colour of their own; `surface` (paper) and `ink` (words on paper) are the other two roles. */
export type ColourTone = Exclude<ToneRole, 'surface' | 'ink'>;
export const COLOUR_TONES: readonly ColourTone[] = ['primary', 'accent', 'neutral', 'positive', 'warning', 'negative'];

export interface ThemePreset {
  id: ThemePresetId;
  title: string;          // 'Midnight'
  description: string;    // one line, shown under the swatch
  background: string;     // '#rrggbb', lower case
  palette: Readonly<Record<ToneRole, string>>;   // all eight roles, '#rrggbb' lower case
  /** Plain colour words of the tones, for the guide: primary 'blue'. */
  colourWords: Readonly<Record<ColourTone, string>>;
  /** The stage in words, for the guide: 'dark navy'. */
  stageWords: string;
}
export const THEME_PRESETS: Readonly<Record<ThemePresetId, ThemePreset>>;
export const DEFAULT_THEME_PRESET: ThemePresetId = 'midnight';
export function isThemePresetId(value: unknown): value is ThemePresetId;
/** The preset as a project theme: `{ palette: { ...all eight }, background }` (a new object each call; no font). */
export function themeOfPreset(id: ThemePresetId): Theme;
/** The project drawn in the preset: palette (all eight roles, the old palette replaced) and background set, font kept. `null`: the project as it is (the model's palette). Never mutates. */
export function withThemePreset(project: Project, id: ThemePresetId | null): Project;
/** WCAG contrast ratio of two `#rrggbb` colours, 1 to 21 (uses `relativeLuminance`). */
export function contrastRatio(a: string, b: string): number;
```

The six presets (contrast computed; the tests below hold for every one):

| id | title | look | background | primary | accent | neutral | surface | ink | positive | warning | negative |
|---|---|---|---|---|---|---|---|---|---|---|---|
| midnight | Midnight | dark | `DEFAULT_BACKGROUND` | `DEFAULT_PALETTE` (spread, unchanged) | | | | | | | |
| daylight | Daylight | light | #f8fafc | #2563eb | #7c3aed | #64748b | #ffffff | #0f172a | #059669 | #d97706 | #dc2626 |
| slate | Slate | dark | #1f2937 | #3b82f6 | #14b8a6 | #6b7280 | #f9fafb | #111827 | #10b981 | #f59e0b | #ef4444 |
| ocean | Ocean | dark | #082f49 | #0284c7 | #2dd4bf | #64748b | #f0f9ff | #0c4a6e | #10b981 | #fbbf24 | #f43f5e |
| forest | Forest | dark | #0c1f17 | #0d9488 | #facc15 | #78716c | #f7fee7 | #1a2e05 | #22c55e | #f97316 | #ef4444 |
| sunset | Sunset | light | #fff7ed | #ea580c | #be185d | #78716c | #ffffff | #1c1917 | #15803d | #ca8a04 | #b91c1c |

| id | description | stageWords | colourWords (primary, accent, neutral, positive, warning, negative) |
|---|---|---|---|
| midnight | The dark navy stage of every story so far, with blue and amber. | dark navy | blue, amber, slate grey, green, orange, red |
| daylight | A light stage with crisp blue and violet, for bright rooms and print. | near white | blue, violet, grey, green, orange, red |
| slate | A sober dark grey stage with blue and teal. | dark grey | blue, teal, grey, green, amber, red |
| ocean | A deep sea-blue stage with sky blue and aqua. | deep sea blue | sky blue, aqua, grey, green, yellow, rose |
| forest | A deep green stage with teal and yellow. | deep green | teal, yellow, warm grey, green, orange, red |
| sunset | A warm cream stage with orange and magenta. | warm cream | orange, magenta, warm grey, green, ochre, red |

"look" is not a field: it is what `stageLook({ theme: themeOfPreset(id) })` gives, asserted in the tests.

### P1.2 — style and pace presets, the guide

**Catalogue, client-safe** (`apps/story/src/lib/guide-presets.ts`, no Node imports; P2 shows it):

```ts
export const STYLE_IDS = ['business', 'explainer', 'editorial', 'data-story'] as const;
export type StylePresetId = (typeof STYLE_IDS)[number];
export const PACE_IDS = ['calm', 'lively', 'by-content'] as const;   // same order as today's GUIDE_PARTS.pace
export type PacePresetId = (typeof PACE_IDS)[number];
export interface GuidePreset<Id extends string> { id: Id; title: string; description: string }
export const STYLE_PRESETS: readonly GuidePreset<StylePresetId>[];   // shown in this order
export const PACE_PRESETS: readonly GuidePreset<PacePresetId>[];     // shown in this order: calm, by-content, lively
export const PART_TEXT_LIMIT = 4000;   // characters of an own style or pace text
export const GOAL_FIELD_LIMIT = 300;   // characters of one goal field
export interface StoryGoal { audience: string; takeaway: string; purpose: string }   // '' = not given
export const EMPTY_GOAL: StoryGoal;
/** 'Audience: …', 'The one takeaway: …', 'What it is for: …' for the fields that are not blank, trimmed, in this order. */
export function goalLines(goal: StoryGoal | undefined): string[];
/** What a request to an agent route says about the guide (the `guide` body field, P3/P4). */
export interface GuideRequest {
  style: StylePresetId;
  pace: PacePresetId;
  /** The author's own text of the style part; replaces the part file's text. */
  styleText?: string;
  paceText?: string;
  /** Given only when one of its fields is not blank. */
  goal?: StoryGoal;
  /** Omitted: the model chooses the palette (today). */
  theme?: ThemePresetId;
}
```

| id | title | description |
|---|---|---|
| business | Business presentation | Clean shapes and icons, a few colours, one idea per picture. |
| explainer | Explainer | Friendly and clear, with drawn objects that show how a thing works. |
| editorial | Editorial | Calm and type-led: large words, few shapes, lots of space. |
| data-story | Data story | Numbers and charts lead every picture. |
| calm | Calm | Quiet motion: only what the line is about moves. |
| by-content | Balanced | Calm for figures and status, lively for change and flow, chosen per scene. |
| lively | Lively | Every picture grows out of the one before; things arrive one after another. |

**Server side** (`apps/story/src/lib/server/mixed-guide.ts`):

```ts
export const GUIDE_PARTS = { style: STYLE_IDS, pace: PACE_IDS, colours: ['default'] } as const;
export interface GuideSettings extends GuideRequest {
  colours: (typeof GUIDE_PARTS.colours)[number];
  /** Notes of the author (a user or a team) that apply to every story they make. */
  author?: string;
}
export const DEFAULT_GUIDE_SETTINGS: GuideSettings = { style: 'business', pace: 'calm', colours: 'default' };   // unchanged
export interface GuideTexts { style: string; pace: string; colours: string; stage?: string }
/** Fills {{STYLE}} {{PACE}} {{COLOURS}} {{STAGE}} {{AUTHOR}} in one pass (one regex, a function replacer): inserted text is never read again for slots, and `$` in it is kept as written. `stage` omitted: `stageText()`. */
export function composeL0Guide(core: string, parts: GuideTexts, author?: string, goal?: StoryGoal): string;
/** The texts a run chose: own text when given (trimmed, not blank) else the part file; colours via `coloursText`, stage via `stageText`. A part file is read only when it is used. */
export async function readGuideParts(settings: GuideSettings): Promise<Required<GuideTexts>>;
/** The text of one part file, as the author sees it under *Customise* (P1.4's presets route). */
export async function readPartText(slot: 'style' | 'pace', id: StylePresetId | PacePresetId): Promise<string>;
```

`{{AUTHOR}}` becomes the goal section (when `goalLines(goal)` is not empty) followed by the author-notes section (as today, unchanged text):

```
## The goal of this story

The author's goal. Every picture serves it: show what this audience needs in order to take this away.

- Audience: <audience>
- The one takeaway: <takeaway>
- What it is for: <purpose>

```

**Theme in the guide** (`apps/story/src/lib/server/guide-theme.ts`, pure):

```ts
export const TONE_MEANINGS: Readonly<Record<ColourTone, string>> = {
  primary: 'the main colour: what the story is about',
  accent: 'what to look at now: one highlight',
  neutral: 'not the point: context, what is done or set aside',
  positive: 'a success, a gain, done',
  warning: 'at risk, waiting, needs care',
  negative: 'a problem, a loss, a failure',
};
/** The {{STAGE}} slot. No theme: the sentence the cores carry today, word for word. */
export function stageText(theme?: ThemePresetId): string;
/** The {{COLOURS}} slot: the colours part, trimmed; with a theme, one more bullet (below). */
export function coloursText(part: string, theme?: ThemePresetId): string;
```

- `stageText()` = exactly the sentence now on `mixed/v3/core.md` line 176 (identical to `mixed/l0/core.md` line 45), moved into code: ``An element has an `id`, a `content`, an optional `tone` (`primary` blue, `accent` violet, `positive` green, `warning` amber, `negative` red, `neutral` grey, `ink`) and an optional `look`. The stage is dark navy; words are drawn light unless a text says `"tone": "dark"` (for words on light paper or a light drawing).``
- `stageText(id)` = ``An element has an `id`, a `content`, an optional `tone` and an optional `look`. The tones are the colours of the author's theme, *<title>*: `primary` <word> (<meaning>), `accent` <word> (<meaning>), `positive` …, `warning` …, `negative` …, `neutral` …, and `surface` and `ink`, the paper and the words and lines on it.`` + a stage sentence: dark look → ``The stage is <stageWords>; words are drawn light unless a text says `"tone": "dark"` (for words on light paper or a light drawing).`` light look → ``The stage is <stageWords>, a light stage: words on it are drawn dark, so a text on the stage needs no `tone`.`` The look comes from `stageLook({ theme: themeOfPreset(id) })`.
- `coloursText(part, id)` = `part.trim()` + `\n- **The colours are the author's theme, *<title>*.** Don't write a \`palette\`: the theme replaces it. Give each element the \`tone\` its meaning asks for, and in a drawing colour with \`tone:<role>\` (as \`"fill": "tone:primary"\`), not with hex values of your own.`

Guide text files:
- `mixed/v3/core.md` line 176 and `mixed/l0/core.md` line 45: the sentence is replaced by `{{STAGE}}` (nothing else on the line changes).
- `mixed/l0/parts/colours/default.md`: speaks in tones, not colour names (a theme may make `primary` orange): `- **Few colours, each with a meaning.** \`negative\` and \`warning\` are a problem, \`positive\` a success, \`neutral\` "not the point". Text stands out clearly from what it lies on.`
- `mixed/l0/parts/style/business.md`: "**Clear.** Dark stage, a few colours …" becomes "**Clear.** A few colours …" (the stage is the theme's now).
- New `style/explainer.md`, `style/editorial.md`, `style/data-story.md` (intent in step P1.2).

**Route field** (`agent-fields.ts`): `guideSettingsField` gains `styleText`, `paceText` (`z.string().trim().min(1).max(PART_TEXT_LIMIT)`), `goal` (`z.strictObject` of three `z.string().trim().max(GOAL_FIELD_LIMIT)`), `theme` (`z.enum(THEME_PRESET_IDS)`), all optional; `style` and `pace` enums follow `GUIDE_PARTS`. Still `.strict()`.

**Version record** (`lib/server/generation-input.ts`): `V3InputArgs.guide` becomes `Partial<Omit<GuideSettings, 'goal'>> & { goal?: StoryGoal }`. Params: `style` and `pace` carry `text` when an own text was given; a `{ name: 'theme', preset: <id> }` param is added after `colours` only when a theme was given. `authorNotes` gains `goal`: one `story` note with `goalLines(goal).join('\n')`, before the style note, only when the lines are not empty.

### P1.3 — the storyboard document

`apps/story/src/lib/storyboard-doc.ts` (client-safe; zod, story-core, `@/lib/generation-input`, `@/lib/guide-presets`):

```ts
export const STORYBOARD_SCHEMA = 1;
/** A slug of up to 40 characters, a dash, 6 hex digits: `q3-review-1a2b3c`. Never `.`, `/`, `\` or a bare word like `nul`. */
export const STORYBOARD_ID = /^[a-z0-9][a-z0-9-]{0,39}-[0-9a-f]{6}$/;
export const SCENE_ID = /^scene-[a-z0-9]{1,32}$/;
export const VERSION_ID = /^v[1-9][0-9]{0,3}$/;
export const VERSION_MODES = ['storyboard', 'animated', 'update'] as const;
export type VersionMode = (typeof VERSION_MODES)[number];
export const NOTE_SCOPES = ['story', 'scene', 'frame', 'key-visual'] as const;   // as a type: StoryboardNoteScope
export const THEME_CHOICE_MODEL = 'model';
export type ThemeChoice = ThemePresetId | typeof THEME_CHOICE_MODEL;

export interface PresetChoice<Id extends string> { presetId: Id; /** Present = custom ("Custom (from Business)"); *Reset* removes it. */ text?: string }
export interface StoryboardSettings {
  goal: StoryGoal;
  style: PresetChoice<StylePresetId>;
  pace: PresetChoice<PacePresetId>;
  themeId: ThemeChoice;
  font: FontId;
  /** The model picked under *Advanced*; null: the route's default. */
  model: { provider: string; model: string } | null;
}
export interface StoryboardScene { id: string; title: string; /** What it shows, never spoken; lines joined by '\n'. */ shows: string; speech: string }
export interface StoryboardVersion {
  id: string;                    // 'v1', 'v2', … assigned by the server
  createdAt: string;             // ISO
  mode: VersionMode;
  /** Only and always for 'update': the version it started from. */
  basedOn?: string;
  input: GenerationInput;        // what it was made from (generationInputSchema)
  answerFile: string;            // `${id}.answer.json`
  projectFile: string | null;    // `${id}.project.json`, null when no project was assembled
  promptFile: string | null;     // `${id}.prompt.json`, null when not kept
  costUsd: number | null;
  seconds: number;
}
export interface StoryboardNote {
  id: string;                    // /^[a-z0-9-]{1,64}$/, made by the client
  scope: StoryboardNoteScope;
  /** Scene id, frame (snapshot) id or key-visual id; omitted for 'story'. */
  target?: string;
  /** The version it was written on. */
  versionId?: string;
  text: string;                  // 1..2000
  at: string;                    // ISO
}
export interface StoryboardDoc {
  schema: typeof STORYBOARD_SCHEMA;
  id: string;
  name: string;                  // 1..120, trimmed
  createdAt: string;
  updatedAt: string;
  settings: StoryboardSettings;
  scenes: StoryboardScene[];     // at most 40; ids unique
  versions: StoryboardVersion[]; // at most 200; ids unique
  /** The version shown in step 4 (*Restore* sets it, P5); null before the first. */
  currentVersionId: string | null;
  notes: StoryboardNote[];       // at most 500
}
/** What PUT may change: the rest (id, createdAt, versions, currentVersionId) is the server's. Changed by the product owner's decision of 2026-12-19 (P1.fix2): `currentVersionId` was in the edit; a late autosave must never undo which version is current. */
export type StoryboardEdit = Pick<StoryboardDoc, 'name' | 'settings' | 'scenes' | 'notes'>;
/** The POST body of a new version; the server gives id, createdAt and file names. */
export interface NewVersion { mode: VersionMode; basedOn?: string; input: GenerationInput; answer: string; project: unknown | null; prompt?: PromptRecord; costUsd: number | null; seconds: number }
export interface StoryboardSummary { id: string; name: string; updatedAt: string; scenes: number; versions: number }

export const storyboardDocSchema: z.ZodType<StoryboardDoc>;   // strict objects throughout
export const storyboardEditSchema: z.ZodType<StoryboardEdit>;
export const newVersionSchema: z.ZodType<NewVersion>;
export const DEFAULT_STORYBOARD_SETTINGS: StoryboardSettings;  // goal EMPTY_GOAL, style business, pace by-content, themeId 'midnight', font 'inter', model null
export function newStoryboard(id: string, name: string, now: Date): StoryboardDoc;  // scenes [], versions [], notes [], currentVersionId null
/** The guide part of an agent request: own texts when set, goal only when not blank, no `theme` for 'model'. */
export function guideRequestOf(settings: StoryboardSettings): GuideRequest;
```

Schema limits: goal fields `max(GOAL_FIELD_LIMIT)` (may be empty); own text `min(1).max(PART_TEXT_LIMIT)`; scene `title` max 200 (may be empty while editing), `shows` max 3000, `speech` max 20000; `model.provider` `/^[a-z][a-z0-9-]{0,31}$/`, `model.model` trimmed 1..120; version `answerFile`/`projectFile`/`promptFile` must equal `${id}.answer.json` / `${id}.project.json` / `${id}.prompt.json` (refine); `basedOn` present iff `mode === 'update'` and names an earlier version; `currentVersionId` null or one of `versions`; ISO times `z.iso.datetime()`. Doc limits are generous so autosave never fails on a long draft; the agent routes keep their own, tighter limits (12 scenes, 80 segments) and P4 says so before *Create*.

`apps/story/src/lib/storyboard-scenes.ts` (client-safe; the scene list as the script text and back):

```ts
/** `scene-` + 8 hex characters from `random()`, tried again while taken. */
export function newSceneId(taken: ReadonlySet<string>, random?: () => string): string;   // default random: globalThis.crypto.randomUUID()
/** The script text: per scene `# <title>`, a `> <line>` per non-blank line of `shows`, then the speech; scenes apart by one blank line; '\n' at the end; '' for no scenes. A blank title is written `Scene <n>`; white space in a title (line breaks too) becomes one space. */
export function scenesToScript(scenes: readonly StoryboardScene[]): string;
/** The scenes of a script in today's format, by `sceneBlocks` (same rules as `scenePlan`). Scene i keeps `keepIds[i]` when given, else gets a new id. */
export function scenesFromScript(text: string, keepIds?: readonly string[], newId?: (taken: ReadonlySet<string>) => string): StoryboardScene[];
/** Words (`/\S+/`), seconds (`estimateSpeechSeconds(speech, { minSeconds: 0 })`) and the speech segments as the engine cuts them (`splitSegments`). */
export function sceneStats(scene: StoryboardScene): { words: number; seconds: number; segments: string[] };
export function storyboardTotals(scenes: readonly StoryboardScene[]): { scenes: number; words: number; seconds: number; isOverVoiceLimit: boolean };   // words > MAX_SCRIPT_WORDS
/** What a route needs: `scenePlan(scenesToScript(scenes), texts)`, its problems plus one per speech line that would be read as a scene line. */
export function storyboardPlan(scenes: readonly StoryboardScene[]): ScenePlan;
```

`scenesFromScript` rules (the same as `scenePlan`, so the plan and the cards never disagree): block 0 is what comes before the first heading. No heading and no `>` line → one scene `Scene 1` with all the text as speech (a blank text → no scenes). Block 0 with `>` lines → it is scene 1, titled `Scene 1`, then a scene per heading. Otherwise block 0's words (when not blank) go in front of the first heading's speech, joined by '\n'. `shows` = the block's non-empty `>` texts joined by '\n'; `speech` = its other lines joined by '\n', trimmed (blank lines inside stay: they are paragraphs). A blank title → `Scene <position>`.

New export in story-core `voice/scene-notes.ts`:

```ts
export interface SceneBlock { title: string; notes: string[]; lines: string[] }
/** The script cut at its `# ` headings: block 0 (title '') holds what comes before the first heading, then one block per heading. `notes`: the text of each `>` line, trimmed ('' for a bare `>`); `lines`: the other lines as written. */
export function sceneBlocks(text: string): SceneBlock[];
```

`scenePlan` is rewritten on top of it (its private `Block` loop goes); its behaviour does not change.

### P1.4 — storage and API

One folder per storyboard, git-ignored (`apps/story/storyboards/` in the root `.gitignore`, beside `apps/story/test-runs/`):

```
apps/story/storyboards/<id>/
  storyboard.json        the StoryboardDoc
  v1.answer.json         the model's answer of version v1, as the text it sent (JSON when a project was built from it)
  v1.project.json        the assembled project (absent when projectFile is null)
  v1.prompt.json         PromptRecord { guideVersion, system, user } (absent when promptFile is null)
  v2.…
```

`apps/story/src/lib/server/storyboards.ts`:

```ts
export type StoryboardWrite<T> = { kind: 'ok'; value: T } | { kind: 'missing' } | { kind: 'unknown-version' };
export async function listStoryboards(): Promise<StoryboardSummary[]>;                    // newest updatedAt first; folders with a bad name or a doc that does not read are skipped; no folder → []
export async function readStoryboard(id: string): Promise<StoryboardDoc | null>;          // bad id or none → null; unreadable or damaged → throws
export async function createStoryboard(name: string, now?: Date, random?: () => string): Promise<StoryboardDoc>;
export async function updateStoryboard(id: string, edit: StoryboardEdit, now?: Date): Promise<StoryboardWrite<StoryboardDoc>>;
export async function addVersion(id: string, version: NewVersion, now?: Date): Promise<StoryboardWrite<{ doc: StoryboardDoc; version: StoryboardVersion }>>;
export async function readVersion(id: string, versionId: string): Promise<{ version: StoryboardVersion; answer: string | null; project: Project | null; prompt: PromptRecord | null } | null>;
```

- The root is `path.join(process.cwd(), 'storyboards')`, computed on each call. Every id is checked against `STORYBOARD_ID` (and version ids against `VERSION_ID`) before any path is joined; file names are made from the version id, never taken from a request.
- New id: slug of the name (lower case, every run of characters outside `[a-z0-9]` → `-`, dashes trimmed at both ends, cut to 40 and trimmed again; empty → `storyboard`) + `-` + the first 6 hex digits of `random()` (default `randomUUID` without dashes). The folder is made with `mkdir` without `recursive` (after the root with `recursive`); `EEXIST` → a new suffix, at most 3 tries, then throw.
- Writes of one storyboard run one after the other in a queue kept on `globalThis` (`Symbol.for('visualstory.storyboard-queues')`, as `inVoiceQueue` in `scripts-store.ts`), so a PUT and a new version never lose each other's change. Each JSON file is written to `<file>.<uuid>.tmp`, then renamed over the old one (retry on `EPERM`/`EBUSY` after 30, 100, 250 ms, as `renameFile` in `scripts-store.ts`; a local copy, `scripts-store.ts` is not touched); the temp file is removed in `finally`.
- `updateStoryboard`: replaces `name`, `settings`, `scenes`, `notes`; keeps `id`, `createdAt`, `versions`, `currentVersionId`; sets `updatedAt`. (Changed by the decision of 2026-12-19, P1.fix2: `currentVersionId` is no longer part of the edit, so a late autosave cannot undo it.)
- `restoreVersion(id, versionId, now?)` (added by P1.fix2): in the same queue, sets `currentVersionId` to a version the document holds, sets `updatedAt`; no such version → `unknown-version`. Only this and `addVersion` change the current version.
- `addVersion`: next id = `v<highest number + 1>`; writes the answer text verbatim, the project (`JSON.stringify(…, null, 2)`) when not null, the prompt when given, then the doc with the version appended, `currentVersionId` = the new id, `updatedAt` = now. `basedOn` that is no version → `unknown-version`.

Routes (all `devOnly()` first, as the lab's; errors `{ error }`; a failing store gives 500 with a fixed sentence, never the error's text):

| Route | Method | Body / answer | Errors |
|---|---|---|---|
| `app/api/storyboards/route.ts` | GET | → `{ storyboards: StoryboardSummary[] }` | 500 "The storyboards could not be read." |
| | POST | `{ name?: string }` (trimmed, 1..120, default "Untitled storyboard") → 201 `{ doc }` | 400 bad body; 500 "The storyboard could not be saved." |
| `app/api/storyboards/[id]/route.ts` | GET | → `{ doc }` | 400 bad id; 404; 500 "The storyboard could not be read." |
| | PUT | `StoryboardEdit` (`storyboardEditSchema`, strict: a body with `currentVersionId` is refused) → `{ doc }` | 400 bad id or body; 404; 500 |
| `/api/storyboards/[id]/restore` (P1.fix2) | POST | `{ versionId }` (`restoreRequestSchema`) → `{ doc }` | 400 bad id or body; 404 no storyboard or version (`No such version.`); 500 |
| `app/api/storyboards/[id]/versions/route.ts` | POST | `NewVersion` (`newVersionSchema`); `project` not null must pass `validateProject` → 201 `{ doc, version }` | 400 bad id or body, "The project is not a valid story: <first issue>", unknown `basedOn`; 404; 500 |
| `app/api/storyboards/[id]/versions/[versionId]/route.ts` | GET | → `{ version, answer, project, prompt }` | 400 bad ids; 404 storyboard or version; 500 |
| `app/api/storyboard-presets/route.ts` | GET | → `{ styles: (GuidePreset & { text })[], paces: (GuidePreset & { text })[] }` in the catalogue's order, `text` from `readPartText` | 500 "The presets could not be read." |

The presets route lives outside `storyboards/` so that no storyboard id can shadow it. Themes need no route: the UI reads `THEME_PRESETS` from story-core.

Out of P1: any UI (P2), any model call or the route that makes versions (P3/P4), deleting a storyboard, approvals (P5 adds them to the doc, additive), the key-frames answer format (P3; it may add a `format` value to `generationInputSchema`, which the doc follows).

## Steps

### [x] P1.1 Theme presets in story-core

- Files:
  - `packages/story-core/src/theme-presets.ts` (create): everything in Design § P1.1, with the two tables as data. `midnight` uses `{ ...DEFAULT_PALETTE }` and `DEFAULT_BACKGROUND` from `./theme`; `contrastRatio` uses `relativeLuminance` from `./maps/colors` (`(lighter + 0.05) / (darker + 0.05)`). `withThemePreset` mirrors `withFont`: `{ ...project, theme: { ...(project.theme ?? { palette: {} }), palette: { ...preset.palette }, background: preset.background } }`.
  - `packages/story-core/src/index.ts` (change): export `THEME_PRESET_IDS`, `THEME_PRESETS`, `DEFAULT_THEME_PRESET`, `COLOUR_TONES`, `isThemePresetId`, `themeOfPreset`, `withThemePreset`, `contrastRatio`; types `ThemePresetId`, `ThemePreset`, `ColourTone` (next to the `./theme` export line).
- Tests:
  - `packages/story-core/src/__tests__/theme-presets.test.ts`: ids in the order above and `THEME_PRESETS` keyed by them, each preset's `id` its key; every palette has all eight `TONE_ROLES`, every colour and background match `/^#[0-9a-f]{6}$/`; `midnight` equals `DEFAULT_PALETTE` and `DEFAULT_BACKGROUND`; `stageLook({ theme: themeOfPreset(id) })` is `light` for daylight and sunset, `dark` for the other four; per preset: `ink` on `surface` ≥ 7, each of the six `COLOUR_TONES` against the background ≥ 2, `primary` against `#ffffff` ≥ 3 (white words on a primary fill), primary, accent, positive, warning and negative are five different colours; title, description (one line, ≤ 100 characters), `stageWords` and all six `colourWords` are not blank; `contrastRatio('#ffffff', '#000000')` ≈ 21 (2 decimals), of a colour with itself 1, symmetric; `withThemePreset`: replaces a palette given before (`{ primary: '#123456' }` gone), sets the background, keeps `font: 'lora'`, makes a theme for a project without one, `null` returns the same object, never mutates its input (input deep-equal to a copy taken before); `themeOfPreset` returns a new object each call (changing it does not change the preset); `isThemePresetId`: true for each id, false for `'model'`, `'Midnight'`, `''`, `1`, `undefined`.
  - `apps/story/src/components/__tests__/theme-presets-ink.test.ts`: for each preset, a minimal project made with `withThemePreset` has `stageInk(project).strong` against the background ≥ 7 (the real ink of the stage's words, AC-SB-001-4), and `stageInk` is `INK.light` for daylight and sunset.
- Docs:
  - `docs/product-modules/story/vocabulary-and-theme.md`, section *Tone roles and theme*: a paragraph on the six theme presets (`theme-presets.ts`: names, light or dark, `withThemePreset` sets palette and background and keeps the font; *Let the model choose* keeps the answer's palette) and the contrast rules the tests hold; *Code* table: add `theme-presets.ts` to the Types row.
  - `packages/story-core/AGENTS.md`: a row for `theme-presets.ts` after `theme.ts`.
- Acceptance: `pnpm --filter @visual-flow/story-core test` and `typecheck` pass, the new test included; `pnpm --filter @visual-flow/story test -- theme-presets-ink` passes; nothing else in story-core changes behaviour (no other test changes).
- Parallel: no

### [x] P1.2 Style and pace presets, the guide reads the settings

- Files:
  - `apps/story/src/lib/guide-presets.ts` (create): Design § P1.2 catalogue, with the preset table as data. `goalLines` trims each field and leaves blank ones out.
  - `apps/story/mixed/l0/parts/style/explainer.md`, `editorial.md`, `data-story.md` (create). Each: first line `## Style: an explainer` / `## Style: editorial` / `## Style: a data story`, one sentence on the viewers and the feel, then 5 to 7 bullets in the form of `business.md` (`- **Lead phrase.** One or two sentences.`), at most 2000 characters, no stage colour, no hex values, naming only blocks the v3 guide has (text, figure, panel, icon, shape, line, path, drawing). Intent:
    - *Explainer*: viewers want to understand how a thing works; friendly and clear, never childish. Draw the objects the words name (a parcel, a server, a shop) as flat drawings, and keep each the same element across pictures; show *how*: paths, arrows, parts that open, before and after; people as simple flat figures without faces; rounded, soft, no faces on objects, no sparkles or bouncing; words few, short labels beside what they name; at most about 6 things a picture, one leads.
    - *Editorial*: like a well-set magazine page or a keynote by a good speaker. Type leads: one large statement or figure per picture, aligned to a strong left edge; at most two or three shapes, thin rules for structure, no icons as decoration; one accent: `accent` marks the one word or number that matters, the rest in the stage's words and `neutral`; space around large type is meant, but the type itself is large enough that the frame is used; a quote is large words with a thin rule, a figure a large number with a short caption; drawings only when the words name an object that must be seen.
    - *Data story*: numbers lead. Every picture is built around a figure, a chart or a comparison the words give; charts as bars of shapes or a drawing, each value labelled; only values the script says; one value lit per picture (`accent`, or `positive`/`negative` by meaning), the rest `neutral`; comparisons side by side on one scale (plan and actual, before and after); a number counts, a bar grows, the same chart changes its values instead of being replaced; no icons beside numbers unless they tell which is which.
  - `apps/story/mixed/l0/parts/style/business.md` (change): "**Clear.** Dark stage, a few colours" → "**Clear.** A few colours".
  - `apps/story/mixed/l0/parts/colours/default.md` (change): the tone wording in Design § P1.2.
  - `apps/story/mixed/v3/core.md` (line 176) and `apps/story/mixed/l0/core.md` (line 45) (change): the fixed sentence → `{{STAGE}}`.
  - `apps/story/src/lib/server/guide-theme.ts` (create): `TONE_MEANINGS`, `stageText`, `coloursText` as in Design.
  - `apps/story/src/lib/server/mixed-guide.ts` (change): `GUIDE_PARTS` from `STYLE_IDS`/`PACE_IDS`; `GuideSettings extends GuideRequest`; `GuideTexts`; `composeL0Guide(core, parts, author?, goal?)` with one-pass replacement `core.replace(/\{\{(STYLE|PACE|COLOURS|STAGE|AUTHOR)\}\}/g, (_match, slot) => …)`; the goal section before the author section; `readGuideParts` (own text, `coloursText`, `stageText`); `readPartText`. `loadL0Guide` passes `settings.goal`.
  - `apps/story/src/lib/server/v3-guide.ts` (change): `loadV3Guide` passes `settings.author, settings.goal`.
  - `apps/story/src/lib/server/agent-fields.ts` (change): the new optional fields of `guideSettingsField` (Design).
  - `apps/story/src/lib/server/generation-input.ts` (change): `V3InputArgs.guide`, params with `text` and the `theme` param, `authorNotes({ author, goal, style, scenes })` with the goal note.
- Tests:
  - `apps/story/src/lib/__tests__/guide-presets.test.ts`: `STYLE_PRESETS` ids are `STYLE_IDS` (same set, catalogue order business, explainer, editorial, data-story) with the titles of the table; `PACE_PRESETS` in the order calm, by-content, lively, `by-content` titled "Balanced"; descriptions one line, ≤ 100 characters; `goalLines`: `EMPTY_GOAL` and `undefined` → `[]`, only given fields, trimmed, in order.
  - `apps/story/src/lib/server/__tests__/guide-theme.test.ts`: `stageText()` contains "The stage is dark navy" and "`accent` violet" (today's sentence); for every preset `stageText(id)` contains its title, its `stageWords`, every colour word and every `TONE_MEANINGS` text; daylight and sunset say "a light stage" and do not say "drawn light"; midnight says "dark navy" and "`accent` amber"; `coloursText(' x ')` is `'x'`; `coloursText('x', 'ocean')` contains "Don't write a `palette`", "Ocean" and "tone:primary".
  - `apps/story/src/lib/server/__tests__/mixed-guide.test.ts` (extend): a core with `{{STAGE}}` gets `parts.stage`, or the legacy sentence when it is left out; a style text with `$&`, `$1` and `$$` appears verbatim; a style text containing `{{PACE}}` keeps it verbatim and the pace slot still gets the pace once; a goal adds "## The goal of this story" with only the given lines, before "## From the author"; no goal and no author → no section; `readGuideParts` with `styleText`/`paceText` returns them trimmed instead of the files; with `theme: 'daylight'` its `stage` says "a light stage" and its `colours` holds the theme bullet; without a theme `stage` is `stageText()`; the existing "a file for every part" test now covers the three new style files.
  - `apps/story/src/lib/server/__tests__/v3-guide.test.ts` (extend): `loadV3Guide({ ...DEFAULT_GUIDE_SETTINGS, style: 'data-story', theme: 'sunset', goal })` contains "## Style: a data story", "Sunset", the goal lines, and none of `{{STYLE}}`, `{{PACE}}`, `{{COLOURS}}`, `{{STAGE}}`, `{{AUTHOR}}`; each of the four styles loads with its own heading; the default guide contains "The stage is dark navy" exactly once and no guide contains "Dark stage".
  - `apps/story/src/lib/server/__tests__/agent-fields.test.ts` (create): `guideSettingsField` takes `{ style: 'editorial', pace: 'by-content', theme: 'forest', styleText: '  ours  ', goal: { audience: ' Board ', takeaway: '', purpose: '' } }` and trims; refuses `theme: 'model'`, `style: 'fancy'`, `styleText: '   '`, a text of 4001 characters, a goal field of 301, an unknown key.
  - `apps/story/src/lib/server/__tests__/generation-input.test.ts` (extend): `v3Input` with own style text records `{ name: 'style', preset: 'business', text }`; with a theme adds `{ name: 'theme', preset: 'ocean' }` after colours, without one has the three params as before; a goal gives one `story` note with the goal lines before the style note; an all-blank goal gives none.
  - `apps/story/src/app/api/v3-agent/__tests__/route.test.ts` (extend): mode `prompt` with `guide: { theme: 'daylight', styleText: '## Style: ours\n\nOur own words.', goal: { audience: 'Board', takeaway: 'Payments first', purpose: '' } }` → `system` contains "Our own words.", "a light stage", "Audience: Board" and not "## Style: a business presentation"; a body with `guide.theme: 'model'` → 400.
- Docs:
  - `docs/product-modules/story/generation-input.md`: parameters `style` and `pace` record the author's own text, a `theme` parameter when a theme is chosen, the goal as a `story` note.
  - `docs/product-modules/story/storyboard-studio.md`, *Code* table, row *Settings, presets*: add `apps/story/src/lib/guide-presets.ts`, `lib/server/guide-theme.ts`, the three new style files.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass; the default v3 and l0 guides differ from before only by the two part edits (`business.md`, `default.md`): check by hand with `POST /api/v3-agent` `{ "segments": ["One."], "mode": "prompt" }` on `pnpm dev:story` before and after, and once with `guide.theme: "daylight"` and a `styleText` (system prompt shows them, no slot left). The runners (`scripts/mixed-run.ts`, `scripts/v3-run.ts`) still typecheck unchanged.
- Parallel: no

### [x] P1.3 The storyboard document and its scenes

- Files:
  - `packages/story-core/src/voice/scene-notes.ts` (change): `SceneBlock`, `sceneBlocks` (Design § P1.3); `scenePlan` uses it, behaviour unchanged.
  - `packages/story-core/src/index.ts` (change): export `sceneBlocks` and type `SceneBlock` on the `./voice/scene-notes` lines.
  - `apps/story/src/lib/storyboard-doc.ts` (create): types, constants, schemas, `DEFAULT_STORYBOARD_SETTINGS`, `newStoryboard`, `guideRequestOf` (Design § P1.3).
  - `apps/story/src/lib/storyboard-scenes.ts` (create): `newSceneId`, `scenesToScript`, `scenesFromScript`, `sceneStats`, `storyboardTotals`, `storyboardPlan` (Design § P1.3). `storyboardPlan` cuts with `(spoken) => splitSegments(spoken).map(({ text }) => text)` and adds, per speech line for which `isSceneLine(line)` is true: `In the scene "<title>", the line "<line>" starts with # or > and would be read as a scene line; it is never spoken.`
- Tests:
  - `packages/story-core/src/__tests__/scene-notes.test.ts` (extend): `sceneBlocks` of a text without heading → one block with all lines; words, two headings with notes → three blocks with the right titles, notes and lines; a bare `>` → note `''`; CRLF text → same blocks as LF; `scenePlan` tests pass unchanged.
  - `apps/story/src/lib/__tests__/storyboard-scenes.test.ts`:
    - round trip text → scenes → text: `apps/story/gallery/business/monthly-planning-board/words.scenes.md` (CRLF turned to LF first) comes back equal; `storyboardPlan(scenesFromScript(text))` has the same `segments` and the same scene ranges as `scenePlan(text, …)`;
    - every `apps/story/scripts/*.narration.md` and `apps/story/gallery/business/*/words.narration.md`: one scene `Scene 1` with the trimmed text as speech; `scenesToScript` gives `# Scene 1\n<text>\n`; the plan's segments equal `splitSegments(text)`'s texts;
    - round trip scenes → text → scenes with `keepIds` = their ids: three scenes with a two-line `shows`, an empty `shows`, a speech with a blank line between paragraphs, come back equal;
    - words before the first heading join scene 1's speech; `>` lines before the first heading make scene 1 of their own; a heading without words gives a scene with empty speech, and the plan names it in `problems`; a blank text → `[]`;
    - `keepIds` shorter than the scenes: the first ones keep their ids, the rest get new ones, all unique; `newSceneId` with a fake `random` that first returns a taken id tries again; ids match `SCENE_ID`;
    - `scenesToScript`: a blank title → `# Scene 2` at position 2; a title with a line break → one line; blank `shows` lines dropped; `[]` → `''`;
    - a speech line `# not a heading` or `> quoted` → one problem each in `storyboardPlan`;
    - `sceneStats`: empty speech → 0, 0, `[]`; 150 words → 60 s; segments equal `splitSegments`; `storyboardTotals`: sums, `isOverVoiceLimit` false at 360 words, true at 361; the segments of all scenes, in order, equal the plan's.
  - `apps/story/src/lib/__tests__/storyboard-doc.test.ts`: `newStoryboard('q3-review-1a2b3c', 'Q3 review', now)` passes `storyboardDocSchema` with the defaults and both times `now.toISOString()`; the schema refuses: an unknown key at any level, `schema: 2`, an id `../x-1a2b3c` or `nul`, duplicate scene ids, a scene id `s1`, `themeId: 'Midnight'`, a style `text: ''`, `font: 'comic-sans'`, a version `update` without `basedOn`, a `storyboard` version with one, `basedOn` naming no earlier version, `answerFile: 'v2.answer.json'` on version `v1`, `projectFile: '../x.json'`, `currentVersionId: 'v9'` with no such version, 41 scenes; it takes a doc with two versions (`storyboard`, then `update` based on `v1`) and three notes of different scopes; `storyboardEditSchema` refuses a body with `versions` or `id`; `newVersionSchema` refuses an answer of 1 character and `update` without `basedOn`; `guideRequestOf(DEFAULT_STORYBOARD_SETTINGS)` is `{ style: 'business', pace: 'by-content', theme: 'midnight' }`; `'model'` → no `theme` key; own texts → `styleText`/`paceText`; a goal with only `'  '` fields → no `goal`; a goal with one field → the whole goal.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: a short section *The storyboard document* after *Words used*: what it holds (settings, scenes with stable ids, versions with their record, the current version, notes) and that the scenes read from and write to today's script format; *Code* table row *Storyboard document*: `apps/story/src/lib/storyboard-doc.ts`, `storyboard-scenes.ts`.
  - `packages/story-core/AGENTS.md`, `voice/` row: add `sceneBlocks` beside `scenePlan`.
- Acceptance: `pnpm --filter @visual-flow/story-core test` and `pnpm --filter @visual-flow/story test` pass with the new tests; both typecheck; `storyboard-doc.ts` and `storyboard-scenes.ts` import nothing from `node:` or `@/lib/server/` (check by reading the imports).
- Parallel: no

### [x] P1.4 Storage as files and the API

- Files:
  - `.gitignore` (change): `apps/story/storyboards/` with a comment line `# Storyboard studio documents (apps/story/storyboards/<id>/), until Supabase (M5)`, after the test-runs entry.
  - `apps/story/src/lib/server/storyboards.ts` (create): Design § P1.4.
  - `apps/story/src/app/api/storyboards/route.ts`, `[id]/route.ts`, `[id]/versions/route.ts`, `[id]/versions/[versionId]/route.ts` (create): the table in Design § P1.4. Bodies parsed with `safeParse(await request.json().catch(() => null))`; ids checked with `STORYBOARD_ID` / `VERSION_ID` before the store is called; `validateProject` from story-core for a version's project; dynamic params as `{ params }: { params: Promise<{ id: string }> }` (and `versionId`). Route files export only the HTTP handlers.
  - `apps/story/src/app/api/storyboard-presets/route.ts` (create): GET, `devOnly()`, `STYLE_PRESETS` and `PACE_PRESETS` each with `text: await readPartText(slot, id)`.
- Tests:
  - `apps/story/src/lib/server/__tests__/storyboards.test.ts` (temp folder as `process.cwd()`, as `voice-store.test.ts`): create writes `storyboards/<id>/storyboard.json` that reads back equal; name "Q3 review!" → id starts `q3-review-`, a name of Cyrillic letters → `storyboard-`; a fake `random` that collides with an existing folder → a second suffix; read of a missing id → null, of `../x`, `a/b`, `A`, `''`, `nul`, `presets` → null; list: two docs newest first, a folder with broken JSON and a folder with a bad name skipped, no root → `[]`; update keeps `id`, `createdAt`, `versions`, changes the rest and `updatedAt`, `missing` for an unknown id, `unknown-version` for a wrong `currentVersionId`; addVersion: `v1` then `v2`, `v1.answer.json` holds the answer text verbatim (also when it is not JSON), `v1.project.json` the project, `v1.prompt.json` the prompt, no project file when `project` is null, `currentVersionId` the new one, `unknown-version` for a wrong `basedOn`; an update and a new version started together both end in the doc; no `.tmp` file is left in the folder; a damaged `storyboard.json` → `readStoryboard` throws; `readVersion` gives answer, project and prompt, null for an unknown version.
  - `apps/story/src/app/api/storyboards/__tests__/routes.test.ts` (store mocked, as `app/api/scripts/__tests__/route.test.ts`): list → 200; create → 201 with `{ doc }`, default name when no body, 400 for a name of 121 characters; GET one → 400 for `..%2Fx`, 404 when the store gives null, 200; PUT → 400 for a body with `versions`, 400 for `unknown-version`, 404 for `missing`, 200; POST version → 400 for a project that `validateProject` refuses (store not called), 400 for `update` without `basedOn`, 201 with `{ doc, version }`; GET version → 404 when null, 200; every route answers 404 when `NODE_ENV` is not `development`, and 500 with its fixed sentence, without the thrown error's text, when the store throws.
  - `apps/story/src/app/api/storyboard-presets/__tests__/route.test.ts` (real part files): four styles with `text` starting `## Style:`, three paces in the order calm, by-content, lively with "Balanced" for by-content and `text` starting `## Pace:`; 404 outside development.
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: in *The storyboard document*, the folder layout and the API table (short); FR-SB-001 `InProgress` (presets and texts built; the UI comes in P2), FR-SB-002 `Done`; feature **Status** `InProgress`; *Code* table: `app/api/storyboard-presets/`.
  - `docs/product-modules/story/README.md`: the Storyboard studio row's status `InProgress`.
  - `AGENTS.md`, Feature map row *Story storyboard studio*: status text "P1 built: theme, style and pace presets, the storyboard document and its files"; code column: P1 paths as built (`packages/story-core/src/theme-presets.ts`, `apps/story/src/lib/guide-presets.ts`, `lib/server/guide-theme.ts`, `lib/storyboard-doc.ts`, `lib/storyboard-scenes.ts`, `lib/server/storyboards.ts`, `app/api/storyboards/`, `app/api/storyboard-presets/`, `mixed/l0/parts/style/`), the rest still "planned"; tests column: the new test files.
- Acceptance: `pnpm check` passes. By hand on `pnpm dev:story`: `POST /api/storyboards {"name":"Q3 review"}` → 201 and a folder under `apps/story/storyboards/`; `PUT` it with two scenes; `GET` gives them back; `POST …/versions` with a small valid project (e.g. the `GOOD` answer of the v3-agent test assembled through `/api/v3-agent` mode `answers`) → `v1` files on disk; `GET /api/storyboard-presets` lists four styles and three paces with texts; `git status` shows nothing under `apps/story/storyboards/`.
- Parallel: no

## Risks and edge cases

- **Text the author edits goes into the system prompt.** `$` patterns and slot tokens in it must stay verbatim: one-pass replacement with a function (tested). Its length is capped (4000) in the route field and the doc.
- **Guide text changes for every run**, not only the studio's: `default.md` now names tones, `business.md` no longer says "Dark stage". The guide hash (`guideVersion`) of default runs changes; recorded versions keep their old hash, which is right. With no theme, the `{{STAGE}}` sentence is today's, word for word.
- **Light stages are not tuned in the player** (`vocabulary-and-theme.md`: lines and arrows, edges of group boxes, lanes, card shadows). Daylight and Sunset will show this in P2/P4 previews; fixing the renderer is not P1's scope. Daylight's paper (`#ffffff`) on its stage (`#f8fafc`) differs little: panels rely on their shadow.
- **Theme overrides the answer's palette** only when code applies `withThemePreset` after assembly; P3/P4 must call it (and `withFont`) on every project they build from a doc, including *Create animated draft*. Listed here so their phase files carry it.
- **Midnight equals today's defaults**, so a story made with Midnight looks exactly like those made before.
- **Concurrent writes** of one storyboard (autosave PUT while a version is added) are serialised in-process; two browser tabs editing the same storyboard: the last PUT wins (no version check in v1).
- **Path traversal and Windows names**: ids must match `STORYBOARD_ID` (a slug plus a 6-hex suffix: no `.`, `/`, `\`, no bare `nul`/`con`), version ids `VERSION_ID`; file names are built from them, never read from a request.
- **A damaged `storyboard.json`** (a crash mid-write is avoided by temp file + rename, but a hand edit can break it): list skips it, GET answers 500 with a fixed sentence.
- **Re-pasting a script** keeps scene ids by position (`keepIds`), so notes on scene 1 stay on scene 1; notes on a scene that disappears point to no scene (P5 shows them as orphaned).
- **Speech lines starting with `#` or `>`** would turn into scene lines when written as text; `storyboardPlan` reports them instead of silently changing the words.
- **Only one business story has `words.scenes.md`** (`monthly-planning-board`); the others have `words.narration.md` without scenes. P2's *Start from an example* must allow both (a narration opens as one scene).
- The routes are development-only (`devOnly`), as every lab route that writes files; the studio runs on a developer's machine until M5.

## Deviations from the master plan

1. **Added to P1.4: `GET /api/storyboard-presets`** (styles and paces with their part texts). P2's *Customise* must show a preset's instructions, which live in `.md` files only the server can read. It sits outside `app/api/storyboards/` so no storyboard id can shadow it. Small, no new decision.
2. Clarifications inside the steps, no change of scope:
   - P1.2 adds a `{{STAGE}}` slot to both cores (the fixed "dark navy" sentence the master plan says must follow the theme), rewrites `colours/default.md` in tone words and drops "Dark stage" from `business.md`, and extends `v3Input` so a version's record holds the own texts, the theme and the goal.
   - P1.3 exports `sceneBlocks` from story-core's `voice/scene-notes.ts` (with `scenePlan` on top of it), so the text-to-scenes conversion follows the same line rules without copying them, and puts the conversion in its own file `storyboard-scenes.ts` beside `storyboard-doc.ts`.
   - The doc adds `currentVersionId` (needed by *Restore* in P5) and, per version, `basedOn` and `promptFile`. Approvals are not in the P1 doc: P5 adds them with its notes design.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (review of cab72bb..093940b)

Fixed (step P1.fix):

- Blocking: `addVersion` did not check `MAX_VERSIONS`, so the 201st version wrote a doc that `readDoc` then refused for good. Now it answers `{ kind: 'full' }` (route: 409, fixed sentence) before any file is written, and every `writeDoc` parses the doc first, so the store cannot write what it cannot read back. The unreachable `VERSION_ID` guard is gone.
- Blocking: `readDoc(id)` did not check `doc.id === id`, and `writeDoc` wrote to `folderOf(doc.id)`, so a copied folder wrote into the original. A doc whose id differs from its folder is now damaged (throws; the list skips it) and `writeDoc` takes the checked folder id.
- Flake: the store test now uses its own `mkdtempSync` root per test and removes it with retries.
- `storyboard-scenes.test.ts` uses a fixed list of the narration files tracked in git, not the files on disk.
- The versions route stores the validated `checked.project`; `readVersion` validates the stored project and treats a failure as damaged.
- The 500 route test also asserts each route's fixed sentence.
- `NOTE_SCOPES` in `storyboard-doc.ts` is now `STORYBOARD_NOTE_SCOPES`.
- Doubled blank line in `generation-input.md` removed.

Plan finding, resolved by P1.fix2 (product owner's decision, 2026-12-19): `currentVersionId` is out of `StoryboardEdit` and the autosave PUT (a body with it is refused, 400); *Restore* has its own call `POST /api/storyboards/[id]/restore` with `{ versionId }`, in the same write queue (`restoreVersion`).

Nits, not fixed:

- `scenesFromScript` can produce scenes the schema refuses; P2 must clip or warn.
- A note's target is not tied to its scope.

### Round 2 (re-review of 04c3609 and 382adec)

No blocking findings. Round 1 fixes: 04c3609 (version cap, folder id, flake sources, project checked on write and read, rename, docs), 382adec (autosave PUT without `currentVersionId`, `POST /api/storyboards/[id]/restore`). Nits left, not fixed:
1. **For P3/P4:** the store's `addVersion` does not run `validateProject`; only the versions route does, while `readVersion` validates on read. A server path that calls `addVersion` directly must validate first (or move the check into the store), else that version is unreadable.
2. **For P3/P4:** `updateStoryboard` merges `{ ...doc, ...edit }`; a server caller passing a full doc could overwrite `versions`, `id`, `createdAt`. Build the next doc from the edit's fields only when a server caller appears.
3. `createStoryboard` creates the folder before the doc is parsed; callers return the unparsed doc (trimmed fields may differ). Only direct callers can reach it.
4. No route test shows that the versions route stores the checked (stripped) project.
5. This file's P1.4 test bullets and signature block still describe `currentVersionId` in the PUT and lack `restoreVersion`, the `full` result and the 409; the product doc's API table lacks the 409. The decision above supersedes them.

