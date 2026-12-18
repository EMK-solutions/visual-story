# P3 — Browser measurer

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P3 gives `apps/story` a **text measurer for the browser**: canvas `measureText` in the project's loaded web font, behind story-core's `TextMeasurer` interface. P4 lays stories with areas out in the browser with it, P7 relays them out on live edits. P3 does not use it for layout yet. After P3:

- `apps/story/src/lib/measure/canvas-measurer.ts`: `createCanvasMeasurer()`, a `TextMeasurer` with id `canvas` that measures each line on a canvas in the CSS font of its `MeasureStyle`, breaks lines with story-core's `wrapText`, and caches widths. The canvas call is passed in, so jsdom tests use a fake;
- `apps/story/src/lib/measure/use-text-measurer.ts`: `useTextMeasurer(fontId, sample)`, which returns the estimate until the project font's faces are loaded (every weight the stage draws, every script in the sample), then the canvas measurer. Its identity is stable, so memoised layouts run once more when it is ready. It is safe on the server;
- a check page, `/lab/measure`, measures every text of the twelve hand-written v3 stories as the stage draws it (`SlotFace` in the DOM, `Range` rects) and with the canvas measurer, and lists the differences. The numbers go into this file (target: within 1%).

Decision record: [ADR-009](../../../../technical-architecture/adr-009-text-measure-and-fonts.md) (point 2: browser first). Module doc: [text-and-fonts.md](../../text-and-fonts.md).

Rules to follow (link, not copy):

- [root AGENTS.md](../../../../../AGENTS.md): coding standards (no `any`, immutable updates, files under 800 lines, functions under 50, no `console.log`), testing, git, *Before you finish*;
- [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md): pure, no globals, everything public through `src/index.ts`, tests in `src/__tests__/`;
- `apps/story`: the `@/` alias for `src/`; tests are `src/**/*.test.ts` (Vitest, `environment: 'node'`, no `.tsx` test files: render with `createElement` and `renderToStaticMarkup`). A test that needs a DOM starts with `// @vitest-environment jsdom` and uses `renderHook` from `@testing-library/react` (`use-media-playhead.test.ts` is the pattern). `user-event` is not installed. Hooks start with `'use client'` (as `use-media-playhead.ts`).

What earlier phases left:

- P1: twelve `@fontsource-variable` packages imported once by `apps/story/src/app/project-fonts.ts`. Each package's `index.css` declares one `@font-face` per script subset (`unicode-range`, `font-display: swap`) with only the `wght` axis (`font-weight: <min> <max>`), so a weight needs no file of its own, but a script does: Latin and Cyrillic load separately. The stage sets `font-family: fontStack(fontOf(theme))` on its root (`Stage.tsx`, `stageStyle`); `JudgeStill` waits for `document.fonts.ready`; jsdom has no `document.fonts`.
- P2: story-core `measure.ts` (`TextMeasurer`, `MeasureStyle`, `measureStyle`, `wrapText`, `estimateMeasurer`), `text-styles.ts` (`TEXT_STYLES`; letter spacing 0 in every row), `fonts.ts` (`FONT_CATALOGUE`, `fontStack`, `drawnWeight`, `STAGE_FONT_WEIGHTS`). P2's *Risks* left to P3 whether a real measurer adds room beside the words; D2 below decides it.

What the stage draws (checked 2026-12-18 in `SlotFace.tsx` and `Stage.tsx`), which the measurer must match:

| Kind | Font size | Weight (CSS) | Spacing, transform | White space | Drawn padding beside the words |
|---|---|---|---|---|---|
| statement | the article's `fontSize: textFont(…)` (`Stage.tsx`) | `textWeight('statement', look)` | none | normal; two lines: `text-wrap: balance` | none |
| title, caption | as statement | `textWeight(kind, look)` | none | `nowrap`, `overflow: hidden`, `text-overflow: ellipsis`; two lines: balance | none (`0.12em` above and below only) |
| body | `30px` (`TEXT_STYLES.body.size`) | 400 | none | normal, `width: 100%` of the box | none |
| lane | `40px` | 650 | none | normal | 36 px inset from the lane's corner (not beside the words) |

No text kind sets `letter-spacing`, `text-transform`, `font-feature-settings` or `font-variation-settings`; the browser clamps a weight outside a face's range as `drawnWeight` does. The stage's `scale` transform is applied after layout, so widths are in design pixels.

The twelve v3 stories (`apps/story/frame-areas/*.project.json`, read through `frameAreaStory(id)`) hold 116 texts (2026-12-18): 111 one-line titles, 3 two-line titles and 2 lane titles; no statement, caption or body, and no `look.weight`. Their characters beyond Latin letters, digits and punctuation: `·`, `×`, `≈`, `½`. All have no `theme`, so they draw in Inter.

## Design

### D1. The canvas measurer (`apps/story/src/lib/measure/canvas-measurer.ts`)

```ts
import { DEFAULT_FONT_ID, FONT_CATALOGUE, fontStack, isFontId, wrapText, type MeasureStyle, type TextMeasurer, type WrappedText } from '@visual-flow/story-core';

/** The advance width of `text` in the CSS `font`, as a 2D canvas measures it. The one call to the canvas; tests pass a fake. */
export type TextWidthFn = (font: string, text: string) => number;

/** What `contextTextWidth` needs of a 2D context (`CanvasRenderingContext2D` and `OffscreenCanvasRenderingContext2D` both have it). */
export interface TextContext {
  font: string;
  measureText(text: string): { width: number };
}

export type CanvasBackend = 'offscreen' | 'element';

export interface CanvasMeasurerOptions {
  /** Omitted: `browserTextWidth()`. */
  textWidth?: TextWidthFn;
  /** Most widths kept; omitted: `MAX_CACHE_ENTRIES`. */
  maxEntries?: number;
}

export interface CanvasMeasurer extends TextMeasurer {
  /** The words alone on one line, as drawn: spaces collapsed as CSS does, plus letter spacing; no room, not rounded. */
  wordsWidth(text: string, style: MeasureStyle): number;
  /** Widths in the cache now. */
  readonly cacheSize: number;
}

export const CANVAS_MEASURER_ID = 'canvas';
export const MAX_CACHE_ENTRIES = 5000;

/** CSS `font` shorthand of a style: `<weight> <size>px <fontStack>`. A font outside the catalogue draws as the default font. */
export function canvasFont(style: MeasureStyle): string;
/** White space as CSS `white-space: normal` and `nowrap` collapse it: runs of space, tab, LF, CR and FF become one space, none at either end. No-break spaces stay. */
export function collapseSpaces(text: string): string;
/** A `TextWidthFn` on one context: sets `font` only when it changes, returns `measureText(text).width`. */
export function contextTextWidth(context: TextContext): TextWidthFn;
/** Which canvas `browserTextWidth(prefer)` uses: `offscreen` when asked for and `OffscreenCanvas` exists; else `element` when `document` exists; else null (the server). */
export function canvasBackend(prefer?: CanvasBackend): CanvasBackend | null;
/** A `TextWidthFn` on a 1 × 1 canvas of `canvasBackend(prefer)`, made on the first call (never at import or construction). Throws `Error('No 2D canvas to measure text on')` when there is none or its `getContext('2d')` is null. */
export function browserTextWidth(prefer?: CanvasBackend): TextWidthFn;
export function createCanvasMeasurer(options?: CanvasMeasurerOptions): CanvasMeasurer;
```

