# P6 — Heights from content, and overflow

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P2 to P5 put the widths of texts on the measurer. Heights still come from fixed numbers: a `body` text is 120 high whatever its words (or, alone in a leaf, as high as a one-line title would be), and nothing in the engine or the stage says what happens when a text does not fit its box. P6 settles both, with the product owner's answer **A** (master plan, 2026-12-18): titles and labels shrink down to a minimum size, a `body` is cut to its lines with a fault, everything else gets a fault, and the model learns about every cut. After P6:

- `wrap`'s contract is written down: P6 reads only `lines`, `height` and `overflows` from it, with `{ slack: 1 }` styles, so the estimate and a real measurer agree on what they return (P6.0);
- with a **real measurer**, a `body` text takes the height its wrapped lines need at its width: alone in a leaf, in the cells of an arrangement, in an `auto` row or column, at its natural size, and in the cards whose body has a fixed box (P6.1, P6.2, P6.6);
- **a `body` alone in a leaf takes its wrapped height with every measurer, the server's estimate included** (product owner, 2026-12-19: the approved exception to "the estimate is unchanged", for lone bodies only; P6.2b). A 256-letter body alone in a 1760-wide leaf gets 3 lines and a box 121.5 high on the server and in the browser, instead of one line about 23.5 high. Everywhere else the estimate keeps today's heights (cells, natural sizes, other `auto` entries, cards). **No stored project changes** (D11: no stored answer places a body alone in a leaf);
- a top-level `body` is no longer judged "too small to read" by its box height (its letters are a fixed 30 px whatever its box), so a one-line body box of 40.5 is not faulted (P6.2b);
- two new faults in `free/still-faults.ts`: a `body` longer than its box (the lines its box holds, 0 when the box is lower than one line), and a two-line text that needs a third line (P6.3);
- the policy by role (P6.4): a text alone in a leaf (a `header` title, a title card, any lone text) shrinks to fit its width as today, but never below the readable minimum of its role (80 as seen, 56 in a footer); past it the title is cut with "…" and the existing cut-off fault names it. A label in a panel (a one- or two-line title, caption or statement placed by panel units) shrinks in steps of 5% down to 70% of its height, but never below the panel label's readable 56 as seen (P6.fix, product owner: "never below readable"); past it, it is cut with "…" and faulted, never called too small. A `body` is never shrunk;
- the stage clamps a `body` to the lines its box holds and a two-line text to two lines, both with "…" (P6.5);
- the fixed card variants, group titles, list titles and the chips of panel presets measure their words with the measurer (P6.6, P6.7);
- `/lab/drift` runs a long-text fixture that shows shrink, cut and faults in both layouts; the browser run is recorded here (P6.8, P6.9). US-TF-003 is `Done`.

Decision record: [ADR-009](../../../../technical-architecture/adr-009-text-measure-and-fonts.md) (point 1: the measurer is passed in; point 2: browser first, the server keeps the estimate; "the older verbs keep the estimate until they move onto the measurer"). Module doc: [text-and-fonts.md](../../text-and-fonts.md).

Rules to follow (link, not copy):

- [root AGENTS.md](../../../../../AGENTS.md): coding standards (no `any`, immutable updates, files under 800 lines, functions under 50 lines, no `console.log`, no magic values), testing, git, *Before you finish*;
- [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md): pure engine, the measurer is passed in and never global, `measure.ts` never imports `verbs/children.ts`; tests in `src/__tests__/`, measurer fakes in `measurer-helpers.ts`;
- `apps/story`: the `@/` alias for `src/`; tests are `src/**/*.test.ts` (Vitest, `environment: 'node'`, no `.tsx` test files: render with `createElement`; `renderToStaticMarkup` in node, `render` from `@testing-library/react` under `// @vitest-environment jsdom`; `fireEvent`, `user-event` is not installed). Client components and hooks start with `'use client'`. Only `@visual-flow/story-core` (the index) can be imported from apps: what an app needs must be exported there.

What earlier phases left:

- **P2/P5** (`measure.ts`): `TextMeasurer { id, lineWidth, wrap }`, `MeasureStyle` (with `room`), `Measuring`, `ESTIMATE_MEASURING`, `estimateMeasurer`, `measureStyle(kind, font, { box, look }, rule)`, `measuredWidth` (rule `glyphs`), `measuredSize(…, estimate = 'letters')`, `EstimateRule = 'glyphs' | 'letters' | { slack; font?: 'box' } | { fixed }`. Under `{ fixed: n }` the estimate returns `n` whatever the words and a real measurer returns the words plus `STATEMENT_PADDING × box` (0.4 × box): with `max(today, measured)` the estimate keeps its number and a real measurer can only widen. A real measurer ignores `slack` (room 0 under `{ slack }`).
- **P3** (review, plan item): `WrappedText.width` and `wrapText` say "as `lineWidth` measures it"; for a real measurer `wrap().width` is the widest line's words alone, unrounded, without `room`. P3 found no wrap mismatch between the canvas and the DOM in any font. P3 said P6, the first caller of `wrap`, passes `{ slack: 1 }` styles so the two agree.
- **P4**: the browser lays the v3 stories out with the canvas measurer (`assembleMeasured`, `useMeasuredProject`, the switch *Stored | Measured here*); `/lab/drift` compares every drawn text with its box. P4.fix: the cut-off check has a tolerance of 1 px with a real measurer, none with the estimate (`cutTolerance` in `free/design-faults.ts`: `measurer === estimateMeasurer ? 0 : 1`), the first identity test on the estimate.
- **P5**: stats, composites, styled natural sizes and diagrams on the measurer; `body` natural size fixed "until P6" (`textNaturalSize`); the golden test `apps/story/src/lib/__tests__/estimate-golden.test.ts` hashes `naturalSize`, `compositeLayout`, `childLayout`, `withChildren`, `measureStat`, `statFit` over the 132 stored projects and `compileScript` over 57 scripts (never run Vitest with `-u`); the drift rule counts a text as overflowing only when its drawn lines leave the article's box or an element clips it (tolerance 1 px). P5's review moved the titles of groups and lists to P6.4: the title band is as wide as the body or the rows, so a long title is cut ("Everything the regional teams delivered this quarter": band 720 vs 1003 px measured in a group, 560 vs 1003 in a list).

How texts are sized and drawn today (checked 2026-12-18 on `a222daf`):

| Text | Box (engine) | Drawn (stage) |
|---|---|---|
| One-line `title`, `caption`, statement | Height from the role or the cell; width from the measurer | `fontSize = textFont(rest height)` (0.52 × height); `nowrap`, cut with "…" (title, caption) |
| Two-line text (`lines: 2`) | Height 1.5 × one line; width from the balanced split | `textFont(height, 2)`; `text-wrap: balance`, no clamp: a third line spills and the article (`overflow: hidden`) clips it |
| `body` | 560 × 120 natural; alone in a leaf, one line of the role's height (with the estimate a 256-letter body alone in a 1760-wide leaf gets a box 23.48 high) | Fixed 30 px, line height 1.35 (40.5 px a line, in world units at the rest box), wraps, no clamp |
| Panel children | The model's boxes in panel units, stored as fractions of the panel (`free/panel.ts` `places`) | as above, at the world box |
| Card parts (`icon-left`, `icon-top`, `title-only`, `icon-title-body`, `stop`) | Fixed part boxes; the card is 440 / 320 / 960 / 360 wide | as above |

Where heights or fixed sizes are decided on the areas and free path, and what P6 does:

| Call site | Today | P6 |
|---|---|---|
| `areas/leaf-fit.ts` `loneTextBox` | One line of `textHeightOf(role, level) × unit`, lower when the words need it, no floor; a `body` measured as one line of letters | A `body` takes its wrapped height at the leaf's width: with a real measurer (P6.1), with the estimate too (P6.2b). Every other lone text: floor at its role's minimum (P6.4) |
| `free/arrange.ts` `arranged` → `fitted(cell, naturalSize)` | A `body` scaled as a 560 × 120 box into its cell | Real measurer: a `body` takes the cell's width and its wrapped height (P6.1). Estimate: unchanged |
| `verbs/children.ts` `textNaturalSize` | `body` 560 × 120 | Real measurer: 560 × its wrapped height at 560 (P6.1). Estimate: unchanged |
| `areas/needs.ts` `contentNeeds` | A `body` needs one line of the role's height, measured as words + room | Real measurer: its wrapped height at the width its cell gets (P6.2). A body alone in its entry: the same with the estimate (P6.2b). A lone text needs at least its role's minimum (P6.4) |
| `areas/contents.ts` `free` entries | The model's shares of the leaf, whatever the element | Unchanged: a body there keeps the model's box, and is faulted when its lines do not fit (P6.3) |
| `free/helpers.ts` `placed` (panel children) | Fractions of the model's panel units | Labels shrink (P6.4); bodies keep their box and are cut with a fault |
| `free/still-faults.ts` `stillFaults` | Camera shape, texts that overlap | + body cut, + two-line text cut (P6.3) |
| `free/design-faults.ts` `sizeFaults` "too small" check | Every top-level text: box as seen below 80 (56 in a footer) | A top-level `body` is exempt (P6.2b): its letters are 30 px at its resting box whatever the box's height |
| `free/design-faults.ts` `sizeFaults` cut check | One-line non-body texts, key pictures | Unchanged; its need function moves to `text-lines.ts` (P6.3) and is shared with the shrink |
| `apps/story/src/components/SlotFace.tsx` | No clamp | `body` and two-line texts clamped with "…" (P6.5) |
| `verbs/children.ts` `cardLayout`, `verbs/stop-card.ts` `stopLayout` | Fixed widths, fixed body boxes | Widen to the measured words; bodies of `icon-top` and `icon-title-body` grow to their wrapped height with a real measurer (P6.6) |
| `verbs/children.ts` `groupLayout`, `listLayout` | Title band as wide as the body or the rows | Widened to the measured title (P6.6) |
| `free/panel.ts` status chip `60 + n × 26`, plan badge `60 + n × 22` | Estimate in panel units | Measured; the estimate gives the same numbers (P6.7) |
| `groupWidthFor`, `groupCell` (`spec-fit.ts`), `stopNeed` (`spec-stop.ts`, `layouts/entries/timeline.ts`), `chipWidth` (`card-marks.ts`: `spec-content.ts`, `spec-peers.ts`), `entrySize` (`verbs/common.ts`: `focus`, `regroup`), map labels (`markerLabel`, `regionLayout`, `labelBlock`), legends (`legendLayout`) | Estimate | Stay: spec v2, story-script verbs and map verbs only (ADR-009, older verbs); no v3 answer reaches them (Deviation 8) |

What the stored projects hold (checked 2026-12-18 with scratch scripts over the 132 `*.project.json` under `apps/story`, at their resting boxes and in every still):

- **Bodies:** 109 in 31 of the 132 projects; none needs more lines than its box holds (estimate wrap with `{ slack: 1 }`, and a per-character measurer at 0.507 em), and no resting box is lower than one line (40.5). In the 22 v3 projects (12 hand stories, 10 drafts) there are 4 bodies, all in the draft `gallery/business/monthly-planning-board/v3-sol-gpt-6.2-sol.project.json` (answer `apps/story/frame-areas/drafts/fa-planning-board.sol.answer.json`). **They are placed by `free` shares of the `main` leaf, not alone in a leaf nor in arranged cells** (checked 2026-12-19 on `a222daf`): `october-total` "8 planned" (p2), `done-total` "5 completed" (p3, p4), `november-total` "5 planned" (p9), each 536.8 × 100.1, and `drop-reason` "Dropped · Only 3 customers asked" (p12), 1267.2 × 112.0, all at camera scale 1; each is one line in a box that holds two. No other stored v3 answer, hand story or box demo holds a body (top level or in a panel).
- **"Too small" on bodies:** the box-height check names top-level bodies 31 times (key stills) in 4 stored version-D gallery drafts, all boxes 52 to 68 high: `gallery/numbers-and-data/number-that-changes/d-gpt-6.2-sol` (`invoiceLabel`, 2), `gallery/overview-and-details/overview-detail-back/d-gpt-6.2-sol` (8), `gallery/process-and-flow/steps-in-order/d-gpt-6.2-sol` (20), `gallery/structure/whole-and-parts/d-gpt-6.2-sol` (`parts`, 1). None in v3. No test reads these faults (faults are not stored).
- **Two-line texts:** 85 seen still-boxes; none needs a third line (estimate). In v3: the three note titles of *Launch review*, in panels.
- **One-line cuts under the estimate:** 7 in 6 files, none of them v3 (`support-board` l0 `m1-invoice--label`, `one-big-number` e `annualUnit`, `uc-voice-006` gallery and v2 `m1-key`, `new-hiring-steps` l0 `m1-call-label`, `new-pricing-plans` l0 `m1-team-caption` and `m2-team-caption`). These files are not assembled again by the player (only v3 answers are laid out in the browser) and change only if regenerated.
- **v3 kinds:** no cards, chips, legends, lists, maps or titled groups; every `header` holds one lone text. With the estimate and with the per-character measurer, no text of the 22 v3 projects overflows in any still.

So the policy changes no stored story in either layout, and neither does the lone-body exception (P6.2b): no stored answer has a body for it to change. A fixture with long texts (P6.8) shows both.

## Design

### D1. The `wrap` contract (P6.0)

Wording only, in `measure.ts`; no behaviour changes:

- `WrappedText.width`: "The widest line as the measurer breaks lines: for the estimate, its `lineWidth` of that line under the style's rule; for a real measurer, the line's words alone, unrounded, without `room`. Equal for both under a `{ slack }` rule (room 0). 0 without lines."
- `TextMeasurer.wrap`: add "Callers that compare measurers read `lines`, `height` and `overflows` and pass a `{ slack: 1 }` style; never a `{ fixed }` style (the estimate would break every line at `fixed`)."
- `wrapText`: "`widthOf` is what the lines are broken on: the estimate's `lineWidth`, or a real measurer's words without room; `width` is the widest line by `widthOf`."

Every `wrap` call P6 adds uses a style with the rule `{ slack: 1 }` (bodies, two-line labels), or `{ slack: 0.94, font: 'box' }` for captions (D5).

### D2. Content heights: a lone body with every measurer, the rest with a real one

```ts
// packages/story-core/src/text-lines.ts (new)
/** Whether a body takes its height from its wrapped lines in arranged cells, at its natural size, in `auto` entries other than a lone body, and in cards: with a real measurer. The estimate keeps today's heights there. A body alone in a leaf takes its wrapped height with every measurer (TM P6, D2, product owner 2026-12-19). */
export function hasContentHeights(measuring: Measuring): boolean; // measuring.measurer !== estimateMeasurer
```

This is P4.fix's identity test (`cutTolerance`), applied to heights. `scaledMeasurer(1)` counts as real. The places that take a body's height from content ask it first and keep today's code under the estimate: `arranged` (D3), `textNaturalSize` (D3), `contentNeeds` for an entry that is not a lone body (D4), the card bodies (D8).

**The lone body is not gated** (from P6.2b): `loneTextBox` and its need in `contentNeeds` give a body alone in a leaf its wrapped height with the estimate too. The product owner approved this one visible exception to "the estimate is unchanged" on 2026-12-19, so that the server's stored drafts, gallery stills and judge stills draw such a body as the browser does (3 lines at its type size) and not as a one-line box about 23.5 high. It is limited to the lone body: giving cells and natural sizes content heights under the estimate would change the golden `naturalSize` digest of the 31 stored projects that hold the 109 bodies and the boxes of spec v2, story-script and mixed-mode layouts, which was not approved.

The shrink and the floors (D6) and the faults (D5) are **not** gated either: they apply with every measurer, since they change nothing the stored projects hold (Context) and the model must learn about cuts on the server too.

**How the estimate and a real measurer agree on a body's lines.** The stage draws a body across its whole box (`SlotFace`: `width: 100%`, no padding), at 30 px, line height 1.35, in the units of its resting box. Its lines break at the box's width on the words alone, so a body needs **no room**: every body `wrap` uses `bodyStyle(font)` = `measureStyle('body', font, {}, { slack: 1 })` (room 0) at the box's width, and no caller factor. A real measurer breaks on its words without room (it ignores `slack`); the estimate breaks on its letter table × 30 × 1. The letter table is a bold sans; over running text it averages about 0.50 em per character, a per-character Inter about 0.507 (the D10 body: 128.8 em over 256 characters), so the two give the same lines in the cases of this plan and may differ by one line at a width where a line just fits (Risks). The browser's measured layout is the one drawn there; the server's estimate is what stored drafts and stills hold.

### D3. Body heights (P6.1)

A `body` is drawn at 30 px with a line height of 1.35 in the units of its resting box (world units), whatever the camera. Its height for a width is the number of its wrapped lines × 40.5.

