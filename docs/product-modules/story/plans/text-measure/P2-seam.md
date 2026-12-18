# P2 — Measurer seam in story-core

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

P2 puts a **text measurer** between the engine and the size of a text, on the path of stories with areas (spec v3 and free answers: `areas/`, `free/`). Today every size of a text there comes from the estimate in `verbs/children.ts` and `verbs/letters.ts`, called directly. After P2:

- story-core has **one table of text styles** (`text-styles.ts`): how each text kind the stage draws gets its font size, weight, line height and padding. The renderer reads the same table, so the two cannot drift apart;
- story-core defines **`TextMeasurer`** (`measure.ts`), synchronous, with `lineWidth` and `wrap`, and **`estimateMeasurer`**, which gives today's numbers exactly;
- the measurer is **passed in** through the input objects of the areas path (no module-level state). Without one, the estimate is used, so nothing changes: `replay.test.ts`, the `areas-*` tests, `free-story.test.ts` and the frame-areas tests of `apps/story` pass unchanged, and the stored projects of the twelve frame-area stories are assembled byte for byte as before;
- the measurer measures in the **project's font**: `fontOf(project.theme)` where a project exists, the `font` option of `assembleFreeStory` where it is being built.

P3 then adds a canvas measurer in the browser and P4 lays stories out with it. P2 changes no number and no picture.

Decision record: [ADR-009](../../../../technical-architecture/adr-009-text-measure-and-fonts.md) (point 1: the measurer seam, one table of text styles, the estimate as default). Module doc: [text-and-fonts.md](../../text-and-fonts.md).

Rules to follow (link, not copy):

- [root AGENTS.md](../../../../../AGENTS.md): coding standards (no `any`, immutable updates, files under 800 lines, functions under 50), testing, git, *Before you finish*;
- [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md): pure and framework-free, no clocks or globals, everything public through `src/index.ts`, tests in `src/__tests__/` importing by relative path; helper modules for tests may sit in `src/__tests__/` as plain `.ts` files (as `camera-helpers.ts` does);
- `apps/story`: the `@/` alias for `src/`; tests are `src/**/*.test.ts` (Vitest, node), rendered with `renderToStaticMarkup` as `stage-font.test.ts` does.

What earlier phases left: P1 added `packages/story-core/src/fonts.ts` (`FontId`, `DEFAULT_FONT_ID`, `FONT_CATALOGUE`, `fontOf`, `drawnWeight`, `withFont`, `STAGE_FONT_WEIGHTS`) and listed the weights the stage draws in `text-and-fonts.md` ("P2 moves them into `text-styles.ts`"). The cut-offs under Inter found in P1.4 are not fixed in P2 (P2 changes no number).

## Design

### D1. The text-style table (`packages/story-core/src/text-styles.ts`)

