# P2 — `lineHeight`

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

A model cannot set the space between the lines of a text today: every style has one line height (`TEXT_STYLES` in `packages/story-core/src/text-styles.ts`: 1.15 for `statement`, `title`, `caption`; 1.35 for `body`). This phase adds `lineHeight` to `kind: 'text'` content, from the schema to the stage, the measurer paths, the checks and the guide.

Decided (user, 2026-12-20; [ADR-011](../../../../technical-architecture/adr-011-templates-variants-text-fit.md) decision 3; [text-and-fonts.md](../../text-and-fonts.md) *Labels, line height and fit*). Do not reopen:

- `lineHeight` takes only the six Tailwind `leading-*` keywords: `none` 1, `tight` 1.25, `snug` 1.375, `normal` 1.5, `relaxed` 1.625, `loose` 2. No custom number.
- The model's guide lists each keyword with its multiple and a plain description of when to use it. It never mentions leaving the field out (no "omitted", "optional", "default", "leave out", "without").
- With no value, each text style keeps today's spacing. This legacy rule lives in the engine and the docs only. No stored story, golden value or snapshot changes.
- Out of scope: editing it by hand in the inspector (a later plan); text inside drawings; the bodies of `copy`, `detail` and `chapter` content (SlotFace's fixed `lineHeight: 1.35` there stays).

Rules to follow: root `AGENTS.md` (coding standards, testing, *Before you finish*), `packages/story-core/AGENTS.md` (pure engine, everything public through `src/index.ts`), `apps/story` component rules in root `AGENTS.md`. P0 left the docs section with `lineHeight` marked `ToDo (TT P2)`.

What the code does today (read before the steps):

- **Font of a box-scaled text** (`statement`, `title`, `caption`): `textFont(height, lines?)` = `height × 0.52`, divided by `TWO_LINE_BOX` (1.5) for `lines: 2`. The stage sets this as the element's `font-size` (`Stage.tsx`, `fontSize: textFont(…, lines)`), and `SlotFace.tsx` sets `lineHeight: TEXT_STYLES[kind].lineHeight` on the span.
- **Two-line boxes the engine sizes**: a box of two lines is `TWO_LINE_BOX ×` the box of one line at the same font (`measuredSize` in `measure.ts`, `boxLines` in `verbs/children.ts`, `card-widths.ts`).
- **Fit checks**: `twoLineFits` (`text-lines.ts`) measures at `box: height / TWO_LINE_BOX`; `labelFits` → `labelShare` / `shrunkLabels` (`areas/overflow.ts`); `twoLineFaults` (`free/still-faults.ts`).
- **Bodies**: 30 px letters, `BODY_LINE` = 30 × 1.35 = 40.5; `bodyLines(height)` (the clamp in SlotFace and the body-cut check) and `bodyHeight(measuring, text, width)` (layout heights with a real measurer).
- **Readable size**: `sizeFaults` (`free/design-faults.ts`) compares a text's box height with 80 (56 in a footer, 56 in a panel); `leastShare` (`areas/overflow.ts`) keeps a shrunk label at 56 as seen.
- **Validation strips unknown content keys**: `validateProject` returns zod's parsed data and `slotContent` is a non-strict `z.object`, so a `lineHeight` written today is dropped without a word (`free/assemble.ts` → `parseProject`). The schema is the gate.
- **The canvas measurer** (`apps/story/src/lib/measure/canvas-measurer.ts`) measures widths only; a wrapped text's `height` comes from story-core's `wrapText` (`lines × size × style.lineHeight`). Nothing reads `WrappedText.height` for a decision today.
- **The guides**: `apps/story/mixed/v3/core.md` holds the *Building blocks* table (the Text row) and *Words that do not fit*. The storyboard guide is `overlayGuide(core.md, key-frames.md)` (`apps/story/src/lib/server/key-frames-guide.ts`); `key-frames.md` does not replace *Building blocks*, so the storyboard guide takes it from `core.md`. The guide version is `guideVersion(text)` (sha1 of the composed text, `lib/server/guide.ts`): it changes by itself; no test pins a hash.

## Design

### Types and table

`packages/story-core/src/types.ts` (beside `NAME_SIZES`):

```ts
/** The Tailwind `leading-*` keywords a text's `lineHeight` takes (ADR-011); `LINE_HEIGHTS` (`text-styles.ts`) gives their multiples. */
export const LINE_HEIGHT_KEYWORDS = ['none', 'tight', 'snug', 'normal', 'relaxed', 'loose'] as const;
export type LineHeightKeyword = (typeof LINE_HEIGHT_KEYWORDS)[number];
```

On the `kind: 'text'` member of `SlotContent`, after `lines`:

```ts
/** Space from one line to the next, as a Tailwind `leading-*` keyword (`LINE_HEIGHTS`). Omitted (stories made before TT P2): the style's own, 1.15 or a body's 1.35. */
lineHeight?: LineHeightKeyword;
```

`packages/story-core/src/text-styles.ts`:

```ts
/** Line height of a text scaled to its box (statement, title, caption). Exported (was private). */
export const BOX_LINE_HEIGHT = 1.15;
/** The multiples of the font size the `lineHeight` keywords stand for. */
export const LINE_HEIGHTS: Readonly<Record<LineHeightKeyword, number>> = { none: 1, tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2 };
/** Whether `value` is one of the six keywords (`Object.hasOwn(LINE_HEIGHTS, value)` on a string). */
export function isLineHeightKeyword(value: unknown): value is LineHeightKeyword;
/** The line height a text of `kind` is drawn with: its keyword's multiple, else its row's (`TEXT_STYLES[kind].lineHeight`, the legacy rule). Total: a value the validation refuses (a model's `1.4`, `'wide'`) gives the row's. */
export function lineHeightOf(kind: TextKind, keyword?: LineHeightKeyword): number;
/** The keyword of a text content, or undefined (no keyword, an unknown value, or not a text). */
export function textLineHeight(content: SlotContent): LineHeightKeyword | undefined;
/** How much higher than its one-line box a two-line box is at the same font: exactly `TWO_LINE_BOX` with no keyword (or an unknown one), else `TWO_LINE_BOX × LINE_HEIGHTS[keyword] / BOX_LINE_HEIGHT`. */
export function twoLineBox(keyword?: LineHeightKeyword): number;
/** Font size of a text in a box `height` high (third parameter new). */
export const textFont = (height: number, lines?: 2, lineHeight?: LineHeightKeyword): number => (height * STATEMENT_FONT) / (lines === 2 ? twoLineBox(lineHeight) : 1);
/** The box height a text without `lineHeight` would need for the letters this one has in a box `height` high: `height × TWO_LINE_BOX / twoLineBox(keyword)` for a two-line text with a keyword, else `height`. What the readable-size checks compare. */
export function readableHeight(content: SlotContent, height: number): number;
```

`twoLineBox` must branch on `isLineHeightKeyword(keyword)` and return the constant `TWO_LINE_BOX` otherwise, never `1.5 × 1.15 / 1.15` (floating point would move `textFont(165, 2)` off `57.199999999999996`).

### The rule (formula)

Let L be the keyword's multiple, H the box height.

- **Two lines in a box** (`lines: 2`; `statement`, `title`, `caption`):
  `font = 0.52 × H / (1.5 × L / 1.15)`.
  With no value L is 1.15 by the branch, so `font = 0.52 × H / 1.5`, the same float as today.
  The two lines always fill the same share of the box: 2 × L × font = 0.7973 × H, whatever L. So **a larger line height lowers the two-line font in a fixed box**, and a smaller one raises it. `loose` gives 0.575 × today's letters; `none` gives 1.15 ×. The lines never run out of the box vertically: today's clip and descender room keep working.
- **Two-line boxes the engine sizes** (natural size, `auto` tracks, a lone text in a leaf, card and group title boxes): the box grows to keep the letters. `H = one-line box × twoLineBox(keyword)`, so the font stays `textFont(one-line box)`.
- **One line**: the font does not depend on L (`textFont(H)`, `textFont(H, undefined, k) === textFont(H)`). A single line is centred in its box by the stage's flex, so its line height changes nothing that is seen. The span still carries the CSS `line-height` so a statement that wraps follows it.
- **Body** (`style: 'body'`): the letters stay 30 px. One line is `bodyLine(k) = 30 × lineHeightOf('body', k)` high; with no value that is `TEXT_STYLES.body.size * TEXT_STYLES.body.lineHeight`, the same expression as `BODY_LINE` today (40.5). `bodyLines` holds a line when its letters fit: rounding `(bodyLine − 30 × 1.2) / 2` (2.25 today; −3 for `none`, 6.375 for `relaxed`). The wrapped lines at a width do not change with L; their height does.
- **Readable size**: the checks compare `readableHeight(content, H)` instead of H. No keyword or one line: H. A two-line `loose` text in a 120 box counts as 69; with `none` as 138.

| Keyword | L | `twoLineBox` | Two-line font ÷ H | Letters vs today | Body line |
|---|---|---|---|---|---|
| (none written) | 1.15 / 1.35 | 1.5 | 0.34667 | 1 | 40.5 |
| `none` | 1 | 1.30435 | 0.39867 | 1.15 | 30 |
| `tight` | 1.25 | 1.63043 | 0.31893 | 0.92 | 37.5 |
| `snug` | 1.375 | 1.79348 | 0.28994 | 0.83636 | 41.25 |
| `normal` | 1.5 | 1.95652 | 0.26578 | 0.76667 | 45 |
| `relaxed` | 1.625 | 2.11957 | 0.24533 | 0.70769 | 48.75 |
| `loose` | 2 | 2.60870 | 0.19933 | 0.575 | 60 |

Worked numbers for tests: `textFont(150, 2)` = 52; `textFont(150, 2, 'loose')` = 29.9 (±1e-9); `textFont(150, undefined, 'loose')` = 78; `readableHeight` of a two-line `loose` text 120 high = 69; `bodyLines(243)` = 6, `bodyLines(243, 'relaxed')` = 5, `bodyLines(90, 'none')` = 2.

### Signatures that change

`packages/story-core/src/measure.ts`:

```ts
// `at.lineHeight` sets the style's `lineHeight` (lineHeightOf(kind, at.lineHeight)). `box` of a fixed kind stays `size × row.lineHeight`, so no estimate width ever moves with a line height.
export function measureStyle(kind: TextKind, font: FontId, at: { box?: number; look?: LookWeight; lineHeight?: LineHeightKeyword }, estimate: EstimateRule): MeasureStyle;
// Two lines: height `box × twoLineBox(lineHeight)`; the width does not change (same font, same split).
export function measuredSize(measuring: Measuring, text: string, kind: TextKind, box: number, lines: 1 | 2 = 1, look?: LookWeight, estimate: EstimateRule = 'letters', lineHeight?: LineHeightKeyword): Size;
```

Callers that need the keyword but the default rule pass `undefined` for `estimate`.

`packages/story-core/src/text-lines.ts`:

```ts
export const BODY_LINE: number = bodyLine(); // unchanged value 40.5
export function bodyLine(lineHeight?: LineHeightKeyword): number;
export function bodyLines(height: number, lineHeight?: LineHeightKeyword): number;
export function bodyHeight(measuring: Measuring, text: string, width: number, lineHeight?: LineHeightKeyword): number; // wrapped lines × bodyLine(lineHeight)
export function twoLineFits(measuring: Measuring, text: string, height: number, kind: TextKind, look: LookWeight | undefined, width: number, lineHeight?: LineHeightKeyword): boolean; // box: height / twoLineBox(lineHeight), at.lineHeight passed on
// labelFits(measuring, element, box): unchanged signature; passes textLineHeight(element.content) to twoLineFits.
```

`packages/story-core/src/free/panel-size.ts`: a named body type replaces the inline one in `PanelPlan.bodies`, `bodiesOf` and `huggedHeight`:

```ts
export interface PanelBody { text: string; box: Box; lineHeight?: LineHeightKeyword }
```

### Where the keyword is passed (the full list)

Every engine call that turns a text element's box height into its font, or its one-line box into a two-line box, or counts a body's lines, passes the element's `lineHeight`. These sites have the content at hand:

| File | Site | Step |
|---|---|---|
| `text-styles.ts` | `textFont` | P2.2 |
| `measure.ts` | `measureStyle`, `measuredSize` | P2.2 |
| `text-lines.ts` | `bodyLines`, `bodyHeight`, `twoLineFits`, `labelFits` | P2.2 |
| `areas/overflow.ts` | `labelShare` → `leastShare(readableHeight(…))` | P2.3 |
| `free/still-faults.ts` | `twoLineFaults`, the body-cut check | P2.3 |
| `free/design-faults.ts` | `sizeFaults` (top-level text, panel text) | P2.3 |
| `verbs/children.ts` | `boxLines`, `textNaturalSize`, `measuredStatement`, `childTextSize` | P2.4 |
| `verbs/card-widths.ts` | `partWords`, `cardBodyHeight`, `iconTitleBodyLayout` (`titleLines`) | P2.4 |
| `verbs/place-size.ts` | `labelFont`, `placedSize`, `smallestScale` (areas diagrams reach it through `itemSpec`) | P2.4 |
| `verbs/place-plan.ts` | `startingAtLeft` | P2.4 |
| `verbs/drawn-words.ts` | `fontOf` | P2.4 |
| `areas/leaf-fit.ts` | `loneTextBox` (body and two-line text) | P2.4 |
| `areas/needs.ts` | `elementNeed` two-line text, `bodyEntryHeight` | P2.4 |
| `free/arrange.ts` | `placedIn` (body) | P2.4 |
| `free/panel-size.ts` | `bodiesOf`, `huggedHeight` | P2.4 |
| `apps/story` `Stage.tsx`, `SlotFace.tsx` | font size, CSS `line-height`, body clamp | P2.5 |
| `apps/story` `lab/measure/measure-probes.ts` | one-line box of a two-line probe | P2.5 |

Left as they are, with the reason:

- `verbs/map-layout.ts` (map names are texts the engine builds from region names; they never carry a keyword).
- `verbs/icon-top-text.ts` and `LabelGhost.tsx` (the ghost label only reserves room while an icon-top card changes shape; spec v2 and scripts build those cards).
- `textSize`, `groupWidthFor`, `groupCell` in `verbs/children.ts` (they take words as strings from spec v2, not elements).
- Inline cards (`title`/`caption` strings with `titleLines`/`captionLines`, `verbs/cards.ts`): a string has no place for a keyword; a model that wants one writes the text as its own element.
- `free/design-faults.ts` one-line cut check, `free/panel-size.ts` one-line label widths, `areas/compact.ts`: one line only, and one line's font does not depend on L.
- `free/text-fields.ts` / `withTextEdits`: hand editing is out of scope.
- `areas/free-fields.ts`: it reads snapshot fields (`area`, `reveal`), no content field.

### Free-answer fields

`free/fields.ts` lists element, snapshot, transition and stagger fields, not content fields. A model that writes `lineHeight` on the element instead of its content gets a precise fault: `belongs(owner, field)` returns `"lineHeight" belongs inside "content"` when `owner === 'element' && field === 'lineHeight'` (only this field; other content fields keep today's messages).

### Guide text (write it exactly)

In `apps/story/mixed/v3/core.md`, section *Building blocks*:

1. Text row, *Content* cell: add `"lineHeight": "tight"` after `"lines": 2`:
   `` `{ "kind": "text", "text": "…", "style": "title" \| "body" \| "caption", "align": "left" \| "center" \| "right", "tone": "dark", "lines": 2, "lineHeight": "tight" }` ``
2. Text row, *What it does* cell: append ` Space between its lines: [Line height](#line-height).` after the sentence ending in `[Words that do not fit](#words-that-do-not-fit)`.
3. A new subsection between the end of the table and `### Drawings` (leave one blank line on each side; do not touch the *Drawings* section, where P1 adds a bullet):

```markdown
### Line height

`lineHeight` on a text sets the space from one line to the next, as a multiple of its letter size. Write one of these words:

| Line height | Space from line to line | Use it for |
|---|---|---|
| `none` | 1 × the letter size | A large statement of two short lines that reads as one block |
| `tight` | 1.25 × the letter size | Titles and labels of two lines |
| `snug` | 1.375 × the letter size | Captions and short notes of two lines |
| `normal` | 1.5 × the letter size | A `body` of several lines |
| `relaxed` | 1.625 × the letter size | A `body` that should breathe: a quote or a key sentence |
| `loose` | 2 × the letter size | Two short lines, or a short `body`, that should stand apart |

It shows where a text has more than one line: `"lines": 2`, or a `body`. Two lines always fill their box the same way, so in the same box more space between them means smaller letters (`loose` letters are half the size of `none`'s): give a two-line text with `relaxed` or `loose` a taller box. A `body` keeps its letter size: more space between its lines needs more height for the same words.
```

`key-frames.md` is not edited (see *Deviations*). The header `| Line height |` must be the only table header in `core.md` that starts so (check with a search before committing).

## Steps

### [x] P2.1 Types, schema and the keyword table

- Files:
  - `packages/story-core/src/types.ts` (change): `LINE_HEIGHT_KEYWORDS`, `LineHeightKeyword`, `lineHeight?` on the text content with its doc comment (Design). Update the doc comment of `lines?: 2` to: "The text may wrap onto two lines; its box is then half as high again for the same font (more with a larger `lineHeight`, `twoLineBox`). Not for `body`. Omitted: one line."
  - `packages/story-core/src/text-styles.ts` (change): export `BOX_LINE_HEIGHT` (was a private const, same value), add `LINE_HEIGHTS`, `isLineHeightKeyword`, `lineHeightOf`, `textLineHeight` (Design). Import `LineHeightKeyword` as a type from `./types`. Nothing else changes in this step.
  - `packages/story-core/src/validate.ts` (change): in the `kind: 'text'` object of `slotContent`, `lineHeight: z.enum(LINE_HEIGHT_KEYWORDS).optional()`; import `LINE_HEIGHT_KEYWORDS` from `./types`.
  - `packages/story-core/src/free/fields.ts` (change): the `belongs` rule for an element-level `lineHeight` (Design, *Free-answer fields*).
  - `packages/story-core/src/index.ts` (change): export `LINE_HEIGHT_KEYWORDS` (first `./types` block) and type `LineHeightKeyword` (`./types` type block); add `BOX_LINE_HEIGHT, LINE_HEIGHTS, isLineHeightKeyword, lineHeightOf, textLineHeight` to the `./text-styles` export line.
- Tests:
  - `packages/story-core/src/__tests__/line-height.test.ts` (create), `describe('the line-height keywords (TT P2.1)')`:
    - `LINE_HEIGHT_KEYWORDS` is `['none','tight','snug','normal','relaxed','loose']`; `Object.keys(LINE_HEIGHTS)` equals it in order; values exactly 1, 1.25, 1.375, 1.5, 1.625, 2.
    - `isLineHeightKeyword`: true for each keyword; false for `'wide'`, `'leading-tight'`, `''`, `'Tight'`, `1.4`, `undefined`, `null`, `'toString'` (inherited key).
    - `lineHeightOf(kind)` with no keyword equals `TEXT_STYLES[kind].lineHeight` for every `TEXT_KINDS` entry (`toBe`: 1.15 statement, title, caption; 1.35 body). `lineHeightOf('title', 'loose')` 2, `lineHeightOf('body', 'tight')` 1.25. An unknown value cast (`'wide' as unknown as LineHeightKeyword`, `1.4 as unknown as LineHeightKeyword`) gives the row's value.
    - `textLineHeight`: the keyword of a text; undefined for a text without one, for `{ kind: 'text', text: 'a', lineHeight: 1.4 }` (cast), and for an icon content.
    - `validateProject` (on a project built inline as in `timeline.test.ts`, one text element): accepts each keyword and the returned `project` keeps `content.lineHeight` (it is not stripped); refuses `1.4`, `'1.4'`, `'wide'`, `'leading-tight'`, `''` with one issue whose path ends `content.lineHeight`; a text without `lineHeight` validates and its content has no `lineHeight` key.
    - `assembleKeyFrames` on `KEY_FRAMES_FIXTURES.parcel` with the `title` element's content given `lineHeight: 'tight'` (a deep copy of the answer, nothing else changed): `faults` equal those of the unchanged fixture, and the project's `title` element has `content.lineHeight === 'tight'`. With `lineHeight: 1.4`: `project` is null and a fault contains `content.lineHeight`.
  - `packages/story-core/src/__tests__/free-fields.test.ts` (change): an element with `lineHeight: 'tight'` beside its `content` gives exactly `Element "<id>": "lineHeight" belongs inside "content".`; a misspelled element field elsewhere keeps its old message (one existing case still passes unchanged).
- Docs: none in this step (P2.6).
- Acceptance: `pnpm --filter @visual-flow/story-core typecheck` and `test` green; `pnpm check` green. No existing test changed except the new case in `free-fields.test.ts`. `grep -rn '"lineHeight"' apps/story packages/story-core/src --include=*.json` still finds nothing (no stored story touched).
- Parallel: no

### [x] P2.2 The rule in the engine: font, two-line box, body lines, measurer

- Files:
  - `packages/story-core/src/text-styles.ts` (change): `twoLineBox`, `readableHeight`, and the third parameter of `textFont` (Design). Update the file's top comment: the table now also gives the line-height keywords.
  - `packages/story-core/src/measure.ts` (change): `measureStyle` reads `at.lineHeight` into `lineHeight` (box rule unchanged, as in Design); `measuredSize` gains `lineHeight` and returns `box × twoLineBox(lineHeight)` for two lines, passing `lineHeight` to `measureStyle`. Update the doc comment of `MeasureStyle.lineHeight` ("A multiple of `size`: the text's keyword, else its row's").
  - `packages/story-core/src/text-lines.ts` (change): `bodyLine`, `bodyLines`, `bodyHeight`, `twoLineFits`, `labelFits` as in Design. `LINE_ROUNDING` becomes a function of the line: `(line − TEXT_STYLES.body.size × LETTER_EXTENT) / 2`. `BODY_LINE` stays exported, defined as `bodyLine()`. Update the file comment (a body's line is 30 × its line height).
  - `packages/story-core/src/index.ts` (change): add `readableHeight, twoLineBox` to the `./text-styles` line; `bodyLine` to the `./text-lines` line.
- Tests:
  - `packages/story-core/src/__tests__/line-height.test.ts` (change), `describe('the rule of a line height (TT P2.2)')`:
    - `twoLineBox()` and `twoLineBox(undefined)` `toBe(TWO_LINE_BOX)`; unknown cast `toBe(TWO_LINE_BOX)`; each keyword `toBeCloseTo(1.5 × L / 1.15, 10)`.
    - `textFont`: no keyword gives exactly today's (`textFont(165, 2)` `toBe(57.199999999999996)`, `textFont(150, 2)` `toBe(52)`); `textFont(150, 2, 'loose')` `toBeCloseTo(29.9, 9)`; one line ignores the keyword (`textFont(150, undefined, 'loose') === textFont(150)`); the same-share invariant for every keyword (`2 × L × textFont(H, 2, k)` `toBeCloseTo(2 × 1.15 × textFont(H, 2), 9)` for H = 120); fonts strictly fall along `LINE_HEIGHT_KEYWORDS`.
    - `readableHeight`: a one-line text with `loose` → H; a two-line text with no keyword → H (`toBe`); two-line `loose` 120 → 69 (`toBeCloseTo`, 9); two-line `none` 120 → 138; a non-text content → H.
    - `bodyLine()` `toBe(BODY_LINE)` and `toBe(40.5)`; `bodyLine('relaxed')` 48.75; `bodyLines(243)` 6, `bodyLines(243, 'relaxed')` 5, `bodyLines(90, 'none')` 2, `bodyLines(243, unknown cast)` 6; `bodyLines(0, 'loose')` 0.
    - `bodyHeight(measuring, text, 560, 'loose')` equals `wrappedBodyLines(measuring, text, 560) × 60` for a three-line text with `perCharMeasurer(0.5)` (`__tests__/measurer-helpers.ts`), and the lines equal those without a keyword.
    - `twoLineFits`: with the estimate, `title` text `'Usually within a week of the first call'`, height 120: find in the test the least integer width W (from 100 up) at which the no-keyword check fits; at W `loose` fits and `none` does not; at W − 1 the no-keyword check does not fit (sanity).
    - `labelFits` of an element `{ content: { kind: 'text', text: <same>, style: 'title', lines: 2, lineHeight: 'none' } }` at `{ width: W, height: 120 }` is false while the same element without `lineHeight` is true.
  - `packages/story-core/src/__tests__/measure.test.ts` (change): `measureStyle('body', 'inter', { lineHeight: 'loose' }, { slack: 1 })` has `lineHeight` 2, `size` 30 and `box` 40.5 (as without the keyword); `measureStyle('title', 'inter', { box: 80, lineHeight: 'tight' }, 'letters')` has `size` ≈ 41.6, `box` 80, `room` ≈ 32 (`toBeCloseTo`, 9) and `lineHeight` 1.25, the same `size`, `box` and `room` as without the keyword; the estimate's `lineWidth` of a text is the same with and without the keyword; `estimateMeasurer.wrap` height is `lines × size × 2` with `loose`; `measuredSize(…, 'title', 80, 2, undefined, undefined, 'loose')` has the same width as without and height `80 × twoLineBox('loose')`; with no keyword the height is `toBe(120)`.
  - `packages/story-core/src/__tests__/text-styles.test.ts`: unchanged and green (it pins `textFont(165, 2)` and `TWO_LINE_BOX`).
- Docs: `docs/product-modules/story/text-and-fonts.md`:
  - *Labels*, the font bullet: "0.52 × height for one line, divided by 1.5 for `lines: 2` (by 1.5 × L / 1.15 with a `lineHeight` of multiple L, `twoLineBox`)".
  - *`lineHeight`* section: keep the keyword table and the legacy rule; add the rule of Design in plain words (two lines in a fixed box: same share, smaller letters for larger L, the factor table's *Letters vs today* column; boxes the engine sizes grow instead; one line unchanged; a body keeps 30 px letters, its line is 30 × L; readable-size checks use `readableHeight`). Status stays `ToDo (TT P2)` until P2.6.
  - *Heights from content (TM P6)* paragraph: "a `body` is drawn at 30 px with a line height of 1.35 (or its `lineHeight`) … its height at a width is its wrapped lines × `bodyLine` (40.5 with no keyword)".
- Acceptance: story-core `typecheck` and `test` green with no existing test edited; `pnpm check` green; `apps/story` `src/lib/__tests__/estimate-golden.test.ts` passes with its snapshot file unchanged (`git diff --stat` shows no change under `__snapshots__/`).
- Parallel: no (P2.3, P2.4 and P2.5 build on it)

### [x] P2.3 Checks: shrink floor, two-line cut, body cut, readable size

- Files:
  - `packages/story-core/src/areas/overflow.ts` (change): in `labelShare`, `const least = leastShare(readableHeight(element.content, box.height), seenScale);`. `leastShare` itself does not change. Update the doc comment of `labelShare`: the floor is judged on the letters (`readableHeight`).
  - `packages/story-core/src/free/still-faults.ts` (change): `twoLineFaults` passes `content.lineHeight` to `twoLineFits`; the body-cut check uses `bodyLines(rest.state.height, content.lineHeight)` and `wrappedBodyLines` as today (the message keeps its wording).
  - `packages/story-core/src/free/design-faults.ts` (change): in `sizeFaults`, both the top-level text check (`isBelow(box.height, …textHeight)`) and the panel-text check (`isBelow(box.height, DESIGN_LIMITS.panelTextHeight)`) compare and push `readableHeight(element.content, box.height)` instead of `box.height`. Add `readableHeight` to the existing `../text-styles` import line (keep it one line; P1 adds a separate import below the `../types` line, see *Risks*). Fault wording unchanged.
- Tests:
  - `packages/story-core/src/__tests__/areas-overflow.test.ts` (change): a two-line `title` label whose words never fit (a 40-word text) in a box 1000 × 120 at `seenScale` 1: `labelShare` is 0.7 without a keyword and `toBeCloseTo(56 / 69, 6)` with `loose`; a two-line label that needs a shrink without a keyword (width 0.8 × the W found as in P2.2) has share 1 with `loose`; with `none` its share is lower than without a keyword.
  - `packages/story-core/src/__tests__/still-faults.test.ts` (change): with the file's existing project helper, a two-line title at width W (as in P2.2) × 120: no "text cut off after two lines" fault without a keyword, the fault naming it with `none`; a body in a box 560 × 243 whose words wrap to 6 lines at 560 (choose the words in the test with `wrappedBodyLines`): no body-cut fault without a keyword, and with `relaxed` the fault `5 of its 6 lines fit`.
  - `packages/story-core/src/__tests__/free-design-faults.test.ts` (change): with the file's `story` helper, a top-level two-line title `'Nine days of hiring'` at `box(160, 100, 1600, 120)` beside the existing `card`: no fault without a keyword, none with `none`, and with `loose` exactly one fault containing `text too small to read: "title" (69)`.
- Docs: none (P2.2 wrote the rule).
- Acceptance: story-core `test` green with existing cases unchanged; `pnpm check` green; estimate golden unchanged.
- Parallel: yes (after P2.2; disjoint from P2.4 and P2.5)

### [x] P2.4 Layout: boxes the engine sizes keep the letters

- Files (all in `packages/story-core/src/`, change; each passes the content's keyword as the Design list says):
  - `verbs/children.ts`: `boxLines(content)` returns `twoLineBox(content.lineHeight)` for a two-line text; `textNaturalSize` passes `content.lineHeight` to `measuredStatement` (new last parameter `lineHeight?: LineHeightKeyword`) and to `measuredSize` (after `{ fixed: base.width }`); its body branch passes it to `bodyHeight`; `childTextSize` passes `content.lineHeight` (with `undefined` for `estimate`). `textSize`, `groupWidthFor`, `groupCell` unchanged.
  - `verbs/card-widths.ts`: `partWords` passes `content.lineHeight` after `{ fixed: 0 }`; `cardBodyHeight` passes `body.content.lineHeight` to `bodyHeight`; `iconTitleBodyLayout`'s `titleLines` is `twoLineBox(title.content.lineHeight)` for a two-line title (replace the `TWO_LINE_BOX` import with `twoLineBox`).
  - `verbs/place-size.ts`: `labelFont` and `smallestScale` call `textFont(size.height, content.lines, content.lineHeight)`; `placedSize` passes `undefined, content.lineHeight` after the look.
  - `verbs/place-plan.ts` (`startingAtLeft`) and `verbs/drawn-words.ts` (`fontOf`): `textFont(…, content.lines, content.lineHeight)`.
  - `areas/leaf-fit.ts` (`loneTextBox`): the body branch passes `content.lineHeight` to `bodyHeight`; the text branch passes `undefined, content.lineHeight` to `measuredSize`.
  - `areas/needs.ts`: `elementNeed`'s two-line branch passes `undefined, content.lineHeight` to `measuredSize`; `bodyEntryHeight` passes `textLineHeight(element.content)` to `bodyHeight`.
  - `free/arrange.ts` (`placedIn`): `bodyHeight(measuring, content.text, cell.width, content.lineHeight)`.
  - `free/panel-size.ts`: `PanelBody` (Design) used by `PanelPlan.bodies`, `bodiesOf` (adds `lineHeight` only when the content has one) and `huggedHeight` (passes it to `bodyHeight`).
- Tests: `packages/story-core/src/__tests__/line-height-layout.test.ts` (create):
  - `naturalSize` of a two-line `title` with `loose`: height = the no-keyword height / 1.5 × `twoLineBox('loose')`, width equal to the no-keyword width (estimate); the no-keyword height is `toBe` today's (`TEXT_STYLE_SIZES.title.height × 1.5`, read the base from the no-line element's `naturalSize`).
  - `naturalSize` of a two-line statement with `tight`: height = one-line statement height × `twoLineBox('tight')`.
  - `naturalSize` of a body with `relaxed` under `perCharMeasurer(0.5)`: height = its wrapped lines at 560 × 48.75; without the keyword × 40.5; same lines.
  - `compositeLayout` of a `card` with a two-line title (use a variant whose title box is `LABEL_HEIGHT × boxLines`, e.g. `icon-left`): the title child's box height with `loose` = its no-keyword height / 1.5 × `twoLineBox('loose')`.
  - `loneTextBox` of a two-line title in a leaf 1600 × 900 (role `section`, unit 1) where the role's line binds: box height with `loose` / box height without = `twoLineBox('loose') / 1.5` (`toBeCloseTo`, 9); of a body with `relaxed` under `perCharMeasurer(0.5)`: height = wrapped lines × 48.75.
  - `huggedHeight` of a plan with one body `{ text, box, lineHeight: 'relaxed' }` is greater than with the same body without `lineHeight`, and the no-keyword value equals today's (call it with the `PanelBody` without the field).
  - `smallestScale` of a two-line text 120 high with `loose` = `MIN_TEXT / textFont(120, 2, 'loose')` (import `MIN_TEXT` from where `place-size.ts` takes it).
- Docs: none.
- Acceptance: story-core `test` green, no existing test edited; `pnpm check` green; estimate golden unchanged. A search `grep -rn "textFont(.*content.lines)" packages/story-core/src --include=*.ts | grep -v __tests__` lists no call without `content.lineHeight` (`map-layout.ts` and `icon-top-text.ts` use local `lines` and are left, see Design).
- Parallel: yes (after P2.2; disjoint from P2.3 and P2.5)

### [x] P2.5 Renderer: the stage draws the keyword

- Files:
  - `apps/story/src/components/SlotFace.tsx` (change): import `lineHeightOf` (and keep `bodyLines`). Title/caption span: `lineHeight: lineHeightOf(kind, content.lineHeight)`. Body span: `lineHeight: lineHeightOf('body', content.lineHeight)` and `clampTo(bodyLines(height, content.lineHeight))`. Statement span: `lineHeight: lineHeightOf('statement', content.lineHeight)`. Update the `TWO_LINE_CLAMP` comment: the lines fill the box at any line height (`twoLineBox`); the 0.12 em room still covers the descenders of the last line (it reaches 0.1 em below its line box at `none`).
  - `apps/story/src/components/Stage.tsx` (change): beside `const lines = …` (about line 254) add `const lineHeight = element.content.kind === 'text' ? element.content.lineHeight : undefined;` and pass it as the third argument of `textFont(…, lines, lineHeight)` in `fontSize` (about line 330). Touch nothing else in the file (P1 changes the `DrawingFace` line and an import).
  - `apps/story/src/components/lab/measure/measure-probes.ts` (change): the one-line box of a two-line probe is `height / twoLineBox(content.lineHeight)` (import `twoLineBox` in place of `TWO_LINE_BOX`).
- Tests:
  - `apps/story/src/components/__tests__/slot-face-text.test.ts` (change): a title with `tight` has `line-height:1.25`; a caption with `snug` `line-height:1.375`; a two-line statement with `loose` `line-height:2` and keeps `text-wrap:balance` and `margin:-0.12em 0`; a body with `relaxed` has `line-height:1.625`, and with `height: 243` its clamp is `-webkit-line-clamp:5` while a body without the keyword at 243 has `-webkit-line-clamp:6`; a title whose `lineHeight` is an unknown value (cast) has `line-height:1.15`. The existing cases stay as they are.
  - `apps/story/src/components/__tests__/stage-line-height.test.ts` (create), built like `stage-font.test.ts` (a `compileScript` project with one text element `one`, the content then given `lines: 2` and optionally `lineHeight` by mapping `story.elements`): read the `font-size` of the opening tag that carries `data-element-id="one"` at `timeSeconds: 0.5`. With `loose` it is 0.575 × the no-keyword size (`toBeCloseTo`, 6); with `none` 1.15 ×; a one-line text with `loose` has the same size as without.
  - `apps/story/src/lib/measure/__tests__/canvas-measurer.test.ts` (change): with a fake `textWidth`, `lineWidth` of a style from `measureStyle('title', 'inter', { box: 80, lineHeight: 'loose' }, 'letters')` equals that of the same style without the keyword (the CSS font string has no line height); `wrap` of a body style with `loose` gives `height` = lines × 30 × 2.
- Docs: none.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` green; `pnpm check` green; estimate golden unchanged. By hand (`run-app` skill, story at :3001): copy one hand answer in `apps/story/frame-areas/` that has a two-line title, set `"lineHeight": "loose"` then `"none"` on it, open it in the player's *Static-slide presets* section: `loose` shows smaller letters with wide spacing inside the same box, `none` larger letters with tight lines, nothing cut at the top or bottom; revert the file (commit no stored answer).
- Parallel: yes (after P2.2; disjoint from P2.3 and P2.4)

### [x] P2.6 Guide, docs and status

- Files:
  - `apps/story/mixed/v3/core.md` (change): the Text row and the new `### Line height` subsection, exactly as in Design (*Guide text*). Nothing else in the file.
- Tests:
  - `apps/story/src/lib/server/__tests__/v3-guide.test.ts` (change), `describe('the Line height section (TT P2.6)')`: `tableRows(text, 'Line height')` gives one row per keyword in `LINE_HEIGHT_KEYWORDS` order, first cell `` `<keyword>` ``, second cell `` `${LINE_HEIGHTS[keyword]} × the letter size` ``; the section (from `### Line height` to the next `### `) does not match `/omit|optional|default|leave|without/i`; the Text row's content cell contains `"lineHeight": "tight"`. Import `LINE_HEIGHTS` and `LINE_HEIGHT_KEYWORDS` from `@visual-flow/story-core`. The existing cases (json fences, whole answers) still pass.
  - `apps/story/src/lib/server/__tests__/key-frames-guide.test.ts` (change): the storyboard guide contains `### Line height` and the `` | `loose` | 2 × the letter size | `` row (it comes from `core.md` through the overlay).
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: heading `### \`lineHeight\` — \`Done\` (TT P2)`; one line on where the guide teaches it (`mixed/v3/core.md`, *Line height*, both guides) and that hand editing is a later plan.
  - Root `AGENTS.md`, feature map row *Story text and fonts*: code entry `text-styles.ts` reads "(one table of text styles for the stage and the engine; the line-height keywords `LINE_HEIGHTS`, `lineHeightOf`, `twoLineBox`)"; tests add `packages/story-core/src/__tests__/line-height.test.ts`, `line-height-layout.test.ts`, `apps/story/src/components/__tests__/stage-line-height.test.ts`.
  - `packages/story-core/AGENTS.md`: the `text-styles.ts` row adds `LINE_HEIGHTS`, `lineHeightOf`, `twoLineBox` (two-line box for a line height), `readableHeight`; the `text-lines.ts` row adds `bodyLine` and that `bodyLines`, `bodyHeight`, `twoLineFits` take a text's `lineHeight`.
  - ADR-011 stays `Proposed` (P3 to P5 are left); no change.
- Acceptance: `pnpm check` green. By hand: `loadKeyFramesGuide` and `loadV3Guide` output (or the guide shown in the lab) contains the subsection once; the guide version shown for a new run differs from before (it is computed, no file to update).
- Parallel: no

## Risks and edge cases

- **Untyped values reach the layout before validation.** `expandFreeScene` lays out an answer before `parseProject` checks it, so `lineHeightOf`, `twoLineBox`, `readableHeight`, `textLineHeight`, `bodyLine` must be total: an unknown value (`1.4`, `'wide'`) acts as no keyword; validation then reports it as `Invalid project: story.elements.<n>.content.lineHeight: …` and the model retries.
- **Exactness with no value.** Every function branches to the legacy constant (`TWO_LINE_BOX`, the row's line height, `BODY_LINE`'s expression) when there is no keyword; never compute `× 1.15 / 1.15`. `text-styles.test.ts` pins `textFont(165, 2)` to the last digit, and the estimate golden covers 132 stored projects and 57 scripts.
- **`none` makes two-line letters 15% larger than today** in the same box: more texts may shrink or be cut. The guide says to keep `none` for short statements.
- **Readable-size faults for two-line texts with a keyword** show the readable height (`"title" (69)`) under the wording "A text box must be at least 80 high"; the box itself may be 120. Accepted for now; the number is what the rule compares.
- **One line is unaffected**: its font, its cut check and the compact look ignore L. A statement without `lines` that wraps follows the CSS `line-height` on the stage, as today with 1.15.
- **Bodies**: `none` gives a negative line rounding (−3): a body box must be 3 px taller than its lines to hold the last line's letters. Tested (`bodyLines(90, 'none')` = 2).
- **Not covered** (by design): the icon-top card variant (its boxes keep `TWO_LINE_BOX`; `lineHeight` on its title is drawn but does not size it), inline-card title strings, spec v2 and script texts, map names, the icon-top ghost label, `copy`/`detail`/`chapter` bodies, drawing text, hand editing.
- **Update requests.** `key-frames/compare.ts` compares whole content records, so an update that changes a text's `lineHeight` in an approved frame counts as a change of fixed input. Correct, no code needed.
- **Merging with P1** (`fix/story-drawing-ink`, open in parallel): P1 touches `Stage.tsx` (the `DrawingFace` line about 337 and the `./label-color` import), `core.md` (a bullet inside *Drawings*), `free/design-faults.ts` (a new import after the `../types` import line and the end of `designFaults`), and `index.ts` (a `drawing-contrast` export about line 322). P2 edits other lines in each; when P1 lands first, rebase and keep both sides if git still flags a hunk.
- **Zod message**: the refusal text comes from zod 4's enum error and lists the six keywords; tests match the path, not the wording.

## Deviations from the master plan

1. **Steps split 4 → 6, same scope.** The master plan's P2.2 (engine) becomes P2.2 (the rule: `textFont`, `twoLineBox`, measurer, body lines), P2.3 (checks) and P2.4 (layout paths); the renderer and guide become P2.5 and P2.6. Each is one commit; P2.3, P2.4 and P2.5 touch disjoint files and may run in parallel after P2.2.
2. **Guide in `core.md` only.** The master plan's P2.4 names `key-frames.md` and `core.md`. The storyboard guide is `overlayGuide(core.md, key-frames.md)` and takes *Building blocks* from `core.md`, so the subsection is written once there; a test proves the storyboard guide carries it. Writing it in `key-frames.md` too would duplicate it.
3. **Files the master plan names that need no code change.** `areas/free-fields.ts` reads snapshot fields only. `lib/measure/canvas-measurer.ts` measures widths; heights come from story-core's `wrapText`, so it only gets a test. `free/fields.ts` gets one fault hint (`lineHeight` written on the element), since content fields are checked by the Zod schema, which today strips an unknown `lineHeight` silently.
4. **Scope made explicit, not widened.** `style: 'body'` texts take `lineHeight` (they are `kind: 'text'`). The master plan's "checks" include the readable-size checks and the shrink floor, which now judge a two-line text by its letters (`readableHeight`). With no value all of them give today's numbers.

## Review

### Round 1

1. Blocking: the floor of a text alone in a leaf (`leaf-fit.ts`, `needs.ts`) was taken on the box, so a keyword changed it. Fixed: the floor is on the letters through `boxForReadable` (inverse of `readableHeight`, `text-styles.ts`); with no keyword the numbers are unchanged. Test in `line-height-layout.test.ts` (narrow leaf, `loose` and `none`).
2. Doc comments on the wrong declarations (`types.ts`, `free/panel-size.ts`): moved back.
3. Guide: period after the *Words that do not fit* link.
4. Tests: the panel test compares with a value computed in the test; the statement test uses a text without a style.
5. `SlotFace.tsx` clamp comment rewritten (0.12 em room covers `none` descenders, about 0.1 em).
6. `bodiesOf` passes `textLineHeight(content)`.
7. Icon-top card keeps `TWO_LINE_BOX` (out of scope, noted in Risks).
8. Guide: the `loose` row now says "Two short lines, or a short `body`, that should stand apart".
9. `types.ts` is near the 800 line maximum: to be split in P3 (text-content types into their own file) if it grows.

Fix commit: `fix(story): review findings of line height (TT P2.fix)`.

### Round 2

No blocking findings. Nits 1 to 4 fixed in `test(story): review nits of line height (TT P2.fix2)`:

1. JSDoc of `boxLines` and `legacyLines` (`children.ts`) back on the right declarations.
2. Test: `contentNeeds` height of a lone two-line title (`loose`, `none`) equals the `loneTextBox` height (about 139.13 and 69.57 at 300 wide). The `lone === undefined` branch in `needs.ts` stays: `elements[0]` is typed as possibly undefined (`noUncheckedIndexedAccess`), although `elements` is never empty there.
3. Test: an `icon-top` card with a two-line `loose` title keeps `LABEL_HEIGHT × 1.5`.
4. Texts: guide `loose` row, `text-and-fonts.md` icon-top exception, `loneTextBox` doc (floor is on the letters).