```ts
// packages/story-core/src/text-lines.ts
import { TEXT_STYLES } from './text-styles';
/** Height of one line of a body: 30 × 1.35 = 40.5 (world units, as the stage draws it at the resting box). */
export const BODY_LINE: number = TEXT_STYLES.body.size * TEXT_STYLES.body.lineHeight;
/** Natural width of a body (`TEXT_STYLE_SIZES.body.width` in `verbs/children.ts`; a test keeps them equal). */
export const BODY_WIDTH = 560;
/** The style a body is wrapped with: `{ slack: 1 }` (D1). */
export function bodyStyle(font: FontId): MeasureStyle; // measureStyle('body', font, {}, { slack: 1 })
/** How many whole lines of a body a box `height` high holds: a line is held when its letters fit; 0 when it is lower than one line's letters. */
export function bodyLines(height: number): number; // Math.floor((height + LINE_ROUNDING) / BODY_LINE); LINE_ROUNDING = (BODY_LINE − 30 × 1.2) / 2 = 2.25
// Changed in P6.fix (review B1): it was Math.floor((height + 0.5) / BODY_LINE), so a box 120 high held 2 lines although the
// letters of 3 end at about 119.4 (Inter: ascent + descent 1.21 em in a 1.35 line); the decompose demo's card bodies (272 × 120)
// were clamped after 2 lines and 560 × 120 natural boxes got false "2 of its 3 lines fit" faults. Now `bodyLines(120)` is 3.
/** The lines of a body at `width`: at least 1. */
export function wrappedBodyLines(measuring: Measuring, text: string, width: number): number; // Math.max(1, measurer.wrap(text, bodyStyle(font), width).lines.length)
/** The height a body needs at `width`: its lines × BODY_LINE. */
export function bodyHeight(measuring: Measuring, text: string, width: number): number;
/** The width a body needs on one line, at most BODY_WIDTH. */
export function bodyWidth(measuring: Measuring, text: string): number; // Math.min(BODY_WIDTH, measurer.lineWidth(text, bodyStyle(font)))
/** A body in `cell`: the cell's width, `height` but at most the cell's, placed by `align` (start: top, end: bottom, else centred). */
export function bodyBox(cell: Box, height: number, align?: 'start' | 'center' | 'end'): Box;
```

`text-lines.ts` imports only `measure.ts`, `text-styles.ts`, `fonts.ts` (types) and the `Box` type from `verbs/arrange.ts` (as `measure.ts` imports `Size` from there). It never imports `verbs/children.ts` or `free/`.

Where, only for `content.kind === 'text' && content.style === 'body'`:

- **`loneTextBox`** (`areas/leaf-fit.ts`): `height = Math.min(area.height, bodyHeight(measuring, text, area.width))`; box `{ x: area.x, y: area.y + (area.height - height) / 2, width: area.width, height }`. The role's line height does not apply to a body. P6.1 adds it with a real measurer (`hasContentHeights`); P6.2b drops that condition, so it applies with the estimate too.
- **`arranged`** (`free/arrange.ts`), with a real measurer: a body that does not `fill` its cell gets `bodyBox(cell, bodyHeight(measuring, text, cell.width), spec.align)` instead of `fitted(…)`. `fill` (`spec.fit === 'fill'`) keeps the whole cell, as today.
- **`textNaturalSize`** (`verbs/children.ts`), with a real measurer: `{ width: BODY_WIDTH, height: bodyHeight(measuring, text, BODY_WIDTH) }`.

Under the estimate `arranged` and `textNaturalSize` keep today's code for good (D2). A body placed by `free` shares or in a panel keeps the model's box (Deviation 4): when its words need more lines, the stage cuts it (D7) and the fault says so (D5).

The 256-letter example (the `summary` text of D10) alone in a `main` leaf `{ x: 80, y: 230, width: 1760, height: 770 }` at unit 1: on base (estimate) a box 1760 × 23.48 (`1760 / (letterWidth(text, 1000) / 1000)`, `letterWidth` = 74 948), y 603.26; after P6.2b, with the estimate and with `perCharMeasurer(0.507)`, 3 lines: 1760 × 121.5, y 554.25.

### D4. Body needs for `auto` tracks (P6.2)

In `areas/needs.ts`, with a real measurer, an entry that holds at least one body is measured differently on the **height** axis. Each element gets the width of the cell it will be placed in:

```ts
/** The width of each cell of an arranged entry across `across` (world units). Without `across`: BODY_WIDTH. */
function cellWidthAcross(arrangement: Arrangement, entry: ArrangedContents, count: number, gap: number, across: number | undefined, unit: number): number;
// center: across; column: across; stack: across − offset × unit × (count − 1) (offset as `arrangedNeed`);
// row: (across − gap × (count − 1)) / count; grid: (across − gap × (perRow − 1)) / perRow (perRow as `gridNeed`).
```