Taken from what the stage draws today (`apps/story/src/components/SlotFace.tsx`, `Stage.tsx`, `LabelGhost.tsx`; checked 2026-12-18). The font size of a "box" kind follows the height of its box: `textFont(height, lines) = height × 0.52 / (lines === 2 ? 1.5 : 1)` (`Stage.tsx` sets it as the article's `fontSize` for every text but `body`).

| kind | drawn for | font size | weight | `look.weight` regular / bold | letter spacing | padding | line height | one line |
|---|---|---|---|---|---|---|---|---|
| `statement` | `text` without `style` | box (`textFont`) | 650 | 450 / 750 | 0 | none drawn | 1.15 | may wrap (no `nowrap`); two lines: `text-wrap: balance` |
| `title` | `text`, `style: 'title'` | box (`textFont`) | 700 | 450 / 750 | 0 | `0.12em` above and below a one-line text (`DESCENDERS`) | 1.15 | `nowrap`, `overflow: hidden`, `text-overflow: ellipsis`; two lines: balance |
| `caption` | `text`, `style: 'caption'` | box (`textFont`) | 500 | 450 / 750 | 0 | as `title` | 1.15 | as `title` |
| `body` | `text`, `style: 'body'` | 30 px, fixed | 400 | — (not applied) | 0 | none | 1.35 | wraps (`white-space: normal`) |
| `lane` | a `lane`'s title | 40 px, fixed | 650 | — | 0 | 36 px from the lane's corner (the inset of its words) | 1.2 (CSS `normal`; the face does not set it) | wraps |

"Label" in the master plan is the renderer's word for every text but `body` (`isLabel` in `Stage.tsx`); it is not a kind of its own: statements, titles and captions are its three looks. The statement's estimate room (`STATEMENT_PADDING`, 0.4 × the box height) is not drawn: it belongs to the estimate (D2), not to the table.

Types and values (all exported from `src/index.ts`):

```ts
import type { ElementLook, SlotContent } from './types';

/** A share of the box height: a statement's font (the player's rule). Moved here from `verbs/children.ts`. */
export const STATEMENT_FONT = 0.52;
/** The box of a text of two lines is this much higher than that of one line in the same font. Moved from `verbs/children.ts`. */
export const TWO_LINE_BOX = 1.5;
/** Font size of a text in a box `height` high. Moved from `verbs/children.ts`, unchanged. */
export const textFont = (height: number, lines?: 2): number => (height * STATEMENT_FONT) / (lines === 2 ? TWO_LINE_BOX : 1);
/** Room for the tails of g, p and y above and below a one-line title or caption, in ems. Moved from `SlotFace.tsx`. */
export const DESCENDERS = 0.12;

export const TEXT_KINDS = ['statement', 'title', 'caption', 'body', 'lane'] as const;
export type TextKind = (typeof TEXT_KINDS)[number];
export type LookWeight = NonNullable<ElementLook['weight']>;

export interface TextStyleRow {
  /** `'box'`: the size follows the box (`textFont`); a number: fixed, design px. */
  size: 'box' | number;
  /** CSS weight asked for (the font may draw it clamped, `drawnWeight`). */
  weight: number;
  /** Whether `look.weight` replaces `weight` (`LOOK_WEIGHTS`). */
  hasLookWeight: boolean;
  /** Ems; 0 everywhere today. */
  letterSpacing: number;
  /** A multiple of the font size. */
  lineHeight: number;
  /** Ems above and below a one-line text. */
  descenders: number;
  /** Design px from the element's corner to its words (a lane's title). */
  inset: number;
  /** How a text written on one line behaves when it is too wide: cut with "…" (`nowrap`) or wrapped. */
  oneLine: 'nowrap' | 'wrap';
}

export const LOOK_WEIGHTS: Readonly<Record<LookWeight, number>> = { regular: 450, bold: 750 };
export const TEXT_STYLES = { statement: {...}, title: {...}, caption: {...}, body: {...}, lane: {...} } as const satisfies Readonly<Record<TextKind, TextStyleRow>>;

/** The kind of a text content: its `style`, else `statement`. */
export function textKindOf(content: Pick<Extract<SlotContent, { kind: 'text' }>, 'style'>): Exclude<TextKind, 'lane'>;
/** The weight the stage asks for: `LOOK_WEIGHTS[look]` where the kind takes `look.weight` and one is given, else the row's. */
export function textWeight(kind: TextKind, look?: LookWeight): number;
```

`as const satisfies` keeps literal types, so `TEXT_STYLES.lane.size` and `TEXT_STYLES.body.size` are numbers without narrowing. The rows hold exactly the values of the table above (`descenders`: 0.12 for `title` and `caption` via `DESCENDERS`, 0 elsewhere; `inset`: 36 for `lane`, 0 elsewhere).

**What the renderer reads from the table in P2** (same values, so no picture changes):

| Where | Today | After P2.1 |
|---|---|---|
| `SlotFace.tsx`, title and caption span | `fontWeight: weight === 'bold' ? 750 : weight === 'regular' ? 450 : isCaption ? 500 : 700`, `lineHeight: 1.15`, `padding: ${DESCENDERS}em 0` | `textWeight(isCaption ? 'caption' : 'title', weight)`, `TEXT_STYLES[kind].lineHeight`, `${TEXT_STYLES[kind].descenders}em 0` |
| `SlotFace.tsx`, statement span | `fontWeight: … : 650`, `lineHeight: 1.15` | `textWeight('statement', weight)`, `TEXT_STYLES.statement.lineHeight` |
| `SlotFace.tsx`, body span | `fontSize: 30`, `lineHeight: 1.35`, no weight | `TEXT_STYLES.body.size`, `.lineHeight`, and `fontWeight: TEXT_STYLES.body.weight` (400: the weight it inherits today, now written) |
| `SlotFace.tsx`, lane | `padding: 36`, `fontSize: 40`, `fontWeight: 650` | `TEXT_STYLES.lane.inset`, `.size`, `.weight` |
| `SlotFace.tsx` `DESCENDERS` export; `Stage.tsx` imports it from `./SlotFace` | defined in `SlotFace.tsx` | defined in story-core; `SlotFace.tsx` and `Stage.tsx` import it from `@visual-flow/story-core`; `SlotFace.tsx` no longer exports it |
| `LabelGhost.tsx` | `fontWeight: 700` | `TEXT_STYLES.title.weight` |
| `free/still-faults.ts` `LANE_LABEL` (`padding 36, font 40, lineHeight 1.2`) | its own constants | `TEXT_STYLES.lane.inset`, `.size`, `.lineHeight`; `LANE_LABEL` is removed |

**Left for later** (drawn, but not measured on the areas path in P2; they keep their constants where they are): the shape label (`Stage.tsx`: `min(rest.height × 0.36, 56)`, weight 650), chips (`ChipFace.tsx`: 0.5 of the box, 700), stats (`StatFace.tsx`: number `STAT_NUMBER_FONT × scale` at 750, caption `STAT_CAPTION_FONT × scale` at 600, line height 1.15; the sizes are already in story-core's `stat-size.ts`), the older kinds `copy`, `chapter`, `detail` and icon labels (fixed sizes 28 to 64), legend texts (`LegendFace`), the natural sizes of styled texts as card parts (`TEXT_STYLE_SIZES` in `verbs/children.ts`, fixed 560 wide). They join the table when they are measured (P5 or the roadmap row *The older verbs*).

### D2. The measurer (`packages/story-core/src/measure.ts`)

```ts
import type { FontId } from './fonts';
import type { LookWeight, TextKind } from './text-styles';
import type { Size } from './verbs/arrange';
import type { Theme } from './types';

/**
 * How the estimate measures a line. Today's call sites estimate the same text in different ways; each keeps its own,
 * so the estimate gives their numbers exactly. Only `estimateMeasurer` reads it; a real measurer ignores it.
 * - `glyphs`: `textWidth`: letters × an average glyph, with room on both sides, rounded up;
 * - `letters`: the larger of `glyphs` and the letter table with 4% slack, rounded up (the old private `lineWidth`);
 * - `{ slack }`: the letter table × the font size × `slack`, no room, not rounded.
 */
export type EstimateRule = 'glyphs' | 'letters' | { slack: number };

/** A text style resolved for one text: what a measurer needs. Design pixels. */
export interface MeasureStyle {
  kind: TextKind;
  font: FontId;
  /** Font size. */
  size: number;
  /** The weight the font draws (`drawnWeight` of the asked one). */
  weight: number;
  /** Ems. */
  letterSpacing: number;
  /** A multiple of `size`. */
  lineHeight: number;
  /** For the estimate only: the height of the box of one line that the size follows (fixed kinds: `size × lineHeight`). */
  box: number;
  /** For the estimate only. */
  estimate: EstimateRule;
}

export interface WrappedText {
  lines: string[];
  /** The widest line, as `lineWidth` measures it; 0 without lines. */
  width: number;
  /** `lines.length × size × lineHeight`. */
  height: number;
  /** A line wider than `maxWidth` (one word that does not fit), or lines cut off by `maxLines`. */
  overflows: boolean;
}

/** Synchronous; the same answer for the same arguments. */
export interface TextMeasurer {
  /** Names the measurer in logs and caches: `estimate`, later `canvas`. */
  readonly id: string;
  /** The width the words take on one line, as drawn (no padding; the estimate includes its own room). */
  lineWidth(text: string, style: MeasureStyle): number;
  /** The words broken into lines no wider than `maxWidth`, at most `maxLines` (omitted: no limit). */
  wrap(text: string, style: MeasureStyle, maxWidth: number, maxLines?: number): WrappedText;
}

/** What the layout of a picture measures with: the measurer and the project's font. */
export interface Measuring {
  measurer: TextMeasurer;
  font: FontId;
}

// The estimate primitives, moved here from `verbs/children.ts` without a change of expression or order:
export const STATEMENT_PADDING = 0.4;            // was private in children.ts; textCardLayout still uses it
export function textWidth(text: string, height: number): number;   // moved, unchanged
export function letterWidth(text: string, height: number): number; // the old private `lineWidth` of children.ts, renamed and exported
// (STATEMENT_GLYPH 0.56 and LETTER_SLACK 1.04 move too and stay private.)

export const estimateMeasurer: TextMeasurer; // id 'estimate'
export const ESTIMATE_MEASURING: Measuring;  // { measurer: estimateMeasurer, font: DEFAULT_FONT_ID }
/** The measuring of a project: its font (`fontOf(theme).id`, Inter when omitted or unknown) and the measurer (the estimate by default). */
export function measuringFor(theme: Theme | undefined, measurer?: TextMeasurer): Measuring;

/** The style of a text of `kind` in the project's font. `box`: the height of the box of ONE line (box kinds; ignored by fixed kinds), also for a text of two lines. */
export function measureStyle(kind: TextKind, font: FontId, at: { box?: number; look?: LookWeight }, estimate: EstimateRule): MeasureStyle;
/** One line of `text` in a box `box` high: what `textWidth(text, box)` gives under the estimate (rule `glyphs`). */
export function measuredWidth(measuring: Measuring, text: string, kind: TextKind, box: number, look?: LookWeight): number;
/** The box of a text whose one line is `box` high, on one line or split over two: what `textSize(text, box, lines)` gives under the estimate (rule `letters`). */
export function measuredSize(measuring: Measuring, text: string, kind: TextKind, box: number, lines?: 1 | 2, look?: LookWeight): Size;
/** Greedy line breaking shared by every measurer (`widthOf`: the measurer's own `lineWidth`). */
export function wrapText(text: string, style: MeasureStyle, maxWidth: number, widthOf: (line: string) => number, maxLines?: number): WrappedText;
```

`measureStyle`:
- `size`: `TEXT_STYLES[kind].size === 'box' ? textFont(at.box ?? 0) : TEXT_STYLES[kind].size`. `textFont(h)` computes `(h × 0.52) / 1`, exactly the value the old call sites computed. A text of two lines has a box `TWO_LINE_BOX × h` high and the stage draws it at `textFont(TWO_LINE_BOX × h, 2)`, the same size as `textFont(h)`: so callers always pass the one-line height;
- `weight`: `drawnWeight(FONT_CATALOGUE[font], textWeight(kind, at.look))`;
- `letterSpacing`, `lineHeight` from the row; `box`: `at.box ?? size × lineHeight`; `estimate` as given; `kind`, `font` as given.

`estimateMeasurer.lineWidth(text, style)`, by `style.estimate`:
- `'glyphs'` → `textWidth(text, style.box)`;
- `'letters'` → `letterWidth(text, style.box)`;
- `{ slack }` → `lineEms(text) * style.size * slack` (in that order: the old sites computed `lineEms(text) * <font> * <factor>` left to right).

It ignores `font`, `weight` and `letterSpacing`: the estimate never read them. `estimateMeasurer.wrap(text, style, maxWidth, maxLines)` = `wrapText(text, style, maxWidth, (line) => estimateMeasurer.lineWidth(line, style), maxLines)`.

`measuredWidth` = `measuring.measurer.lineWidth(text, measureStyle(kind, measuring.font, { box, look }, 'glyphs'))`.

`measuredSize` mirrors `textSize` with the measurer: `const style = measureStyle(kind, measuring.font, { box, look }, 'letters')`; `widthOf = (line) => measuring.measurer.lineWidth(line, style)`; one line → `{ width: widthOf(text), height: box }`; two → `{ width: Math.max(...splitLines(text, widthOf).map(widthOf)), height: box * TWO_LINE_BOX }`. The style is the one-line style in both cases, as `textSize` measured each line at the one-line height.

**Why exact.** The estimate measurer calls the very primitives the old call sites call (`textWidth`, `letterWidth`, `lineEms`), with the same box height, and the `{ slack }` rule multiplies in the old order, so the result is the same double, not a close one. `textSize` in `children.ts` keeps working for the older verbs and now calls `letterWidth` from `measure.ts`. Tests compare old and new on a list of strings and heights (P2.2) and against literal numbers computed on 2026-12-18 before anything moved:

| Expression (before P2) | Value |
|---|---|
| `textWidth('Quarterly review', 110)` | 557 |
| `textWidth('Revenue', 80)` | 196 |
| `textWidth('', 110)` | 44 |
| `textSize('Quarterly review', 110)` | `{ width: 557, height: 110 }` |
| `textSize('A title long enough for two lines', 110, 2)` | `{ width: 653, height: 165 }` |
| `textSize('MMMM WWWW', 1000)` | `{ width: 4673, height: 1000 }` |
| `textSize('Supercalifragilistic', 110, 2)` | `{ width: 685, height: 165 }` |
| `lineEms('Weekend cleanup')` | 8.629999999999999 |
| `lineEms('Ground floor')` | 6.099999999999999 |
| `textFont(66)` | 34.32 |
| `textFont(165, 2)` | 57.199999999999996 |

**`wrapText`** (new; no P2 call site uses `wrap`, P3 and P6 do):
1. `collapsed = text.replace(/\s+/g, ' ').trim()`; empty → `{ lines: [], width: 0, height: 0, overflows: false }`;
2. tokens = `collapsed.split(/(?<= )|(?<=\p{L}-)(?=\p{L})/u)`: a line may end after a space, or after a hyphen between two letters (as browsers break; `3-4` does not break);
3. greedy: the first token starts a line; each next token joins the line when `widthOf((line + token).trimEnd()) <= maxWidth`, else the line (`trimEnd()`) is closed and the token starts the next; the last line is closed;
4. `maxLines` (when given; `Math.max(1, Math.floor(maxLines))`): lines past it are dropped and `overflows` is true; the last kept line is left as it is (no "…": the overflow policy is P6's);
5. `overflows` is also true when any kept line's `widthOf` exceeds `maxWidth`;
6. `width` = the largest `widthOf` of the kept lines; `height` = `lines.length × style.size × style.lineHeight`.

Module graph (no cycle): `fonts.ts` ← `text-styles.ts` ← `measure.ts` (also imports `verbs/letters.ts`, which imports nothing) ← `verbs/children.ts`. `measure.ts` never imports `verbs/children.ts`; `text-styles.ts` imports only types.

### D3. Call sites on the areas and free path

Each old expression and its replacement. "box" is the old height argument; `m` the `Measuring` in effect; the kind is `textKindOf(content)`; `look` is `element.look?.weight`.

| File, function | Old | New | Estimate rule |
|---|---|---|---|
| `areas/needs.ts`, `ownNeed`, one-line text | `{ width: textWidth(text, h), height: h }` | `{ width: measuredWidth(m, text, kind, h, look), height: h }` | `glyphs` |
| `areas/needs.ts`, `ownNeed`, two-line text | `textSize(text, h, 2)` | `measuredSize(m, text, kind, h, 2, look)` | `letters` |
| `areas/needs.ts`, `ownNeed`, other elements | `naturalSize(element, elements)` | `naturalSize(element, elements, m)` | — |
| `areas/leaf-fit.ts`, `loneTextBox` | `textSize(text, MEASURE, lines)` | `measuredSize(m, text, kind, MEASURE, lines, look)` | `letters` |
| `free/arrange.ts`, `proportions` (used by `arranged`, which `areas/contents.ts` and the free `arrange` helper call) | `naturalSize(element, elements)` | `naturalSize(element, elements, m)` | — |
| `verbs/children.ts`, `naturalSize`, `text` with `lines: 2` | `textSize(text, base.height, 2)` | `measuredSize(m, text, 'statement', base.height, 2, look)` | `letters` |
| `verbs/children.ts`, `naturalSize`, statement | `statementSize(text)` | `{ width: Math.max(base.width, measuredWidth(m, text, 'statement', base.height, look)), height: base.height }` | `glyphs` |
| `areas/picture.ts`, `pinSize` | `naturalSize(element, elements)` | `naturalSize(element, elements, m)` | — |
| `areas/compact.ts`, `compactSize` | `lineEms(text) * textFont(TEXT.height) * TEXT_ROOM` | `m.measurer.lineWidth(text, measureStyle(kind, m.font, { box: TEXT.height, look }, { slack: TEXT_ROOM }))` | `{ slack: 1.08 }` |
| `free/design-faults.ts`, `neededWidth` | `lineEms(text) * textFont(height) * (style === 'caption' ? CAPTION_LETTERS : 1)` | `m.measurer.lineWidth(text, measureStyle(kind, m.font, { box: height, look }, { slack: style === 'caption' ? CAPTION_LETTERS : 1 }))` | `{ slack: 0.94 or 1 }` |
| `free/still-faults.ts`, `marksOf`, a lane's title | `lineEms(title) * LANE_LABEL.font * scale` | `m.measurer.lineWidth(title, measureStyle('lane', m.font, {}, { slack: 1 })) * scale` | `{ slack: 1 }` |

Notes:
- In `naturalSize` only the two leaf-text branches take the measurer. Styled texts keep their fixed natural sizes (`TEXT_STYLE_SIZES`), stats keep `measureStat`, maps and legends their own, and **composites** (cards, groups, lists: `compositeLayout`, `childLayout`, `withChildren`, `textCardLayout`, `groupWidthFor`) stay on the estimate: their recursive `naturalSize` calls pass no measurer. A card's parts are laid out from fixed part boxes; moving them is the roadmap row *The older verbs*.
- **Stats stay on the estimate** (`measureStat`, `areas/stat-widths.ts` `withSharedStatWidths`): the renderer fits a stat's type into its box with the same function (`statFit` in `StatFace.tsx`). Measuring only the layout side would make the two disagree. Both move together when the renderer gets the measurer (P4 or later).
- **Diagrams stay on the estimate**: `areas/diagram.ts` lays out with spec v2's `placeBody` and `itemSpec`, which are older verbs (out of scope).
- **Panels** need no measuring in P2: a free panel's size is its `width` × `height` (`KnownSizes`, `free/panel.ts`); its compact look is measured (`compactSize`).
- `lint.ts` (`pictureIssues`), `motion-lint.ts`, `areas/checks.ts` and `free/moves.ts` measure no text.

### D4. How the measurer is threaded

Through input objects and trailing optional parameters; the default is always `ESTIMATE_MEASURING` (or `estimateMeasurer` where the font comes from a project). Each function resolves the default once at its top (`const measuring = input.measuring ?? ESTIMATE_MEASURING`) and passes the resolved value on.

| Carrier | Change |
|---|---|
| `assembleFreeStory(answer, segments, id, options?: FreeStoryOptions)` (`free/story.ts`) | new `export interface FreeStoryOptions { measurer?: TextMeasurer; font?: FontId }`; `measuring = { measurer: options.measurer ?? estimateMeasurer, font: options.font ?? DEFAULT_FONT_ID }`; passes `{ measuring }` to `expandFreeScene` and `measuring.measurer` to `freeFaults`; D5 for `font` |
| `expandFreeScene(scene, options?: { measuring?: Measuring })` (`free/helpers.ts`) | to `expandSnapshot` (new last parameter `measuring: Measuring`), which passes it to `withAreas` (`resolvePicture` context `measuring`), to `arranged(…, sizes, measuring)` and to `placed(…, compact, measuring)` |
| `placed(states, places, elements, compact?, measuring?)` (`free/helpers.ts`) | `compactChildren(compact, elements, measuring)` |
| `PictureContext.measuring?: Measuring` (`areas/picture.ts`) | `compactSizes` → `compactSize(panel, elements, measuring)`; `measuredPicture` → `contentNeeds({ …, measuring })`, `placeContents({ …, measuring })`, `pinSize(id, sizes, elements, measuring)` |
| `NeedsInput.measuring?: Measuring` (`areas/needs.ts`) | `elementNeed(…, measuring)` → `ownNeed(…, measuring)` |
| `PlaceInput.measuring?: Measuring` (`areas/contents.ts`) | `loneText` → `loneTextBox(…, measuring)`; `arrangedBoxes`, `stackBoxes` → `arranged(…, input.sizes, measuring)` |
| `loneTextBox(element, area, role, unit, level = 1, isTitleCard = false, measuring = ESTIMATE_MEASURING)` (`areas/leaf-fit.ts`) | D3 |
| `compactSize(panel, elements, measuring = ESTIMATE_MEASURING)`, `compactChildren(compact, elements, measuring = ESTIMATE_MEASURING)` (`areas/compact.ts`) | D3 |
| `arranged(states, specs, elements, shown?, sizes = new Map(), measuring = ESTIMATE_MEASURING)` (`free/arrange.ts`) | `proportions(element, elements, sizes, measuring)` |
| `naturalSize(element, elements, measuring = ESTIMATE_MEASURING)` (`verbs/children.ts`) | D3; recursive calls inside composites pass none |
| `freeFaults(project, segments, choreographed?, compact?, measurer: TextMeasurer = estimateMeasurer)` (`free/faults.ts`) | `designFaults(project, compact, measurer)`, `stillFaults(project, measurer)` |
| `designFaults(project, compact = new Map(), measurer: TextMeasurer = estimateMeasurer)` (`free/design-faults.ts`) | `measuring = measuringFor(project.theme, measurer)`; `sizeFaults(…, measuring)` → `neededWidth(text, height, kind, look, measuring)` |
| `stillFaults(project, measurer = estimateMeasurer)`, `textOverlapFaults(project, measurer = estimateMeasurer)` (`free/still-faults.ts`) | `marksOf(project, snapshot, measuringFor(project.theme, measurer))` |

Everything that does not pass a measurer keeps today's numbers: `assembleFreeScene` (mixed mode and older free scenes: out of scope), the older verbs (`place*`, spec v2, `verbs/*` outside this table), `apps/story`'s callers (`lib/server/frame-areas.ts`, `v3-story.ts`, `free-agent`); P4 passes the browser measurer.

### D5. The project font

- Where a project exists (the checks), the font is `fontOf(project.theme).id` (`measuringFor`), Inter when the theme has none or an unknown one.
- `assembleFreeStory` builds the project, and answers carry no font. The caller passes `font` (P4: `fontOf(storedProject.theme).id`). Layout measures in `options.font ?? DEFAULT_FONT_ID`. When `options.font` is given, the assembled project is `withFont(project, options.font)` (its `theme.font` is set, palette kept), so the player draws the font the layout was measured in, and `freeFaults` reads the same font back from the project. Without `options.font` the project is unchanged (no `theme.font`), as today.

### D6. Tests

- **Equality** (P2.1, P2.2): the literal values of D2; old functions against the estimate measurer over 40 strings × 8 heights × every kind and both line counts; the estimate ignores font and weight.
- **Fake measurers** (P2.3, P2.4), in `src/__tests__/measurer-helpers.ts`:

  ```ts
  /** The estimate's widths × factor; the id names the factor. */
  export function scaledMeasurer(factor: number): TextMeasurer; // id `scaled-${factor}`; lineWidth = factor * estimateMeasurer.lineWidth(text, style); wrap = wrapText with that lineWidth
  /** The estimate, and every style it was asked about. */
  export function recordingMeasurer(): { measurer: TextMeasurer; styles: MeasureStyle[] }; // id 'recording'
  ```

  `scaledMeasurer(1)` must give results equal to the estimate (the engine never checks the id); `scaledMeasurer(2)` (or more) must change the result on every threaded path: needs (an `auto` column grows), `loneTextBox` (a width-bound line gets lower), `arranged`/`naturalSize` (a statement's box gets wider in its cell), `pinSize` (a corner pin gets wider), `compactSize` (the compact panel gets wider), the free `arrange` helper and areas through `expandFreeScene`, `designFaults` (a cut appears), `textOverlapFaults` (a lane title reaches a text), `assembleFreeStory` (boxes change; the font reaches the measurer; faults use it).
- **No change**: the existing tests stay untouched and pass (`replay.test.ts`, `areas-*.test.ts`, `area-needs.test.ts`, `free-story.test.ts`, `free-design-faults.test.ts`, `still-faults.test.ts`, `apps/story` `frame-areas.test.ts`); the frame-area stories assembled with `{ measurer: estimateMeasurer }` equal their stored projects.

## Steps

### [x] P2.1 One table of text styles; the renderer reads it

- Files:
  - `packages/story-core/src/text-styles.ts` (create): everything in D1's code block, values from D1's table. Imports types only (`ElementLook`, `SlotContent` from `./types`). Under 120 lines.
  - `packages/story-core/src/verbs/children.ts` (change): remove the definitions of `STATEMENT_FONT`, `TWO_LINE_BOX`, `textFont`; import them from `../text-styles` and re-export them (`export { STATEMENT_FONT, TWO_LINE_BOX, textFont } from '../text-styles';`) so `verbs/*` importers keep working.
  - `packages/story-core/src/free/still-faults.ts` (change): remove `LANE_LABEL`; `marksOf` reads `TEXT_STYLES.lane.inset`, `.size`, `.lineHeight` (`pad = inset * scale`, `width: lineEms(content.title) * TEXT_STYLES.lane.size * scale`, `height: TEXT_STYLES.lane.size * TEXT_STYLES.lane.lineHeight * scale`, same order as today). The measurer comes in P2.4.
  - `packages/story-core/src/index.ts` (change): export `DESCENDERS`, `LOOK_WEIGHTS`, `STATEMENT_FONT`, `TEXT_KINDS`, `TEXT_STYLES`, `TWO_LINE_BOX`, `textFont`, `textKindOf`, `textWeight` and the types `LookWeight`, `TextKind`, `TextStyleRow` from `./text-styles`; remove `textFont` from the `./verbs/children` export line.
  - `apps/story/src/components/SlotFace.tsx` (change): D1's renderer table (title/caption, statement, body, lane); delete the local `DESCENDERS`, import `DESCENDERS`, `TEXT_STYLES`, `textWeight` from `@visual-flow/story-core`. Keep the doc comment of `DESCENDERS` in `text-styles.ts`.
  - `apps/story/src/components/Stage.tsx` (change): import `DESCENDERS` from `@visual-flow/story-core` (add to the existing import list), import only `SlotFace` and `type Plate` from `./SlotFace`.
  - `apps/story/src/components/LabelGhost.tsx` (change): `fontWeight: TEXT_STYLES.title.weight`.
- Tests:
  - `packages/story-core/src/__tests__/text-styles.test.ts` (create):
    - golden: `textFont(66)` is `34.32`, `textFont(165, 2)` is `57.199999999999996`, `textFont(110)` equals `110 * 0.52`; `STATEMENT_FONT` 0.52, `TWO_LINE_BOX` 1.5, `DESCENDERS` 0.12; the re-exports from `../verbs/children` are the same functions and values (`toBe`);
    - the table: `TEXT_KINDS` equals the five keys of `TEXT_STYLES`; the D1 values per row (size, weight, hasLookWeight, letterSpacing 0, lineHeight, descenders, inset, oneLine);
    - `textWeight`: title 700, caption 500, statement 650, body 400, lane 650; with `'bold'` title/caption/statement 750, with `'regular'` 450; body and lane ignore the look (400, 650);
    - `textKindOf`: `{}` → `statement`, `{ style: 'title' }` → `title`, `caption`, `body`;
    - every weight `textWeight` can return is in `STAGE_FONT_WEIGHTS`.
  - `apps/story/src/components/__tests__/slot-face-text.test.ts` (create, node, `renderToStaticMarkup(createElement(SlotFace, { content, accent: '#123456', … }))`, the style attribute of the first `<span`): literal values, so the move cannot change them:
    - title: `font-weight:700`, `line-height:1.15`, `padding:0.12em 0`, `white-space:nowrap`; with `weight: 'bold'` `font-weight:750`, with `'regular'` `font-weight:450`; a two-line title has `text-wrap:balance` and no `padding`;
    - caption: `font-weight:500`;
    - statement: `font-weight:650`, `line-height:1.15`, `text-align:center`;
    - body: `font-size:30px`, `line-height:1.35`, `font-weight:400`;
    - lane: the outer div has `padding:36px`; the span `font-size:40px`, `font-weight:650`.
  - `packages/story-core/src/__tests__/still-faults.test.ts`: unchanged, passes (the lane case covers the moved constants).
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: a section *Text styles* with D1's table and the list of what is left for later; the weights paragraph says the weights live in `text-styles.ts` (`TEXT_STYLES`, `textWeight`); *Code* table: a row for `packages/story-core/src/text-styles.ts`.
  - `packages/story-core/AGENTS.md`: a row for `text-styles.ts` (one table of the text kinds the stage draws: font size from the box via `textFont`, weight, line height, padding; the renderer reads it), product doc `story/text-and-fonts.md`.
  - `AGENTS.md` feature map row *Story text and fonts*: code `packages/story-core/src/text-styles.ts`; tests `text-styles.test.ts`, `slot-face-text.test.ts`.
- Acceptance: `pnpm check` passes; `replay.test.ts`, `areas-*.test.ts`, `still-faults.test.ts`, `stage-font.test.ts`, `map-stage.test.ts` and the frame-areas tests pass unchanged; `grep -n "DESCENDERS = \|LANE_LABEL\|lineHeight: 1.15" apps/story/src/components/SlotFace.tsx packages/story-core/src/free/still-faults.ts` finds nothing; in the diff of `SlotFace.tsx` only the lines of D1's renderer table change (the shape label, icon labels, `copy`, `chapter` and `detail` keep their literals). No preview needed: the tests pin the drawn values.
- Commit: `refactor(story): one table of text styles for the stage and the engine (TM P2.1)`
- Parallel: no

### [x] P2.2 `TextMeasurer` and the estimate measurer

- Files:
  - `packages/story-core/src/measure.ts` (create): everything in D2. Move `STATEMENT_GLYPH`, `STATEMENT_PADDING`, `LETTER_SLACK`, `textWidth` and the private `lineWidth` (as `letterWidth`, exported) from `verbs/children.ts` without changing an expression. Imports: `lineEms`, `splitLines` from `./verbs/letters`; `TEXT_STYLES`, `TWO_LINE_BOX`, `textFont`, `textWeight` and types from `./text-styles`; `DEFAULT_FONT_ID`, `FONT_CATALOGUE`, `drawnWeight`, `fontOf` from `./fonts`; types `Size` from `./verbs/arrange`, `Theme` from `./types`. Under 200 lines.
  - `packages/story-core/src/verbs/children.ts` (change): import `STATEMENT_PADDING`, `letterWidth`, `textWidth` from `../measure`; `textSize` calls `letterWidth`; re-export `textWidth` (`export { textWidth } from '../measure';`). Nothing else changes in P2.2.
  - `packages/story-core/src/index.ts` (change): export `ESTIMATE_MEASURING`, `estimateMeasurer`, `measureStyle`, `measuredSize`, `measuredWidth`, `measuringFor`, `textWidth`, `wrapText` and the types `EstimateRule`, `MeasureStyle`, `Measuring`, `TextMeasurer`, `WrappedText` from `./measure`; remove `textWidth` from the `./verbs/children` export line.
- Tests:
  - `packages/story-core/src/__tests__/measure.test.ts` (create):
    - golden: every row of D2's table of literal values (`toBe` / `toEqual`; `lineEms` with `toBe` on the printed doubles);
    - equality, over `STRINGS` (40 entries: `''`, `' '`, `'a'`, `'Revenue'`, `'Quarterly review'`, `'Q3 2026'`, `'MMMM WWWW'`, `'iiii llll'`, `'+24%'`, `'48,000 ÷ 52 weeks ≈'`, `'Support requests answered over the year'`, `'North Rhine-Westphalia'`, `'Квартальный обзор'`, `'Ελληνικά'`, `'emoji 🚀 here'`, `'tabs\tand  double  spaces'`, a 120-letter sentence, and others of mixed case, digits and punctuation) × `HEIGHTS` `[1, 33.3, 55, 66, 80, 110, 140, 1000]`:
      - `measuredWidth(ESTIMATE_MEASURING, s, kind, h)` `toBe` `textWidth(s, h)` for kinds `statement`, `title`, `caption`, `body`;
      - `measuredSize(ESTIMATE_MEASURING, s, kind, h, lines)` `toEqual` `textSize(s, h, lines)` for `lines` 1 and 2, same kinds;
      - `estimateMeasurer.lineWidth(s, measureStyle(kind, 'inter', { box: h }, { slack }))` `toBe` `lineEms(s) * textFont(h) * slack` for `slack` 1, 0.94, 1.08 and kinds `statement`, `title`, `caption`;
      - `estimateMeasurer.lineWidth(s, measureStyle('lane', 'inter', {}, { slack: 1 })) * 1.5` `toBe` `lineEms(s) * 40 * 1.5`;
    - the estimate ignores the font and the weight: the same numbers with `'lora'`, `'jetbrains-mono'` and `look: 'bold'`;
    - `measureStyle`: `title` at box 110 has `size` `textFont(110)` (which equals `textFont(165, 2)` to 10 digits: the size of the same title on two lines), `weight` 700, `lineHeight` 1.15, `letterSpacing` 0, `box` 110; `body` has `size` 30 at any box, `box` 110 when given and `30 * 1.35` when not; `lane` `size` 40; `bold` in Inter 750, in Lora 700 (`drawnWeight`); `estimate` and `font` kept as given;
    - `measuringFor(undefined)` → `{ measurer: estimateMeasurer, font: 'inter' }`; `measuringFor({ palette: {}, font: 'lora' })` font `lora`; unknown font → `inter`; a measurer passed is kept; `ESTIMATE_MEASURING` is `{ estimateMeasurer, 'inter' }` and `estimateMeasurer.id` is `'estimate'`;
    - `wrapText` with `widthOf = (line) => line.length` and a `body` style (size 30, line height 1.35): `'aa bb cc'` at 5 → `['aa bb', 'cc']`, width 5, height `2 * 30 * 1.35`, no overflow; `'well-known fact'` at 5 → `['well-', 'known', 'fact']`; `'3-4 5-6'` at 3 → `['3-4', '5-6']` (no break inside); `'abcdefgh'` at 3 → `['abcdefgh']`, overflows; `'aa bb cc'` at 5 with `maxLines: 1` → `['aa bb']`, overflows; `maxLines: 0` acts as 1; `'  aa \n bb  '` at 10 → `['aa bb']`; `''` and `'   '` → no lines, width 0, height 0, no overflow; `maxWidth: 0` puts each token on its own line and overflows;
    - `estimateMeasurer.wrap('Quarterly review results', titleStyle(110), 600)` gives lines whose `estimateMeasurer.lineWidth` are each at most 600, and `width` equals the widest of them.
  - `area-needs.test.ts`, `areas-leaf-fit.test.ts`, `replay.test.ts`: unchanged, pass.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: a section *The measurer seam*: the interface (`lineWidth`, `wrap`, `id`; synchronous), `Measuring` (measurer and project font), the estimate measurer gives today's numbers exactly because each call site keeps its estimate rule (`EstimateRule`, read only by the estimate), `wrapText` (how lines break); *Measurers* table: the Estimate row says "`estimateMeasurer`, today's numbers"; *Code*: `packages/story-core/src/measure.ts`.
  - `packages/story-core/AGENTS.md`: a row for `measure.ts` (`TextMeasurer`, `MeasureStyle`, `Measuring`, `estimateMeasurer`, `measureStyle`, `measuredWidth`, `measuredSize`, `wrapText`; the estimate primitives `textWidth`, `letterWidth` live here; the measurer is passed in, never global).
  - `AGENTS.md` feature map row: code `packages/story-core/src/measure.ts`; tests `measure.test.ts`.
- Acceptance: `pnpm check` passes; `measure.test.ts` passes; `replay.test.ts`, `areas-*.test.ts`, `area-needs.test.ts` and the frame-areas tests pass unchanged; `grep -n "STATEMENT_GLYPH\|LETTER_SLACK" packages/story-core/src/verbs/children.ts` finds nothing.
- Commit: `feat(story): TextMeasurer and the estimate measurer (TM P2.2)`
- Parallel: no

### [x] P2.3 The measurer through the layout of pictures with areas

- Files (D3, D4; each function resolves its default once and passes the value on):
  - `packages/story-core/src/verbs/children.ts` (change): `naturalSize(element, elements, measuring = ESTIMATE_MEASURING)`; the two leaf-text branches as in D3, with `look = element.look?.weight`; nothing else.
  - `packages/story-core/src/free/arrange.ts` (change): `arranged(…, sizes = new Map(), measuring = ESTIMATE_MEASURING)`; `proportions(element, elements, sizes, measuring)`.
  - `packages/story-core/src/areas/needs.ts` (change): `NeedsInput.measuring?: Measuring` (doc: "the measurer and font; omitted: the estimate"); `elementNeed`, `ownNeed` take `measuring`; the module comment says the needs come from the measurer (the estimate by default), not from `textWidth`.
  - `packages/story-core/src/areas/leaf-fit.ts` (change): `loneTextBox(…, measuring = ESTIMATE_MEASURING)`.
  - `packages/story-core/src/areas/contents.ts` (change): `PlaceInput.measuring?: Measuring`; `loneText`, `arrangedBoxes`, `stackBoxes` pass it.
  - `packages/story-core/src/areas/compact.ts` (change): `compactSize(panel, elements, measuring = ESTIMATE_MEASURING)`, `compactChildren(compact, elements, measuring = ESTIMATE_MEASURING)`; the module comment: measured by the measurer, with the estimate's 8% room (`TEXT_ROOM`) as its rule.
  - `packages/story-core/src/areas/picture.ts` (change): `PictureContext.measuring?: Measuring`; `compactSizes`, `measuredPicture`, `pinSize` as in D4.
  - `packages/story-core/src/free/helpers.ts` (change): `expandFreeScene(scene, options: { measuring?: Measuring } = {})`; `expandSnapshot`, `withAreas`, `placed` as in D4.
  - `packages/story-core/src/index.ts`: no change (`expandFreeScene`'s new parameter is optional).
- Tests:
  - `packages/story-core/src/__tests__/measurer-helpers.ts` (create): `scaledMeasurer`, `recordingMeasurer` as in D6.
  - `packages/story-core/src/__tests__/measure-seam.test.ts` (create), one `describe` per path; each case compares the estimate (no measuring), `scaledMeasurer(1)` and a larger factor:
    - `contentNeeds`: a header leaf with `'Quarterly review'`: width need `textWidth(…, 110)` without, the same with `scaled(1)`, `2 ×` with `scaled(2)`; a two-line text: `2 × textSize(…, 110, 2).width`;
    - `resolvePicture` with `{ id: 'p', areas: { template: ['nav main'], columns: ['auto', '1fr'] }, contents: { nav: { ids: ['label'] }, main: { ids: ['note'] } } }` (`label`: `'Revenue'`; `note`: `'Margin'`): no faults; the stored `nav` box under `scaled(1)` equals the estimate's; under `scaled(2)` it is wider (the auto column grows);
    - `loneTextBox(text('Support requests answered over the year'), { x: 0, y: 0, width: 600, height: 300 }, 'header', 1)`: the box height under `scaled(2)` is half the estimate's (`toBeCloseTo`, 6 digits), because the line is bound by the width in both;
    - `arranged({}, [{ ids: ['t'], layout: 'center', area: { x: 0, y: 0, width: 4000, height: 200 } }], [statement 'A statement of some length'], undefined, new Map(), measuring)`: the box under `scaled(2)` is wider than the estimate's and as high (200); `naturalSize` of that statement under `scaled(2)` is `max(base width, 2 × textWidth(…, base height))`; `naturalSize` of a card with the same words (`expandCards` of an inline card, or a `card` element with a title child) is the same under the estimate and `scaled(2)` (composites stay on the estimate);
    - `resolvePicture` of a picture that pins the statement `note` (`'Margin'`) to `bottom-right` (`pin: { ids: ['note'], to: 'bottom-right' }`, areas `{ template: ['header', 'main'], rows: ['auto', '1fr'] }`, a title in the header, nothing in main): no faults under the estimate and under `scaled(2)`; the pin's box is 110 high in both and wider under `scaled(2)`;
    - `compactSize(panel, elements, measuring)` for a group panel with an icon and the text `'Warehouse'`: under `scaled(2)` its width is `126 + 2 × (estimateWidth − 126)` (`toBeCloseTo`), height 110 in both; `compactChildren` places the text with the wider share;
    - `expandFreeScene` of a scene with a free `arrange` (`{ ids: ['t'], layout: 'center', area: … }`, no areas): the state of `t` is wider under `{ measuring: { measurer: scaledMeasurer(2), font: 'inter' } }`; of a scene with the `nav main` picture above: `nav`'s stored area is wider;
    - `recordingMeasurer` with `{ measurer, font: 'lora' }` through `resolvePicture` of the `nav main` picture: at least one style recorded, and every recorded style has `font: 'lora'`.
  - Unchanged and passing: `area-needs.test.ts`, `areas-*.test.ts`, `free-story.test.ts`, `replay.test.ts`; `apps/story` `frame-areas.test.ts`.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`, *The measurer seam*: where the measurer goes (the carriers of D4: `PictureContext`, `NeedsInput`, `PlaceInput`, `expandFreeScene`), and what stays on the estimate in P2 (composites, stats with the reason, diagrams, styled-text natural sizes, the older verbs).
  - `packages/story-core/AGENTS.md`: in the `areas/` row, "measured with the `Measuring` the input carries (`PictureContext.measuring`, `NeedsInput`, `PlaceInput`; the estimate by default)"; in the `free/` row, `expandFreeScene(scene, { measuring })`.
  - `AGENTS.md` feature map row: tests `measure-seam.test.ts`.
- Acceptance: `pnpm check` passes; `measure-seam.test.ts` passes; the unchanged tests above pass with no edit (`git diff --stat` shows no change under `src/__tests__/` except the two new files); `pnpm --filter @visual-flow/story test frame-areas` passes.
- Commit: `feat(story): the measurer through the layout of pictures with areas (TM P2.3)`
- Parallel: no

### [x] P2.4 The measurer in the checks and in `assembleFreeStory`; the project font

- Files:
  - `packages/story-core/src/free/design-faults.ts` (change): `designFaults(project, compact = new Map(), measurer: TextMeasurer = estimateMeasurer)`; `sizeFaults` and `neededWidth` as in D3 and D4 (`neededWidth(text, height, kind, look, measuring)`); `CAPTION_LETTERS` stays and becomes the caption's slack.
  - `packages/story-core/src/free/still-faults.ts` (change): `stillFaults(project, measurer = estimateMeasurer)`, `textOverlapFaults(project, measurer = estimateMeasurer)`, `marksOf(project, snapshot, measuring)` as in D3.
  - `packages/story-core/src/free/faults.ts` (change): `freeFaults(…, compact = new Map(), measurer: TextMeasurer = estimateMeasurer)` passes it to `designFaults` and `stillFaults`.
  - `packages/story-core/src/free/story.ts` (change): `FreeStoryOptions`, `assembleFreeStory(answer, segments, id, options: FreeStoryOptions = {})`, D4 and D5 (`withFont` from `../fonts` when `options.font` is given); doc comment names the options.
  - `packages/story-core/src/index.ts` (change): export the type `FreeStoryOptions` from `./free/story`.
- Tests:
  - `packages/story-core/src/__tests__/measure-seam.test.ts` (change), new `describe`s:
    - `designFaults`: a project (built as `free-design-faults.test.ts` builds one) with a title text `'Weekend cleanup'` in a box 600 × 100: no "cut off" fault with the estimate or `scaledMeasurer(1)`; one naming `"…"` with `scaledMeasurer(2)`; `recordingMeasurer` sees `font: 'lora'` when the project's theme is `{ palette: {}, font: 'lora' }` and `'inter'` without a theme;
    - `textOverlapFaults`: a lane `'Ground floor'` at `box(100, 700, 1800, 500)` and a text at `box(1000, 740, 240, 110)` in one still: no fault with the estimate; `texts overlap` with `scaledMeasurer(10)`;
    - `freeFaults` passes its measurer on: the `designFaults` project above with `scaledMeasurer(2)` has the cut fault;
    - `assembleFreeStory` (the `answer()` of `free-story.test.ts`, copied into this file with a longer title, `'The whole plan for the spring of next year, step by step'`): with `{ measurer: estimateMeasurer }` and with `{ measurer: scaledMeasurer(1) }` the result `toEqual`s the one without options; with `scaledMeasurer(10)` the title's state in `p1` is lower than without (its line is bound by the width); with `{ measurer: recording, font: 'lora' }` every recorded style has `font: 'lora'` and `project.theme.font` is `'lora'`, the palette kept; without `font` the project has no `theme.font`.
  - `apps/story/src/lib/server/__tests__/frame-areas.test.ts` (change): in `describe.each(FRAME_AREA_IDS)`, a case "assembles the same project with the estimate passed in": from `compile(id)`'s `answer` and `segments`, `assembleFreeStory(answer, segments, id, { measurer: estimateMeasurer })` serialised equals `FRAME_AREA_PROJECTS[id]`; with `{ measurer: estimateMeasurer, font: 'inter' }` it equals the stored project with `theme: { ...(stored.theme ?? { palette: {} }), font: 'inter' }`.
  - Unchanged and passing: `free-design-faults.test.ts`, `still-faults.test.ts`, `free-story.test.ts`, `replay.test.ts`, `areas-*.test.ts`, the v3 tests of `apps/story` (`v3-story.test.ts`, `v3-run.test.ts`).
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *The measurer seam* gets `assembleFreeStory(answer, segments, id, { measurer, font })` (the font sets `theme.font`), and the checks (`freeFaults`, `designFaults`, `stillFaults`) with an optional measurer and the project's font; *Measurers* table: the Browser row's "Used by" names the seam (`assembleFreeStory` options); the module status stays `InProgress`; no user story changes status (US-TF-002 needs P3 and P4).
  - `packages/story-core/AGENTS.md`, `free/` row: `assembleFreeStory(answer, segments, id, { measurer, font })`; the checks take an optional measurer.
  - `docs/product-modules/story/frame-areas/README.md`: none (no behaviour change).
- Acceptance: `pnpm check` passes; the new cases pass; every test listed as unchanged passes without an edit. By hand: none; the frame-areas case above is the end-to-end check that nothing changed.
- Commit: `feat(story): measurer and project font in the free checks and assembleFreeStory (TM P2.4)`
- Parallel: no

## Risks and edge cases

- **A missed carrier silently keeps the estimate.** Every carrier has a default, so a forgotten pass-through still compiles. The fake-measurer cases (one per path in `measure-seam.test.ts`) are what proves each path; a new path in later phases needs its own case.
- **Floating point.** "Today's numbers exactly" holds because the estimate measurer calls the same primitives with the same arguments and multiplies in the same order. Do not "simplify" `{ slack }` to `lineEms × (size × slack)` or compute `size` from anything but `textFont(box)`: a last-bit difference can flip a `Math.ceil` or a fault threshold.
- **Estimate-only fields in `MeasureStyle`** (`box`, `estimate`). They exist because today's call sites estimate one text four ways (`textWidth`, `letterWidth`, the letter table with 1.08, with 0.94). A real measurer ignores them. They go when the call sites agree on one measure (P5, or with the older verbs in the roadmap).
- **The estimate's room is not drawn padding.** `lineWidth` of a real measurer returns the words only; a statement box exactly as wide as its words can clip by a sub-pixel in the browser. P3's accuracy check and P4's drift check decide whether the canvas measurer adds a small room; P2 adds none.
- **Stats, composites, diagrams and styled-text natural sizes stay estimated.** Under the browser measurer (P4) a story can mix real and estimated sizes; P4.3's drift check will show those elements. Stats must move together with `statFit` in `StatFace`.
- **Two lines.** The engine splits two-line texts with `splitLines` (the shorter longest line); the browser uses `text-wrap: balance`. With a real measurer the two can still choose different breaks; P4.3 lists them.
- **`wrapText` has no caller in P2.** Its breaking (spaces, hyphens between letters) is a first cut of CSS `white-space: normal`; P3 checks it against the browser and P6 uses it for heights.
- **Import cycles.** `measure.ts` must not import `verbs/children.ts` (children imports measure). A cycle would surface as `undefined` at module load in Vitest; the graph in D2 has none.
- **`theme.font` written by `assembleFreeStory`.** Only when the caller passes `font`; the stored projects (assembled without it) do not change.
- **Bodies in `auto` rows.** `needs.ts` measures every text as one line of the role's height, `body` included; with a real measurer a body's style has the fixed 30 px font, so its width need differs from the estimate's more than other kinds. Heights from content are P6.

## Deviations from the master plan

Approved by the product owner on 2026-12-18. Deviation 5 is approved as a postponement only: those sizes are in scope of this plan and move onto the measurer in P5 (*Composites on the measurer*).

1. **P2.3 is split in two**: P2.3 (the layout of pictures with areas: needs, leaf fit, arrange and `naturalSize`, compact, pins, `expandFreeScene`) and P2.4 (the checks and `assembleFreeStory` with the font). Same scope; one commit each, so each stays one implementer run.
2. **P2.1 moves the constants from `SlotFace.tsx`, not `Stage.tsx`**: the weights, line heights, the body size, `DESCENDERS` and the lane's text are set in `SlotFace.tsx` (and `LabelGhost.tsx`); `Stage.tsx` only sets the font size, through `textFont`, which moves from `verbs/children.ts` into `text-styles.ts` along with `STATEMENT_FONT` and `TWO_LINE_BOX`. The "label" of the master plan is no kind of its own (D1); `lane` is added, because `still-faults.ts` measures a lane's title.
3. **`MeasureStyle` carries two fields for the estimate only** (`box`, `estimate`): without them the estimate cannot give today's numbers exactly at every call site (D2, *Risks*). The master plan's interface (`lineWidth`, `wrap`, `id`) is otherwise as written.
4. **More carriers than listed**: besides `NeedsInput`, `leaf-fit.ts`, `compact.ts`, `design-faults.ts`, `PictureContext` and `assembleFreeStory`, the measurer also goes through `PlaceInput`, `arranged` and `naturalSize` (texts placed in cells), `pinSize`, `expandFreeScene`, `still-faults.ts` (a lane's title) and `freeFaults`. Without them a text in a `row` or `column` would stay estimated.
5. **Not threaded, on purpose**: stats (`measureStat`, `stat-widths.ts`: the renderer's `statFit` uses the same estimate), composites (cards, groups, lists), styled-text natural sizes, diagrams (spec v2's `placeBody`) and `assembleFreeScene` (mixed mode). D3 gives the reasons.
6. **`assembleFreeStory`'s `font` also sets `theme.font`** on the assembled project (D5), so the player draws the font the layout was measured in.
7. **The `{ slack }` rule takes `font: 'box'`** (lead decision, keeps the P2 no-change rule). P2.3 measured the compact panel's label (`compactSize`) with its kind from `textKindOf`, and `{ slack }` multiplied by `style.size`: for a `body` label that was the fixed 30, where the old code used `textFont(66)` (34.32). `EstimateRule` is now `'glyphs' | 'letters' | { slack: number; font?: 'box' }`: with `font: 'box'` the estimate multiplies by `textFont(style.box)` (`lineEms × textFont(box) × slack`, the old order), whatever the kind. `compactSize` and `designFaults`' `neededWidth` (the two call sites that used `textFont(box)`) pass it; a lane's title (fixed 40) does not. For a box kind `textFont(style.box)` is `style.size` computed the same way, so nothing else moves; a real measurer still gets the text's true style. `neededWidth` never measures a `body` text (the cut check skips it), so there it guards the rule rather than fixing a change. Tests in `measure-seam.test.ts`: a compact panel with a `body` label is `329.8608` wide as at 162c0ca; a design check with a `body` text gives the faults it gave at 162c0ca.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1

Findings: 1 blocking, 4 nit. All fixed in P2.fix. Fix commit: `9ecd174`.

- Blocking: `textKindOf` returned `content.style` as written, so a style the validation refuses (a model's `'heading'`, `''`) reached `measureStyle` as an unknown kind and the layout threw (`areas/needs.ts`, `leaf-fit.ts`, `compact.ts`) before validation could report it. It is total now: `title`, `caption` and `body` are kept, anything else is a statement. `assembleFreeStory` returns `project: null` with the `content.style: Invalid option` faults again, as on dev (checked by the round-2 reviewer on a worktree of `origin/dev`: identical results for `'heading'`, `''`, `3`, `null` and `'Title'`). Tests in `measure-seam.test.ts` and `text-styles.test.ts`; the `measure-seam` one throws without the fix.
- Nit: `SlotFace.tsx` imported `DESCENDERS` without using it; dropped.
- Nit: `measureStyle` threw for a font outside the catalogue (untyped input); it weighs it as the default font now, and `assembleFreeStory` treats an `options.font` that fails `isFontId` as no font (measured in Inter, `theme.font` not set). Tests in `measure.test.ts` and `measure-seam.test.ts`.
- Nit: `estimateMeasurer` and `ESTIMATE_MEASURING` were mutable shared objects; frozen, with `Readonly` types. Test in `measure.test.ts`.
- Nit: `text-and-fonts.md` did not list `measure-seam.test.ts` in the *Code* table's Tests row; added.

### Round 2 (fix range `28dab99..9ecd174`)

No blocking findings. Run against a worktree of `origin/dev` on 145 cases (the 22 v3 answers as written and restyled, unknown look weight, unknown font): HEAD is byte-identical to dev. Six nits:

- `textKindOf` listed the styles by hand: tied to `TextStyle` with an exhaustive record. Fixed in the plan-status commit.
- `measureStyle` kept an unknown font in `MeasureStyle.font`: it now carries the default font too; the test asserts it. Fixed in the plan-status commit.
- A `recording.styles.every` check could pass with nothing measured: a length check added. Fixed in the plan-status commit.
- `text-and-fonts.md` did not say a font outside the catalogue counts as none: added. Fixed in the plan-status commit.
- The round-1 entry had no fix commit: added.
- Older crash, not a P2 regression: `naturalSize` (`verbs/children.ts`) indexes `TEXT_STYLE_SIZES[content.style]` for any style, so a `'heading'` text in a panel or card throws on dev and on HEAD alike. Not fixed here; it goes to **P5** (*Composites on the measurer*), which moves `naturalSize`'s styled texts onto the measurer. The JSDoc of `textKindOf` no longer claims layout never throws.