Details:

- **Canvas.** `prefer` defaults to `'offscreen'`. `offscreen`: `new OffscreenCanvas(1, 1).getContext('2d')`; `element`: `document.createElement('canvas').getContext('2d')`. No silent fallback from one to the other: `canvasBackend` names the one used, so the check page (D4) reports it. An `OffscreenCanvas` made on the main thread draws with `document.fonts`; D4 checks this against the element canvas.
- **Font string.** `canvasFont(style)` = `` `${style.weight} ${style.size}px ${fontStack(FONT_CATALOGUE[isFontId(style.font) ? style.font : DEFAULT_FONT_ID])}` ``. `style.weight` is already the drawn weight (`drawnWeight`), `style.size` is written as JavaScript prints the number (`57.199999999999996px` is valid CSS). The fonts are variable with the `wght` axis only (`index.css` of each package), so the weight in the string selects the axis value; no `font-variation-settings` is needed. If the app ever imports a package's `opsz.css`, the DOM applies `font-optical-sizing: auto` and the check must be run again.
- **Letter spacing** is added by hand, not with the canvas `letterSpacing` property (not in every browser, and 0 everywhere today): `letterSpacing × size × Array.from(collapsed).length` (code points; CSS adds the spacing after every character, the last one too).
- **`wordsWidth(text, style)`**: `collapsed = collapseSpaces(text)`; `''` → 0 without calling the canvas; else `raw = cached(canvasFont(style), collapsed)` plus the letter spacing. The whole string is measured at once (kerning across spaces is kept), at the drawn size (no scaling from a reference size).
- **`lineWidth(text, style)`** = `Math.ceil(wordsWidth(text, style) + style.room)`. `room` is D2's; rounding up to a whole pixel keeps a `nowrap` title from showing "…" when the DOM rounds its width a sub-pixel higher.
- **`wrap(text, style, maxWidth, maxLines)`** = `wrapText(text, style, maxWidth, (line) => wordsWidth(line, style), maxLines)`: lines break on the words' own widths, as CSS breaks a body text at its box's width; no room, no rounding. `width` is the widest line's `wordsWidth`.
- **Cache**: a private `Map<string, number>`, key `` `${font}\n${collapsed}` `` (the font string holds weight, size and family), value the raw canvas width (letter spacing and room are added after, so they need no key). When it holds `maxEntries` and a new key comes, the oldest entry is deleted first (`map.keys().next().value`, insertion order). The map is the measurer's only mutable part; each `createCanvasMeasurer()` has its own, so a new measurer starts empty. 5000 entries are a few hundred kilobytes.
- The returned object is `Object.freeze`d with a `cacheSize` getter; `id` is `CANVAS_MEASURER_ID`. It reads `font`, `size`, `weight`, `letterSpacing`, `lineHeight` (through `wrapText`) and `room`; it ignores `kind`, `box` and `estimate`.
- No `document` or `OffscreenCanvas` is touched at import or when `createCanvasMeasurer()` runs: only the first measurement of a non-empty text calls `browserTextWidth`'s factory. So the hook can create the measurer during render and SSR never fails.

### D2. The room beside the words: `MeasureStyle.room` (story-core)

