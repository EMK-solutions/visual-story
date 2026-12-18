# P1 — Project fonts

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

P1 gives every project a font of its own and makes the player draw it. Today the player draws in `'Segoe UI'`, a system font that Linux and macOS don't have (`apps/story/src/app/globals.css:9`), and `Theme.font` exists in `packages/story-core/src/types.ts` without being read anywhere. After P1:

- story-core holds a **catalogue of twelve fonts** (pure data, no DOM) and `fontOf(theme)`;
- `apps/story` ships the twelve fonts **self-hosted** from `@fontsource-variable/*` packages, never from Google's servers;
- the `Stage` draws each project in its font; without one, in **Inter**;
- the player's inspector has a **font picker** with a preview, for the session only;
- the gallery and the demos are checked for text that Inter now cuts off; the list goes into this file.

P1 changes only how text is drawn. Boxes still come from the estimate in `verbs/children.ts`, which was tuned on Segoe UI; P1 does not retune it (P2 to P5 replace it with a measurer).

Decisions of the product owner (2026-12-18): default font Inter; fonts from `@fontsource-variable/*` npm packages. Decision record: [ADR-009](../../../../technical-architecture/adr-009-text-measure-and-fonts.md). Module doc: [text-and-fonts.md](../../text-and-fonts.md).

Rules to follow (link, not copy):

- [root AGENTS.md](../../../../../AGENTS.md): coding standards, testing, git, *Before you finish*;
- [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md): pure and framework-free, everything public through `src/index.ts`, tests in `src/__tests__/` importing by relative path;
- `apps/story`: the `@/` alias for `src/`, at most `../../`; tests are `src/**/*.test.ts` (Vitest, `environment: 'node'`; a file that needs a DOM starts with `// @vitest-environment jsdom` and uses `@testing-library/react` with `fireEvent`, as `story-viewer-captions.test.ts` does; `user-event` is not installed in `apps/story`).

What earlier phases left: P0 wrote ADR-009, `text-and-fonts.md` (US-TF-001 `ToDo`), roadmap rows and the feature-map row *Story text and fonts* in `AGENTS.md` (code and tests: "—").

Before the first step: the worktree `C:\EMK-Dev\VisualStory-text-measure` has no `node_modules`; run `pnpm install` there first.

## Design

### D1. The catalogue (`packages/story-core/src/fonts.ts`)

Checked on 2026-12-18 against the Fontsource API and each package's `index.css`: all twelve exist as `@fontsource-variable/*`, are variable on `wght`, carry `font-display: swap`, and have Latin and Cyrillic. No replacement is needed.

| id | label | family (as the package declares it) | package version | category | weights (wght axis) | scripts |
|---|---|---|---|---|---|---|
| `inter` | Inter | `Inter Variable` | 5.3.2 | sans | 100–900 | latin, latin-ext, cyrillic, cyrillic-ext, greek, greek-ext, vietnamese |
| `roboto` | Roboto | `Roboto Variable` | 5.3.1 | sans | 100–900 | latin, latin-ext, cyrillic, cyrillic-ext, greek, greek-ext, vietnamese |
| `open-sans` | Open Sans | `Open Sans Variable` | 5.3.1 | sans | 300–800 | latin, latin-ext, cyrillic, cyrillic-ext, greek, greek-ext, hebrew, vietnamese |
| `source-sans-3` | Source Sans 3 | `Source Sans 3 Variable` | 5.3.2 | sans | 200–900 | latin, latin-ext, cyrillic, cyrillic-ext, greek, greek-ext, vietnamese |
| `ibm-plex-sans` | IBM Plex Sans | `IBM Plex Sans Variable` | 5.3.1 | sans | 100–700 | latin, latin-ext, cyrillic, cyrillic-ext, greek, vietnamese |
| `manrope` | Manrope | `Manrope Variable` | 5.3.2 | sans | 200–800 | latin, latin-ext, cyrillic, cyrillic-ext, greek, vietnamese |
| `noto-sans` | Noto Sans | `Noto Sans Variable` | 5.3.1 | sans | 100–900 | latin, latin-ext, cyrillic, cyrillic-ext, greek, greek-ext, devanagari, vietnamese |
| `montserrat` | Montserrat | `Montserrat Variable` | 5.3.1 | display | 100–900 | latin, latin-ext, cyrillic, cyrillic-ext, vietnamese |
| `nunito` | Nunito | `Nunito Variable` | 5.3.1 | display | 200–1000 | latin, latin-ext, cyrillic, cyrillic-ext, vietnamese |
| `source-serif-4` | Source Serif 4 | `Source Serif 4 Variable` | 5.3.2 | serif | 200–900 | latin, latin-ext, cyrillic, cyrillic-ext, greek, vietnamese |
| `lora` | Lora | `Lora Variable` | 5.3.1 | serif | 400–700 | latin, latin-ext, cyrillic, cyrillic-ext, vietnamese |
| `jetbrains-mono` | JetBrains Mono | `JetBrains Mono Variable` | 5.3.1 | mono | 100–800 | latin, latin-ext, cyrillic, cyrillic-ext, greek, vietnamese |