and its height at that width: a body `bodyHeight(measuring, text, cellWidth)` (world units, not × `unit`: a body's type is fixed in world units); any other element its need (`elementNeed` × `unit`, as today) scaled by `Math.min(1, cellWidth / width)` (what `fitted` gives it in that cell). The entry then needs: `center`: that height; `stack`: the largest + the stack offset (as today); `row`: the largest; `column`: the sum + `gap × (count − 1)`; `grid`: `rows × largest + gap × (rows − 1)`. The `inset` edges are added as today. Entries without a body, and every entry under the estimate, keep today's code.

On the **width** axis a body needs `bodyWidth(measuring, text)` (world units) with a real measurer; under the estimate, today's number.

**A lone body with every measurer (P6.2b).** An entry `loneTextBox` will place with a body — `measuredAs(entry, axis) === 'center'` (no `arrange` or `arrange: 'center'`), exactly one id, no `fit`, the element a text with `style: 'body'` — needs, with every measurer: on the height axis `bodyHeight(measuring, text, across ?? BODY_WIDTH)` (world units; `across` is the leaf's width, as `loneTextBox` gets it; **changed in P6.fix (review B3)**: with `size`, the body wraps at `across × size` and the need is that height divided by `size`, the box `loneTextBox` gets in the shrunk area, so an `auto` row holds it; other elements still ignore `size`, as before); on the width axis `bodyWidth(measuring, text)`. This is the same number the real-measurer path of P6.2 gives for that entry, so P6.2b only drops the `hasContentHeights` condition for it. Example: the 256-letter `summary` across 1760 needs 121.5 high (estimate and `perCharMeasurer(0.507)`) and 560 wide; on base it needed one line of the role's height scaled to fit 1760, and its one-line width.

A track still takes at most `AUTO_MOST` of the free room (`tracks.ts`, unchanged): a body that needs more is cut by its area and faulted (D5).

### D5. Overflow faults (P6.3)

`free/design-faults.ts`'s `neededWidth` and `cutTolerance` move to `text-lines.ts`, unchanged in behaviour, so the shrink (D6) and the cut check use one function:

```ts
// packages/story-core/src/text-lines.ts
/** Pixels a real measurer may exceed a box by before a text counts as cut (rounding of the canvas and the camera); 0 for the estimate (P4.fix). */
export const CUT_TOLERANCE = 1;
export function cutTolerance(measurer: TextMeasurer): number;           // measurer === estimateMeasurer ? 0 : CUT_TOLERANCE
/** A caption is drawn in regular letters, narrower than the bold of the per-letter estimate: the caption's slack. */
export const CAPTION_LETTERS = 0.94;
/** The rule a label is measured with for a cut: `{ slack: caption ? CAPTION_LETTERS : 1, font: 'box' }`. */
export function labelRule(kind: TextKind): EstimateRule;
/** The width a one-line text needs at the player's font for its box height (was `neededWidth` in design-faults.ts). */
export function oneLineNeed(measuring: Measuring, text: string, height: number, kind: TextKind, look?: LookWeight): number;
/** Whether a two-line text `height` high fits two lines at `width`: `wrap` with the box of one line (height / TWO_LINE_BOX), `labelRule(kind)`, maxWidth `width + cutTolerance`, maxLines 2, not `overflows`. */
export function twoLineFits(measuring: Measuring, text: string, height: number, kind: TextKind, look: LookWeight | undefined, width: number): boolean;
/** Whether a one- or two-line label fits its box: one line `oneLineNeed ≤ width + cutTolerance`, two lines `twoLineFits`. */
export function labelFits(measuring: Measuring, element: Element, box: { width: number; height: number }): boolean;
```

`labelFits` reads `kind = textKindOf(content)`, `look = element.look?.weight`, `lines = content.lines === 2 ? 2 : 1`; for a non-text element or a body it returns `true`.

Two new faults in `free/still-faults.ts`, after the existing ones (`stillFaults` order: camera shape, text overlap, two-line cut, body cut). Both read world boxes (`resolveWorldStates`) and the project's font (`measuringFor(project.theme, measurer)`), with every measurer:

```ts
/** Two-line texts (not body) that need a third line at their box, in every still, key and interim; per still, one fault listing them. */
export function twoLineFaults(project: Project, measurer?: TextMeasurer): string[];
// `Picture "<title>": text cut off after two lines: "a", "b". Make its box wider, lower its box, or say it in fewer words.`
/** Bodies whose wrapped lines exceed the lines their resting box holds; one fault per body, named by the still it rests in. */
export function bodyCutFaults(project: Project, measurer?: TextMeasurer): string[];
// `Picture "<title>": body text longer than its box, <fits> of its <lines> lines fit: "<id>". Give its box more height or width (a body keeps its type size), or say it in fewer words.`
```

`<title>` is the snapshot's title, else its id (as `textOverlapFaults` names pictures). A text is seen in a still when its world state has `opacity > 0.001`, `width > 0` and `height > 0`. The **resting box** of a body is its world state in the first snapshot (in `story.snapshots` order) where it is seen (the stage's `restingBoxes`, without maps); a body seen nowhere gets no fault. The stage draws a body at its resting box and scales it, so its lines are the same in every still: one fault per body, never one per still. `<lines>` is `wrappedBodyLines(measuring, text, rest.width)`, `<fits>` is `bodyLines(rest.height)` (0 for a box lower than one line); the fault is raised when `<lines> > <fits>`.

The one-line cut fault stays where it is (`sizeFaults`, key pictures, "text cut off with "…""); it now calls `oneLineNeed` and `cutTolerance` from `text-lines.ts`. No fault for a text that shrank and fits (titles stay whole, D6).

**A body is not judged by its box height (P6.2b).** `sizeFaults`'s "text too small to read" check (`box.height < DESIGN_LIMITS.textHeight`, or `smallTextHeight` in a footer) skips a top-level text with `style: 'body'`. A body's letters are 30 px at its resting box whatever the box's height, so the box height says nothing about them: with content heights a one-line body box is 40.5 high and would be called too small, while today a 100-high box holding one line of 30 px passes. What can go wrong with a body is covered by `bodyCutFaults` (its lines do not fit, or its box is lower than one line). The panel-label check (`isPanelText`, `DESIGN_LIMITS.panelTextHeight`) is unchanged: a body in a panel keeps the model's box. Effect on stored projects: none of the 22 v3 projects (their 4 bodies are 100.1 and 112.0 high at scale 1); the 31 mentions in the 4 version-D drafts (Context) are no longer raised; no fault is added anywhere.

**What the server tells the model about a lone body, before and after.** The 256-letter body alone in a 1760-wide `main`: on base, a box 23.48 high and the fault "text too small to read". After P6.2b: a box 121.5 high, 3 lines, **no fault** on the server and in the browser. A short lone body ("Weekly numbers"): on base a box of the role's line (e.g. 110 in `main`), no fault; after, 40.5 high, no fault.

### D6. The policy by role (P6.4)

```ts
// packages/story-core/src/areas/overflow.ts (new)
/** The least share of its own height a label in a panel shrinks to: DESIGN_LIMITS.smallTextHeight / DESIGN_LIMITS.textHeight (56 / 80); a test keeps them equal. */
export const SHRINK_FLOOR = 0.7;
/** The step of the shrink: shares 0.95, 0.90, … 0.70. */
export const SHRINK_STEP = 0.05;
/** The least height of a text alone in a leaf of `role`, as seen: DESIGN_LIMITS.smallTextHeight where the role allows small text (`ROLE_FACTS[role].smallText`: footer), else DESIGN_LIMITS.textHeight. */
export function minTextHeight(role: AreaRole): number;
/** P6.fix: the least share a label of a box `height` high (world) seen at `seenScale` shrinks to: max(SHRINK_FLOOR, panelTextHeight / (height × seenScale)); 1 when it is seen at 56 or lower already (it does not shrink). */
export function leastShare(height: number, seenScale: number): number;
/** The share of its height a label keeps so its words fit `box` (world): 1 when they fit (or it is no label), else the first of 0.95, 0.90, … above `leastShare` at which `labelFits`, else `leastShare` (then it is cut, and faulted). A label: a text that is not a body. */
export function labelShare(element: Element, box: { width: number; height: number }, measuring: Measuring, seenScale = 1): number;
/** The panel children `ids` of `states` (fractions of their panel) whose words do not fit at their world box, lowered about their middle by `labelShare`; `seenScale`: the snapshot camera's scale. */
export function shrunkLabels(states: Record<string, ElementState>, elements: readonly Element[], ids: ReadonlySet<string>, measuring: Measuring, seenScale = 1): Record<string, ElementState>;
```

The shares are computed as `(100 - 5 * i) / 100` for `i = 1 … 6`, so they are exact decimals. `overflow.ts` imports `DESIGN_LIMITS` from `../free/design-faults` and reads it only inside functions (no top-level use, so an import cycle cannot leave it undefined).

**How a text shrinks.** The type of a title, caption or statement follows its box height (`textFont`), so shrinking is lowering its box, the width kept, about its middle: `{ …state, y: state.y + state.height × (1 − share) / 2, height: state.height × share }`. It is written into the snapshot states; the stage draws it as it draws any box (no player change for shrinking). A share from the world box applies to the fraction alike (the world height is the fraction × the panel's).

**Labels in panels** (`free/helpers.ts` `placed`): after the children get their places (and the compact look its places), `placed` returns `shrunkLabels(next, elements, ids, measuring)` where `ids` are the children it placed. `shrunkLabels` resolves the world boxes once (`resolveWorldStates(elements, next)`), and for each id whose element is a text that is not a body and whose world box has a positive width and height, applies `labelShare`. It runs in every snapshot (key and interim) and whatever the opacity, so a label keeps the size its key frame gives it; between key frames whose cameras need different sizes, it changes size smoothly during the move (changed in P6.fix2). A label that still does not fit at its least share is cut by the stage with "…" and faulted: one line by the cut-off fault of `design-faults.ts`, two lines by `twoLineFaults`.

**Never below readable (P6.fix, product owner, review plan item P1).** The design checks want a panel label at least `DESIGN_LIMITS.panelTextHeight` (56) high as seen, while 70% of a label seen at 64 is 45: it fitted, yet was called "too small to read" (sometimes beside the cut fault). So a label shrinks down to whichever is larger, 70% of its box or 56 as seen (`leastShare`); past that it is cut with "…" and gets only the cut fault. `placed` gets the seen scale of its snapshot from the written `camera` (1920 / its width, 1 without one), as `areas/picture.ts` reads the camera. A label whose box is seen at 56 or lower before any shrink does not shrink, and keeps its "too small" fault, as on base.

**Key frames decide (P6.fix2, product owner, 2026-12-19, review round 2 plan item).** With the floor read from each snapshot's own camera, a label in a panel that keeps its shape got different shares in snapshots with different cameras: an interim zoom-out between two full views gave 0.875 and cut "Regional team leads today", while the keys on both sides gave 0.7 and fitted, so during the zoom-out the label grew by a quarter, was cut, then shrank back. Now the readable floor is read from the camera of a **key** snapshot (`kind` missing or `'key'`) only. `expandFreeScene` gives each written snapshot its floor scale (`floorScales` in `free/helpers.ts`, passed in the `Chain`): a key snapshot its own camera's; an interim snapshot the camera's of the key snapshot **before it in the written order** (the key it moves on from), else of the first key after it (an interim that opens the answer), else its own (an answer with no key). Why the preceding key, not the key the same written snapshot expands to: a written interim snapshot expands to interim pictures only, so it has no key of its own; and the pictures a `reveal` adds to a written snapshot (`stepPictures`, `kind: 'interim'`) are pictures of that snapshot with its camera, so they take its scale, which for a written key is its own (the key the steps belong with). The written order is the chain of pictures with areas (D9); an answer's snapshots are expanded together (`assembleFreeStory`), and in mixed mode each free scene alone, so the key is in the same free scene. The share is then computed with the interim's own box at the key's scale: where the panel keeps its shape it is the key's share. There is never a jump: a share changes only between two snapshots, never within a hold, and the timeline moves a label's box (its `y` and `height`, in fractions of its panel) from one snapshot to the next as any other box (`blendSnapshots` → `blendNested`, with the move's ease), so two keys whose cameras need different shares resize the label smoothly during the move. Tests: `areas-overflow.test.ts` › "key frames decide a panel label's size". The design checks compare seen heights with a float tolerance of 1e-6 (`isBelow` in `design-faults.ts`, review B2), so a box shrunk or floored to exactly 56 or 80 as seen, which a camera can turn into 55.99999999999999, is not called too small.

**A text alone in a leaf** (`loneTextBox`, and its need in `contentNeeds`): today the line is `min(roleLine, area.height / boxPerLine, area.width / widthPerLine)` with `roleLine = (isTitleCard ? TITLE_CARD_LINE : textHeightOf(role, level)) × unit`. P6.4 adds a floor for every text that is not a body:

```ts
const floorLine = Math.min(roleLine, (minTextHeight(role) * unit) / boxPerLine);
const line = Math.min(roleLine, area.height / boxPerLine, Math.max(widthLine, floorLine)); // widthLine = area.width / widthPerLine (Infinity when widthPerLine is 0)
```

So a long header title shrinks as today down to 80 as seen (56 in a footer); past that it keeps the floor, is cut with "…", and the cut-off fault names it (instead of today's "text too small to read"). A leaf too low for the floor still bounds it (`area.height`), as today. In `contentNeeds` (`needs.ts`), an entry that `loneTextBox` will place (arrangement `center`, one id, no `fit`, a text that is not a body) needs on the height axis `Math.max(need, Math.min(fullHeight, minTextHeight(role) × unit))`, where `need` is today's number and `fullHeight` the element's need before `fitShare` (its `elementNeed` × `unit`); so an `auto` header row never gets lower than the floor.

**Everything else** (texts placed by the model's `states`, texts in arranged cells, card parts): no shrink; the cut-off fault, `twoLineFaults` or `bodyCutFaults` names them. Texts in arranged cells already fit by construction (their natural size is their measured words).

**What the model is told.** The faults above reach it through `freeFaults` on the server (estimate) and the inspector shows the measured layout's faults in the browser (P4). A body alone in an area gets its wrapped height on the server too (P6.2b), so the server raises neither "text too small to read" nor a body-cut fault for it; a body in a box the model gives (`free` shares, a panel's part, `states`) that is too small for its lines gets the body-cut fault on the server and in the browser. The v3 guide (`apps/story/mixed/v3/core.md`) changes in two places (P6.4), word for word:

- the *Text* row of the elements table, "What it does" cell: "`body` wraps at a fixed size" becomes "`body` wraps at a fixed size; alone in an area it gets the height its lines need. A title or caption too long for its box is drawn smaller, down to 70% of its box in a panel (never below the least readable size; added in P6.fix) and to the least readable size alone in an area; past that it is cut with "…" and the checks say so. A `body` in a box you give (a panel's part, a `free` box) that is too small for its lines shows the lines that fit, then "…", and the checks say so";
- *Checks*, the sentence "The checks: …": "nothing seen is cut off;" becomes "nothing seen is cut off (a text cut with "…", a two-line text that needs a third line, a `body` longer than its box);".

Nothing else in the guide changes; it says nothing about a body's box height being checked, so no sentence about "too small" is removed.

### D7. The stage clamps cut texts (P6.5)

`SlotFace.tsx`:

- **body** (`style: 'body'`): when `height` is given, the span gets `display: '-webkit-box'`, `WebkitBoxOrient: 'vertical'`, `WebkitLineClamp: Math.max(1, bodyLines(height))`, `overflow: 'hidden'` (a box lower than one line still shows its first line, clipped by the article; the fault names it). Without `height`, as today.
- **two-line title, caption** (`lines === 2`): `display: '-webkit-box'`, `WebkitBoxOrient: 'vertical'`, `WebkitLineClamp: 2`, `overflow: 'hidden'`, `textWrap: 'balance'` (kept). With a halo (`haloColor`), as today: no clamp, since `overflow: hidden` would cut the halo (map names are one line; Risks).
- **two-line statement** (the `content.kind === 'text'` branch without style): the same clamp as titles.

`bodyLines` comes from `@visual-flow/story-core` (exported in P6.1), so the stage and the fault count the same lines. The drift check needs no change: a clamped span scrolls (its words are more than it shows), so `/lab/drift` still counts the cut text as overflowing, as the fault does.

### D8. Fixed sizes on the measurer (P6.6, P6.7)

```ts
// packages/story-core/src/verbs/card-widths.ts (new)
/** The width the words of a title or caption need on its line(s) at `lineBox` (the box of one line), by the measurer with the rule `{ fixed: 0 }`: 0 under the estimate, the words + 0.4 × lineBox with a real measurer. 0 for a missing or non-text part. */
export function partWords(part: Element | undefined, lineBox: number, measuring: Measuring): number;
// measuredSize(measuring, text, textKindOf(content), lineBox, content.lines === 2 ? 2 : 1, part.look?.weight, { fixed: 0 }).width
/** `today`, or `words + beside` when the words are measured (> 0) and need more. */
export const widened = (today: number, words: number, beside: number): number => (words > 0 ? Math.max(today, words + beside) : today);
```

Under the estimate every `partWords` is 0, so every width below is today's (`widened(today, 0, …) === today`): the golden test proves it.

`verbs/children.ts` `cardLayout` (titles at `LABEL_HEIGHT`, captions at `CAPTION_HEIGHT`; `words = Math.max(partWords(title, LABEL_HEIGHT, m), partWords(caption, CAPTION_HEIGHT, m))`):

| Variant | Today | P6.6 |
|---|---|---|
| `icon-left` | `whole = max((content.width ?? 440) + flagRoom + numberRoom, width ?? 0)` | `widened(today, words, titleX + CARD_END + flagRoom)` |
| `title-only` | as `icon-left` | `widened(today, words, 32 + numberRoom + CARD_END + flagRoom)` |
| `icon-top` | `whole = content.width ?? 320`; body box `whole − 48` × 120 | `widened(today, words, 48)`; with a real measurer the body box is `Math.max(120, bodyHeight(m, body, whole − 48))` high and the card's own height grows by the difference |
| `icon-title-body` | 960 × 460; title `(iconId ? 180 : 40)`, 740/880 × 76; body 880 × 230 at y 190; flag at `960 − 40 − FLAG_SIZE.width` | `whole = widened(960, partWords(title, 76 / boxLines(title), m), titleX + 40)`; title width `whole − titleX − 40`; body width `whole − 80`, height `Math.max(230, bodyHeight(m, body, whole − 80))` with a real measurer (else 230); card height `460 + (bodyHeight − 230)`; flag at `whole − 40 − FLAG_SIZE.width` |
| `stop` | `width = max(content.width ?? 360, assigned ?? 0)` | `stopLayout(card, children, assigned, measuring)`: `widened(today, max(partWords(caption, 64, m), partWords(title, 64, m)), 2 × SIDE)` (64 = the box of one stop line; `SIDE` 8) |

`groupLayout`: `titleWords = title ? partWords(title, TITLE_BAND, m) : 0`; `beside = icon ? GROUP_ICON + GROUP_ICON_GAP : 0`; `innerWidth = Math.max(bodyWidth, (group.width ?? GROUP_MIN_WIDTH) − 2 × GROUP_PADDING, titleWords > 0 ? titleWords + beside : 0)`. `headerBoxes` is unchanged (it already measures the words beside the icon).

`listLayout`: `innerWidth = Math.max(LIST_MIN_WIDTH − 2 × GROUP_PADDING, …row widths, partWords(title, TITLE_BAND, m))`.

`free/panel.ts` (P6.7): `expandPanels(written, measuring = ESTIMATE_MEASURING)`, threaded through `addElement` and `presetChildren` to the status and plan branches. A chip of a preset has no `sizedBy`, so `ChipFace` draws it at a fixed 26 px, weight 700 (a title's weight). Its words are measured as a title whose one line is `CHIP_LINE_BOX = CHIP_FONT_SIZE / textFont(1)` (= 50) high, so `textFont(50) = 26`:

```ts
/** Room of a preset chip beside its words, panel units (the estimate's `60` in `60 + n × 26`). */
const CHIP_SIDE = 60;
/** A preset chip's width: CHIP_SIDE + its words at 26 px; under the estimate `60 + text.length × perLetter` exactly (rule `{ fixed: text.length × perLetter }`). */
function presetChipWidth(text: string, perLetter: number, measuring: Measuring): number;
// CHIP_SIDE + measuring.measurer.lineWidth(text, measureStyle('title', measuring.font, { box: CHIP_LINE_BOX }, { fixed: text.length * perLetter }))
```

Status: `width: Math.min(w − pad × 2, presetChipWidth(state, 26, m))`; plan badge: `Math.min(w × 0.5, presetChipWidth(badge, 22, m))` (x as today from that width). `CHIP_FONT_SIZE` is exported from `verbs/card-marks.ts` (it is `CHIP_HEIGHT / 2` = 26 there, unexported today). `free/helpers.ts` `expandedElements(scene, measuring)` passes its measuring; `expandFreeScene` passes its own.

### D9. What stays on the estimate (Deviation 8)

`groupWidthFor`, `groupCell` (`spec-fit.ts`), `stopNeed` (`spec-stop.ts`, `layouts/entries/timeline.ts`), `chipWidth` (`card-marks.ts`, used by `spec-content.ts`, `spec-peers.ts`), `entrySize` (`verbs/common.ts`, used by `focus` and `regroup`), map labels (`markerLabel`, `regionLayout`, `regionNameFont`, `labelBlock`) and legends (`legendLayout`, `legendSize`). They are reached only from spec v2, the story-script verbs and the map verbs, which run on the server with the estimate; no v3 answer reaches them (the v3 guide offers neither maps, legends, cards, lists nor titled groups), and the browser lays out only v3 answers. Measuring them would change nothing anyone sees until those paths get a measurer; ADR-009 says they keep the estimate until then. **Approved by the product owner on 2026-12-19:** they leave this plan for the roadmap row *Older verbs on the measurer* (`docs/product-modules/story/roadmap.md`, *Text measure, later*; the master plan's *Later* item "The older verbs move onto the measurer"), which P6.9 extends with this list. Cards (all five variants, `stop` included), group and list titles and the chips of v3 panel presets stay in P6 (P6.6, P6.7).

### D10. The long-text fixture (P6.8)

A v3 answer that exercises every rule, in `apps/story/frame-areas/fixtures/long-texts.json`:

```json
{
  "id": "tm-long-texts",
  "segments": [
    { "id": "s1", "text": "A long title shrinks until it reaches its smallest size." },
    { "id": "s2", "text": "Past it, a title is cut, and the check says so." },
    { "id": "s3", "text": "A long body takes the height its lines need." },
    { "id": "s4", "text": "A title on two lines shrinks before it would need a third." }
  ],
  "answer": {
    "title": "Long texts",
    "templates": {
      "team": { "tone": "primary", "content": { "kind": "panel", "width": 480, "height": 200, "paper": "dark", "children": [
        { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "center" }, "box": { "x": 20, "y": 55, "width": 440, "height": 90 } } ] } },
      "note": { "tone": "neutral", "content": { "kind": "panel", "width": 1000, "height": 300, "paper": "dark", "children": [
        { "id": "words", "content": { "kind": "text", "text": "{{words}}", "style": "body", "align": "left" }, "box": { "x": 40, "y": 40, "width": 920, "height": 120 } } ] } }
    },
    "elements": [
      { "id": "title-fits", "content": { "kind": "text", "text": "Everything the regional teams delivered this quarter, and what comes next", "style": "title", "align": "left" } },
      { "id": "title-cut", "content": { "kind": "text", "text": "Everything the regional teams delivered this quarter, and what each of them plans for the next one", "style": "title", "align": "left" } },
      { "id": "north", "use": "team", "with": { "name": "Audience" } },
      { "id": "south", "use": "team", "with": { "name": "Regional team leads" } },
      { "id": "east", "use": "team", "with": { "name": "Team leads in every region we serve today" } },
      { "id": "note-short", "use": "note", "with": { "words": "Each region sent its numbers on time." } },
      { "id": "note-long", "use": "note", "with": { "words": "Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north." } },
      { "id": "summary", "content": { "kind": "text", "text": "Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north.", "style": "body", "align": "left" } },
      { "id": "quote", "tone": "primary", "content": { "kind": "panel", "width": 1200, "height": 300, "paper": "dark", "children": [
        { "id": "quote-words", "content": { "kind": "text", "text": "The change, the date, and what the team does next for every customer in every region", "style": "title", "align": "center", "lines": 2 }, "box": { "x": 60, "y": 60, "width": 1080, "height": 180 } } ] } }
    ],
    "snapshots": [
      { "id": "p1", "title": "Shrunk", "kind": "key", "states": {}, "areas": { "template": "header-main" },
        "contents": { "header": { "ids": ["title-fits"] }, "main": { "arrange": "row", "ids": ["north", "south", "east"], "gap": 48 } } },
      { "id": "p2", "title": "Cut", "kind": "key", "states": {}, "areas": { "template": "header-main" },
        "contents": { "header": { "ids": ["title-cut"] }, "main": { "arrange": "row", "ids": ["note-short", "note-long"], "gap": 48 } } },
      { "id": "p3", "title": "Body", "kind": "key", "states": {}, "areas": { "template": "header-main" },
        "contents": { "header": { "ids": ["title-fits"] }, "main": { "ids": ["summary"] } } },
      { "id": "p4", "title": "Two lines", "kind": "key", "states": {}, "areas": { "template": "header-main" },
        "contents": { "header": { "ids": ["title-fits"] }, "main": { "ids": ["quote"] } } }
    ],
    "scenes": [ { "id": "main", "title": "Long texts", "beats": [
      { "id": "b1", "snapshotId": "p1", "speechSegmentId": "s1" },
      { "id": "b2", "snapshotId": "p2", "speechSegmentId": "s2" },
      { "id": "b3", "snapshotId": "p3", "speechSegmentId": "s3" },
      { "id": "b4", "snapshotId": "p4", "speechSegmentId": "s4" } ] } ],
    "transitions": [
      { "id": "t1", "fromSnapshotId": "p1", "toSnapshotId": "p2", "durationSeconds": 1, "ease": "settle", "path": "straight" },
      { "id": "t2", "fromSnapshotId": "p2", "toSnapshotId": "p3", "durationSeconds": 1, "ease": "settle", "path": "straight" },
      { "id": "t3", "fromSnapshotId": "p3", "toSnapshotId": "p4", "durationSeconds": 1, "ease": "settle", "path": "straight" }
    ]
  }
}
```

What it shows (computed 2026-12-18 with the estimate and with a per-character measurer at 0.507 em, header 1760 wide at unit 1):

| Text | Estimate | Per character 0.507 | Expected |
|---|---|---|---|
| `title-fits` (73 letters, header) | `loneTextBox` line 81.3 (cut need at 110: 2133 px) | line 89.6 (2118 px) | shrinks, stays whole, no fault |
| `title-cut` (98 letters, header) | line 60.8 < 80 (2812 px) | line 67.1 (2843 px) | floor 80, cut, cut-off fault |
| `north--name` "Audience" (440 × 90 in units) | fits | fits | 1 |
| `south--name` "Regional team leads" | 471 vs 440 | 451 vs 441 | shrinks to 0.90 (estimate), 0.95 (per character) |
| `east--name` (41 letters) | 1003 vs 440 | 973 vs 441 | floor 0.70, cut, cut-off fault |
| `note-short--words` | 1 line | 1 line | no fault |
| `note-long--words` (256 letters, box about 782 × 102 world) | 6 lines vs 2 | 6 vs 2 | cut after 2, body fault |
| `summary` (256 letters) alone in `main` (1760 wide) | 3 lines → 1760 × 121.5 (P6.2b; on base 1760 × 23.48 and "text too small") | 3 lines → 1760 × 121.5 | the stored and the measured layouts agree; no fault |
| `quote-words` (84 letters, two lines, 1080 × 180) | 3 lines until 0.75 | 3 lines until 0.75 | shrinks to 0.75, no fault |

`/lab/drift` gets a second button that runs only this fixture, in both layouts, and the report lists the faults of the measured layout (P6.8).

### D11. Proof that stored stories do not change

Under the estimate, D3 (`arranged`, `textNaturalSize`), D4 (entries other than a lone body) and D8 run today's code (`hasContentHeights`, `partWords` = 0); D5 adds faults (no box changes) and drops "too small" for top-level bodies only; D6's shrink and floor change a box only where today's text is cut or below its readable size, which no stored v3 project has (Context: 0 overflows in every still; `measured-layout-stored.test.ts` asserts no faults for the 22).

**The lone-body exception (P6.2b) is the one change to the estimate's boxes.** What it can reach, and what it reaches today (checked 2026-12-19 on `a222daf`):

- **Code path.** `loneTextBox` is called only from `areas/contents.ts` (`loneText`), and `contentNeeds` only from the areas path (`areas/picture.ts`); both run only when an answer with `areas` is assembled: v3 answers (`assembleFreeStory`, the `v3-agent` route, `v3-run`, `assembleMeasured` in the browser) and free scenes with areas (`free/helpers.ts`). The 57 scripts of the golden (`compileScript`: story-script verbs, `place`, spec v2) never reach it.
- **Stored answers.** Only the 22 v3 answers have `areas` (12 hand answers in `apps/story/frame-areas/`, 10 drafts in `apps/story/frame-areas/drafts/`); no mixed-mode, l0, version-D, v2 or box-demo answer has any. Of the 22, only `drafts/fa-planning-board.sol.answer.json` holds bodies, and all 4 are in `free` entries (Context), which `loneTextBox` and `contentNeeds` never measure (`contentNeeds` returns `undefined` for `free` contents). **So no stored project changes, and none must be regenerated.**
- **The Monthly planning board draft** (`apps/story/gallery/business/monthly-planning-board/v3-sol-gpt-6.2-sol.project.json`): unchanged; a fresh assembly of its answer with the estimate gives the stored file exactly, before and after P6.2b, as `measured-layout-stored.test.ts` asserts. Its bodies keep 536.8 × 100.1 (three) and 1267.2 × 112.0 in every layout. (The question put to the product owner expected its 4 bodies to get taller; that was wrong, see Deviation 13.)
- **Stored files versus fresh assembly in general.** Stored drafts are stored projects; nothing re-assembles them except the tests below. A stored v3 project whose answer placed a body alone in a leaf would keep its old box in its file and differ from a fresh assembly; `measured-layout-stored.test.ts` would then fail and name it. None exists today; if a stored v3 answer with a lone body is added before P6.2b lands, P6.2b's scan (its acceptance) finds it, and the step stops and reports the file and its boxes before and after to the lead: regenerating a stored draft is a visible change the product owner has not seen.

**Tests that pass unchanged after every step:**

- `apps/story/src/lib/__tests__/estimate-golden.test.ts`: its snapshot `__snapshots__/estimate-golden.txt` is never rewritten. It digests `naturalSize`, `compositeLayout`, `childLayout`, `withChildren`, `measureStat`, `statFit` over the 132 stored projects as they are stored, and `compileScript` over 57 scripts; none of these calls `loneTextBox` or `contentNeeds`, and `textNaturalSize` keeps 560 × 120 under the estimate. **No golden line changes and no new golden line is needed**: the golden pins functions over stored projects, and no stored project has a lone body for a new line to pin. The lone body's estimate numbers are pinned by literal unit tests instead (`body-heights.test.ts`, `areas-body-needs.test.ts`, P6.2b).
- `apps/story/src/lib/measure/__tests__/measured-layout-stored.test.ts`: the estimate rebuilds each of the 22 stored v3 projects exactly, with no faults (the planning board's bodies are `free`; the new body-cut fault does not fire on them: one line each, two held).
- `apps/story/src/lib/server/__tests__/frame-areas.test.ts`: the 12 hand stories assemble to their files (no hand answer holds a body).
- `box-demos.test.ts`, `replay.test.ts`, every `areas-*.test.ts`.

**Tests that change on purpose:** `composites-measured.test.ts` ("keeps a body fixed until P6", P6.1); `measure-seam.test.ts`'s `loneTextBox` case (a width-bound header line below the new floor, P6.4); the estimate cases that P6.1 and P6.2 write for a lone body with base literals, which P6.2b changes to the wrapped numbers (listed in P6.2b with their before and after). If any other test fails, the step stops and reports the story and the box: that would be a visible change to a stored story and needs the product owner.

### D12. Tests with fake measurers

`perCharMeasurer(em)` (`measurer-helpers.ts`) behaves as a real one (words + room, rounded up in `lineWidth`; `wrap` on the words alone). Every new behaviour test runs it and the estimate, and asserts literal numbers. Each new test is run on the base commit of its step first and fails there (except P6.0's contract test, which pins today's behaviour and passes on base by design); the commit body says which.

## Steps

### [x] P6.0 The `wrap` contract

- Files:
  - `packages/story-core/src/measure.ts` (change): the three doc comments of D1 (`WrappedText.width`, `TextMeasurer.wrap`, `wrapText`). No code change.
- Tests: `packages/story-core/src/__tests__/measure.test.ts` (change), new `describe('the wrap contract (TM P6.0)')`:
  - estimate, style `measureStyle('title', 'inter', { box: 100 }, { slack: 1 })`, text `'ab cd'`: `estimateMeasurer.wrap(text, style, 1000).width === estimateMeasurer.lineWidth(text, style)`;
  - `perCharMeasurer(0.5)`, style `measureStyle('title', 'inter', { box: 100 }, { fixed: 560 })` (size 52, room 40): `lineWidth('ab cd', style)` → 170 (`ceil(5 × 0.5 × 52 + 40)`), `wrap('ab cd', style, 1000).width` → 130 (words alone, no room, unrounded);
  - the same two measurers with `{ slack: 1 }`: `wrap(…).lines` equal (`['ab cd']`) and `height` equal (`1 × 52 × 1.15`).
- Docs: none.
- Acceptance: `pnpm --filter @visual-flow/story-core test` passes; `git diff --stat` lists only the two files; the new cases pass on base (they pin today's behaviour; say so in the commit body).
- Commit: `docs(story): the wrap contract of the measurer (TM P6.0)`
- Parallel: no

### [x] P6.1 Body heights from content where texts are placed

- Files:
  - `packages/story-core/src/text-lines.ts` (create, under 120 lines): `hasContentHeights`, `BODY_LINE`, `BODY_WIDTH`, `bodyStyle`, `bodyLines`, `wrappedBodyLines`, `bodyHeight`, `bodyWidth`, `bodyBox` (D2, D3). Module comment names `story/text-and-fonts.md`.
  - `packages/story-core/src/areas/leaf-fit.ts` (change): `loneTextBox`'s body branch with a real measurer (D3), before the existing code.
  - `packages/story-core/src/free/arrange.ts` (change): in `arranged`, a body that does not fill its cell takes `bodyBox(cell, bodyHeight(measuring, text, cell.width), spec.align)` with a real measurer (D3).
  - `packages/story-core/src/verbs/children.ts` (change): `textNaturalSize`'s body line: `hasContentHeights(measuring) ? { width: BODY_WIDTH, height: bodyHeight(measuring, content.text, BODY_WIDTH) } : { width: base.width, height }`; its doc comment drops "until P6" and says "a body: 560 wide; its wrapped height with a real measurer, 120 with the estimate".
  - `packages/story-core/src/index.ts` (change): export `BODY_LINE`, `bodyLines`, `bodyHeight`, `hasContentHeights` from `./text-lines`.
- Tests:
  - `packages/story-core/src/__tests__/text-lines.test.ts` (create), `m = { measurer: perCharMeasurer(0.5), font: 'inter' }`, `LONG = 'Revenue grew in every region we serve, quarter after quarter'` (60 characters):
    - `BODY_LINE` → 40.5; `BODY_WIDTH` equals `naturalSize(bodyElement, [bodyElement]).width` (estimate, 560);
    - `bodyLines`: 40.5 → 1, 40 → 1, 80 → 1, 80.9 → 2, 81 → 2, 121.5 → 3, 0 → 0, 20 → 0;
    - `hasContentHeights`: `ESTIMATE_MEASURING` → false, `{ measurer: estimateMeasurer, font: 'lora' }` → false, `m` → true, `{ measurer: scaledMeasurer(1), font: 'inter' }` → true;
    - `bodyHeight(m, LONG, 560)` → 81 (15 px a letter: two lines), `bodyHeight(m, LONG, 10000)` → 40.5, `bodyHeight(m, '', 560)` → 40.5, `wrappedBodyLines(m, LONG, 300)` → 4;
    - `bodyWidth(m, 'Short words')` → 165, `bodyWidth(m, LONG)` → 560;
    - `bodyBox({ x: 0, y: 0, width: 560, height: 300 }, 81)` → `{ x: 0, y: 109.5, width: 560, height: 81 }`; with `'start'` y 0; with `'end'` y 219; height 500 in that cell → height 300, y 0;
    - a recording measurer sees `bodyHeight` ask for kind `body`, size 30, rule `{ slack: 1 }`, room 0.
  - `packages/story-core/src/__tests__/body-heights.test.ts` (create), same `m` and `LONG`, `body = { id: 'b', content: { kind: 'text', text: LONG, style: 'body', align: 'left' } }`:
    - `loneTextBox(body, { x: 0, y: 0, width: 560, height: 300 }, 'main', 1, 1, false, m)` → `{ x: 0, y: 109.5, width: 560, height: 81 }`; area height 60 → `{ x: 0, y: 0, width: 560, height: 60 }`; under the estimate: the literal box it gives on base (compute it on the base commit and write the numbers; P6.2b changes this case);
    - `arranged({}, [{ ids: ['b'], layout: 'center', area: { x: 0, y: 0, width: 560, height: 300 } }], [body], undefined, new Map(), m).b` → box `{ 0, 109.5, 560, 81 }`; with `align: 'start'` → y 0; two bodies in a `row` over `{ 0, 0, 1140, 300 }`, `gap: 20` → each 560 wide, 81 high, y 109.5, x 0 and 580; `fit: 'fill'` → the cell; under the estimate, the literal boxes of base;
    - `naturalSize(body, [body], m)` → `{ width: 560, height: 81 }`; `naturalSize(body, [body])` → `{ width: 560, height: 120 }`;
    - `assembleFreeStory` of a one-picture answer (template `header-main`, a title `'Plan'` in `header`, `body` alone in `main`, one segment) with `{ measurer: perCharMeasurer(0.5), font: 'inter' }`: the body's box in p1 has `height === bodyHeight(m, LONG, box.width)` and `height % BODY_LINE === 0`; with the estimate, the box equals base's (literal; P6.2b changes this case).
  - `packages/story-core/src/__tests__/composites-measured.test.ts` (change): the case "keeps a body fixed until P6" becomes "gives a body its wrapped height with a real measurer, 120 with the estimate": `naturalSize(styled('t', LONG, 'body'), [], m)` → `{ width: 560, height: 81 }`; without `m` → `{ width: 560, height: 120 }`.
  - Every other test passes unchanged (D11), the golden test included.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *Text styles*: the body row says "its height: its wrapped lines × 40.5 with a real measurer (P6), fixed with the estimate"; *The measurer seam*: a paragraph "Heights from content (P6)": `hasContentHeights`, `text-lines.ts`, where a body takes its height (lone in a leaf, in cells, natural size), the estimate keeps today's heights.
  - `packages/story-core/AGENTS.md`: a row for `text-lines.ts` in the file table ("body heights and the line checks of a text: `bodyLines`, `bodyHeight`, `hasContentHeights`; later the cut checks").
- Acceptance: `pnpm check` passes; the new cases fail on base (`text-lines.ts` does not exist; the `loneTextBox`, `arranged`, `naturalSize` and assembly cases give the old boxes); `estimate-golden.txt` unchanged; `git diff --stat apps/` is empty.
- Commit: `feat(story): body texts take their wrapped height with a real measurer (TM P6.1)`
- Parallel: no

### [x] P6.2 Body needs for `auto` tracks

- Files:
  - `packages/story-core/src/areas/needs.ts` (change): D4. `cellWidthAcross` (internal); `contentNeeds` measures an entry that holds a body by D4 on the height axis, and a body by `bodyWidth` on the width axis, when `hasContentHeights(measuring)`. Under 250 lines; split a helper out if a function passes 50 lines.
- Tests: `packages/story-core/src/__tests__/areas-body-needs.test.ts` (create), `m` and `LONG` as P6.1, `need = (contents, roles, elements, measuring) => contentNeeds({ contents, roles: new Map(roles), elements, sizes: new Map(), unit: 1, measuring })`:
  - a body alone in a `footer` leaf: `need(…)('footer', 'height', 560)` → 81; across 300 → 162 (4 lines); with the estimate → the literal number of base (P6.2b changes this case);
  - two bodies in a `row` across 1160 (gap `CONTENTS_GAP` 40): each cell 560 → 81; `column` of two bodies across 560 → 81 + 40 + 81 = 202; `grid` of four bodies, `columns: 2`, across 1160 → 2 × 81 + 40 = 202;
  - a body and an icon in a `row` across 1160: each cell 560; icon need as today scaled to the cell → the need is the larger of 81 and the icon's;
  - width axis, a body alone in its entry: `'Short words'` → 165; `LONG` → 560; with the estimate → today's literal (P6.2b changes this case); a body in a `column` with an icon, width axis: `m` → the larger of 165 and the icon's width; the estimate → today's literal (stays after P6.2b);
  - an entry without a body: the same number with `m` as with a `scaledMeasurer(1)` (today's code path);
  - end to end: `assembleFreeStory` of an answer with template `header-main-footer`, a title in `header`, an icon in `main`, `LONG` as a body in `footer`, with `perCharMeasurer(0.5)`: the footer area's box is at least the body's box high, the body's box height is `bodyHeight(m, LONG, its width)`, and `faults` hold no body fault for it (P6.3 not yet: assert only the boxes).
- Docs: `docs/product-modules/story/text-and-fonts.md`, the P6.1 paragraph: "`auto` rows and columns ask a body's wrapped height at the width its cell gets (`areas/needs.ts`)".
- Acceptance: `pnpm check` passes; the new cases fail on base; D11's tests unchanged.
- Commit: `feat(story): auto rows hold the wrapped height of a body (TM P6.2)`
- Parallel: no

### [x] P6.2b A lone body takes its wrapped height on the server too

The product owner's approved exception of 2026-12-19 (D2, D4, D5, D11): with the estimate, a body alone in a leaf gets its wrapped height, its need follows, and a top-level body is no longer judged "too small" by its box height. Its own commit, so the one change to the estimate's boxes is reviewed alone.

- Files:
  - `packages/story-core/src/areas/leaf-fit.ts` (change): `loneTextBox`'s body branch (P6.1) no longer asks `hasContentHeights`; it applies with every measurer. Doc comment: "A body takes the height its wrapped lines need at the leaf's width, with every measurer (TM P6.2b, product owner 2026-12-19)".
  - `packages/story-core/src/areas/needs.ts` (change): a lone-body entry (D4: `measuredAs(entry, axis) === 'center'`, one id, no `fit`, a `body`) is measured by D4 with every measurer: height `bodyHeight(measuring, text, across ?? BODY_WIDTH)`, width `bodyWidth(measuring, text)`. A private `isLoneBody(entry, byId, axis)`; every other entry keeps P6.2's `hasContentHeights` condition.
  - `packages/story-core/src/free/design-faults.ts` (change): in `sizeFaults`, the "too small" check (`box.height < textHeight / smallTextHeight`) skips `element.content.style === 'body'` (D5). A one-line comment says why: "a body's letters are 30 px at its resting box, whatever the box's height (TM P6.2b)". The panel-label check is unchanged.
  - `packages/story-core/src/text-lines.ts` (change): `hasContentHeights`'s doc comment as D2.
- Tests (each new or changed case fails on base or on P6.2's commit, as said):
  - `packages/story-core/src/__tests__/body-heights.test.ts` (change), with `S` = D10's `summary` text (256 letters) and `area = { x: 80, y: 230, width: 1760, height: 770 }`:
    - the P6.1 case "under the estimate: the literal box of base" for `loneTextBox(body, { 0, 0, 560, 300 }, 'main', 1, 1, false)` becomes `{ x: 0, y: 109.5, width: 560, height: 81 }` (estimate wrap of `LONG` at 560: 2 lines); the comment keeps the base literal: `// before P6.2b: <base box>`;
    - new: `loneTextBox` of `S` in `area`, role `main`, unit 1, estimate → `{ x: 80, y: 554.25, width: 1760, height: 121.5 }` (comment: `// before P6.2b: height 23.48…, y 603.26… (one line, letterWidth 74 948 at 1000)`: write the exact base literals); the same with `{ measurer: perCharMeasurer(0.507), font: 'inter' }` → the same box;
    - new: `'Weekly numbers'` alone in that area, estimate → height 40.5, y 594.75 (comment: the base box, the role's line);
    - the P6.1 assembly case "with the estimate, the box equals base's" becomes `height === bodyHeight(ESTIMATE_MEASURING, LONG, box.width)` and `height % BODY_LINE === 0`, the base literal in a comment;
    - unchanged: the `arranged` and `naturalSize` estimate cases (still base: 560 × 120, `fitted`).
  - `packages/story-core/src/__tests__/areas-body-needs.test.ts` (change): the lone-body estimate cases of P6.2 become `need('footer', 'height', 560)` → 81 with the estimate (2 lines), and the width case `'Short words'` → `Math.min(560, lineEms('Short words') × 30)` = 184.8 with the estimate, `LONG` → 560; base literals in comments. New: `S` alone in `main` across 1760 → 121.5 with the estimate and with `perCharMeasurer(0.507)`. The `column` case with an icon keeps its estimate literal.
  - `packages/story-core/src/__tests__/free-design-faults.test.ts` (change), new `describe('a body is not judged by its box height (TM P6.2b)')`: a one-picture project with a top-level body `'Weekly numbers'` at 560 × 40.5 → no fault containing `text too small to read`; the same with `style: 'title'` → the "too small" fault names it; a body in a footer area (`smallText`) at 560 × 40.5 → no `footer text too small`. On base the body case gives the fault.
  - `packages/story-core/src/__tests__/body-heights.test.ts` (same file, a new case beside P6.1's assembly case): an answer with a title `'Plan'` in `header` and `S` alone in `main` (template `header-main`, one key picture, one segment), assembled with the estimate → `faults` hold no `too small` and no fault naming the body; the body's stored box is 1760 × 121.5. On base: a box 23.48 high and a "text too small to read" fault naming it.
  - Unchanged and passing (D11): `estimate-golden.test.ts` (`git diff --exit-code apps/story/src/lib/__tests__/__snapshots__/estimate-golden.txt`), `measured-layout-stored.test.ts` (22 v3 projects rebuilt exactly with the estimate, no faults), `frame-areas.test.ts`, `box-demos.test.ts`, `replay.test.ts`, every `areas-*.test.ts`, `measure-seam.test.ts`.
- Stored files: **none change, none is regenerated.** Before committing, scan the stored answers with a scratch script (in the scratchpad, not committed): for every `apps/story/frame-areas/*.answer.json` and `apps/story/frame-areas/drafts/*.answer.json`, every snapshot's `contents` entry with `ids`, list the ids whose element is a text with `style: 'body'` and say whether the entry is lone (`arrange` absent or `center`, one id, no `fit`). Expected: no entry lists a body (the 4 bodies of `fa-planning-board.sol` are in `free` entries). If any lone body is found, stop and report (D11).
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`, the paragraph "Heights from content (P6)" (P6.1): "A body alone in an area takes its wrapped height with every measurer, the server's estimate too (product owner, 2026-12-19); elsewhere the estimate keeps today's heights. A body is not judged too small by its box: its letters are 30 px whatever the box."
  - This phase file, *Results*, section *Lone bodies on the server (P6.2b)*: the before and after numbers of the tests above (the 256-letter body: 1760 × 23.48 → 1760 × 121.5 with the estimate; `Weekly numbers`: base box → 40.5; the footer need: base → 81), the scan's result (0 lone bodies in 22 stored answers; the planning board's 4 bodies in `free` entries), `estimate-golden.txt` unchanged, and the "too small" faults that no longer fire on stored projects (31 mentions in the 4 version-D drafts of the Context; none in v3).
- Acceptance: `pnpm check` passes; the changed and new cases fail on P6.2's commit; `git diff --stat` lists only the four source files, the three test files, `text-and-fonts.md` and this phase file; `git diff --exit-code` on every `*.project.json` and on `estimate-golden.txt`.
- Commit: `feat(story): a body alone in an area takes its wrapped height on the server too (TM P6.2b)`; the body lists the before and after numbers and says "approved by the product owner on 2026-12-19".
- Parallel: no

### [x] P6.3 Overflow faults

- Files:
  - `packages/story-core/src/text-lines.ts` (change): `CUT_TOLERANCE`, `cutTolerance`, `CAPTION_LETTERS`, `labelRule`, `oneLineNeed`, `twoLineFits`, `labelFits` (D5).
  - `packages/story-core/src/free/design-faults.ts` (change): delete `CUT_TOLERANCE`, `cutTolerance`, `CAPTION_LETTERS`, `neededWidth`; the cut check calls `oneLineNeed` and `cutTolerance` from `../text-lines`. Same results (its tests unchanged).
  - `packages/story-core/src/free/still-faults.ts` (change): `twoLineFaults`, `bodyCutFaults` (D5); `stillFaults` returns `[...cameraShapeFaults(project), ...textOverlapFaults(project, measurer), ...twoLineFaults(project, measurer), ...bodyCutFaults(project, measurer)]`.
  - `packages/story-core/src/index.ts`: no change (`stillFaults` is not exported; `freeFaults` calls it).
- Tests:
  - `packages/story-core/src/__tests__/text-lines.test.ts` (change):
    - `oneLineNeed(ESTIMATE_MEASURING, 'Weekend cleanup', 88, 'title')` equals what `designFaults` measured on base for that text (literal, compute on base); a caption uses slack 0.94 (`labelRule('caption')` → `{ slack: 0.94, font: 'box' }`);
    - `cutTolerance(estimateMeasurer)` → 0; `cutTolerance(perCharMeasurer(0.5))` → 1;
    - `twoLineFits` with `T2 = 'The change, the date, and what the team does next for every customer in every region'`, `'title'`, width 1080: height 180 → false; 135 → true; 144 → false (estimate and `perCharMeasurer(0.507)`);
    - `labelFits`: a body → true; `'Regional team leads'` title, box 440 × 90 → false (estimate), box 440 × 81 → true; a `T2` two-line title at 1080 × 135 → true.
  - `packages/story-core/src/__tests__/still-faults.test.ts` (change), new `describe('overflow faults (TM P6.3)')`, `body = (id, words) => ({ id, content: { kind: 'text', text: words, style: 'body', align: 'left' } })`, `LONG` as P6.1, `m = perCharMeasurer(0.5)`:
    - body `'b'` `LONG` at 560 × 81 in p1 → `bodyCutFaults(project, m)` `[]`; at 560 × 50 → `['Picture "One": body text longer than its box, 1 of its 2 lines fit: "b". Give its box more height or width (a body keeps its type size), or say it in fewer words.']`; `'Weekly numbers'` at 560 × 30 → `['Picture "One": body text longer than its box, 0 of its 1 lines fit: "b". …']` (the whole sentence);
    - unseen in p1 (opacity 0, 560 × 50), seen in p2 at 560 × 81 → `[]` (the resting box is p2's); seen in three stills at 560 × 50 → one fault, named by the first;
    - a body child of a group: world box from its fractions (group 1000 × 200 at 0,0; child `{ x: 0, y: 0, width: 0.56, height: 0.25 }` → 560 × 50) → one fault;
    - `twoLineFaults`: a title `'q'` with `lines: 2`, `T2`, box 1080 × 180 in p1 and 1080 × 135 in p2 (interim) → `['Picture "One": text cut off after two lines: "q". Make its box wider, lower its box, or say it in fewer words.']`; two cut texts in one still → one fault listing both in element order; an unseen one → nothing;
    - `stillFaults` of a project with a camera of another shape, an overlap, a cut two-line text and a cut body → the four faults in that order;
    - with the estimate: the 560 × 50 body still faults (estimate wrap of `LONG` at 560: 2 lines).
  - `packages/story-core/src/__tests__/free-design-faults.test.ts`, `measure-seam.test.ts`, `measured-room.test.ts`: unchanged, pass.
  - `apps/story/src/lib/measure/__tests__/measured-layout-stored.test.ts`: unchanged, passes (no new fault in the 22 v3 projects).
- Docs: `docs/product-modules/story/text-and-fonts.md`: a section "Overflow" (after *The measurer seam*): the two faults with their wording, where the one-line cut fault lives, the resting box of a body, `text-lines.ts` holding the shared cut measure.
- Acceptance: `pnpm check` passes; the new cases fail on base; D11's tests unchanged; `free-design-faults.test.ts` passes unchanged.
- Commit: `feat(story): faults for a body or a two-line text cut off (TM P6.3)`
- Parallel: no

### [x] P6.4 The policy by role: shrink, floor, cut

- Files:
  - `packages/story-core/src/areas/overflow.ts` (create, under 120 lines): `SHRINK_FLOOR`, `SHRINK_STEP`, `minTextHeight`, `labelShare`, `shrunkLabels` (D6).
  - `packages/story-core/src/areas/leaf-fit.ts` (change): the floor in `loneTextBox` (D6); the doc comment says "never below `minTextHeight(role)` as seen, except a body".
  - `packages/story-core/src/areas/needs.ts` (change): the floor for an entry `loneTextBox` will place (D6).
  - `packages/story-core/src/free/helpers.ts` (change): `placed` collects the ids it places and returns `shrunkLabels(next, elements, ids, measuring)`.
  - `apps/story/mixed/v3/core.md` (change): the two changes of D6, word for word (the *Text* row and the *Checks* sentence).
- Tests:
  - `packages/story-core/src/__tests__/areas-overflow.test.ts` (create), `real = { measurer: perCharMeasurer(0.507), font: 'inter' }`:
    - `SHRINK_FLOOR` equals `DESIGN_LIMITS.smallTextHeight / DESIGN_LIMITS.textHeight`; `minTextHeight('header')` → 80, `('main')` → 80, `('footer')` → 56;
    - `labelShare` of a title, box 440 × 90: `'Audience'` → 1 (both); `'Regional team leads'` → 0.9 (estimate), 0.95 (`real`); `'Team leads in every region we serve today'` → 0.7; a body → 1; an icon → 1; a two-line `T2` at 1080 × 180 → 0.75 (both);
    - `shrunkLabels`: a panel `p` (top-level, state 480 × 200 at 100, 100) with child `n` at fractions `{ x: 20/480, y: 55/200, width: 440/480, height: 90/200 }`, `'Regional team leads'`: estimate → `n.height` `0.9 × 90/200`, `n.y` `55/200 + (90/200) × 0.05`; the panel scaled ×2 (960 × 400) → the same fractions (scale-free); an id not in `ids` → unchanged;
    - `loneTextBox` of a title in a `header` area `{ x: 80, y: 80, width: 1760, height: 300 }`, unit 1: the 73-letter `title-fits` text (D10) → height in (80, 110) (81.3 estimate, 89.6 `real`, as on base); the 98-letter `title-cut` → 80 (both; 60.8 and 67.1 on base); the 98-letter text in a `footer` area 1000 wide → 56 (34.6 on base); in a `header` area 880 wide at unit 0.5 → 40 (30.4 on base); a one-line body `'Weekly numbers'` in a `footer` area 1000 wide → 40.5 with the estimate (its wrapped height from P6.2b; the floor does not apply to a body);
    - `contentNeeds` of that 98-letter title alone in `header` across 1760 → `height` ≥ 80 (below 80 with the estimate on base: write the base number in the test's comment);
    - `assembleFreeStory` of a one-picture answer: header with the 98-letter title, `main` with the `team` panel of D10 holding `'Team leads in every region we serve today'` → `faults` contain `text cut off with "…": "title"` (header) and the panel label's id, and no `text too small to read` naming the header title; the `south` case → no fault naming it and its stored height fraction is 0.9 × 0.45 (estimate);
    - an interim snapshot (`kind: 'interim'`) with the same panel → its child shrunk alike.
  - `packages/story-core/src/__tests__/measure-seam.test.ts` (change): `describe('loneTextBox')`: keep "gives the estimate box with %s"; replace "halves a width-bound line under a measurer twice as wide" by "shrinks a width-bound line under a measurer twice as wide down to the header's floor": area `{ 0, 0, 1200, 300 }` → `heightOf()` between 80 and 110, `heightOf(scaled(2))` → 80; area 600 wide → `heightOf()` → 80 (the floor; 51.x on base).
  - `apps/story/src/lib/server/__tests__/v3-guide.test.ts`: unchanged, passes.
  - D11's tests unchanged, the golden included.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`, section *Overflow*: the policy table by role (lone text in a leaf: shrink to fit, floor 80 / 56 as seen, then cut + fault; panel label: shrink in 5% steps to 70%, then cut + fault; body: never shrunk, cut + fault; everything else: fault), how shrinking works (the box is lowered about its middle; the type follows), what the model is told.
  - `docs/product-modules/story/frame-areas/README.md`: where it describes a lone text in a leaf, add "never below 80 as seen (56 in a footer); a longer title is cut with "…" and faulted (TM P6)". If the README has no such passage, add the sentence to `text-and-fonts.md` only.
  - `packages/story-core/AGENTS.md`: a row for `areas/overflow.ts`.
- Acceptance: `pnpm check` passes; the new cases fail on base; D11's tests unchanged (the 12 hand stories, the 10 drafts and the box demos assemble to their files); `git diff --stat apps/` lists only `mixed/v3/core.md`.
- Commit: `feat(story): titles and labels shrink to a floor, then are cut and faulted (TM P6.4)`
- Parallel: no

### [x] P6.5 The stage clamps cut texts

- Files:
  - `apps/story/src/components/SlotFace.tsx` (change): D7 (body clamp from `bodyLines(height)`, two-line title/caption and statement clamp at 2, none with a halo).
- Tests: `apps/story/src/components/__tests__/slot-face-text.test.ts` (change), with `renderToStaticMarkup(createElement(SlotFace, …))` as the file does:
  - a body with `height: 81` → the span's style holds `-webkit-line-clamp:2`, `display:-webkit-box`, `overflow:hidden`; `height: 40` → clamp 1; `height: 20` → clamp 1 (never 0); no `height` → no clamp;
  - a title with `lines: 2` → `-webkit-line-clamp:2` and `text-wrap:balance`; with `haloColor` → no `-webkit-line-clamp`; a one-line title → `white-space:nowrap` as before, no clamp;
  - a statement with `lines: 2` → clamp 2.
- Docs: none in this step (P6.9 writes the stage part of *Overflow*).
- Acceptance: `pnpm check` passes; the new cases fail on base; `git diff --stat` lists only the two files.
- Commit: `feat(story): the stage cuts a long body or a third line with "…" (TM P6.5)`
- Parallel: yes (with P6.4: disjoint files; needs P6.1's `bodyLines` export)

### [x] P6.6 Cards, groups and lists widen to their measured words

- Files:
  - `packages/story-core/src/verbs/card-widths.ts` (create, under 60 lines): `partWords`, `widened` (D8).
  - `packages/story-core/src/verbs/children.ts` (change): `cardLayout`'s five variants by D8's table (`stop` passes `measuring` to `stopLayout`); `groupLayout` and `listLayout` widen by their title (D8). Stay under 800 lines; if a function passes 50 lines, move the `icon-title-body` case to a helper in `card-widths.ts`.
  - `packages/story-core/src/verbs/stop-card.ts` (change): `stopLayout(card, children, assigned?, measuring = ESTIMATE_MEASURING)` (D8). `stopNeed` unchanged.
  - `packages/story-core/AGENTS.md`: a row for `verbs/card-widths.ts`.
- Tests: `packages/story-core/src/__tests__/card-widths.test.ts` (create), `m = { measurer: perCharMeasurer(0.5), font: 'inter' }`, `T = 'Everything the regional teams delivered this quarter'` (51 letters), cards built with `cardElements` as `composites-measured.test.ts` does:
  - `partWords(undefined, 64, m)` → 0; under the estimate → 0 for any title; `partWords(title T, 64, m)` → `ceil(51 × 0.5 × textFont(64) + 0.4 × 64)` (write the literal);
  - `icon-left` with title `T`: `compositeLayout(card, elements, undefined, m).size.width` → `144 + partWords + 24`; the title box is `partWords` wide; with a short title (`'Box'`) → 440 (today); with the estimate → 440 (today);
  - `title-only`, `icon-top` (→ `partWords + 48`), `stop` (→ `partWords(…, 64) + 16`) likewise, each with the estimate giving today's width;
  - `icon-title-body` with a 400-letter body: estimate → 960 × 460, body 880 × 230; `m` → body `880 × max(230, bodyHeight(m, body, 880))` and the card `460 + (that − 230)` high; with title `T` and an icon → width `max(960, 180 + partWords(T, 76) + 40)`;
  - a group with title `T`, no icon, two cards: `m` → width `partWords(T, TITLE_BAND) + 56` when that exceeds the cards'; with an icon → `+ 80`; estimate → today's (literal from base);
  - a list with title `T` and two short rows: `m` → `partWords(T, TITLE_BAND) + 56`; estimate → 520;
  - `designFaults` of a one-picture project holding the `m`-measured `icon-left` card with title `T` at its natural size → no cut fault naming the title (with `perCharMeasurer(0.5)`).
  - Golden, `composites-measured.test.ts` and D11's tests unchanged.
- Docs: none in this step (P6.9).
- Acceptance: `pnpm check` passes; the new `m` cases fail on base; `estimate-golden.txt` unchanged.
- Commit: `feat(story): cards, groups and lists widen to their measured words (TM P6.6)`
- Parallel: yes (with P6.7: disjoint files)

### [x] P6.7 Chips of panel presets on the measurer

- Files:
  - `packages/story-core/src/verbs/card-marks.ts` (change): export `CHIP_FONT_SIZE`.
  - `packages/story-core/src/free/panel.ts` (change): D8's chip part (`CHIP_SIDE`, `CHIP_LINE_BOX`, `presetChipWidth`, `expandPanels(written, measuring = ESTIMATE_MEASURING)` threaded to the status and plan branches).
  - `packages/story-core/src/free/helpers.ts` (change): `expandedElements(scene, measuring)`; `expandFreeScene` passes its `measuring`.
- Tests: `packages/story-core/src/__tests__/free-panel.test.ts` (change), new `describe('preset chips on the measurer (TM P6.7)')`, `m = { measurer: perCharMeasurer(0.5), font: 'inter' }`:
  - status preset 640 × 260, `state: 'Waiting for approval'` (20 letters): estimate → the chip's width in units (`places.get('st--state').width × 640`) → 580 (`60 + 20 × 26`); `m` → `60 + ceil(20 × 0.5 × 26 + 0.4 × 50)` = 340; a state so long that the chip passes `w − 2 × pad` → capped there (both);
  - plan preset 520 × 720 with `badge: 'Most popular'` (12 letters): estimate → `min(260, 324)` = 260; `m` → `60 + ceil(12 × 13 + 20)` = 236; its x is `w − pad − width`;
  - `assembleFreeStory` of a one-picture answer with a status panel and `perCharMeasurer(0.5)` → the stored chip fraction is `340 / 640`; with the estimate `580 / 640`.
  - `free-panel.test.ts`'s other cases and D11's tests unchanged.
- Docs: none in this step (P6.9).
- Acceptance: `pnpm check` passes; the new `m` cases fail on base; `estimate-golden.txt` unchanged.
- Commit: `feat(story): preset chips measure their words (TM P6.7)`
- Parallel: yes (with P6.6: disjoint files)

### [x] P6.8 The long-text fixture on `/lab/drift`

- Files:
  - `apps/story/frame-areas/fixtures/long-texts.json` (create): D10, as written there.
  - `apps/story/src/components/lab/drift/long-texts.ts` (create, under 80 lines, no React): `LONG_TEXTS_ID = 'tm-long-texts'`, `LONG_TEXTS_LABEL = 'Long texts (fixture)'`, `type DriftStoryId = FrameAreaId | typeof LONG_TEXTS_ID`, `driftLabel(id: DriftStoryId): string` (the fixture's label or `FRAME_AREA_STORIES[id].label`), `longTextsSource(): LayoutSource` (`{ answer, segments, id }` read from the JSON with a type guard that throws `Error('long-texts.json is malformed')`), `longTextsStored(): Project` (`assembleFreeStory(answer, segments, id).project` with the estimate; throws `Error` with the faults joined when it is null).
  - `apps/story/src/components/lab/drift/drift-report.ts` (change): `StoryDrift.id: DriftStoryId`; `StoryDrift.faults: readonly string[]` (the measured layout's faults; `[]` without a measured layout); `markdownDriftReport` appends, when any story has faults, a section `### Faults of the measured layout` with `- <label>: <fault>` lines.
  - `apps/story/src/components/lab/drift/DriftStory.tsx` (change): `id: DriftStoryId`; for `LONG_TEXTS_ID` the stored project is `longTextsStored()` (memo) and the answer is `{ status: 'ready', answer: longTextsSource().answer }` (no request; `useFrameAreaAnswer(isFrameAreaId(id) ? id : null)` stays called); the layout source for the fixture is `longTextsSource()`; `storyDrift` fills `faults` from `measured.status === 'ready' || measured.status === 'failed' ? measured.faults : []`; labels by `driftLabel`. Stay under 140 lines; move the source choice to a hook `useDriftSource(id)` in `long-texts.ts`'s sibling `use-drift-source.ts` (`'use client'`) if `DriftStory` passes it.
  - `apps/story/src/components/lab/drift/DriftCheck.tsx` (change): a second button "Run the long-text fixture" that sets the queue to `[LONG_TEXTS_ID]`; the status line uses `driftLabel`.
- Tests:
  - `apps/story/src/components/lab/drift/__tests__/long-texts.test.ts` (create, node), a local `perChar(em)` fake measurer written as `perCharMeasurer` in story-core's `measurer-helpers.ts` (id `per-char-<em>`):
    - `longTextsStored()` assembles (not null); `longTextsSource().segments` has 4 entries;
    - assembled with the estimate and with `perChar(0.507)` (`assembleFreeStory(answer, segments, id, { measurer, font: 'inter' })`), each: `faults` contain a fault with `text cut off with "…"` naming `"title-cut"`, one naming `"east--name"`, one matching `/body text longer than its box, \d+ of its \d+ lines fit: "note-long--words"/`; no fault names `"title-fits"`, `"north--name"`, `"south--name"`, `"note-short--words"` or `"quote-words"`;
    - p1: `title-fits` box height at least 80 and at most 110; p2: `title-cut` height 80; `north--name` fraction height 0.45; `east--name` 0.315 (0.7 × 0.45); `south--name` 0.405 (estimate), 0.4275 (`perChar`); p4: `quote-words` fraction height 0.45 (0.75 × 0.6);
    - p3: with the estimate and with `perChar(0.507)` the `summary` box is 1760 × 121.5 (3 lines, P6.2b) and no fault names `"summary"`.
  - `apps/story/src/components/lab/drift/__tests__/drift-report.test.ts` (change): a story with `faults: ['F1']` gives the faults section with `- <label>: F1`; stories without faults give no section; existing cases get `faults: []`.
  - `apps/story/src/components/lab/drift/__tests__/drift-check.test.ts` (change): clicking "Run the long-text fixture" shows `Checking Long texts (fixture)…` (mock `DriftStory` as the file does).
- Docs: `docs/product-modules/story/text-and-fonts.md`, *Drift check*: the fixture button, what the fixture shows, the faults section of the report.
- Acceptance: `pnpm check` passes; the new cases fail on base (no fixture; on base the cut, shrink and body cases differ); by hand (`pnpm dev:story`, `/lab/drift`): the fixture runs in both layouts and its report lists the faults above.
- Commit: `feat(story): a long-text fixture on the drift check page (TM P6.8)`
- Parallel: no

### [x] P6.9 Run it in the browser, record it, close the docs

- Files:
  - this phase file (change): *Results* and *Preview notes* filled in.
  - `docs/product-modules/story/text-and-fonts.md` (change): *Overflow*: the stage's clamps (P6.5); *The measurer seam*: cards, groups, lists, chips measured (P6.6, P6.7); *Still on the estimate*: only D9's list, with the reason, and "a body's height in cells, at its natural size and in cards (a lone body takes its wrapped height with the estimate too, P6.2b)"; US-TF-003 → `Done`; the *Code* table gets `text-lines.ts`, `areas/overflow.ts`, `verbs/card-widths.ts`, `long-texts.ts`.
  - `docs/product-modules/story/roadmap.md` (change): the row *Older verbs on the measurer* (*Text measure, later*) names what D9 leaves on the estimate: "`groupWidthFor`, `groupCell`, `stopNeed`, `chipWidth`, `entrySize`, map labels and legends (moved out of TM P6, 2026-12-19)". The TM row's "Done:" list gets "P6 heights and overflow" and "next P7".
  - `AGENTS.md` (root, change): the feature map row *Story text and fonts*: code `packages/story-core/src/text-lines.ts` (body heights, cut checks), `areas/overflow.ts` (shrink and floors), `verbs/card-widths.ts`, `apps/story/frame-areas/fixtures/long-texts.json`, `apps/story/src/components/lab/drift/long-texts.ts`; tests `text-lines.test.ts`, `body-heights.test.ts`, `areas-body-needs.test.ts`, `areas-overflow.test.ts`, `card-widths.test.ts`, `apps/story/src/components/lab/drift/__tests__/long-texts.test.ts`. The row's status stays `InProgress` (P7, P8 remain).
  - `docs/product-modules/story/README.md`: if it lists text-and-fonts' stories or status, roll US-TF-003's `Done` up; nothing else.
- Run (dev server on port 3011, `.claude/launch.json` config `story-3011`, Browser pane), and record in *Results*:
  1. `/lab/drift`, Inter, the twelve stories: the report table; compare row by row with P5's *`/lab/drift`, Inter* (boxes changed, overflowing texts, checks). Any change is explained (header floor, label shrink, body clamp) or is a finding.
  2. The same in Lora.
  3. `/lab/drift`, the long-text fixture, Inter and Lora: the report and its faults; compare with D10's table (which texts shrink, which are cut, which faults). The drift overflows of the measured layout are exactly the cut texts (`title-cut`, `east--name`, `note-long--words`).
  4. The player, section *Frame areas*: *Launch review* and *Quarterly results* in Inter and Lora, *Stored* and *Measured here*: no text cut, the three two-line note titles whole.
  5. The gallery's *Play* of `business/monthly-planning-board` v3 draft, *Stored* and *Measured here*: its four bodies keep the model's `free` boxes (536.8 × 100.1, and 1267.2 × 112.0 for `drop-reason`), each on one line, no body fault, no "too small" (inspector: text fit). They are not alone in a leaf, so neither P6.1 nor P6.2b changes them.
  6. `/lab/drift`, the long-text fixture: the `summary` body is 3 lines, 1760 × 121.5, in *Stored* (the estimate, P6.2b) and in *Measured here*, Inter and Lora; if Lora's measured lines differ from 3, record the number (Risks: the estimate and a real font may differ by one line).
- Tests: none new; `pnpm check` passes.
- Acceptance: the results are recorded with numbers; every finding is either fixed in a commit of this step (named in *Results*) or listed under *Plan items for the lead*.
- Commit: `docs(story): content heights and overflow, results (TM P6.9)`
- Parallel: no

## Results

### `/lab/drift`, Inter

Recorded 2026-12-19 (P6.9), Chromium of the Browser pane, `next dev --port 3011` of this worktree at P6.8 (368df8a), *Run* (the twelve stories). No console errors on the page.

| Story | Stills | Texts | Boxes changed | Assembly ms | Checks | Stored: overflow | Stored: max px | Measured: overflow | Measured: max px | Stored: mean slack | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Agenda | 1 | 7 | 0 of 7 | 15.6 | 0 | 0 | 0.0 | 0 | 0.0 | 532.8 | 532.8 |
| Quarterly results | 4 | 17 | 0 of 11 | 7.9 | 0 | 0 | 0.0 | 0 | 0.0 | 513.2 | 497.5 |
| Now, next, later | 3 | 23 | 0 of 23 | 12.6 | 0 | 0 | 0.0 | 0 | 0.0 | 387.0 | 387.0 |
| Four-corner assessment | 1 | 9 | 0 of 9 | 5.3 | 0 | 0 | 0.0 | 0 | 0.0 | 477.8 | 477.8 |
| Old way and new way | 2 | 15 | 0 of 15 | 5.5 | 0 | 0 | 0.0 | 0 | 0.0 | 443.9 | 443.9 |
| Monthly planning board | 12 | 133 | 0 of 144 | 33.5 | 0 | 0 | 0.0 | 0 | 0.0 | 283.2 | 283.2 |
| Food bank history | 2 | 12 | 0 of 12 | 7.6 | 0 | 0 | 0.0 | 0 | 0.0 | 439.4 | 439.4 |
| Org chart | 2 | 14 | 0 of 14 | 7.2 | 0 | 0 | 0.0 | 0 | 0.0 | 325.5 | 325.5 |
| Zoom into Genetics | 3 | 16 | 2 of 16 | 16.5 | 0 | 0 | 0.0 | 0 | 0.0 | 382.0 | 381.6 |
| Launch review | 4 | 19 | 9 of 19 | 6.3 | 0 | 0 | 0.0 | 0 | 0.0 | 393.5 | 394.8 |
| Goal stays visible | 5 | 15 | 4 of 15 | 7.4 | 0 | 0 | 0.0 | 0 | 0.0 | 391.4 | 386.5 |
| A place with a route | 11 | 52 | 0 of 58 | 21.3 | 0 | 0 | 0.0 | 0 | 0.0 | 715.3 | 715.3 |
| All | 50 | 332 | 15 of 343 | 33.5 | 0 | 0 | 0.0 | 0 | 0.0 | 411.0 | 410.1 |

| Kind | Stored: texts | Stored: overflow | Stored: max px | Stored: mean slack | Measured: texts | Measured: overflow | Measured: max px | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|
| title | 302 | 0 | 0.0 | 375.5 | 302 | 0 | 0.0 | 375.3 |
| lane | 14 | 0 | 0.0 | 1346.5 | 14 | 0 | 0.0 | 1346.5 |
| stat-number | 8 | 0 | 0.0 | 189.1 | 8 | 0 | 0.0 | 170.3 |
| stat-label | 8 | 0 | 0.0 | 339.0 | 8 | 0 | 0.0 | 324.6 |

Overflowing texts: none.

### `/lab/drift`, Lora

Same run, Lora. The rows that differ from Inter in boxes or checks: none but *Zoom into Genetics* (4 of 16 changed, Inter 2); every story 0 checks, 0 overflow in both layouts.

| Story | Stills | Texts | Boxes changed | Assembly ms | Checks | Stored: overflow | Stored: max px | Measured: overflow | Measured: max px | Stored: mean slack | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Agenda | 1 | 7 | 0 of 7 | 4.3 | 0 | 0 | 0.0 | 0 | 0.0 | 541.8 | 541.8 |
| Quarterly results | 4 | 17 | 0 of 11 | 4.1 | 0 | 0 | 0.0 | 0 | 0.0 | 537.3 | 517.2 |
| Now, next, later | 3 | 23 | 0 of 23 | 6.7 | 0 | 0 | 0.0 | 0 | 0.0 | 393.2 | 393.2 |
| Four-corner assessment | 1 | 9 | 0 of 9 | 4.0 | 0 | 0 | 0.0 | 0 | 0.0 | 487.0 | 487.0 |
| Old way and new way | 2 | 15 | 0 of 15 | 4.7 | 0 | 0 | 0.0 | 0 | 0.0 | 452.7 | 452.7 |
| Monthly planning board | 12 | 133 | 0 of 144 | 36.6 | 0 | 0 | 0.0 | 0 | 0.0 | 288.5 | 288.5 |
| Food bank history | 2 | 12 | 0 of 12 | 4.5 | 0 | 0 | 0.0 | 0 | 0.0 | 445.3 | 445.3 |
| Org chart | 2 | 14 | 0 of 14 | 5.3 | 0 | 0 | 0.0 | 0 | 0.0 | 329.2 | 329.2 |
| Zoom into Genetics | 3 | 16 | 4 of 16 | 8.5 | 0 | 0 | 0.0 | 0 | 0.0 | 385.4 | 383.6 |
| Launch review | 4 | 19 | 9 of 19 | 4.7 | 0 | 0 | 0.0 | 0 | 0.0 | 407.7 | 401.6 |
| Goal stays visible | 5 | 15 | 4 of 15 | 5.4 | 0 | 0 | 0.0 | 0 | 0.0 | 407.9 | 397.3 |
| A place with a route | 11 | 52 | 0 of 58 | 18.7 | 0 | 0 | 0.0 | 0 | 0.0 | 719.2 | 719.2 |
| All | 50 | 332 | 17 of 343 | 36.6 | 0 | 0 | 0.0 | 0 | 0.0 | 418.4 | 416.4 |

| Kind | Stored: texts | Stored: overflow | Stored: max px | Stored: mean slack | Measured: texts | Measured: overflow | Measured: max px | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|
| title | 302 | 0 | 0.0 | 382.6 | 302 | 0 | 0.0 | 381.6 |
| lane | 14 | 0 | 0.0 | 1346.7 | 14 | 0 | 0.0 | 1346.7 |
| stat-number | 8 | 0 | 0.0 | 211.3 | 8 | 0 | 0.0 | 187.4 |
| stat-label | 8 | 0 | 0.0 | 350.8 | 8 | 0 | 0.0 | 331.9 |

Overflowing texts: none.

### The long-text fixture

`/lab/drift`, *Run the long-text fixture*, Inter and Lora (same session). Report rows:

| Font | Stills | Texts | Boxes changed | Assembly ms | Checks | Stored: overflow | Stored: max px | Measured: overflow | Measured: max px | Stored: mean slack | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Inter | 4 | 11 | 8 of 11 | 20.1 (3.5 on a second run) | 7 | 3 | 277.0 | 3 | 277.0 | 167.3 | 91.8 |
| Lora | 4 | 11 | 8 of 11 | 15.3 | 7 | 3 | 255.0 | 3 | 255.0 | 183.5 | 87.7 |

The overflowing texts, in both layouts and both fonts, are exactly the three cut texts: `east--name` (still 1.1, → +277.0 Inter / +255.0 Lora), `title-cut` (1.2, → +226.0 / +202.0) and `note-long--words` (1.2, ↓ +122.0: the clamped body scrolls 203 px in an 81 px span). *Faults of the measured layout* (Inter; Lora the same with widths 764 and 1962):

- `Picture "Shrunk": text cut off with "…": "east--name" (785) …`
- `Picture "Cut": text cut off with "…": "title-cut" (1988) …`
- `Picture "Cut": body text longer than its box, 2 of its 5 lines fit: "note-long--words". …`
- not overflow: `Picture "Shrunk"` and `Picture "Cut"`: "the bottom 33% of the frame is empty"; `Picture "Body"`: "the bottom 38% …"; `Motion: 2 moves pass through an empty view` (the fixture's sparse pictures, see *Plan items*).

Boxes as drawn (inline styles of the articles in the drift stills, design px; panel labels as fractions of their panel), against D10:

| Text | Stored (estimate) | Measured, Inter | Measured, Lora | D10 expected | Behaves as answer A |
|---|---|---|---|---|---|
| `title-fits` (header) | 1760 × 81.24 | 1760 × 91.45 | 1760 × 92.76 | shrinks, 80 to 110, whole | yes: shrunk, whole, no fault |
| `title-cut` (header) | 1760 × 80.00 | 1760 × 80.00 | 1760 × 80.00 | floor 80, cut, cut fault | yes |
| `north--name` | 0.45 (104.0 px) | 0.45 | 0.45 | 1 | yes |
| `south--name` | 0.405 (0.90) | 0.4275 (0.95) | 0.4275 (0.95) | 0.90 estimate, 0.95 per character | yes, no fault |
| `east--name` | 0.315 (0.70) | 0.315 | 0.315 | floor 0.70, cut, cut fault | yes |
| `note-short--words` | 787.5 × 102.72, 1 line | 1 line | 1 line | no fault | yes |
| `note-long--words` | clamp 2 (drawn: 5 lines in the span; the estimate counts 6) | clamp 2, 5 lines (fault "2 of its 5") | clamp 2, 5 lines (fault "2 of its 5") | cut after 2, body fault; 6 lines | yes; the real fonts need 5 lines, not 6 |
| `summary` (alone in `main`) | 1760 × 121.50, 3 lines | 1760 × 121.50, 3 lines | 1760 × 121.50, 3 lines | 1760 × 121.5 both layouts, no fault | yes (check 6: Lora also 3 lines) |
| `quote-words` (two lines) | 0.45 (0.75) | 0.45 (0.75) | 0.48 (0.80) | 0.75, no fault | yes; Lora needs less shrinking than the estimate |

Screenshot (Inter, the page after the run, described): the *Text drift* page with the font select on Inter, the buttons *Run* and *Run the long-text fixture*, the status *Done*, and the report: one *Long texts (fixture)* row and *All*, the table by kind (8 titles, 3 bodies), six overflow rows (three texts × stored, measured), then the section *Faults of the measured layout* with the seven faults above. The stills are drawn while the run lasts and removed when it ends, so the boxes above were read from the page during the run.

### Lone bodies on the server (P6.2b)

Measured by the tests of P6.2b (estimate unless said; before = P6.2's commit `4c7e011`):

| Case | Before | After |
|---|---|---|
| `summary` (256 letters) alone in `main` `{ 80, 230, 1760, 770 }`, `loneTextBox` | 1760 × 23.482948… at y 603.258… (one line of letters) | 1760 × 121.5 at y 554.25 (3 lines); the same with `perCharMeasurer(0.507)` |
| `'Weekly numbers'` alone in that area | 1760 × 110 at y 560 (the role's line) | 1760 × 40.5 at y 594.75 |
| `LONG` (60 letters) alone in `{ 0, 0, 560, 300 }` | 560 × 31.332… at y 134.334 | 560 × 81 at y 109.5 (2 lines) |
| `LONG` alone in `main`, assembled (`header-main`) | 1760 × 98.473… | 1760 × 40.5 (`bodyHeight` at 1760, whole lines) |
| `summary` alone in `main`, assembled | 1760 × 23.48, "text too small to read" naming it | 1760 × 121.5, no fault naming it, no "too small" |
| Need, `LONG` alone in `footer`, height across 560 | 31.329… | 81 |
| Need, `'Short words'` / `LONG` alone, width | 231 / 1144 | 184.8 / 560 (`bodyWidth`) |
| Need, `summary` alone in `main`, height across 1760 | 23.481… | 121.5 (estimate and `perCharMeasurer(0.507)`) |
| A top-level body `'Weekly numbers'` at 560 × 40.5 (key picture; in `main` and in a footer) | "text too small to read" / "footer text too small to read" | no fault; a title in that box is still named |

- **Scan of the stored answers** (scratch script, not committed): 22 `*.answer.json` (12 in `apps/story/frame-areas/`, 10 in `drafts/`); 0 `contents` entries list a body, so 0 lone bodies. The only body elements are the 4 of `fa-planning-board.sol` (`october-total`, `done-total`, `november-total`, `drop-reason`), placed by `free` entries.
- **Stored files:** no `*.project.json` changed; `estimate-golden.txt` unchanged (`git diff --exit-code`); `measured-layout-stored.test.ts`, `frame-areas.test.ts`, `box-demos.test.ts`, `replay.test.ts` and every `areas-*.test.ts` pass unchanged.
- **"Too small" on bodies:** the 31 mentions of top-level bodies in the 4 stored version-D drafts (Context) are no longer raised if those drafts are checked again; none in v3; no fault is added.

### Against P5

- **Twelve stories**: the same as P5.7 and P5.fix-tabular. Texts 332, boxes 343; changed 15 (Inter) and 17 (Lora), the same compact panel names; 0 checks; **0 overflow** in both layouts and fonts. P6 changed no box of the twelve: no header title of theirs is below the floor, no panel label needs a shrink, and none holds a body (Context, D11).
- **Mean slack**: *All* Inter 411.0 / 410.1 (P5.7: 411.0 / 410.8), Lora 418.4 / 416.4 (P5.7: 418.4 / 415.7). The measured stat numbers moved, not by P6: Inter 188.1 → 170.3, Lora 174.6 → 187.4, the effect of P5.fix-tabular (tabular widths read from the page), which recorded Lora's 187.4 and did not re-run Inter. Titles and lanes are unchanged within 0.7 px.
- **Assembly**: slowest 33.5 ms Inter, 36.6 ms Lora (*Monthly planning board*; P5.7: 30.4 and 31.2), the rest 4.0 to 21.3 ms; the fixture 15.3 to 20.1 ms. **No layout pass over 50 ms.** The gallery's planning-board draft lays out in 20.6 ms, the player's *Launch review* in 4.2 to 5.3 ms and *Quarterly results* in 4.1 to 5.9 ms.
- **The player** (check 4), *Frame areas*, every key frame, *Stored* and *Measured here*, Inter and Lora (read from the page: every `[data-text-kind]` span of the main stage, its scroll width and height against its client size):
  - *Launch review* (4 key frames, 9 of 19 boxes differ in both fonts): no text cut; the three note titles (`audience-note--words`, `message-note--words`, `ask-note--words`) clamped at 2 lines and whole, scroll height 177 = client height 177 in every case. Screenshot (Lora, *Measured here*, key frame 2, described): the *Launch review* header top left in Lora, three small chips on the left (*Audience* lit, *Message* and *Ask* dim), a large blue card with a people icon and "Team leads who present the same update every week" on two balanced lines, nothing cut.
  - *Quarterly results* (4 key frames, 0 of 11 boxes differ): no text cut in width; the stat numbers and labels have glyphs taller than their line boxes (scroll height 3 to 35 px above client height, `overflow: visible`), the case P5.4 ruled is not an overflow; the drift check agrees (0).
- **The gallery's planning-board draft** (check 5, *Monthly review and planning board*, *v3, GPT-6.2 Sol*, *Play*, Inter, 13 key frames): its four bodies keep the model's `free` boxes in both layouts: `october-total` 536.8 × 100.1 (key frame 2), `done-total` 536.8 × 100.1 (3, 4), `november-total` 536.8 × 100.1 (9), `drop-reason` 1267.2 × 112.0 (12); each one line (scroll height 41 in a clamp of 2), nothing cut; *Measured here in Inter: 0 of 19 text boxes differ*; the page shows "faults 0" and no "too small", "cut off" or "body text longer" anywhere.

### Review fixes (P6.fix)

Checked 2026-12-19 with the reviewer's scratch scripts (not committed) and the tests named in *Review*, round 1.

- **Stored-file scan, extended to compiled scripts (B1).** Every `*.project.json` under `apps/story` and `packages/story-core/src/fixtures` (132) and every `*.script.json` compiled with `compileScript` (59): 191 projects, 123 bodies. `bodyCutFaults` with the estimate and with `perCharMeasurer(0.507)`: before P6.fix 3 bodies faulted, the three card bodies of `apps/story/scripts/uc-struct-006.script.json` (the player's *Motion verbs* › decompose demo, 272 × 120: `translations-body` and `payments-body` "2 of its 3 lines fit", `residency-body` "2 of its 4"); after it 1, `residency-body` "3 of its 4 lines fit". That one is a real cut, not a measure error: "Customer data must stay in EU regions from day one." needs 4 lines at 272 in Inter too (read with fontkit from `@fontsource-variable/inter`: "Customer data" / "must stay in EU" / "regions from day" / "one."), so the stage shows 3 lines and "…" (on base, with no clamp, the article clipped the fourth line without "…"). No other body of the 191 is faulted. `twoLineFaults`: only `uc-voice-001.script.json` (see N2).
- **N2, the two-line name of `uc-voice-001`.** Its `name` "Local AI Media Library" (464 × 201.5, `lines: 2`) needs a third line: `twoLineFaults` names it in 5 stills (4 of *Search*, 1 of *Local AI Media Library · landing*), and since P6.5 the stage shows two lines and "…" in those stills, where base showed half of a third line clipped by the article. A story-script demo, not a v3 answer: it keeps its box (no shrink outside panels and lone leaves).
- **The estimate is unchanged but for lone bodies.** `compare.mts` (each of the 22 stored v3 answers and the fixture assembled with the estimate, `perCharMeasurer(0.507)` and `perCharMeasurer(0.45)`, and every free scene of the v2 answers expanded) against base `a222daf`: the 22 v3 answers give the same projects and faults in all three measurers, and each estimate assembly equals its stored file; only the long-text fixture differs from base (it is new in P6). Against P6.9 (`df8054c`) nothing differs, the fixture included: no stored story reaches the four fixes. No `*.project.json` changed; `estimate-golden.txt` unchanged.
- **B1 on the server.** Three 88-letter bodies in a `row` of `main` (natural 560 × 120 boxes, `cells.mts`): before, three "body text longer than its box, 2 of its 3 lines fit" faults; after, none.
- **B2.** A 162-letter title alone in a `header` (camera 1920, 1760, 1280, 960 wide) and in a `footer` (1920, 1280, 640): the floor is seen at 80 / 56 (79.99999999999999 and 55.99999999999999 through cameras 1760, 1280 and 640) and the title gets only the cut fault; before, "text too small to read" or "footer text too small to read" beside it.
- **B3.** A 169-letter body alone in a `footer` with `size` 0.8 and 0.5 (`size.ts`): the footer row is 101.25 and 243 high (before: 81 for every size) and the body 1408 × 81 and 880 × 121.5, whole, no fault (before: 1408 × 64.8 and 880 × 40.5, "1 of its 2 / 3 lines fit").
- **P1.** `panel.mts` (three team panels whose 90-unit label box is seen at 64): "Regional team leads" shrinks to 0.9 as before; "Regional team leads today" and "Regional team leads in the north" stop at 0.875 (56 as seen; before 0.7, 45 seen) and are cut, one cut fault naming both, no "labels in panels too small to read" (before: that fault beside the cut fault for the second).
- **N3, the mutation of `twoLineFits`' tolerance.** Removing `+ cutTolerance(measuring.measurer)` from `twoLineFits` now fails one test, `text-lines.test.ts` › "lets two lines of a real measurer exceed their width by less than the cut tolerance" (each line half a pixel wider than the box); before P6.fix no test failed.

## Plan items for the lead (P6.9)

- **Overflow**: none in the twelve stories (Inter and Lora, both layouts) or in the player and gallery checks. In the fixture, the only overflows are the three texts it cuts on purpose (`title-cut`, `east--name`, `note-long--words`), each named by a fault.
- **Layout pass over 50 ms**: none (slowest 36.6 ms, *Monthly planning board* in Lora, on the drift page).
- **The fixture against answer A**: everything behaves as A says. Two numbers differ from D10, both within the policy: `note-long--words` needs 5 lines in Inter and Lora (D10 said 6, from the estimate and the per-character measurer; the fault reads "2 of its 5 lines fit"), and `quote-words` shrinks to 0.80 in Lora (0.75 in Inter and the estimate) because Lora's words are narrower. No change needed.
- **The fixture's other faults** (minor): its measured layout also gets three "bottom 33% / 38% of the frame is empty" faults and "Motion: 2 moves pass through an empty view", from the fixture's sparse pictures, not from overflow. They make the *Faults* section longer than the three overflow faults; if the lead wants the section to show only the policy, the fixture's pictures could fill `main` (a later change of the fixture, not done here).
- **Dev server warning, not P6**: `next dev` warns on every compile that `apps/story/src/instrumentation.ts` uses `process.cwd()`, "not supported in the Edge Runtime" (it returns early outside `nodejs`); it predates P6.

## Preview notes

<!-- what was checked in the browser, per step that changes drawing (P6.5, P6.8, P6.9) -->

**P6.5** (dev server of this worktree on port 3011):

- `/lab/drift`, the twelve stories, Inter and Lora: 0 overflowing texts in both layouts; boxes changed 15 of 343 (Inter) and 17 of 343 (Lora), and *Launch review*'s mean slack 393.5 / 394.8 (Inter) and 407.7 / 401.6 (Lora), as P5 recorded. A first try with the clamp exactly as D7 wrote it (`overflow: hidden` on the two-line span, no room) made *Launch review*'s three two-line note titles overflow again by 2.0 px (Inter): the span clipped the descenders of their second line, which P5 had found reach 2 px (Inter) or 5 px (Lora) below the two line boxes. So a two-line clamp gets room for them (`padding: 0.12em 0`, the title's descenders) and takes it back with `margin: -0.12em 0`, so its lines stay where they were (implementation deviation from D7; `slot-face-text.test.ts`'s case "balances a title of two lines, without padding" changes with it).
- Player, *Launch review, v3 by hand*, frame 2: the note title "Team leads who present the same update every week" whole on two lines, `-webkit-line-clamp: 2`, `scrollHeight` 177 = `clientHeight` 177. With longer words put into that span by hand in the page (DevTools only, no source change), it shows two lines ending "and every…".
- Gallery, *Steps in order* (`d-gpt-6.2-sol`, 20 bodies): every body clamped to the lines its box holds (1), none cut; a body given longer words by hand in the page shows "Each region sent its…".
- No console errors.

**P6.8 and P6.9** (dev server of this worktree on port 3011, 2026-12-19): `/lab/drift`, the twelve stories and the fixture in Inter and Lora; the player's *Launch review* and *Quarterly results*; the gallery's planning-board draft. See *Results*. The fixture's stills are drawn only while it runs; its boxes were read from the page during the run. Server stopped and the tab closed after the run.

## Risks and edge cases

- **The server and the browser agree on lone bodies, not on bodies in cells.** From P6.2b a body alone in a leaf gets its wrapped height with the estimate too (product owner, 2026-12-19): a 256-letter body in a 1760-wide leaf is 3 lines, 121.5 high, on the server and in the browser, and neither raises "too small" or a body-cut fault for it. A body in an arranged cell, at its natural size or in a card keeps today's box on the server (560 × 120 scaled into its cell) and gets its wrapped height only in the browser's measured layout; the server's checks see today's box there. No stored v3 answer has a body in a cell today. A server measurer (roadmap, *Server measurer*) closes the gap.
- **The estimate's lines may differ from a real font's by one.** The estimate wraps a body by its letter table (a bold sans, about 0.50 em a character over running text) × 30; Inter regular measures about 0.507 em, Lora differently. At a width where a line just fits, the stored layout and *Measured here* can differ by one line (40.5) for a lone body. The drift check (P6.9) records it; the measured layout is what the browser draws.
- **A body box lower than one line** (`free` shares, a panel part, `states`) is faulted as "0 of its 1 lines fit" (`bodyLines` 0); the stage still shows its first line (clamp at least 1), clipped by the article.
- **A body is no longer judged too small by its box height.** A body seen through a camera that zooms far out (letters 30 × the camera's scale) gets no "too small" fault, as before for any body box 80 or higher; P6 adds no check of a body's letters as seen. The 31 "too small" mentions of bodies in 4 stored version-D drafts (boxes 52 to 68 high, letters at 30 px) disappear from their checks if those drafts are ever checked again.
- **The cut tolerance and the shrink.** The shrink uses the same `labelFits` as the cut check, tolerance included, so a label that shrank never gets a cut fault; a label at the floor that still does not fit does.
- **The shrink's tolerance is in world units (P6.fix, review N4; noted, not changed).** `labelFits` allows a real measurer `CUT_TOLERANCE` (1) at the world box, while the one-line cut check allows 1 px as seen. At a camera scale `s` the two differ by |s − 1| px as seen: under a pixel for every camera that shows the world at less than twice its size, none with the estimate (tolerance 0). Dividing the shrink's tolerance by `s` would match the one-line cut check but not `twoLineFaults`, which measures two-line texts at their world boxes with 1 world px; so both stay in world units and the mismatch is recorded here. A label sized to within that pixel may shrink one step more than the cut check needs (scale under 1), or stay at its size and get a cut fault for less than `s − 1` px (scale over 1).
- **Float error at a floor (P6.fix, review B2).** A box floored to exactly 80 or 56 as seen can come out 79.99999999999999 through a camera; the "too small" checks compare with a tolerance of 1e-6 (`isBelow`), so it is not called too small.
- **Long functions left as they are (P6.fix, review N5).** `SlotFace` (`apps/story/src/components/SlotFace.tsx`, 228 lines; 214 on base) and `cardLayout` (`verbs/children.ts`, 90 lines; 89 on base) were over 50 lines before P6 and P6 added little to them; splitting them is a refactor of its own, not part of P6. `sizeFaults` stays at 50 lines after P6.fix.
- **Labels in panels drawn with another shape.** A model may give a panel a state with another aspect than its units; the share comes from the world box of each snapshot, so a label is right where it is drawn, and may differ between snapshots where the panel's aspect changes (the design checks already fault a panel that changes shape between neighbouring pictures).
- **Halo texts.** Two-line texts with a halo (map names) are not clamped: their halo would be cut. A third line of a map name spills as today; map names are one line in every stored story.
- **Clamp in other browsers.** `-webkit-line-clamp` works in Chrome, Edge, Safari and Firefox (prefixed property, standardised behaviour). With `text-wrap: balance` and a clamp, Chrome balances the lines it shows.
- **Chips do not follow their panel's scale.** A preset chip has no `sizedBy`, so `ChipFace` draws it at 26 px whatever the panel's size; its width, like the estimate's, is in panel units. A panel drawn much smaller than its units can still cut its chip. Making preset chips `sizedBy: 'box'` would change stored drawings; not in P6.
- **Lane titles** (40 px, wrapping, at the lane's corner) get no overflow fault; `textOverlapFaults` already measures them.
- **Interplay with the compact look.** Compact labels are measured to fit (`compactSize`); `shrunkLabels` leaves them as they are unless a font measures wider than the compact rule's room.
- **Descender tips of other fonts (P6.fix2, review round 2 N1; noted, not changed).** `LINE_ROUNDING` (2.25) is the space under a line's letters in Inter (letter height 1.2 em of 30, line 40.5), so a box up to 2.25 lower than its lines still holds the last one. Fonts with deeper descenders have less space under the ink of "gjpqy" (fontkit, `@fontsource-variable`): Lora 1.14, Manrope 1.11, Open Sans 1.39, Noto Sans 1.41 (Inter 2.86); a held last line in these can lose up to about 1.1 px of its descender tips (Manrope 1.14, Lora 1.11, Open Sans 0.86, Noto Sans 0.84) with no fault. The other catalogue fonts (Roboto, Source Sans 3, IBM Plex Sans, Montserrat, Nunito, Source Serif 4, JetBrains Mono) keep at least 2.45 and lose nothing.
- **Cycles.** `areas/overflow.ts` imports `free/design-faults.ts` (for `DESIGN_LIMITS`), which imports `text-lines.ts` and `areas/roles.ts`; none of them imports `overflow.ts` or `leaf-fit.ts`. Keep it so.

## Deviations from the master plan

All approved by the product owner on 2026-12-19, including the corrected effect of answer 2 (no stored file changes) and the "too small" exemption of top-level bodies.

1. **Eleven steps instead of five.** Master P6.0 is P6.0. Master P6.1 (heights for a width) is P6.1 (where texts are placed), P6.2 (`auto` tracks) and P6.2b (a lone body on the server too, Deviation 13). Master P6.2 (the fault) is P6.3. Master P6.3 (the policy) is P6.4 (engine) and P6.5 (the stage's clamps, in `apps/story`). Master P6.4 (fixed sizes) is P6.6 (cards, groups, lists) and P6.7 (preset chips). Added: P6.8 (a long-text fixture on `/lab/drift`, since no stored story overflows) and P6.9 (the browser run and the docs, as P3 to P5 did).
2. **Content heights with a real measurer, and for a lone body with every measurer.** With a real measurer a body takes its wrapped height alone in a leaf, in cells, at its natural size, in `auto` entries and in cards (P6.1, P6.2, P6.6). With the estimate only a body **alone in a leaf** does, and its `auto` need follows (P6.2b, approved exception, Deviation 13); cells, natural sizes, other entries and cards keep today's heights (`hasContentHeights`), since moving them would change the golden `naturalSize` digest of the 31 stored projects with bodies and the layouts of spec v2, story scripts and mixed mode. No stored project changes either way (D11). The server's checks see a lone body as the browser does, and bodies in cells as today (Risks).
3. **Height for a width is for `body` only.** A two-line title, caption or statement takes its type from its box height, so it does not grow in height for a width: it keeps its box, shrinks where the policy says so, and gets a fault when it needs a third line (P6.3, P6.4). The master plan's "two-line texts take their height from `wrap`" is replaced by that.
4. **Panels keep the model's units.** A panel is the model's paper with its own size; it does not grow with its content. A body in a panel that needs more lines is cut with "…" and faulted. The bodies of the `icon-top` and `icon-title-body` cards do take their wrapped height (P6.6). The master plan's "panels fit their content" is narrowed to `auto` rows and columns, cells and cards.
5. **Shrinking is a lower box.** Titles, captions and statements shrink by a lower box about their middle (their type follows the box), written into the snapshot states; the player draws it unchanged. Only two places shrink: a text alone in a leaf (as today, now with a floor: 80 as seen, 56 in a footer) and a label in a panel (5% steps down to 70%). Texts placed by the model's `states` or in arranged cells are not shrunk (cells fit by construction); they get the faults.
6. **The stage clamps** a body to the lines its box holds and a two-line text to two lines, both with "…" (P6.5). It changes the drawing only of texts that already overflow (none in the 132 stored projects: 109 bodies, 85 two-line still-boxes checked).
7. **Faults:** no fault for a text that shrank and fits; a one-line cut keeps the existing cut-off fault (key pictures); two new faults (two-line cut in every still, body cut once per body at its resting box); a top-level body is no longer judged "too small" by its box height (P6.2b). The one-line need function moves from `design-faults.ts` to `text-lines.ts`, unchanged.
8. **Left on the estimate — approved by the product owner on 2026-12-19.** `groupWidthFor`, `groupCell`, `stopNeed`, `chipWidth`, `entrySize`, map labels and legends (D9). They are reached only from spec v2, story-script verbs and map verbs (ADR-009: older verbs keep the estimate); no v3 answer reaches them. They leave the TM plan for the roadmap row *Older verbs on the measurer* (the master plan's *Later* item "The older verbs move onto the measurer"), which P6.9 extends with this list. Cards (the five variants, `stop` included, since composites reach it), group and list titles and the chips of v3 panel presets stay in P6 (P6.6, P6.7).
9. **A prompt change.** The v3 guide (`apps/story/mixed/v3/core.md`) gets two sentences on shrinking, cutting and the new checks (P6.4). The l0 and mixed guides are unchanged (mixed mode keeps the estimate; the shrink applies there too, since it shares `expandFreeScene`).
10. **Visible changes to stored stories under the estimate: none.** Checked 2026-12-18 over the 132 stored projects and every still of the 22 v3 projects, and on 2026-12-19 for the lone-body exception over the 22 stored v3 answers (Context, D11). No stored file is regenerated; `estimate-golden.txt` keeps every line and gets none. Tests that change on purpose: `composites-measured.test.ts` ("keeps a body fixed until P6", P6.1), `measure-seam.test.ts`'s `loneTextBox` case (a width-bound header line below the new floor, P6.4), and the lone-body estimate cases P6.1 and P6.2 write, which P6.2b changes (listed there with their before and after).
11. **Preset chips are measured at their fixed 26 px in panel units,** as the estimate's formula is; their type does not follow the panel's scale (Risks).
12. **The drift page** gets a fixture run and a faults section in its report (P6.8): not in the master plan, needed to see the policy in the browser.
13. **A lone body takes its wrapped height on the server too — approved by the product owner on 2026-12-19** (the optional question, answered yes). An approved, visible exception to the master plan's "the estimate is unchanged", for lone bodies only: with the estimate, `loneTextBox` gives a body alone in a leaf its wrapped height (a 256-letter body in a 1760-wide leaf: 3 lines, 1760 × 121.5, instead of one line 1760 × 23.48), and `contentNeeds` gives that entry the same need. Its own step, P6.2b. With it, a top-level body is no longer judged "too small" by its box height (D5; otherwise a one-line body box of 40.5 would be faulted on the server and in the browser), so the server raises neither "too small" nor a body-cut fault for such a body. **Correction to the question as it was put:** it said the stored *Monthly planning board* draft would change (its 4 bodies getting taller). It does not: those bodies are placed by `free` shares of `main`, which no rule of P6 resizes; no stored answer places a body alone in a leaf, so **no stored project changes and none is regenerated** (D11). The approval's effect today is on new drafts, the v3 route's checks and the long-text fixture (D10). The earlier version of P6.9's check 5 (the planning board's bodies taking their wrapped height in *Measured here*) was wrong for the same reason and is rewritten.
14. **The body-cut fault counts 0 lines** for a box lower than one line (`bodyLines` may be 0; the stage clamps at least 1), and its wording is "body text longer than its box, <fits> of its <lines> lines fit", so it reads right with 0.
15. **Two more tests change on purpose in P6.4 — approved by the lead, answer A.** Both are made-up cases that pinned the shrink below 80 that the floor replaces; D11 had missed them. `area-needs.test.ts` › "shrinks one text that is wider than the leaf": the need of a header title in a leaf half its width is 80 (55 before). `areas-leaf-fit.test.ts` › "is low enough that long words fit across a narrow leaf", renamed "shrinks long words in a narrow leaf down to the floor, then cuts them": the aside title keeps 80 and its words are cut (before: about 30 high, its words fitting the 431-wide aside). No stored project changes.

## Review

### Round 1 (2026-12-19, base `a222daf`, head `df8054c`)

**Blocking: 3, all fixed.**

- **B1. `bodyLines` dropped the third line of a 120-high body box.** Its rounding was 0.5 px; three lines' letters end at about 119.4. Fixed: a line is held when its letters fit, `LINE_ROUNDING = (BODY_LINE − 30 × 1.2) / 2 = 2.25` (the space under the last line's letters), so `bodyLines(120)` is 3 (`text-lines.ts`; the stage's clamp and `bodyCutFaults` follow). D3 marked "changed in P6.fix". Tests: `text-lines.test.ts` (literals: 80 → 2, 120 → 3, 119.4 → 3, 38.25 → 1, 38 → 0), `still-faults.test.ts` › the decompose demo compiled from `uc-struct-006.script.json`: `translations-body` and `payments-body` are not cut; `residency-body` needs 4 lines (in Inter too) and is cut after 3, the one fault left. The stored-file scan now covers the 59 compiled scripts (*Results*, *Review fixes*).
- **B2. Float error at the floor.** Fixed: the "too small" checks of `sizeFaults` compare with `isBelow(height, limit)` (`height < limit − 1e-6`). Tests: `areas-overflow.test.ts` › "a text at its floor seen through a camera": cameras 1280 and 1760, header and footer, only the cut fault.
- **B3. A lone body with `size` in an `auto` row.** Fixed in `areas/needs.ts` `bodyEntryHeight`: a `center` entry with `size` wraps its body at `across × size` and needs that height / `size`, the number `loneTextBox` gets. D4 updated. Tests: `areas-body-needs.test.ts` › "a lone body with size in an auto row": `size` 0.8 and 0.5, the estimate and `perCharMeasurer(0.5)`, the need (121.5 / 0.8, 202.5 / 0.5), the assembled box and no fault.

**Plan item: 1, fixed by the product owner's ruling "never below readable" (2026-12-19).**

- **P1. A panel label could shrink below the readable size.** Fixed: a label shrinks down to whichever is larger, 70% of its box or 56 as seen (`leastShare` in `areas/overflow.ts`; `labelShare` and `shrunkLabels` take the seen scale; `free/helpers.ts` `placed` gets it from the snapshot's written camera). Past that it is cut with "…" and gets only the cut fault; a box seen at 56 or lower does not shrink and keeps its "too small" fault. D5, D6, `text-and-fonts.md` (*The policy by role*, *What the model is told*), `apps/story/mixed/v3/core.md` (the *Text* row: "down to 70% of its box in a panel (never below the least readable size)") and `packages/story-core/AGENTS.md` updated. Tests: `areas-overflow.test.ts` › "a panel label never shrinks below readable" (`panel.mts` reproduced, placed by states and through a camera 2700 wide: "Regional team leads today" stops at 0.875 = 56 seen with one cut fault, "… in the north" one fault, no "too small"; a label seen at 50 does not shrink and keeps "too small"; `leastShare` literals).

**Nits: 5.**

- **N1.** `lab/drift/long-texts.ts` imported the fixture four levels up. Done: `apps/story/src/components/long-texts-fixture.ts` re-exports it (as `frame-area-demos.ts` does), and `long-texts.ts` imports `../../long-texts-fixture`.
- **N2.** Done: recorded in *Results* › *Review fixes* (`uc-voice-001`'s two-line name, 5 stills, now two lines and "…").
- **N3.** Done: `text-lines.test.ts` has a two-line case with `perCharMeasurer(0.5)` whose lines are half a pixel over their width; removing `+ cutTolerance(...)` from `twoLineFits` fails it (run, then restored).
- **N4.** Chosen: noted in *Risks* ("The shrink's tolerance is in world units"), not changed, since the two-line fault measures in world units too.
- **N5.** Done: `sizeFaults` is 50 lines after the fix; `SlotFace` and `cardLayout` left as they are and noted in *Risks*.

Constraints held: the golden test unchanged (never run with `-u`); no `*.project.json` changed (`git diff --exit-code`); `compare.mts` against `a222daf`: the 22 stored v3 answers identical; `pnpm check` passes.

Fix commit: `fix(story): P6 review findings (TM P6.fix)` (the commit that adds this entry).

### Round 2 (2026-12-19, head `c68bcc7`)

**Blocking: 0.**

**Plan item: 1, fixed by the product owner's ruling "key frames decide" (2026-12-19).**

- **P1. A panel label's floor depended on each snapshot's camera.** An interim zoom-out snapshot between two full-view keys gave "Regional team leads today" 0.875 and cut it, while the keys gave 0.7 (`interim.mts`). Fixed: the readable floor is read from key snapshots only; an interim takes the seen scale of the key before it in the written order (else the first after it), and reveal steps share their snapshot's camera (`floorScales` in `free/helpers.ts`; D6 *Key frames decide*). D6's "keeps one size wherever its panel keeps its shape" now reads "keeps the size its key frame gives it; between key frames whose cameras need different sizes, it changes size smoothly during the move"; `text-and-fonts.md` (*How a text shrinks*) and the comments of `areas/overflow.ts` say so. Tests: `areas-overflow.test.ts` › "key frames decide a panel label's size": the three-snapshot case (p2 interim through a camera 2700 wide gets 0.7, no fault naming the label; fails on `c68bcc7`, where p2 is 0.875); two keys, one full view and one through the camera 2700 wide, keep 0.7 and 0.875, and `stateAt` half a second before the second key's hold gives a height strictly between the two keys' heights (their ratio 1.25). The second test passes on `c68bcc7` too: keys already kept their own shares, and it pins the move between them.

**Nits: 3, all fixed.**

- **N1.** `text-lines.ts`: `LINE_ROUNDING` stays 2.25; its comment now says it rests on Inter's letter height (1.2 em) and points at *Risks* (*Descender tips of other fonts*: Lora, Manrope, Open Sans and Noto Sans can lose up to about 1.1 px of descender tips with no fault).
- **N2.** `text-and-fonts.md`: "differ by less than a pixel for a real measurer" gains "while the camera shows the world at less than twice its size"; "seen at 56 or lower already" became "seen below 56 already".
- **N3.** `areas-overflow.test.ts` › "a text at its floor seen through a camera": the header-1280 case (exactly 80 as seen, could not fail) is replaced with footer 640 (55.99999999999999 as seen); with `df8054c`'s `design-faults.ts` it fails (as do footer 1280 and 1760 and header 1760).

Constraints held: the golden test unchanged (never run with `-u`); no `*.project.json` changed; `compare.mts`: the output equals P6.fix's (the 22 stored v3 answers equal their stored files with the estimate; against `a222daf` only the long-text fixture differs); `labels.mts`: 132 projects, 1108 panel-label still boxes, none differs by camera; `pnpm check` passes.

Fix commit: `fix(story): readable floor of panel labels in key frames (TM P6.fix2)` (the commit that adds this entry).