The estimate's `glyphs` and `letters` rules (`textWidth`, `letterWidth`) include side room, `STATEMENT_PADDING × box` (0.4 × the box height in all), and the layout uses that width as the box: a statement on paper gets 0.2 × its height of paper on each side, a title some air before its box's edge. The room is not drawn as CSS padding, but the layout relies on it. A canvas measurer that returned the words alone would give boxes without it, so the two measurers would not be interchangeable. The `{ slack }` rules (the compact look, the cut-off check, a lane's title) have no room: they compare words with the room there is.

So `MeasureStyle` gets one field, set by `measureStyle` and read by every real measurer:

```ts
export interface MeasureStyle {
  // … as in P2 …
  /**
   * Design px the box of one line needs beside the words, both sides together: `STATEMENT_PADDING × box` under the
   * rules `glyphs` and `letters`, 0 under `{ slack }`. The estimate's formulas already hold it and ignore this field;
   * a real measurer adds it in `lineWidth`, never in `wrap`.
   */
  room: number;
}
```

`measureStyle(kind, font, at, estimate)`: `const box = at.box ?? size * row.lineHeight;` (as today), `room: estimate === 'glyphs' || estimate === 'letters' ? STATEMENT_PADDING * box : 0`. Nothing else changes; the estimate does not read `room`, so every number P2 pinned stays the same.

The contract of `TextMeasurer` (doc comments in `measure.ts`, exact wording):

- `lineWidth`: "The width of the box one line needs: the words as drawn plus `style.room`. The estimate's formulas hold the same room; a real measurer adds it and rounds up to a whole pixel."
- `wrap`: "The words broken into lines no wider than `maxWidth`, at most `maxLines` (omitted: no limit). A real measurer breaks on the words' own widths, without `room`; the estimate breaks on its `lineWidth`."

So under `glyphs` and `letters` both measurers give the box width (words plus room), and under `{ slack }` both give the words. `wrap` of the estimate keeps P2's behaviour (no caller yet); P6, which first calls `wrap`, passes a `{ slack: 1 }` style so the two agree there too.

### D3. Waiting for the font (`font-loading.ts`, `use-text-measurer.ts` in `apps/story/src/lib/measure/`)

```ts
// font-loading.ts (pure: the font set is passed in)
import type { FontId } from '@visual-flow/story-core';

/** What the hook needs of `document.fonts` (a `FontFaceSet`). */
export interface FontSet {
  check(font: string, text?: string): boolean;
  load(font: string, text?: string): Promise<unknown>;
}
/** Letters loaded with every sample, so Latin is there even for a story with none. */
export const LATIN_PROBE = 'Ag';
/** The distinct characters of `LATIN_PROBE + text`, white space (`\s`) left out, sorted by UTF-16 code unit (`[...set].sort().join('')`). */
export function sampleChars(text: string): string;
/** One CSS font per weight the stage draws in this font: `` `${w} 16px '${family}'` `` for each distinct `drawnWeight(font, w)` of `STAGE_FONT_WEIGHTS`, ascending. The family alone, no fallback stack. */
export function fontLoads(fontId: FontId): string[];
/** Every `fonts.check(font, chars)` of `fontLoads(fontId)` is true. */
export function isFontLoaded(fonts: FontSet, fontId: FontId, chars: string): boolean;
/** `Promise.all` of `fonts.load(font, chars)` for each of `fontLoads(fontId)`; resolves to undefined, rejects as the font set does. */
export function loadFont(fonts: FontSet, fontId: FontId, chars: string): Promise<void>;
/** `document.fonts` in a browser that has it; null on the server and in jsdom. */
export function browserFonts(): FontSet | null;
```

`document.fonts.load(font, text)` loads the faces of the family whose `unicode-range` meets `text`; so the sample decides which scripts load (Inter for a Russian story: `latin` for the probe, `cyrillic` for the words). Inter gives seven loads (400 to 750), Lora six (750 draws as 700); all hit the same few variable files.

```ts
// use-text-measurer.ts
'use client';
export interface TextMeasurerOptions {
  /** The font set to check and load; omitted: `browserFonts()`. Tests pass a fake. */
  fonts?: FontSet | null;
}
/**
 * The measurer for texts drawn in `fontId`: `estimateMeasurer` (the same object) on the server, on the first render in
 * the browser, and until the faces for `sample` (the story's texts) are loaded; then a canvas measurer, the same object
 * until another load settles. Use it only for styles in `fontId`.
 */
export function useTextMeasurer(fontId: FontId, sample?: string, options?: TextMeasurerOptions): TextMeasurer;
```

Behaviour, in this order:

1. `const chars = sampleChars(sample ?? '')`; ``const key = `${fontId}|${chars}` ``.
2. `isMounted` state, false on the first render, set true in a mount effect. Until then `fonts` is `null`, so the first client render equals the server render (no hydration mismatch when P4 lays out from the measurer).
3. After mount, `fonts = options.fonts !== undefined ? options.fonts : browserFonts()`.
4. An effect on `[fonts, fontId, chars]`: when `fonts` is null or `isFontLoaded(fonts, fontId, chars)`, nothing. Else `loadFont(fonts, fontId, chars)`; when it settles, **resolved or rejected**, and the effect is still current (a cleanup flag), `settled` becomes `{ key, generation: previous + 1 }` (one state object, updated with a function). A rejected load still counts as settled: the stage then draws the fallback font, and the canvas measures what is drawn. No logging.
5. `canvas = useMemo(() => createCanvasMeasurer(), [settled.generation])`: a new measurer (and an empty cache) after every settled load, so no width measured in a fallback font survives the load.
6. `isReady = fonts !== null && (settled.key === key || isFontLoaded(fonts, fontId, chars))`; the hook returns `isReady ? canvas : estimateMeasurer`.

So: a font that is already loaded (the picker going back to Inter, or a sample that gains a letter of a loaded script during a live edit, P7) is ready at once and keeps the measurer's identity; a font or script that must load gives the estimate until it has loaded, then a new identity, once. `isFontLoaded` runs on each render after mount (seven `check` calls; microseconds).

P4 calls `useTextMeasurer(fontOf(project.theme).id, <every text of the story joined by spaces>)`.

### D4. The accuracy check (`/lab/measure`)

A dev page of the story app (the whole app is a dev tool; the page is not added to the site bar, `SITE_AREAS` stays as it is). It renders texts with the stage's own text component, `SlotFace`, in a container that sets what the stage's `article` sets for a text (`fontFamily` of the font, `fontSize`), measures each in the DOM and with the canvas measurer, and shows a Markdown report to copy into this file.

**Probes and cases** (`apps/story/src/components/lab/measure/measure-probes.ts`, pure):

```ts
import type { FontId, LookWeight, MeasureStyle, SlotContent, TextKind } from '@visual-flow/story-core';
import type { FrameAreaId } from '@/components/frame-area-demos';

export interface MeasureProbe {
  source: FrameAreaId | 'extra';
  elementId: string;
  text: string;
  kind: TextKind;
  look?: LookWeight;
  /** Height of the box of ONE line (box kinds: the size follows it; fixed kinds ignore it). */
  box: number;
  lines?: 2;
}
export interface MeasureVariant { kind: TextKind; look?: LookWeight }
export interface MeasureCase { probe: MeasureProbe; variant: MeasureVariant; isAsDrawn: boolean }
export interface WrapCase { probe: MeasureProbe; width: number }

export const CASE_VARIANTS: readonly MeasureVariant[];
export const EXTRA_TEXTS: readonly string[];
export const EXTRA_BOX = 110;
export const WRAP_WIDTHS: readonly number[]; // [240, 480, 720]

export function referenceProbes(): MeasureProbe[];
export function measureCases(probes: readonly MeasureProbe[]): MeasureCase[];
export function wrapCases(probes: readonly MeasureProbe[]): WrapCase[];
export function variantLabel(variant: MeasureVariant): string; // `${kind}` or `${kind}/${look}`
export function caseLabel(c: MeasureCase): string; // `${source}/${elementId} · ${variantLabel} · "${first 40 characters}"`
export function caseStyle(probe: MeasureProbe, variant: MeasureVariant, font: FontId): MeasureStyle; // measureStyle(variant.kind, font, { box: probe.box, look: variant.look }, { slack: 1 })
export function caseContent(probe: MeasureProbe, kind: TextKind): SlotContent; // lane → { kind: 'lane', title }; statement → { kind: 'text', text }; else { kind: 'text', text, style: kind }
```

- `referenceProbes()`: for each id of `FRAME_AREA_IDS` in order, `frameAreaStory(id)`; for each element in `story.elements` order whose content is `text` (kind `textKindOf(content)`, `look: element.look?.weight`, `lines: content.lines === 2 ? 2 : undefined`) or `lane` (kind `lane`, text `content.title`): the element's height in the first snapshot (in `story.snapshots` order) where its world state (`resolveWorldStates(elements, snapshot.states)`) has `opacity > 0`, else the first where it has a state; no state anywhere: skipped. `box = height / (lines === 2 ? TWO_LINE_BOX : 1)`. Then one probe per `EXTRA_TEXTS` entry: `source: 'extra'`, `elementId: 'x<n>'` (n from 1), kind `body`, `box: EXTRA_BOX`.
- `CASE_VARIANTS`, in this order: `statement`, `statement/regular`, `statement/bold`, `title`, `title/regular`, `title/bold`, `caption`, `caption/regular`, `caption/bold`, `body`, `lane`. The v3 texts are all titles, so each text is also measured as every other kind and weight the stage draws.
- `measureCases(probes)`: per probe, first the as-drawn case (`{ kind: probe.kind, look: probe.look }`, `isAsDrawn: true`), then every variant of `CASE_VARIANTS` that differs from it in kind or look (`isAsDrawn: false`): 11 cases per probe.
- `wrapCases(probes)`: every probe at each of `WRAP_WIDTHS`, measured as `body`.
- `EXTRA_TEXTS` (exactly, in this order; they bring in the scripts, signs and breaks the v3 texts lack):
  1. `Квартальный обзор: выручка выросла на 12%`
  2. `Ελληνικά γράμματα και αριθμοί 2026`
  3. `Tiếng Việt có dấu`
  4. `Straße, Œuvre, Ångström, Łódź`
  5. `48,000 ÷ 52 weeks ≈ 923 a week · ½ off × 2`
  6. `well-known, state-of-the-art, North Rhine-Westphalia`
  7. `Before—after, 2020–2026, and/or, A/B tests`
  8. `MMMM WWWW iiii llll 0123456789`
  9. `Support requests answered over the year, by team and by month, with the share each team took on as the year went on`
  10. `Ligatures: office, flow, affinity; quotes “like this” and ‘this’`
  11. `Tabs\tand  double  spaces` (a real tab, two double spaces)
  12. `Supercalifragilisticexpialidocious`

**Report** (`measure-report.ts`, pure):

```ts
import type { CanvasBackend } from '@/lib/measure/canvas-measurer';
import type { FontId } from '@visual-flow/story-core';

export interface WidthResult { label: string; variant: string; isAsDrawn: boolean; dom: number; canvas: number }
export interface WidthSummary { count: number; maxError: number; meanError: number; over: number; worst: WidthResult[] }
export interface WrapResult { label: string; width: number; dom: string[]; canvas: string[] }
export interface WrapSummary { count: number; mismatches: WrapResult[] }
export interface FontReport {
  font: FontId;
  backend: CanvasBackend;
  /** Every case. */
  all: WidthSummary;
  /** The as-drawn cases of the v3 texts only (`source` not `extra`). */
  asDrawn: WidthSummary;
  /** Per variant label, in `CASE_VARIANTS` order. */
  variants: ReadonlyArray<{ variant: string; summary: WidthSummary }>;
  wraps: WrapSummary;
  /** Time of the canvas side of all width and wrap cases, cold cache. */
  canvasMs: number;
}

export const ERROR_LIMIT = 0.01;
export const WORST_SHOWN = 10;
/** `|canvas − dom| / dom`; 0 when both are 0; `Infinity` when only `dom` is 0. */
export function relativeError(result: Pick<WidthResult, 'dom' | 'canvas'>): number;
/** Over `results`: count, the largest and the mean `relativeError`, how many exceed `limit` (strictly), the `worst` largest (descending, ties in input order). Empty: all zero, no worst. */
export function summarizeWidths(results: readonly WidthResult[], limit?: number, worst?: number): WidthSummary;
/** A mismatch is a case whose lines differ after `collapseSpaces` of each line and dropping empty lines. */
export function summarizeWraps(results: readonly WrapResult[]): WrapSummary;
/** The Markdown D4 describes: the summary table of every report, then per report its variant table, its worst cases and its wrap mismatches. */
export function markdownReport(reports: readonly FontReport[]): string;
```

Markdown format (pinned so P3.4 can paste it): errors as percentages with three decimals (`0.042%`), pixels with two decimals.

```
| Font | Backend | Cases | As drawn (v3): max | All: max | All: mean | Over 1% | Wrap mismatches | Canvas ms |
### <label of the font> (<backend>)
| Variant | Cases | Max | Mean | Over 1% |
| Case | DOM px | Canvas px | Error |          (WORST_SHOWN rows of `all.worst`)
| Case | Width | DOM lines | Canvas lines |    (every wrap mismatch; lines joined with ` / `; "none" when there is none)
```

**DOM side** (`dom-measure.ts`, browser only, not unit-tested: jsdom has no layout):

```ts
/** Width of the words in `span`: a `Range` over its contents, `getBoundingClientRect().width`. */
export function domTextWidth(span: Element): number;
/** The lines the browser broke `span`'s text into: one `Range` per code point of each text node (a `TreeWalker` with `SHOW_TEXT`); a character starts a new line when the top of its first client rect differs from the current line's by more than half the computed line height; a character with no rect (collapsed space) joins the current line; each line is `collapseSpaces`d and empty lines dropped. */
export function domLines(span: Element): string[];
/** Loads `font` for every probe's text (`loadFont(document.fonts, font, sampleChars(all texts))`), waits for `document.fonts.ready` and two animation frames, then measures every `[data-case="<i>"]` and `[data-wrap="<j>"]` under `root` (its first `span`) in the DOM and with `createCanvasMeasurer({ textWidth: browserTextWidth(backend) })` (`wordsWidth(text, caseStyle(…))`; wraps: `wrap(text, caseStyle(probe, { kind: 'body' }, font), width).lines`), timing the canvas side with `performance.now()`. */
export async function measureFont(root: HTMLElement, font: FontId, backend: CanvasBackend, cases: readonly MeasureCase[], wraps: readonly WrapCase[]): Promise<FontReport>;
```

**Page** (`apps/story/src/app/lab/measure/page.tsx` → `MeasureCheck`):

- `MeasureCheck.tsx` (`'use client'`): state `font` (`FontId`, initially `'inter'`), `backend` (`'offscreen'`), `run: { queue: FontId[]; reports: FontReport[] } | null`. Controls: a select *Font* (the twelve, `FONT_IDS` order, catalogue labels), a select *Canvas* (`offscreen`, `element`), a button *Measure* (`run = { queue: [font], reports: [] }`), a button *All fonts* (`run = { queue: [...FONT_IDS], reports: [] }`), both disabled while a queue is not empty. The probe area is `<div ref={probesRef}><MeasureProbes … /></div>` (`useRef<HTMLDivElement>(null)`). An effect with deps `[head, backend, cases, wraps]` (`head = run?.queue[0]`), when `head` is set: `measureFont(probesRef.current, head, backend, cases, wraps)` (a null ref rejects with `Error('No probe area')`); when it resolves and is still current, the head leaves the queue and its report is added. The probe area draws in the head of the queue, else in `font`. Below the controls: `<p data-testid="measure-status">` (`Measuring <label>…`, `Done`, or `Not measured yet`), and, once a run has reports, `<pre data-testid="measure-report">{markdownReport(reports)}</pre>`. A run's error (a rejected `measureFont`) shows in the status line and empties the queue.
- `MeasureProbes.tsx`: props `font`, `cases`, `wraps`; a `<div data-testid="measure-probes">` with, per case `i`, `<div data-case={i} style={{ fontFamily: fontStack(font), fontSize: style.size, width: 'max-content', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>` holding `<SlotFace content={caseContent(probe, variant.kind)} accent="#2563eb" tone="light" {...(variant.look ? { weight: variant.look } : {})} />`; per wrap case `j`, `<div data-wrap={j} style={{ fontFamily, width: <width>px, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>` with the body text's `SlotFace`. Two-line titles are measured as one line (the width cases are about `lineWidth`; `text-wrap: balance` is P4.3's).
- The cases and wraps are computed once (`useMemo` of `referenceProbes()`).