The package of each is `@fontsource-variable/<id>` (the ids are the Fontsource ids). Versions are pinned exactly in `apps/story/package.json` (no `^`): a new version can change glyph widths, and P3 measures the same files (ADR-009, *Consequences*).

Fallback stacks, by category (`display` uses the sans stack):

| category | fallback |
|---|---|
| sans, display | `ui-sans-serif, system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif` |
| serif | `ui-serif, Georgia, 'Times New Roman', serif` |
| mono | `ui-monospace, 'Cascadia Mono', Menlo, Consolas, monospace` |

Types and signatures (all exported from `src/index.ts`):

```ts
export const FONT_IDS = ['inter', 'roboto', 'open-sans', 'source-sans-3', 'ibm-plex-sans', 'manrope', 'noto-sans', 'montserrat', 'nunito', 'source-serif-4', 'lora', 'jetbrains-mono'] as const;
export type FontId = (typeof FONT_IDS)[number];
export type FontCategory = 'sans' | 'display' | 'serif' | 'mono';
export type FontScript = 'latin' | 'latin-ext' | 'cyrillic' | 'cyrillic-ext' | 'greek' | 'greek-ext' | 'vietnamese' | 'devanagari' | 'hebrew';

export interface FontWeights {
  min: number;
  max: number;
}

export interface ProjectFont {
  id: FontId;
  /** Shown to people: "Source Sans 3". */
  label: string;
  /** The `font-family` the package's `@font-face` rules declare: "Source Sans 3 Variable". */
  family: string;
  /** "@fontsource-variable/source-sans-3". */
  package: string;
  category: FontCategory;
  /** Range of the variable `wght` axis in the package's files. */
  weights: FontWeights;
  scripts: readonly FontScript[];
  /** CSS fallback stack after `family`, by category. */
  fallback: string;
}

export const DEFAULT_FONT_ID: FontId; // 'inter'
export const FONT_CATALOGUE: Readonly<Record<FontId, ProjectFont>>;
/** The weights the player's stage draws text in (see D4); sorted. */
export const STAGE_FONT_WEIGHTS: readonly number[]; // [400, 450, 500, 600, 650, 700, 750]

export function isFontId(value: unknown): value is FontId;
/** The font of a theme: its `font` when that is a catalogue id (exact, lower-case match), else Inter. */
export function fontOf(theme: Theme | undefined): ProjectFont;
/** CSS `font-family` value: `'<family>', <fallback>`. */
export function fontStack(font: ProjectFont): string;
/** The weight the browser draws for an asked weight: clamped to the font's axis (Lora draws 750 as 700). */
export function drawnWeight(font: ProjectFont, weight: number): number;
/** Advice, never a validation error: one message when `theme.font` is set and is not a catalogue id. */
export function fontIssues(project: Pick<Project, 'theme'>): string[];
/** The project drawn in another catalogue font; `null` gives the project back unchanged (same object). Never mutates. */
export function withFont(project: Project, id: FontId | null): Project;
```

`fontIssues` message, exactly: `theme.font: unknown font "<value>"; the story is drawn in Inter. Known fonts: inter, roboto, open-sans, source-sans-3, ibm-plex-sans, manrope, noto-sans, montserrat, nunito, source-serif-4, lora, jetbrains-mono`.

`withFont(project, id)` returns `{ ...project, theme: { ...(project.theme ?? { palette: {} }), font: id } }`.

### D2. `Theme.font` in the model, validation, old projects

- `Theme.font` stays `font?: string` (not `FontId`), so old and hand-written documents keep type-checking and loading. Its doc comment becomes: *A font id of the catalogue (`fonts.ts`, `FONT_IDS`). Omitted or unknown: Inter.*
- `validate.ts` keeps `font: z.string().optional()`: an unknown id is **not** an error. No project, fixture or answer in the repository sets `theme.font` today (checked), so nothing changes for stored projects. A non-string still fails with `theme.font: …`, as now.
- The fallback is `fontOf`; the warning is `fontIssues`, shown in two places: `compile-script` prints it after the design-rule warnings (`WARNING (font):`), and the font picker shows it (D6). A script can set `theme.font` (the script schema reuses `projectSchema.shape.theme`); the agent's script schema has no theme, and free and v3 answers never set a font (out of scope: the author picks the font, not the model).
- No migration: there is nothing to migrate.

### D3. Loading the fonts (recommendation, decided here)

One global import of all twelve packages' `index.css`, in a module of its own, `apps/story/src/app/project-fonts.ts`, imported by the root layout:

- each `index.css` declares `@font-face` rules only (one per script, with `unicode-range`, `font-display: swap`, `font-weight: <min> <max>`, `format('woff2-variations')`), for the `wght` axis and normal style;
- the browser downloads a `.woff2` only when the page draws text in that family **and** in that script's range: a page that shows Inter and Latin loads `inter-latin-wght-normal.woff2` (and `latin-ext` only if such letters are drawn), nothing else;
- Next bundles the files from `node_modules` into `/_next/static/media/`: served by the app itself, never by `fonts.googleapis.com` or `fonts.gstatic.com`;
- the cost of declaring all twelve is CSS only (about 85 `@font-face` rules, no font bytes until used).

Lazy CSS imports per project were rejected: they add a loading state to the stage and gain nothing, because unused `@font-face` rules download nothing. P3 will call `document.fonts.load` for the project font's weights before it measures.

Only the `wght` normal files are used: the stage draws no italics, and no other axis is set (Inter's `opsz` and the `wdth` of Roboto, Open Sans, IBM Plex Sans and Noto Sans stay at their defaults, as the `wght` files pin them).

### D4. Where the font is set, and the weights the stage draws

Hard-coded font families in `apps/story/src` today: only `globals.css:9` (`'Segoe UI', sans-serif` on `html, body`). No face sets a family; everything inherits. Outside `src`: `apps/story/hyperframes/index.html:18` (parked video export; not changed, see Risks).

After P1:

- **Stage root.** `stageStyle(project)` in `Stage.tsx` returns `{ fontFamily: fontStack(fontOf(project.theme)), ...(background) }`, in that key order, and is used by both `StageView` and `WaitingStage` on the `.stage-frame` div. Everything on the stage inherits it: the HTML text of `SlotFace`, `StatFace`, `ChipFace`, `LabelGhost`, map labels (drawn through `SlotFace`), and the SVG `<text>` of `LegendFace` (SVG text inherits `font-family` from CSS). `Strokes` draws no text.
- **The app's own UI** (`globals.css`, `html, body`): `'Inter Variable', ui-sans-serif, system-ui, sans-serif`. Segoe UI goes away everywhere in `src`. Tailwind's `font-mono` in the lab stays as it is.
- **Captions** (`Captions.tsx`, below the stage) are UI and keep the UI font.

Weights the stage draws (for `STAGE_FONT_WEIGHTS` and the catalogue's ranges):

| weight | where |
|---|---|
| 400 | `body` texts (30 px, no weight set) and any other text that sets none |
| 450 | `SlotFace` texts with `look.weight: 'regular'` |
| 500 | `SlotFace` captions (`style: 'caption'`) |
| 600 | `StatFace` labels, `LegendFace` labels |
| 650 | `SlotFace`: statements (texts without a style), shape labels, lane titles (40 px), icon-label labels (42 and 48 px) |
| 700 | `SlotFace`: titles (`style: 'title'`), headings at 56 and 64 px; `ChipFace`, `LabelGhost`, the `LegendFace` title |
| 750 | `SlotFace` texts with `look.weight: 'bold'`, `StatFace` numbers |

All twelve fonts cover 400 to 700. 750 is clamped to 700 by IBM Plex Sans and Lora (`drawnWeight`). P2 moves these numbers into `text-styles.ts`; P1 only lists them.

### D5. Fonts ready before a still is taken

`JudgeStill` (the 1920 × 1080 still the judge's headless browser photographs) sets `data-ready="true"` after two frames and 400 ms. With `font-display: swap`, a cold cache could photograph the fallback. It now waits for `document.fonts.ready` after the two frames and before the 400 ms. Guard for environments without `document.fonts` (jsdom): `'fonts' in document ? document.fonts.ready : Promise.resolve()`.

### D6. The font picker (session only)

- **State** lives in `StoryViewer`: `const [fontId, setFontId] = useState<FontId | null>(null)`; `null` means the project's own font. `StoryViewer` is keyed per project, so the choice resets when another demo is chosen and on reload. It is never saved.
- **Applied** where `played` is made: `played = withFont(isOnVoice ? project : withoutVoice(project), fontId)`. The stage, the rail and the inspector all get `played`.
- **Shown** in `FrameInspector` (only where `StoryViewer` gets `frames`: the player and the gallery's versions; not the Script lab). `FrameInspector` gets a new optional prop `font?: FontChoice`; when present it renders `<FontPicker {...font} />` as the first block inside its `<details>` body, before the origin text.

```ts
// apps/story/src/components/FontPicker.tsx
export interface FontChoice {
  /** The project's own font (`fontOf(project.theme)` of the project before any choice). */
  own: ProjectFont;
  /** `fontIssues(project)` of the project before any choice. */
  issues: readonly string[];
  /** The chosen font; `null`: the project's own. */
  chosen: FontId | null;
  onChange: (id: FontId | null) => void;
}
export function FontPicker(props: FontChoice); // return type inferred, like the other components
```

- **Markup**: a `<section data-testid="font-picker">` with a `<label>` "Project font" and a `<select>` (accessible name "Project font"). First option: value `""`, text `As in the project (<own.label>)`. Then one `<optgroup>` per category in the order Sans, Display, Serif, Mono, each with its fonts in `FONT_IDS` order, option value = id, text = label. Options are not styled in their own fonts (that would download all twelve when the list opens). Below: `<p data-testid="font-preview" style={{ fontFamily: fontStack(shown) }}>` with two spans, weight 450 and weight 750, both with the text `Quarterly review 2026 · Квартальный обзор · 0123456789`, where `shown` is the chosen font or `own`. When `issues` is not empty: `<p role="note">` with each issue. Footer line in small grey text: "For this session only; not saved."
- **Keys**: `StoryViewer`'s key handler ignores events from `HTMLSelectElement` as it does for inputs and text areas, so arrow keys on the picker change the font, not the frame.

### D7. Checking for new cut-offs (P1.4)

A check in the browser preview, not committed code. On `/review/frames` (every key frame of the player's demos, the v2 use cases and the gallery), for each key frame's stage, with fonts loaded:

1. cut = every element inside `[data-testid="stage"]` (an `article[data-element-id]` or any element in it) whose computed `overflow-x` or `overflow-y` is not `visible`, whose `textContent.trim()` is not empty, and whose nearest `article[data-element-id]` has a computed `opacity` above 0, where `scrollWidth - clientWidth > 1` or `scrollHeight - clientHeight > 1` (layout pixels; the stage's `scale` transform does not change them). Each cut is reported under the `data-element-id` of its nearest article, once per element. The inner spans count: a one-line title or caption clips itself (`whiteSpace: nowrap`, `overflow: hidden`, `textOverflow: ellipsis` in `SlotFace`), so its article shows no overflow;
2. measure once as drawn (Inter, or the story's font), then set `style.fontFamily = "'Segoe UI', sans-serif"` on every `.stage-frame`, wait two animation frames and `document.fonts.ready`, measure again;
3. **new cut-offs** = cut in Inter but not in Segoe UI; **gone** = cut in Segoe UI but not in Inter.

Severe means: a header or title text cut in any story of the player's *Frame areas* section, or new cut-offs on more than 5% of the key frames checked. Severe is a blocking finding for the lead (the estimate is not retuned in P1); otherwise the list goes into this file.

## Steps

### [x] P1.1 Font catalogue in story-core

- Files:
  - `packages/story-core/src/fonts.ts` (create): everything in D1, data from the D1 tables. No imports but types from `./types`. Under 200 lines.
  - `packages/story-core/src/types.ts` (change): the doc comment of `Theme.font` (D2). Type unchanged.
  - `packages/story-core/src/validate.ts` (change): none in the schema; add a one-line comment above `font: z.string().optional()`: an unknown id is not an error, `fontOf` falls back to Inter and `fontIssues` warns.
  - `packages/story-core/src/index.ts` (change): export the values `DEFAULT_FONT_ID`, `FONT_CATALOGUE`, `FONT_IDS`, `STAGE_FONT_WEIGHTS`, `drawnWeight`, `fontIssues`, `fontOf`, `fontStack`, `isFontId`, `withFont` and the types `FontCategory`, `FontId`, `FontScript`, `FontWeights`, `ProjectFont` from `./fonts`.
  - `packages/story-core/scripts/compile-script.ts` (change): after the design-rule warnings, `const fontWarnings = fontIssues(project);` and when not empty print `WARNING (font):\n${list(fontWarnings)}\n`.
- Tests:
  - `packages/story-core/src/__tests__/fonts.test.ts` (create):
    - `FONT_IDS` has 12 unique ids; every `FONT_CATALOGUE[id].id === id`; `package === '@fontsource-variable/' + id`; `family` ends with ` Variable`; `DEFAULT_FONT_ID === 'inter'`;
    - categories: the seven sans, `montserrat` and `nunito` display, `source-serif-4` and `lora` serif, `jetbrains-mono` mono;
    - every font lists `latin` and `cyrillic`; every font's `weights.min <= 400` and `weights.max >= 700`;
    - `STAGE_FONT_WEIGHTS` equals `[400, 450, 500, 600, 650, 700, 750]`;
    - `fontOf(undefined)`, `fontOf({ palette: {} })` → Inter; `fontOf({ palette: {}, font: 'lora' })` → Lora; unknown (`'comic-sans'`), wrong case (`'Lora'`) and empty (`''`) → Inter;
    - `isFontId('lora')` true; `isFontId('Lora')`, `isFontId('')`, `isFontId(3)` false;
    - `fontStack(FONT_CATALOGUE.lora)` is exactly `'Lora Variable', ui-serif, Georgia, 'Times New Roman', serif`; `fontStack` of `montserrat` ends with the sans stack; of `jetbrains-mono` ends with `monospace`;
    - `drawnWeight(lora, 750) === 700`, `drawnWeight(inter, 750) === 750`, `drawnWeight(open-sans, 200) === 300`, `drawnWeight(nunito, 1000) === 1000`;
    - `fontIssues`: `[]` without a theme, without `font`, with `'inter'`; one message equal to the D1 text for `'comic-sans'`; one for `''`;
    - `withFont(p, null)` returns `p` itself; `withFont(p, 'lora')` keeps `palette` and `background`, sets `font`; on a project without a theme gives `theme: { palette: {}, font: 'lora' }`; the input (deep-frozen with `Object.freeze` on project and theme) is unchanged; `stageBackground(withFont(p, 'lora')) === stageBackground(p)`.
  - `packages/story-core/src/__tests__/validate.test.ts` (change): `theme: { palette: {}, font: 'lora' }` is valid; `font: 'comic-sans'` is valid and `fontOf` of the result is Inter; `font: 42` is invalid with an issue starting `theme.font:`.
- Docs:
  - `packages/story-core/AGENTS.md`: a row for `fonts.ts` (the catalogue of project fonts: `FONT_CATALOGUE`, `fontOf`, `fontStack`, `drawnWeight`, `fontIssues`, `withFont`; pure data, the font files live in `apps/story`), product doc `story/text-and-fonts.md`.
  - `docs/product-modules/story/vocabulary-and-theme.md`: under *Tone roles and theme*, a paragraph on `Project.theme.font` (a catalogue id, Inter when omitted or unknown, a warning in `compile-script`); add `fonts.ts` to the *Types* row of the code table.
  - `docs/product-modules/story/text-and-fonts.md`: a *Code* section with `packages/story-core/src/fonts.ts`; the catalogue table gets the ids.
  - `AGENTS.md` feature map row *Story text and fonts*: code `packages/story-core/src/fonts.ts`; tests `packages/story-core/src/__tests__/fonts.test.ts`.
- Acceptance: `pnpm --filter @visual-flow/story-core test` and `typecheck` pass; `pnpm check` passes; `replay.test.ts` and `areas-*.test.ts` unchanged. By hand: `compile-script` on a copy of a script in the scratchpad with `"theme": { "palette": {}, "font": "comic" }` prints `WARNING (font):` with the message; with `"lora"` prints no font warning.
- Commit: `feat(story): font catalogue and Theme.font (TM P1.1)`
- Parallel: no

### [x] P1.2 Self-hosted fonts in the player; the stage draws the project's font

- Files:
  - `apps/story/package.json`, `pnpm-lock.yaml` (change): `pnpm --filter @visual-flow/story add -E` the twelve packages at the D1 versions (`@fontsource-variable/inter@5.3.2`, `@fontsource-variable/roboto@5.3.1`, `@fontsource-variable/open-sans@5.3.1`, `@fontsource-variable/source-sans-3@5.3.2`, `@fontsource-variable/ibm-plex-sans@5.3.1`, `@fontsource-variable/manrope@5.3.2`, `@fontsource-variable/noto-sans@5.3.1`, `@fontsource-variable/montserrat@5.3.1`, `@fontsource-variable/nunito@5.3.1`, `@fontsource-variable/source-serif-4@5.3.2`, `@fontsource-variable/lora@5.3.1`, `@fontsource-variable/jetbrains-mono@5.3.1`). If `-E` resolves a newer patch than listed, pin the listed one.
  - `apps/story/src/app/project-fonts.ts` (create): a doc comment (D3 in two sentences) and twelve side-effect imports `import '@fontsource-variable/<id>';` in `FONT_IDS` order. Nothing else.
  - `apps/story/src/app/layout.tsx` (change): `import './project-fonts';` before `import './globals.css';`.
  - `apps/story/src/app/globals.css` (change): `html, body` `font-family: 'Inter Variable', ui-sans-serif, system-ui, sans-serif;` with a comment: the app's own UI; the stage sets each project's font.
  - `apps/story/src/components/Stage.tsx` (change): import `fontOf`, `fontStack`; `stageStyle` as in D4 (always returns an object; `background` only when the theme has one); update its doc comment ("the project's font; without a background in the theme, the stylesheet's dark stage shows").
  - `apps/story/src/components/lab/gallery/JudgeStill.tsx` (change): D5; update the `SETTLE_MS` comment.
- Tests:
  - `apps/story/src/components/__tests__/stage-font.test.ts` (create, node, `renderToStaticMarkup` as in `view-layer.test.ts`; projects from `compileScript` with one text element as `map-loading.test.ts` builds `TEXT`): the `data-testid="stage"` div's style holds `Inter Variable` and `ui-sans-serif` without a theme; `Lora Variable` and `ui-serif` with `theme.font: 'lora'`; `Inter Variable` with `theme.font: 'comic-sans'`; with `theme: { palette: {}, background: '#f8fafc' }` the style holds both the font and `background:#f8fafc`. Match on the decoded attribute (`renderToStaticMarkup` writes `'` as `&#x27;`).
  - `apps/story/src/components/__tests__/map-loading.test.ts` (change): one case: the waiting stage of `MAP` (outlines not loaded) has the project's font on `data-testid="stage"`.
  - `apps/story/src/components/__tests__/map-stage.test.ts` (change): line 250, the stage without a background now has a style: assert it does not contain `background`; line 255: match `style="[^"]*background:#f8fafc"`.
  - `apps/story/src/app/__tests__/project-fonts.test.ts` (create, node; reads files, never imports `project-fonts.ts`): the set of packages imported in `project-fonts.ts` (regex on `import '(@fontsource-variable/[a-z0-9-]+)';`) equals the catalogue's packages; every catalogue package is in `apps/story/package.json` `dependencies` with an exact version (`/^\d+\.\d+\.\d+$/`); for every catalogue font, its `index.css` (resolved with `createRequire(import.meta.url).resolve(\`${pkg}/index.css\`)`) declares `font-family: '<family>'`, `font-weight: <min> <max>` equal to the catalogue's `weights`, `font-display: swap`, and a `/* <id>-<script>-wght-normal */` block for each script the catalogue lists.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: US-TF-001 → `Done`; a short *How fonts load* paragraph (D3) and the weights table (D4); the *Code* section gets `apps/story/src/app/project-fonts.ts`, `Stage.tsx` (`stageStyle`).
  - `AGENTS.md` feature map row: add `apps/story/src/app/project-fonts.ts`, `apps/story/src/components/Stage.tsx` (stage font); tests `apps/story/src/app/__tests__/project-fonts.test.ts`, `apps/story/src/components/__tests__/stage-font.test.ts`.
  - `docs/product-modules/story/vocabulary-and-theme.md`: the *Renderer* row adds `app/project-fonts.ts`.
- Preview (before the commit): start the story app from the worktree (`.claude/launch.json` config `story` when the preview tool runs in the worktree; otherwise `pnpm dev:story` from `C:\EMK-Dev\VisualStory-text-measure` in the background) and open http://localhost:3001. First make sure the page is this worktree's: `getComputedStyle(document.querySelector('[data-testid="stage"]')).fontFamily` starts with `"Inter Variable"`. Then, in the player:
  - *Beyond slides*, one story of the *Frame areas* section, `c05-quarterly-kpis` (stats), `verb-highlight` (a map with a legend): text is drawn in Inter (screenshot each; compare letter shapes: Inter's `a`, `g`, `1`);
  - `[...document.fonts].filter((face) => face.status === 'loaded').map((face) => face.family)` holds only `Inter Variable`;
  - network: only `inter-*-wght-normal.*.woff2` from `/_next/static/media/`; no request to `fonts.googleapis.com` or `fonts.gstatic.com`;
  - `/lab/gallery/still?pattern=<any>&version=<any>&t=0` reaches `data-ready="true"` with the text in Inter.
  Record what was seen in this file under *Preview notes* (P1.2).
- Acceptance: `pnpm check` passes; the new and changed tests pass; `replay.test.ts` and the frame-areas tests unchanged; the preview checks above hold.
- Commit: `feat(story): self-hosted project fonts on the stage, Inter by default (TM P1.2)`
- Parallel: no

### [x] P1.3 Font picker in the player's inspector

- Files:
  - `apps/story/src/components/FontPicker.tsx` (create): `FontChoice`, `FontPicker` as in D6. Under 120 lines.
  - `apps/story/src/components/FrameInspector.tsx` (change): optional prop `font?: FontChoice`; render `<FontPicker {...font} />` first inside the details body when present.
  - `apps/story/src/components/StoryViewer.tsx` (change): the `fontId` state; `played` through `withFont` (D6); pass `font={{ own: fontOf(project.theme), issues: fontIssues(project), chosen: fontId, onChange: setFontId }}` to `FrameInspector` (`own` and `issues` from `project`, not `played`, memoised on `project`); in the key handler, return early also for `target instanceof HTMLSelectElement`.
- Tests:
  - `apps/story/src/components/__tests__/font-picker.test.ts` (create, jsdom, `render` + `fireEvent`):
    - the select (by role `combobox`, name "Project font") has 13 options and four `optgroup`s labelled Sans, Display, Serif, Mono; the first option reads `As in the project (Inter)` for `own` Inter;
    - with `chosen: null` the preview's `style.fontFamily` contains `Inter Variable`; with `chosen: 'lora'` it contains `Lora Variable`;
    - choosing `montserrat` calls `onChange('montserrat')`; choosing the first option calls `onChange(null)`;
    - with `issues: ['theme.font: unknown font "comic" …']` a `note` shows the text; with no issues there is no `note`.
  - `apps/story/src/components/__tests__/story-viewer-font.test.ts` (create, jsdom, `ResizeObserver` stubbed as in `story-viewer-captions.test.ts`; project `voiceDemo('voice-clean-read')` with `frames={{ origins: new Map() }}`):
    - the stage's `style.fontFamily` contains `Inter Variable`; after choosing `lora` in the picker it contains `Lora Variable`; after choosing the first option, `Inter Variable` again;
    - `keyDown` `ArrowRight` on the select does not move the playhead (the time slider's value is unchanged);
    - without `frames` there is no font picker.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: a *Font picker* paragraph (where it is, session only, the preview, the warning for an unknown id); the status line of the module stays `InProgress`.
  - `AGENTS.md` feature map row: add `apps/story/src/components/FontPicker.tsx`; tests `font-picker.test.ts`, `story-viewer-font.test.ts`.
- Preview (before the commit): in the player, open *How this frame was made* on a *Frame areas* story; choose Montserrat, Source Serif 4, JetBrains Mono, then *As in the project*: the stage redraws in each (screenshot each), the network loads the chosen font's files only when chosen, the preview line shows Latin and Cyrillic in the chosen font; arrow keys on the open picker do not step the story; another demo starts in its own font again. Record in *Preview notes* (P1.3).
- Acceptance: `pnpm check` passes; the new tests pass; the preview checks hold.
- Commit: `feat(story): font picker in the player's inspector (TM P1.3)`
- Parallel: no

### [x] P1.4 Cut-offs under Inter: check and list

- Files:
  - `docs/product-modules/story/plans/text-measure/P1-fonts.md` (this file, change): fill *Cut-offs under Inter* below.
  - `docs/product-modules/story/text-and-fonts.md` (change): one line under *Measurers*: the estimate was tuned on Segoe UI; the cut-offs found under Inter are listed in this phase file and are fixed by the measurer (P2 to P5), not by retuning.
- Method: D7, on http://localhost:3001/review/frames from the worktree's dev server, a few groups at a time (the page's *Group* filter chips), scrolling until every card shown has its stage (cards draw their stage within 600 px of the viewport). Every key frame the page lists is checked once; the source of a card is its `sourceKey` (demo, v2 or gallery). No code is committed for the check.
- Record, per source kind (demo, v2, gallery): frames checked; new cut-offs as a table `source · frame title · element id · text (first 40 characters) · overflow px (width / height)`; the number of cut-offs gone; and, for the *Frame areas* stories, whether any header or title is cut. Add vertical shifts seen by eye on the stills of the *Frame areas* stories (labels under icons, `LabelGhost`, stop texts), each with source and frame.
- Tests: none (docs only).
- Acceptance: the section is filled; when the result is severe (D7), stop and report it to the lead as a blocking finding instead of retuning anything; `pnpm check` passes.
- Commit: `docs(story): cut-offs under Inter (TM P1.4)`
- Parallel: no

## Cut-offs under Inter

Checked on 2026-12-18 on `/review/frames` (dev server of this worktree, port 3011): all 872 key frames the page lists, each once, measured in Inter and again with `'Segoe UI'` set on its stage (D7). Segoe UI is installed on the checking machine.

**Verdict: not severe.** New cut-offs are on 11 of 872 key frames (1.3%, limit 5%), and no header or title is cut in any *Frame areas* story (the 50 `v3 by hand` frames and the v1 stories of the section: no cut-off at all). Nothing is retuned in P1.

| Source kind | Frames checked | Frames with a cut (Inter) | Frames with new cut-offs | New cut-offs (elements) | Gone (cut in Segoe only) |
|---|---|---|---|---|---|
| demo | 312 | 12 | 9 | 9 | 0 |
| v2 | 102 | 1 | 0 | 0 | 0 |
| gallery | 458 | 16 | 2 | 2 | 0 |
| total | 872 | 29 | 11 | 11 | 0 |

The other cut-offs (18 frames) exist in Segoe UI too and are not new.

New cut-offs (overflow px: width / height):

| Source | Frame title | Element id | Text | Overflow px |
|---|---|---|---|---|
| demo `uc-voice-001`, frames `s14`, `s15`, `s16`, `s17` | Follow the voice v1 · Search | `name` | Local AI Media Library | 0 / 22 |
| demo `uc-voice-002`, frames `s14`, `s15`, `s16`, `s17` | Follow the voice, with pauses v1 · Search | `name` | Local AI Media Library | 0 / 22 |
| demo `verb-explain`, frame `explain-layouts-s6` | explain: a thing and its parts · Team | `pm-title` | Product manager | 8 / 0 |
| gallery `GAL-DATA-01/e`, frame `p1` | One big number · Free by gpt-6.2-sol, with drawings, revised after the judge · Support requests answered over the year | `annualUnit` | support tickets answered | 27 / 0 |
| gallery `GAL-DATA-01/e`, frame `p2` | same version · Annual total divided across 52 weeks | `division` | 48,000 ÷ 52 weeks ≈ | 3 / 0 |

The first two rows are one element in one story (the hub card of *Local AI Media Library* needs a third line under Inter; the story text shows "Library" cut off), listed as eight frames: four distinct frames, shared by the two demos. So there are 4 distinct frames plus 3 others.

Vertical shifts: looked at the contact sheet of the *Frame areas* stills (cards, stats, org chart, icon labels): nothing seen that sits visibly off. Not checked frame by frame at large size.


## Preview notes

### P1.2 (dev server from the worktree on port 3011, built-in browser)

- The stage's computed `fontFamily` is `"Inter Variable", ui-sans-serif, system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` on the home page.
- Looked at: *Quarterly results, v3 by hand* (stat card `+24%` / `Revenue`, title `Q3 results`: Inter shapes, the double-storey `a`, the single-storey `g`, the `1` with a flag), `highlight: countries by value` (map names, numbers and the legend `Revenue, M EUR`, `No data` all in Inter). The app's own UI (side list, strip, captions) is Inter as well.
- `document.fonts` entries with status `loaded`: only `Inter Variable`. The resource list holds one font file, `/_next/static/media/inter-latin-wght-normal.<hash>.woff2`; no request to `fonts.googleapis.com` or `fonts.gstatic.com`.
- `/lab/gallery/still?pattern=GAL-BIZ-11&version=l0&t=2` reaches `data-ready="true"`, text in Inter Variable.
- *Beyond slides* was not looked at in P1.2, although the step lists it.
- Not looked at in P1.2: `c05-quarterly-kpis` by that name (the *Quarterly results, v3 by hand* story is the stats story of the section). The dev server was started with `next dev -p 3011` (Turbopack, without the `--webpack` of `pnpm dev:story`); the fonts load the same way.

### P1.3 (dev server from the worktree on port 3011, built-in browser; stopped afterwards)

- *Quarterly results, v3 by hand*, inspector opened: the picker is the first block; the stage's computed `fontFamily` followed each choice: `Montserrat Variable`, `Source Serif 4 Variable`, `JetBrains Mono Variable`, and `Inter Variable` again on *As in the project*.
- Font files fetched, in order: `inter-latin` at the start; then `montserrat-latin` and `montserrat-cyrillic` on choosing Montserrat; `source-serif-4-latin` and `-cyrillic` on Source Serif 4; `jetbrains-mono-latin` and `-cyrillic` on JetBrains Mono; `inter-cyrillic` only when Inter was back (the preview line shows Cyrillic). Nothing else, no other family, no Google host. The picker's list loads no file (options are not styled).
- Lora was chosen in a second pass with the keyboard check: an ArrowRight keydown on the focused select left the time slider where it was. Choosing *Quarterly review (script)* afterwards showed the select on *As in the project* and the stage in Inter.
- Screenshots were not kept as images (deviation 5), and none were taken in P1.3: the stage redraw was checked only through computed styles and the loaded `document.fonts` entries, not by looking at screenshots.

## Risks and edge cases

- **Inter is wider than Segoe UI.** The estimate (`verbs/children.ts`: `STATEMENT_GLYPH` 0.56, `LETTER_SLACK`, the `lineEms` table) was tuned on Segoe UI. Titles on one line (`nowrap`) can now be cut at their box's edge, and two-line texts (`textWrap: balance`) can need a third line. P1 lists them (P1.4) and does not retune; P2 to P5 replace the guess with the measurer.
- **Vertical metrics differ.** Inter's ascender, descender and line gap are not Segoe UI's. Offsets tuned by eye (`DESCENDERS` in `SlotFace`, `FIRST_LINE_MARGIN`, `STOP_TEXT_MARGIN`, `LabelGhost`) may sit a few pixels off; P1.4 lists what it sees.
- **Swap flash.** With `font-display: swap` the first paint may use the fallback for a moment. Harmless in the player; stills wait for fonts (D5). The judge's earlier stills were taken in Segoe UI, so judge scores across the change are not comparable.
- **Weights outside a font's axis** are clamped: 750 draws as 700 in IBM Plex Sans and Lora. Open Sans has no weight under 300 (the stage uses none).
- **Scripts.** Montserrat, Nunito and Lora have no Greek; Greek text falls back to the system font in them.
- **Package upgrades change widths.** Versions are pinned exactly; P3's accuracy check must be re-run after any upgrade.
- **Not covered by P1:** the parked video export (`apps/story/hyperframes/index.html` keeps `"Segoe UI"`), the story frames in the deck editor (`apps/web`, M5), and the model's checks on the server (they keep the estimate until the server measurer, roadmap).
- **The app's UI** changes from Segoe UI to Inter too (labels, lab panels); widths of UI text change slightly.
- **jsdom** has no `document.fonts`; JudgeStill guards it, and no test relies on real font loading.

## Deviations from the master plan

All five accepted by the product owner on 2026-12-18.

1. **P1.3 is split in two**: P1.3 (the font picker) and P1.4 (the check for cut-offs and its list). Same scope; the check is a long browser task that ends in a docs commit, so it gets its own step and commit.
2. **The app's UI font changes too**: `globals.css` sets Inter on `html, body` instead of Segoe UI, besides the stage root the master plan names. Otherwise Segoe UI would stay in the UI and miss on Linux and macOS.
3. **Stills wait for fonts** (`JudgeStill`, D5): not in the master plan; needed so judge stills are not photographed in the fallback font.
4. **"A warning" for an unknown id** is advice, not a validation error: `validate.ts` keeps accepting any string, `fontIssues` produces the warning, shown by `compile-script` and the font picker (D2).
5. **Screenshots** are looked at in the Browser pane and described under *Preview notes*; no image files are committed (the master plan's *Verification* says screenshots go into each phase file).

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1

Findings: 1 blocking, 7 nit. All fixed in P1.fix.

- Blocking: the ArrowRight test in `story-viewer-font.test.ts` could not fail (with a voice demo `stepForward()` only calls `playTo`, time moves on later frames). It now asserts the keydown is not default-prevented and the Play button stays "Play", with a control case on `document.body` that turns it to "Pause". Checked: it fails without `|| target instanceof HTMLSelectElement` in `StoryViewer.tsx`.
- Nit: `fontId` state sat between a doc comment and `played`; moved.
- Nit: `FontPicker` used a fixed `SELECT_ID`; now `useId()`.
- Nit: `project-fonts.test.ts` read files by a hand-fixed `pathname`; now `fileURLToPath`.
- Nit: `text-and-fonts.md` had the font ids in a separate line; they are in the catalogue table now.
- Nit: the *Font picker* paragraph said the inspector is redrawn; it says "the stage and the rail".
- Nit: `map-loading.test.ts` did not check the waiting text; it does (`Loading the map…`).
- Nit: the preview notes now say plainly that *Beyond slides* was not looked at in P1.2 and that P1.3 was checked by computed styles, not screenshots.

Fix commit: `630b4a2` (P1.fix).

### Round 2 (fix range `f3b1522..630b4a2`)

No blocking findings. All eight round-1 findings confirmed fixed; a mutation run without the `HTMLSelectElement` guard makes the ArrowRight test fail on both of its assertions. One nit (the fix commit named by step, not hash) fixed in the plan-status commit.