**Verdict rules** (P3.4): the default font decides. Inter with the `offscreen` backend: `all.maxError ≤ 1%` passes. Over 1% in Inter, or `offscreen` worse than `element` by more than 0.1 percentage point, is a **blocking finding** for the lead (no fix in P3.4). Other fonts over 1% and every wrap mismatch are listed in this file, not blocking; wrap mismatches go to P6 (it uses `wrap`).

## Steps

### [x] P3.1 The canvas measurer, and the room beside the words

- Files:
  - `packages/story-core/src/measure.ts` (change): `MeasureStyle.room` with D2's doc comment; `measureStyle` sets it (D2); the doc comments of `TextMeasurer.lineWidth` and `.wrap` get D2's wording; the doc comment of `TextMeasurer.id` says "`estimate` or `canvas`". Nothing else.
  - `apps/story/src/lib/measure/canvas-measurer.ts` (create): everything in D1. Under 160 lines; each function under 50.
- Tests:
  - `packages/story-core/src/__tests__/measure.test.ts` (change), `describe('measureStyle')`:
    - `room` is `STATEMENT_PADDING * 110` for `title` at box 110 under `'glyphs'` and under `'letters'`; 0 under `{ slack: 1 }` and `{ slack: 1.08, font: 'box' }`; `body` without a box under `'glyphs'`: `STATEMENT_PADDING * (30 * 1.35)` (in that order: `measureStyle` computes the box first); `lane` under `{ slack: 1 }`: 0;
    - the estimate ignores `room`: over the existing `STRINGS` and heights 55 and 110, `estimateMeasurer.lineWidth(s, { ...style, room: 999 })` `toBe` `estimateMeasurer.lineWidth(s, style)` for the rules `'glyphs'`, `'letters'` and `{ slack: 1 }`.
    - Every other case of `measure.test.ts`, `measure-seam.test.ts`, `replay.test.ts` and `areas-*.test.ts` passes unchanged.
  - `apps/story/src/lib/measure/__tests__/canvas-measurer.test.ts` (create, node). A fake `TextWidthFn` records its calls and returns `text.length × size / 2` (size parsed from the font string's `<n>px`):
    - `canvasFont`: `measureStyle('body', 'inter', {}, { slack: 1 })` → exactly `` 400 30px 'Inter Variable', ui-sans-serif, system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif ``; a `title` at box 110 → `` `700 ${textFont(110)}px ${fontStack(FONT_CATALOGUE.inter)}` ``; `title` bold in Lora → starts with `700 ` and holds `'Lora Variable'` and `Georgia`; a style whose `font` is not a catalogue id (cast through `JSON.parse`) → the Inter family;
    - `collapseSpaces`: `'  a \t b\n'` → `'a b'`; `'a\u00a0 b'` → `'a\u00a0 b'` (the no-break space stays); `''` and `' \n '` → `''`;
    - `wordsWidth`: `'  Revenue  up '` is measured as `'Revenue up'` (the fake's recorded text); `''` and `'   '` → 0 and the fake is not called; letter spacing: `{ ...style, letterSpacing: 0.05 }` adds `0.05 × size × 2` for `'Ж🚀'` (two code points);
    - `lineWidth`: `title` at box 110, rule `'glyphs'`: `Math.ceil(words + STATEMENT_PADDING * 110)`; rule `{ slack: 1 }`: `Math.ceil(words)`; `''` under `'glyphs'` at 110 → 44 (`textWidth('', 110)` is 44 too); the result is an integer; the words are the same under `'glyphs'`, `'letters'` and `{ slack: 2 }` (the estimate fields are ignored);
    - `wrap`: with a fake of 10 px per character and a `body` style, `'aa bb cc'` at 50 → lines `['aa bb', 'cc']`, `width` 50, `height` `2 * 30 * 1.35`, no overflow (with the room it would break after `aa`); `maxLines: 1` → `['aa bb']`, overflows; `'Supercalifragilistic'` at 50 → one line, overflows;
    - cache: the same text and style twice → one canvas call; another size, another weight or another font → a new call; the same text with only `letterSpacing` changed → no new call, a different width; `cacheSize` counts entries; with `maxEntries: 2`, measuring `a`, `b`, `c` keeps `cacheSize` 2 and measuring `a` again calls the canvas again while `c` does not;
    - `contextTextWidth` on a fake context (a `font` property with a counting setter, `measureText` returning `{ width: text.length }`): two calls in the same font set `font` once, a third in another font sets it again; returns `measureText(text).width`;
    - `canvasBackend` and `browserTextWidth` in node: no `OffscreenCanvas`, no `document` → `canvasBackend()` is null, `browserTextWidth()` does not throw until called, then throws `No 2D canvas to measure text on`; with `vi.stubGlobal('OffscreenCanvas', <class whose getContext('2d') returns a fake context>)` → `canvasBackend()` is `'offscreen'`, `canvasBackend('element')` is null, and `browserTextWidth()('700 10px x', 'abc')` returns the fake's width; a stub whose `getContext` returns null → throws; `vi.unstubAllGlobals()` after each;
    - `createCanvasMeasurer()` with no options makes no canvas (in node it does not throw) until a non-empty text is measured; `id` is `'canvas'`; the object is frozen.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *The measurer seam*: `MeasureStyle` lists `room` (D2: the room of `glyphs` and `letters`, 0 under `{ slack }`; a real measurer adds it in `lineWidth` and rounds up, never in `wrap`); `TextMeasurer`'s bullet says `lineWidth` is the width of the box one line needs. A new section *The browser measurer* after it: the canvas (offscreen by default, the element canvas on request), the font string, collapsed white space, letter spacing by hand, `lineWidth` = ⌈words + room⌉, `wrap` on the words through `wrapText`, the cache (font string and text, 5000 entries, oldest out). *Measurers* table, Browser row: Where `player, lab (apps/story/src/lib/measure/)`, Status `InProgress` (P3: the measurer; P4: layout). US-TF-002 becomes `InProgress`. *Code* table: a row for `apps/story/src/lib/measure/canvas-measurer.ts`; Tests row: `apps/story/src/lib/measure/__tests__/canvas-measurer.test.ts`.
  - `packages/story-core/AGENTS.md`, `measure.ts` row: "`MeasureStyle.room`: the room a real measurer adds in `lineWidth`".
  - `AGENTS.md` feature map row *Story text and fonts*: code `apps/story/src/lib/measure/` (`canvas-measurer.ts`: the browser measurer); tests `apps/story/src/lib/measure/__tests__/canvas-measurer.test.ts`.
- Acceptance: `pnpm check` passes; the new cases pass; `replay.test.ts`, `areas-*.test.ts`, `measure-seam.test.ts` and `apps/story` `frame-areas.test.ts` pass unchanged; `git diff --stat packages/story-core/src` shows only `measure.ts` and `__tests__/measure.test.ts`. By hand: none (P3.4 measures in a browser).
- Commit: `feat(story): canvas text measurer and the room beside the words (TM P3.1)`
- Parallel: no

### [x] P3.2 `useTextMeasurer`: the estimate until the font is loaded

- Files:
  - `apps/story/src/lib/measure/font-loading.ts` (create): D3's first block. Under 80 lines.
  - `apps/story/src/lib/measure/use-text-measurer.ts` (create): D3's second block and its six behaviours. Under 80 lines.
- Tests:
  - `apps/story/src/lib/measure/__tests__/font-loading.test.ts` (create, node):
    - `sampleChars('')` → `'Ag'`; `sampleChars('bb  a\n')` → `'Aabg'`; `sampleChars('Мир')` holds `М`, `и`, `р`, `A`, `g` and nothing else; the same set of characters in another order gives the same string;
    - `fontLoads('inter')` → seven strings, `400 16px 'Inter Variable'` to `750 16px 'Inter Variable'`, ascending; `fontLoads('lora')` → six, the last `700 16px 'Lora Variable'`;
    - `isFontLoaded` is true only when every `check` is true, and passes `chars` as the text; `loadFont` calls `load` once per string of `fontLoads` with `chars`, resolves to undefined, rejects when one load rejects;
    - `browserFonts()` in node → null.
  - `apps/story/src/lib/measure/__tests__/use-text-measurer.test.ts` (create, `// @vitest-environment jsdom`, `renderHook` with `initialProps`, `act`). A fake `FontSet`: a `Set` of loaded font strings decides `check`; `load` returns a promise the test resolves or rejects by hand, and adds the font on resolve:
    - without `options.fonts` (jsdom has no `document.fonts`): the result stays `estimateMeasurer` after mount;
    - the first render returns `estimateMeasurer` even when every `check` is true (record each render's result in an array: the first is the estimate, the last has `id` `'canvas'`); `load` is not called when all is loaded;
    - not loaded: the estimate after mount, `load` called seven times for Inter with `sampleChars(sample)`; after the test resolves them (inside `act`), a canvas measurer; a `rerender` with the same props returns the same object (`toBe`);
    - a rejected load also gives the canvas measurer after it settles;
    - `fontId` changed to `'lora'` (not loaded): the estimate until its loads resolve, then a canvas measurer that is not the Inter one (`not.toBe`);
    - `sample` changed to a text whose new characters `check` reports loaded: the same canvas measurer as before (`toBe`), no new `load`;
    - unmount before the loads resolve, then resolve: no error and no state update (no React warning in the `console.error` spy).
  - `apps/story/src/lib/measure/__tests__/use-text-measurer-ssr.test.ts` (create, node): a component that renders `useTextMeasurer('inter', 'Revenue', { fonts: <fake with check always true> }).id`; `renderToStaticMarkup(createElement(Probe))` contains `estimate`, and the fake's `load` and `check` were not called.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *How fonts load*: "`useTextMeasurer(fontId, sample)` loads the font's faces for the scripts in `sample` at every weight the stage draws (`document.fonts.load`), and gives the estimate until they are loaded"; *The browser measurer*: the hook (the estimate on the server, on the first render and until the faces are loaded; a new measurer after each load; the same object otherwise; a failed load counts as loaded, since the fallback is what is drawn). *Code* table: `font-loading.ts`, `use-text-measurer.ts`; Tests row: the three new files.
  - `AGENTS.md` feature map row: code `use-text-measurer.ts` (waits for the project font), `font-loading.ts`; tests `font-loading.test.ts`, `use-text-measurer.test.ts`, `use-text-measurer-ssr.test.ts`.
- Acceptance: `pnpm check` passes; the new tests pass with no React `act` warning; no other test changes. By hand: none.
- Commit: `feat(story): useTextMeasurer waits for the project font (TM P3.2)`
- Parallel: no

### [x] P3.3 The accuracy check page

- Files:
  - `apps/story/src/components/lab/measure/measure-probes.ts` (create): D4 *Probes and cases*. Imports `FRAME_AREA_IDS`, `frameAreaStory`, type `FrameAreaId` from `@/components/frame-area-demos`; `measureStyle`, `resolveWorldStates`, `textKindOf`, `TWO_LINE_BOX` and types from `@visual-flow/story-core`. Under 160 lines.
  - `apps/story/src/components/lab/measure/measure-report.ts` (create): D4 *Report*. Under 160 lines.
  - `apps/story/src/components/lab/measure/dom-measure.ts` (create): D4 *DOM side*. Imports `browserFonts`, `loadFont`, `sampleChars` from `@/lib/measure/font-loading` (`browserFonts()` null → reject with `Error('No document.fonts')`), `createCanvasMeasurer`, `browserTextWidth`, `collapseSpaces` from `@/lib/measure/canvas-measurer`. Under 140 lines.
  - `apps/story/src/components/lab/measure/MeasureProbes.tsx` (create): D4 *Page*, the probe area.
  - `apps/story/src/components/lab/measure/MeasureCheck.tsx` (create): D4 *Page*, controls, run and report. Under 160 lines.
  - `apps/story/src/app/lab/measure/page.tsx` (create): `export default function MeasureRoute()` returning `<MeasureCheck />`, with a doc comment: "Text measure accuracy: every text of the v3 reference stories drawn by the stage's `SlotFace` and measured in the DOM and on a canvas (TM P3)."
- Tests:
  - `apps/story/src/components/lab/measure/__tests__/measure-probes.test.ts` (create, node):
    - `referenceProbes()`: as many v3 probes as there are `text` and `lane` elements in the twelve projects (counted in the test from `FRAME_AREA_PROJECTS` through `frameAreaStory`), at least 100; all twelve ids appear as `source`; every `box` is finite and above 0; a two-line probe has `box` equal to its element's height divided by 1.5 (find one with `lines: 2`); the lanes have kind `lane`; then `EXTRA_TEXTS.length` (12) extra probes, kind `body`, `box` 110, ids `x1` to `x12`, the tab text kept as written;
    - `measureCases`: 11 cases per probe; the first case of each probe is the as-drawn one and has the probe's kind and look; every variant label of `CASE_VARIANTS` occurs once per probe; `variantLabel({ kind: 'title', look: 'bold' })` is `title/bold`;
    - `wrapCases`: 3 per probe, widths 240, 480, 720;
    - `caseStyle`: a title probe at box 110 → `size` `textFont(110)`, `room` 0; as `body` → size 30; as `caption/bold` in Lora → weight 700;
    - `caseContent`: lane → `{ kind: 'lane', title }`; statement → no `style`; title, caption, body → their `style`;
    - `caseLabel` cuts the text at 40 characters.
  - `apps/story/src/components/lab/measure/__tests__/measure-report.test.ts` (create, node):
    - `relativeError`: `{ dom: 100, canvas: 101 }` → 0.01; `{ dom: 0, canvas: 0 }` → 0; `{ dom: 0, canvas: 1 }` → `Infinity`;
    - `summarizeWidths` on five results: `count`, `maxError`, `meanError` (`toBeCloseTo`); a result at exactly 1% is not `over`, one at 1.0001% is; `worst` sorted by error descending, at most `WORST_SHOWN`; empty input → zeros and no worst;
    - `summarizeWraps`: `['a  b', '']` against `['a b']` is no mismatch; `['a b', 'c']` against `['a', 'b c']` is one;
    - `markdownReport` of two reports: one summary row per report in order, errors written like `0.042%` and pixels like `123.45`, a `### Inter (offscreen)` heading, the variant table, `none` when there is no wrap mismatch.
  - `apps/story/src/components/lab/measure/__tests__/measure-check.test.ts` (create, node, `renderToStaticMarkup(createElement(MeasureCheck))`): one `data-case` per `measureCases(referenceProbes())` entry and one `data-wrap` per `wrapCases` entry; the font select has twelve options and the canvas select two; the status reads `Not measured yet`; no `measure-report`; rendering does not throw in node (no canvas, no `document.fonts`).
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: a section *Accuracy check* under *The browser measurer*: what `/lab/measure` measures (the v3 texts as drawn and in every kind and weight, twelve extra texts, line breaks of `body` at 240, 480 and 720 px), how to run it (`pnpm dev:story`, or `next dev -p 3011` in `apps/story` from a worktree; *Measure*, *All fonts*, the canvas choice), the 1% target; results: "see P3-browser.md *Accuracy*" until P3.4 fills them. *Code* table: the page and `apps/story/src/components/lab/measure/`; Tests row: the three new files.
  - `AGENTS.md` feature map row: code `apps/story/src/app/lab/measure/`, `apps/story/src/components/lab/measure/` (accuracy check page); tests `measure-probes.test.ts`, `measure-report.test.ts`, `measure-check.test.ts`.
- Acceptance: `pnpm check` passes; the new tests pass. Preview before the commit (dev server of this worktree on port 3011: `.claude/launch.json` config `story-3011`, or `pnpm --filter @visual-flow/story exec next dev --port 3011` from `C:\EMK-Dev\VisualStory-text-measure` in the background): http://localhost:3011/lab/measure loads (a 404 means the server is not this worktree's), the probe area shows texts in Inter, *Measure* ends with `Done` and a report. Numbers are not recorded in this step. Stop the server afterwards.
- Commit: `feat(story): accuracy check page for the browser measurer (TM P3.3)`
- Parallel: no

### [x] P3.4 Run the accuracy check and record it

- Files:
  - `docs/product-modules/story/plans/text-measure/P3-browser.md` (this file, change): fill *Accuracy* and *Preview notes* below.
  - `docs/product-modules/story/text-and-fonts.md` (change): under *Accuracy check*, one paragraph with the Inter result (cases, max and mean error, backend) and the date, and the link to this file's *Accuracy*.
- Method: dev server as in P3.3, built-in browser, http://localhost:3011/lab/measure.
  1. Canvas `offscreen`, font Inter, *Measure*; read `[data-testid="measure-report"]` (page text).
  2. Canvas `element`, font Inter, *Measure*; read the report.
  3. Canvas `offscreen`, *All fonts*; read the report.
  4. In the console: `document.fonts.check("400 16px 'Inter Variable'", 'Ж')` and the same with `'Ω'` are `true` after step 1 (the extra texts loaded the Cyrillic and Greek faces); list the font files the page fetched (resource entries ending `.woff2`) and check none comes from a Google host.
  5. Stop the server.
- Record in *Accuracy*: the date and browser (name and version from `navigator.userAgent`); step 1's whole report; step 2's summary row and the difference between the two backends; step 3's summary table; every wrap mismatch with the break the browser made and the one `wrapText` made (the rule that differs, e.g. a break after an em dash or a slash); the canvas time of step 1. Apply D4's *Verdict rules*: on a blocking result, stop and report it to the lead instead of changing code.
- Tests: none (docs only).
- Acceptance: *Accuracy* and *Preview notes* are filled; the verdict is stated; `pnpm check` passes.
- Commit: `docs(story): accuracy of the browser measurer (TM P3.4)`
- Parallel: no

## Accuracy

Run on 2026-12-18 in the built-in browser (`Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/19.39161.1 Chrome/156.0.8078.129 Safari/537.36 MSIX`, so Chromium 156), dev server of this worktree on port 3011, the browser pane visible.

**Verdict: pass, nothing blocking.** Inter with the `offscreen` canvas: `all.maxError` 0.715% (limit 1%). `offscreen` is not worse than `element` (difference 0.000 points). No font is over 1%; no wrap mismatch anywhere.

### Step 1: Inter, `offscreen`

| Font | Backend | Cases | As drawn (v3): max | All: max | All: mean | Over 1% | Wrap mismatches | Canvas ms |
|---|---|---|---|---|---|---|---|---|
| Inter | offscreen | 1408 | 0.373% | 0.715% | 0.018% | 0 | 0 | 199.9 |

| Variant | Cases | Max | Mean | Over 1% |
|---|---|---|---|---|
| statement | 128 | 0.500% | 0.023% | 0 |
| statement/regular | 128 | 0.101% | 0.008% | 0 |
| statement/bold | 128 | 0.715% | 0.031% | 0 |
| title | 128 | 0.598% | 0.027% | 0 |
| title/regular | 128 | 0.101% | 0.008% | 0 |
| title/bold | 128 | 0.715% | 0.031% | 0 |
| caption | 128 | 0.203% | 0.012% | 0 |
| caption/regular | 128 | 0.101% | 0.008% | 0 |
| caption/bold | 128 | 0.715% | 0.031% | 0 |
| body | 128 | 0.015% | 0.003% | 0 |
| lane | 128 | 0.500% | 0.021% | 0 |

Worst cases:

| Case | DOM px | Canvas px | Error |
|---|---|---|---|
| extra/x4 · statement/bold · "Straße, Œuvre, Ångström, Łódź" | 883.42 | 889.73 | 0.715% |
| extra/x4 · title/bold · "Straße, Œuvre, Ångström, Łódź" | 883.42 | 889.73 | 0.715% |
| extra/x4 · caption/bold · "Straße, Œuvre, Ångström, Łódź" | 883.42 | 889.73 | 0.715% |
| extra/x4 · title · "Straße, Œuvre, Ångström, Łódź" | 877.71 | 882.96 | 0.598% |
| extra/x7 · statement/bold · "Before—after, 2020–2026, and/or, A/B tes" | 1232.55 | 1238.86 | 0.512% |
| extra/x7 · title/bold · "Before—after, 2020–2026, and/or, A/B tes" | 1232.55 | 1238.86 | 0.512% |
| extra/x7 · caption/bold · "Before—after, 2020–2026, and/or, A/B tes" | 1232.55 | 1238.86 | 0.512% |
| extra/x4 · lane · "Straße, Œuvre, Ångström, Łódź" | 610.53 | 613.59 | 0.500% |
| extra/x4 · statement · "Straße, Œuvre, Ångström, Łódź" | 873.06 | 877.43 | 0.500% |
| fa-quarterly-results/thanks · statement/bold · "Thank you, team" | 855.31 | 859.13 | 0.447% |

Wrap mismatches: none. Canvas time (cold cache, all width and wrap cases): 199.9 ms.

### Step 2: Inter, `element`

| Font | Backend | Cases | As drawn (v3): max | All: max | All: mean | Over 1% | Wrap mismatches | Canvas ms |
|---|---|---|---|---|---|---|---|---|
| Inter | element | 1408 | 0.373% | 0.715% | 0.018% | 0 | 0 | 201.9 |

The variant table rows match step 1 row for row. Difference between the backends: 0.000 points in `all.maxError` and in the mean (the same pixels to the hundredth); canvas time 201.9 ms against 199.9 ms. The `OffscreenCanvas` on the main thread used the page's fonts in Chromium, so `offscreen` stays the default.

### Step 3: all fonts, `offscreen`

| Font | Backend | Cases | As drawn (v3): max | All: max | All: mean | Over 1% | Wrap mismatches | Canvas ms |
|---|---|---|---|---|---|---|---|---|
| Inter | offscreen | 1408 | 0.373% | 0.715% | 0.018% | 0 | 0 | 179.2 |
| Roboto | offscreen | 1408 | 0.563% | 0.577% | 0.008% | 0 | 0 | 265.6 |
| Open Sans | offscreen | 1408 | 0.020% | 0.022% | 0.004% | 0 | 0 | 244.0 |
| Source Sans 3 | offscreen | 1408 | 0.024% | 0.026% | 0.004% | 0 | 0 | 129.7 |
| IBM Plex Sans | offscreen | 1408 | 0.022% | 0.022% | 0.004% | 0 | 0 | 150.3 |
| Manrope | offscreen | 1408 | 0.608% | 0.643% | 0.009% | 0 | 0 | 136.9 |
| Noto Sans | offscreen | 1408 | 0.020% | 0.022% | 0.004% | 0 | 0 | 131.2 |
| Montserrat | offscreen | 1408 | 0.022% | 0.022% | 0.004% | 0 | 0 | 205.0 |
| Nunito | offscreen | 1408 | 0.021% | 0.023% | 0.004% | 0 | 0 | 151.4 |
| Source Serif 4 | offscreen | 1408 | 0.092% | 0.384% | 0.011% | 0 | 0 | 199.4 |
| Lora | offscreen | 1408 | 0.021% | 0.022% | 0.004% | 0 | 0 | 125.0 |
| JetBrains Mono | offscreen | 1408 | 0.020% | 0.020% | 0.003% | 0 | 0 | 140.8 |

Where the larger errors sit (the other fonts are at 0.03% or less): Inter, the accented text `Straße, Œuvre, Ångström, Łódź` in bold (0.715%); Roboto and Manrope, the short text `IT support` (0.58% and 0.64%, about 1 px in 145 px); Source Serif 4, `MMMM WWWW iiii llll 0123456789` and a Vietnamese text (0.38%). All are well under 1%.

### Wrap mismatches

None, in any of the 12 fonts (body line breaks at 240, 480 and 720 px). So no break rule of `wrapText` (after an em dash, a slash, or no-break space handling) differs from the browser on the check texts; nothing for P6 from this check.

### Step 4: fonts and files

- `document.fonts.check("400 16px 'Inter Variable'", 'Ж')` is `true`, and the same with `'Ω'` is `true` (the extra texts loaded the Cyrillic and Greek faces).
- The page fetched five font files, all from `http://localhost:3011/_next/static/media/`: `inter-latin-wght-normal`, `inter-cyrillic-wght-normal`, `inter-greek-wght-normal`, `inter-vietnamese-wght-normal`, `inter-latin-ext-wght-normal` (`.woff2`). None came from a Google host.

## Preview notes

P3.3 (2026-12-18, built-in browser, dev server of this worktree on port 3011): `/lab/measure` loads, the probe area draws the texts in Inter, *Measure* for Inter with the `offscreen` canvas ends with `Done` and a report (1408 cases, numbers recorded by P3.4), no console errors from the page. Note: animation frames do not run in a hidden browser pane, so `measureFont` waits for a frame or 50 ms, whichever comes first.

P3.4 (2026-12-18, built-in browser pane visible, dev server of this worktree on port 3011, stopped afterwards): `/lab/measure` ran *Measure* for Inter with `offscreen` and with `element`, and *All fonts* with `offscreen`; each ended with `Done` and a report. No blocking finding. Chromium only; Firefox and Safari were not checked.

## Risks and edge cases

- **OffscreenCanvas and the page's fonts.** An `OffscreenCanvas` on the main thread uses `document.fonts` in Chromium; other browsers may differ. P3.4 compares it with the element canvas; a gap is a blocking finding (the fix would be to make `element` the default).
- **One browser checked.** P3.4 runs in the built-in (Chromium) browser. Firefox and Safari shape text a little differently, but each measures with the same engine it draws with, so the canvas matches its own DOM; a layout made in one browser can still differ from one made in another (P4's switch shows the stored layout beside the measured one).
- **Fonts not loaded yet.** A canvas measures in the fallback until the face is loaded, and the cache would keep those widths. The hook gives the estimate until the faces for the sample are loaded and makes a new measurer after each load. A caller that measures a style in another font than the hook's, or a text with a script that was not in the sample, measures in the fallback until a later load.
- **`wrapText` is not CSS.** It breaks after spaces and after a hyphen between letters. Browsers also break after em and en dashes, around slashes in some contexts, and anywhere in CJK; and `wrapText` collapses no-break spaces (it uses `\s`), which CSS does not. P3.4 lists what the check finds; P6 (heights from `wrap`) fixes what matters.
- **Two lines.** The stage balances two-line texts (`text-wrap: balance`); the engine splits them with `splitLines`. The check measures them as one line only; P4.3 compares the drawn lines.
- **Rounding up** makes `lineWidth` up to 1 px wider than words plus room; in the worst cases listed under *Accuracy* the canvas is wider than the DOM; the other direction (canvas narrower than the DOM) was not reported in the first run, and `WidthSummary.minSigned` and `narrower` report it from the next run on.
- **Room is a layout rule, not a drawn padding.** D2 keeps the estimate's 0.4 × box of room for the `glyphs` and `letters` rules so boxes keep their air under the canvas. Whether that much air is right once widths are real is P4's question (drift check), not P3's.
- **Letter spacing by hand** counts code points; a cluster of several code points (an emoji with a joiner) would get too much. Every text style has 0 today.
- **Package upgrades and new font files** (an `opsz.css` import, a new version) change widths; the check must be run again.
- **What the check does not cover**: list markers, plates behind map names and typed-in letters (they add or hide words around the measured text), stats, chips and shape labels (not measured on the areas path until P5). P4.3's drift check covers the stage as a whole.
- **jsdom** has neither a canvas nor `document.fonts`; every test injects them, and the real ones are only exercised by P3.4.

## Deviations from the master plan

All four approved by the product owner on 2026-12-18.

1. **P3.1 also changes story-core**: `MeasureStyle.room` and the wording of the `TextMeasurer` contract (D2). P2 wrote that a real measurer returns the words without padding and left the room to P3; without the room the canvas would give boxes without the air the estimate gives them, and the two measurers would not be interchangeable. The estimate's numbers do not change.
2. **P3.3 is split in two**: P3.3 builds the check page (code and tests), P3.4 runs it and records the numbers (docs only), as P1 split its picker and its check.
3. **The hook takes a sample text** (`useTextMeasurer(fontId, sample)`), so it loads the faces of the scripts the story uses (Latin and Cyrillic load separately), not only the font's weights.
4. **The check measures more than the v3 texts as drawn**: the v3 texts are all titles and lane titles, so each is also measured as a statement, caption and body, at the three weights, plus twelve extra texts (scripts, signs, breaks), line breaks at three widths, all twelve fonts and both canvases. The page is reached by its address and not added to the site bar.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1

Findings: 0 blocking, 8 nits, 1 plan item. 7 nits fixed in P3.fix. Fix commit: see the git log (`fix(story): P3 review findings (TM P3.fix)`).

- Nit: the four test files of `apps/story/src/lib/measure/__tests__/` were not in the tests column of the feature map or in `text-and-fonts.md`; added.
- Nit: the hook test "does not update state after unmount" could not fail (React 19 does not warn); replaced by a race test (a load for the old font that finishes after the font changed leaves `result.current` as it was), which fails without the `isCurrent` guard.
- Nit: `measureFont` reported the requested backend, not the canvas used; it reports `canvasBackend(backend) ?? backend`. `text-and-fonts.md` no longer says "no silent fallback": without `OffscreenCanvas` the element canvas is used, and `canvasBackend` names which.
- Nit: the report showed only the absolute error; `WidthSummary` has `minSigned` (smallest canvas minus DOM, px) and `narrower` (canvas below DOM by over 1 px), both in the summary table. The Risks sentence about boxes never being narrower than the drawn words is softened. The browser check was not re-run.
- Nit: `measure-probes.test.ts` checked the probe count with `<=`; it asserts the exact count and that every lane element's probe has kind `lane`.
- Nit: `wordsWidth` measured a negative or non-finite size; it gives 0 without measuring or caching. Test added.
- Nit: `MeasureCheck.tsx` had a function over 50 lines; the controls moved to `MeasureControls.tsx`.
- Nit, not changed: after a failed font load, the hook falls back to the estimate for one round when the sample gains a new character. Noted for **P7**.
- Plan item, carried to **P6**: the doc comments of `WrappedText.width` and `wrapText` in story-core `measure.ts` say the width is "as `lineWidth` measures it", but a real measurer's `wrap().width` is the widest line's words alone, unrounded. Not changed in P3.
