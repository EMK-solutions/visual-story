# P5 — Composites on the measurer

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P2 put the texts of the areas path on the measurer and left the rest on the estimate (P2 D3, [text-and-fonts.md](../../text-and-fonts.md) *Still on the estimate in P2*). P5 moves that rest, on the areas and free path only. After P5:

- a **stat** (`sizedBy: 'box'`) is measured by the measurer: its number and its label have rows in the text-style table, `measureStat`, `statFit` and `withSharedStatWidths` take a `Measuring`, and the player's stage fits a stat's type with the measurer of the layout it draws, so the engine and the stage agree in both layouts;
- **composites** (groups, lists, bare lists, text cards) measure the texts they hold with the measurer; `naturalSize` passes its measuring down the whole tree;
- the **natural size of a styled text** (`title`, `caption`) is at least as wide as its words; `body` keeps its fixed size until P6 (heights);
- a text with an **unknown style** (a model's `'heading'`) inside a panel or a row no longer crashes the assembly: validation reports it;
- **diagrams** in areas measure their items with the measurer (`itemSpec`);
- the drift check reads stats too, and the numbers of `/lab/drift` and `/lab/measure` are recorded here (P5.7). US-TF-002 is `Done`.

Decision record: [ADR-009](../../../../technical-architecture/adr-009-text-measure-and-fonts.md) (point 1: the measurer is passed in; point 2: browser first; the older verbs keep the estimate). Module doc: [text-and-fonts.md](../../text-and-fonts.md).

Rules to follow (link, not copy):

- [root AGENTS.md](../../../../../AGENTS.md): coding standards (no `any`, immutable updates, files under 800 lines, functions under 50 lines, no `console.log`), testing, git, *Before you finish*;
- [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md): pure engine, the measurer is passed in and never global, `measure.ts` never imports `verbs/children.ts`; tests in `src/__tests__/`, measurer fakes in `measurer-helpers.ts`;
- `apps/story`: the `@/` alias for `src/`; tests are `src/**/*.test.ts` (Vitest, `environment: 'node'`, no `.tsx` test files: render with `createElement`; `renderToStaticMarkup` in node, `render` from `@testing-library/react` under `// @vitest-environment jsdom`; `fireEvent`, `user-event` is not installed). Client components and hooks start with `'use client'`. Only `@visual-flow/story-core` (the index) can be imported from apps: what an app needs must be exported there.

What earlier phases left:

- **P2** (`measure.ts`): `TextMeasurer`, `MeasureStyle`, `Measuring`, `ESTIMATE_MEASURING`, `measureStyle(kind, font, { box, look }, rule)`, `measuredWidth` (rule `glyphs`), `measuredSize` (rule `letters`), `EstimateRule = 'glyphs' | 'letters' | { slack; font?: 'box' }`. Room for every measurer is `room` (rules `glyphs`, `letters`: `STATEMENT_PADDING × box`) or a factor the caller applies; `slack` is the estimate's own allowance and a real measurer ignores it (P4.fix). The estimate stays exact only when the new code calls the same primitives in the same order of multiplication.
- **P2**: `naturalSize(element, elements, measuring = ESTIMATE_MEASURING)` measures statements only; its styled-text branch indexes `TEXT_STYLE_SIZES[content.style]` and **throws** for a style outside `title | caption | body` (checked 2026-12-18: an answer with a `'heading'` text in a dark panel, in a light panel, or two in an arranged row: `Cannot destructure property 'width' of 'TEXT_STYLE_SIZES[content.style]' as it is undefined`). `textKindOf` is total (unknown → `statement`).
- **P3**: the canvas measurer (`apps/story/src/lib/measure/canvas-measurer.ts`): `wordsWidth` (canvas `measureText` in `<weight> <size>px <stack>`, spaces collapsed, letter spacing added), `lineWidth = ceil(wordsWidth + room)`. `/lab/measure` compares it with the DOM: Inter max 0.715%.
- **P4**: the player and the gallery's *Play* lay the v3 stories out in the browser (`assembleMeasured`, `useMeasuredProject`, `useLayoutChoice`, the switch *Stored | Measured here*); the drift check (`drift.ts`, `drift-dom.ts`: `data-text-kind` spans of `SlotFace`, first span per article) and `/lab/drift`. Results: 17 of 335 text boxes differ, all compact panel names; the only overflows are three two-line note titles of *Launch review*. P4.fix: `compactSize` measures with `{ slack: 1, font: 'box' }` then × `TEXT_ROOM`.

Where the estimate is still called on the areas and free path (checked 2026-12-18), and what P5 does with it:

| Call site | Today | P5 |
|---|---|---|
| `verbs/stat-size.ts` `measureStat`, `statFit` | `lineEms × 150 × 1.1` (number), `lineEms × 56 × 1.05` (label) | measurer (P5.2) |
| `areas/stat-widths.ts` `withSharedStatWidths` (from `expandFreeScene`) | `measureStat(content)` | measurer (P5.2) |
| `StatFace.tsx` `statFit` (the only estimate at draw time in `apps/story`) | estimate | the shown layout's measurer (P5.4) |
| `naturalSize` stat branch | `measureStat(content)` | measurer (P5.2) |
| `naturalSize` styled-text branch | `TEXT_STYLE_SIZES` | `title`/`caption` measured, at least the old width; `body` fixed (P5.5) |
| `naturalSize` composite branch → `compositeLayout` → `groupLayout`, `listLayout`, `bareListLayout`, `cardLayout`/`textCardLayout`, `headerBoxes` | estimate (`naturalSize` without measuring, `textSize`) | measurer (P5.5) |
| `withChildren` → `childLayout` → `compositeLayout`, `assignedWidth` (from `free/helpers.ts` `expandSnapshot`) | estimate | measurer (P5.5) |
| `areas/diagram.ts` `specsOf` → `itemSpec` → `placedSize` (`textSize`), `naturalSize`, `compositeLayout`, `measureStat` | estimate | measurer (P5.6) |
| fixed card variants (`icon-left`, `icon-top`, `title-only`, `icon-title-body`, `stop`) | fixed part boxes, no text measured | stay: no text is measured; their fit is P6 |
| `groupWidthFor`, `groupCell` (spec v2), `stopNeed` (spec v2), `chipWidth` (`card-marks.ts`), panel chips in `free/panel.ts` (`60 + n × 26`, `60 + n × 22`), maps and legends, `entrySize` (`verbs/common.ts`), `exchange.ts` | estimate | stay (older verbs, or no text measured by width) |
| `assembleFreeScene` (mixed mode), `place`, spec v2 | estimate | stay (ADR-009: the older verbs keep the estimate) |

What the stored projects hold (checked 2026-12-18 over the 132 `*.project.json` under `apps/story`): 89 stats with `sizedBy: 'box'` (6 with two label lines), 284 groups (4 with a title), 20 plates, 176 cards (123 `icon-top`, 33 auto, 10 `stop`, 10 `icon-left`), no `list` element, 530 titles, 212 captions, 109 bodies, 35 statements, no unknown style. In the twelve reference stories: stats in *Quarterly results* (3) and *Place and route* (1); panels everywhere (their children are placed by panel units, so `withChildren` keeps their boxes: "a child state already present wins"); diagrams only in *Food bank history* (a timeline of `stop` template panels) and *Org chart* (a tree of panels): every diagram item is a panel, sized by `sizes`, so P5.6 changes no reference story.

## Design

### D1. Stats: one function on both sides

Stats get two rows in the text-style table (`packages/story-core/src/text-styles.ts`), so the engine and `StatFace` read one source:

```ts
export const TEXT_KINDS = ['statement', 'title', 'caption', 'body', 'lane', 'stat-number', 'stat-label'] as const;
export type StatTextKind = 'stat-number' | 'stat-label';

export interface TextStyleRow {
  // …the fields of today, and:
  /** How digits are drawn: `tabular` (CSS `font-variant-numeric: tabular-nums`, every digit as wide) or `proportional`. */
  numerals: 'proportional' | 'tabular';
}

// every row of today gets numerals: 'proportional'; two rows are added:
/** The number of a stat at natural size; its type scales with the stat (`statFit`). Tabular digits, so a counting number does not move. */
'stat-number': { size: 150, weight: 750, hasLookWeight: false, letterSpacing: 0, lineHeight: 1, descenders: 0, inset: 0, oneLine: 'nowrap', numerals: 'tabular' },
/** The label under a stat's number, at natural size. */
'stat-label': { size: 56, weight: 600, hasLookWeight: false, letterSpacing: 0, lineHeight: 1.15, descenders: 0, inset: 0, oneLine: 'nowrap', numerals: 'proportional' },
```

- `textKindOf` keeps its behaviour; its return type becomes `'statement' | TextStyle` (it never returned `lane`, and must not now return a stat kind).
- `MeasureStyle` gains `numerals: TextStyleRow['numerals']`, which `measureStyle` copies from the row. The estimate ignores it.
- `verbs/stat-size.ts`: `STAT_NUMBER_FONT = TEXT_STYLES['stat-number'].size` and `STAT_CAPTION_FONT = TEXT_STYLES['stat-label'].size` (same values, 150 and 56, still exported). `NUMBER_SLACK` (1.1) and `CAPTION_SLACK` (1.05) stay, now as estimate rules.

```ts
/** Width from the measured words of the wider of its number and caption, the number at its final value, and at least its `width`. */
export function measureStat(content: StatContent, measuring: Measuring = ESTIMATE_MEASURING): StatMeasure;
export function statFit(content: StatContent, width: number | undefined, height: number, measuring: Measuring = ESTIMATE_MEASURING): StatFit;
```

`measureStat`:

```ts
const numberStyle = measureStyle('stat-number', measuring.font, {}, { slack: NUMBER_SLACK });
const labelStyle = measureStyle('stat-label', measuring.font, {}, { slack: CAPTION_SLACK });
const captionWidth = (line: string): number => measuring.measurer.lineWidth(line, labelStyle);
const number = measuring.measurer.lineWidth(statText(content), numberStyle);
const caption = Math.max(...(content.labelLines ? splitLines(content.label, captionWidth) : [content.label]).map(captionWidth));
const width = Math.max(content.width ?? 0, Math.ceil(Math.max(number, caption) + 2 * STAT_SIDE));
```

`min`, `most` and the height are unchanged. Under the estimate `lineWidth` with `{ slack }` is `lineEms(text) × style.size × slack` = `lineEms × 150 × 1.1` and `lineEms × 56 × 1.05`, the same products in the same order, so every number stays the same bit for bit (P5.1's golden test proves it).

**Room and slack.** `{ slack }` gives `room` 0: a real measurer returns the words alone (rounded up). The room a stat needs beside its words is `2 × STAT_SIDE` (the padding `StatFace` draws, `STAT_SIDE × scale` each side), added by `measureStat` with every measurer. No other factor: the number's words drawn at `scale` are `scale × words` wide and the padding `scale × 112`, so a box `scale × natural` wide holds them exactly; the label likewise.

`statFit` passes `measuring` to each `measureStat` it calls; nothing else changes.

`withSharedStatWidths(elements, snapshots, measuring = ESTIMATE_MEASURING)` passes it to `measureStat`; `expandFreeScene` passes its `measuring`. `naturalSize`'s stat branch calls `measureStat(content, measuring)`.

Exports from the index: `StatTextKind` (type). `measureStat`, `statFit`, `STAT_*` stay exported.

### D2. Tabular digits in the canvas measurer

A 2D canvas has no `font-variant-numeric`, so it measures proportional digits while `StatFace` draws tabular ones. The canvas measurer (`apps/story/src/lib/measure/canvas-measurer.ts`) corrects it in `wordsWidth`, for a style with `numerals: 'tabular'` only:

```ts
const DIGITS = '0123456789';
/** Width a tabular digit adds over its proportional width: every digit is drawn as wide as the widest of the ten. */
function tabularExtra(text: string, font: string, cached: (font: string, text: string) => number): number;
// widest = max over DIGITS of cached(font, d); returns the sum over the ASCII digits d of `text` of (widest − cached(font, d)).
```

`wordsWidth` = `cached(font, collapsed) + letterSpacing × size × codePoints + (style.numerals === 'tabular' ? tabularExtra(collapsed, font, cached) : 0)`. The digit widths go through the same cache (ten keys per font string). ~~The widest proportional digit is an upper bound of the tabular width in the stage fonts, so a measured box is never narrower than the drawn number by more than the P3 error~~ (changed in P5.fix-tabular: it is not an upper bound; Lora's and Montserrat's tabular digits are wider than every proportional one, and fonts change separators, signs and the space under `tabular-nums` too. The browser now reads each character's tabular width from the page, `tabular-widths.ts`, and the widest-digit rule is only the fallback without a DOM; see *Tabular widths read from the page*). P5.3's probes measure the gap; P5.7 records it.

### D3. The stage fits stats with the shown layout's measurer

`StatFace` calls `statFit(content, width, height, measuring)`, where `measuring` comes from a React context (precedent: `CustomIconsContext` in `IconGlyph.tsx`, `PhotoTimeProvider` in `PhotoFill.tsx`):

```ts
// apps/story/src/components/stage-measuring.tsx ('use client')
export function StageMeasuringProvider({ measuring, children }: { measuring: Measuring; children: ReactNode }): JSX.Element;
/** The measuring a stage's stats are fitted with: the provider's, else the estimate. */
export function useStageMeasuring(): Measuring;   // default ESTIMATE_MEASURING
```

- `MeasuredLayout`'s `ready` variant gains `measurer: TextMeasurer` (`assembleMeasured` puts the measurer it was given).
- `LayoutState` (`use-layout-choice.ts`) gains `measuring: Measuring`: `{ measurer: measured.measurer, font: measured.font }` when `shown === 'measured'`, else `ESTIMATE_MEASURING`; memoized on `shown` and `measured`, so the context value changes only when the layout does.
- `StoryViewer` wraps what it returns in `<StageMeasuringProvider measuring={layout.measuring}>`: the stage, the key-frame rail's stages and the inspector all follow.
- `DriftStory` (`/lab/drift`) wraps the measured still's `Stage` in a provider with the measured layout's measuring; the stored still keeps the estimate.
- Every other stage (gallery stills, judge stills, `/review/frames`, the storyboard sheet) has no provider and keeps the estimate, which is what their stored projects were laid out with.

The font picker: the stored layout drawn in another font keeps the estimate (as its boxes do); the measured layout is assembled in the chosen font (P4), and `measured.font` is that font.

### D4. The drift check reads stats

- `StatFace` (sized-by-box branch) marks the number's outer span `data-text-kind="stat-number"` with `data-text={formatStat(content, final)}` (its `textContent` holds the hidden final value and the visible counting one) and the label span `data-text-kind="stat-label"`. The fixed branch (stats without `sizedBy`) is not marked: no v3 story has one.
- `drift.ts`: `DriftKind` and `DRIFT_KINDS` gain `'stat-number'` and `'stat-label'`.
- `drift-dom.ts`: an article yields one `DrawnText` per marked span **it owns** (`span.closest('article[data-element-id]') === article`), not only the first; `text` is `collapseSpaces(span.dataset.text ?? span.textContent ?? '')`; the room is still the span's parent's content box (for both stat spans: the stat's column, inside its `STAT_SIDE` padding). An article is read when it owns at least one marked span.
- `measured-layout.ts` `textBoxChanges` counts `stat` elements with texts and lanes (the switch's "N of M text boxes differ" then includes stats).
- `drift-report.ts` adds a table per kind under the summary: for each `DriftKind` that occurs, texts, overflowing, max px and mean slack, stored and measured.

### D5. Composites and styled texts

`measuring` (default `ESTIMATE_MEASURING`) is threaded through the composite layout in `verbs/children.ts` and `verbs/bare-list.ts`:

```ts
export function naturalSize(element: Element, elements: readonly Element[], measuring?: Measuring): Size;               // unchanged signature; passes measuring on
export function compositeLayout(parent: Element, elements: readonly Element[], width?: number, measuring?: Measuring): CompositeLayout;
export function childLayout(parent: Element, elements: readonly Element[], held?: ReadonlySet<string>, gone?: ReadonlySet<string>, measuring?: Measuring): Record<string, ElementState>;
export function withChildren(elements, states, held?, rooms?, gone?, measuring?: Measuring): Record<string, ElementState>;
export function bareListLayout(children: readonly Element[], titleId: string | undefined, elements: readonly Element[], measuring?: Measuring): CompositeLayout;
// internal: groupLayout(children, group, elements, measuring), headerBoxes(title, icon, band, measuring),
// listLayout(children, titleId, elements, measuring), cardLayout(variant, card, children, width, measuring),
// textCardLayout(card, children, measuring), assignedWidth(element, elements, measuring)
```

Every default is `ESTIMATE_MEASURING`. Every `textSize(text, height, lines)` in those functions becomes `measuredSize(measuring, text, kind, height, lines, look)` with `kind = textKindOf(content)` of the text element (`statement` for an unstyled label) and `look = element.look?.weight`; under the estimate `measuredSize` with rule `letters` is `textSize` exactly (P2). Room: `STATEMENT_PADDING × height` (rule `letters`) with every measurer, as before. `bareListLayout` keeps its `BULLET_ROOM`.

Callers on the areas/free path pass their measuring: `free/helpers.ts` `expandSnapshot` calls `withChildren(elements, states, undefined, undefined, undefined, measuring)`. `naturalSize`'s composite branch calls `compositeLayout(element, elements, undefined, measuring)`. The older callers (`verbs/builder.ts`, `place-size.ts` until P5.6, `common.ts`, `exchange.ts`) pass nothing and keep the estimate.

**Styled texts.** A new estimate rule gives a fixed number whatever the words:

```ts
export type EstimateRule = 'glyphs' | 'letters' | { slack: number; font?: 'box' } | { fixed: number };
// estimateWidth: { fixed } → rule.fixed. measureStyle room: STATEMENT_PADDING × box for 'glyphs', 'letters' and { fixed }; 0 for { slack }.
export function measuredSize(measuring, text, kind, box, lines = 1, look?, estimate: EstimateRule = 'letters'): Size;
```

`naturalSize` of a text:

```ts
const kind = textKindOf(content);                              // unknown style → 'statement'
if (kind === 'body') return { width: 560, height: 120 * boxLines(content) };   // fixed until P6
if (kind === 'title' || kind === 'caption') {
  const base = TEXT_STYLE_SIZES[kind];                        // title { 560, LABEL_HEIGHT }, caption { 560, CAPTION_HEIGHT }
  const words = measuredSize(measuring, content.text, kind, base.height, content.lines === 2 ? 2 : 1, element.look?.weight, { fixed: base.width });
  return { width: Math.max(base.width, words.width), height: base.height * boxLines(content) };
}
return measuredStatement(…);                                   // as today
```

Under the estimate the words are `base.width` (one line, and the widest of two lines), so the size is the old one. With a real measurer a styled text is at least as wide as its words plus `STATEMENT_PADDING × base.height`, and never narrower than before (560): a list of long rows grows instead of cutting them with "…". Heights do not change (P6).

**Unknown style.** With `textKindOf`, a `'heading'` text is sized as a statement; nothing in the expansion throws, and `validateProject` reports `story.elements.<n>.content.style: Invalid option: expected one of "title"|"body"|"caption"` (the fault P2's seam test already expects for a top-level text). If another site throws for such a text once `naturalSize` no longer does, the step fixes it the same way (`textKindOf` instead of indexing by `content.style`) and names it in the commit body.

### D6. Diagrams

`placeBody` measures no text: the items' sizes come from `specsOf` (`areas/diagram.ts`), which takes a panel's own size or `itemSpec(draft, id, 'whole', unit)`. So the measurer goes to `itemSpec`:

```ts
export function itemSpec(draft: StoryDraft, id: string, form: PlaceForm, unit: number, measuring: Measuring = ESTIMATE_MEASURING): ItemSpec;
export function smallestScale(element, elements, size, unit, measuring: Measuring = ESTIMATE_MEASURING): number;
// internal, each with measuring: placedSize, iconWidth, labelFont, tileMost, partSizes
```

- `placedSize`: `textSize(text, height, lines)` → `measuredSize(measuring, text, content.style === 'title' ? 'title' : 'statement', height, lines, element.look?.weight)`; `naturalSize(…, measuring)`.
- `iconWidth`, `labelFont`, `partSizes`: `naturalSize` and `compositeLayout` with `measuring`; `labelFont`, `tileMost`, `smallestScale`: `measureStat(content, measuring)`.
- `roomSize` (boxes with a room) is unchanged: a diagram's draft has no rooms.
- `DiagramInput` gains `measuring?: Measuring`; `specsOf` passes `input.measuring ?? ESTIMATE_MEASURING`; `areas/contents.ts` passes `input.measuring`.
- `place`, spec v2 and the other callers of `itemSpec` and `smallestScale` pass nothing.

### D7. Proof that the estimate's numbers do not change

1. **A golden test** written first, on the code before P5 (P5.1): `apps/story/src/lib/__tests__/estimate-golden.test.ts` reads every `*.project.json` under `apps/story/frame-areas`, `apps/story/use-cases/v2`, `apps/story/gallery` and `apps/story/src/components/box-demos` (recursive; 132 files on 2026-12-18) and every `apps/story/scripts/*.script.json` (57 files), and writes one line per file and function: `<path from apps/story, forward slashes> <function> <first 16 hex of sha256(JSON.stringify(results))>`, sorted, compared with `toMatchFileSnapshot('./__snapshots__/estimate-golden.txt')`. Per project, with the defaults (the estimate):
   - `naturalSize`: `[id, naturalSize(element, elements)]` for every element;
   - `compositeLayout`, `childLayout`: for every element that has children (`elements.some((e) => e.parentId === element.id)`);
   - `withChildren`: per snapshot, `withChildren(elements, <its states of elements without parentId>)`;
   - `measureStat`: every `stat` with `sizedBy: 'box'`; `statFit`: the same stats at each key snapshot's world box (`resolveWorldStates(elements, snapshot.states)[id]`: `width`, `height`);
   - per script: `compileScript(script)` (the project).
   Each call is wrapped: a throw is recorded as `{ error: message }`. Steps P5.2 to P5.6 must leave the file unchanged; **never run Vitest with `-u` after P5.1**.
2. **Existing tests pass unchanged**: every story-core test (among them `replay.test.ts`, which compiles spec v2 through `itemSpec`; `areas-*.test.ts`; `stat-fit.test.ts`, `spec-stat.test.ts`, `stats-lists.test.ts`, `composites.test.ts`, `card-*.test.ts`, `verbs-group.test.ts`, `measure-seam.test.ts`, `measured-room.test.ts`), and in `apps/story`: `frame-areas.test.ts` (the twelve hand stories assemble to their files), `v3-story.test.ts`, `measured-layout-stored.test.ts` (the browser path with the estimate reproduces every stored v3 project), `use-cases-v2.test.ts`, `box-demos.test.ts`. The only test files a step may change are the ones it names.

### D8. Tests with fake measurers

Story-core tests use `measurer-helpers.ts`: `perCharMeasurer(em)` (behaves as a real measurer: `ceil(chars × em × size + room)`, ignores `slack` and `{ fixed }`), `scaledMeasurer(factor)` (the estimate × factor: also × factor on `{ fixed }`, so it does not show a real measurer's floor), `recordingMeasurer()` (the styles asked for). A test that shows "a real measurer changes this" uses `perCharMeasurer`; a test that shows "the estimate is unchanged" compares the call with `ESTIMATE_MEASURING` to the call without measuring and to the literal numbers of today.

## Steps

### [x] P5.1 Golden numbers of the estimate

- Files:
  - `apps/story/src/lib/__tests__/estimate-golden.ts` (create): `export async function estimateDigests(storyDir: string): Promise<string>` (D7.1). Reads the files with `node:fs/promises` (`readdir` with `{ recursive: true }`, filtered by name), parses JSON, computes the lines with `createHash('sha256')` from `node:crypto`, returns them joined with `\n` and a final `\n`. Imports only from `@visual-flow/story-core` (`naturalSize`, `compositeLayout`, `childLayout`, `withChildren`, `measureStat`, `statFit`, `resolveWorldStates`, `compileScript`, types). Under 120 lines.
  - `apps/story/src/lib/__tests__/estimate-golden.test.ts` (create, node): `const STORY_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')`; one test, timeout 120 000 ms: `await expect(await estimateDigests(STORY_DIR)).toMatchFileSnapshot('./__snapshots__/estimate-golden.txt')`.
  - `apps/story/src/lib/__tests__/__snapshots__/estimate-golden.txt` (create, generated by the first run, committed).
- Tests: the test above. Also assert in it that the text has at least 132 lines ending in ` naturalSize` and 57 ending in ` compileScript` (so a wrong folder fails instead of writing a small file).
- Docs: none (D7 is the record).
- Acceptance: on the branch before any code change, `pnpm --filter @visual-flow/story test -- estimate-golden` writes the file and passes; a second run passes; `pnpm check` passes. No file outside the three above changes; no line of the file records `{ error` for a project (checked 2026-12-18: no stored project has an unknown style); if one does, list it in the commit body.
- Commit: `test(story): golden numbers of the estimate before composites move (TM P5.1)`
- Parallel: no

### [x] P5.2 Stats measured in the engine

- Files:
  - `packages/story-core/src/text-styles.ts` (change): D1 (`TEXT_KINDS`, `StatTextKind`, `numerals` on `TextStyleRow` and every row, the two stat rows, `textKindOf` return type `'statement' | TextStyle`).
  - `packages/story-core/src/measure.ts` (change): `MeasureStyle.numerals`, set by `measureStyle` from the row. Nothing else.
  - `packages/story-core/src/verbs/stat-size.ts` (change): D1 (`measureStat(content, measuring)`, `statFit(content, width, height, measuring)`, `STAT_NUMBER_FONT`/`STAT_CAPTION_FONT` from the rows; `captionEms` replaced by the measurer).
  - `packages/story-core/src/areas/stat-widths.ts` (change): `withSharedStatWidths(elements, snapshots, measuring = ESTIMATE_MEASURING)`.
  - `packages/story-core/src/free/helpers.ts` (change): `expandFreeScene` passes `measuring` to `withSharedStatWidths`.
  - `packages/story-core/src/verbs/children.ts` (change): `naturalSize` stat branch passes `measuring`. Nothing else in this step.
  - `packages/story-core/src/index.ts` (change): export type `StatTextKind`.
  - `apps/story/src/components/lab/measure/measure-probes.ts` (change): `MeasureProbe.kind`, `MeasureVariant.kind` and `caseContent`'s `kind` take `Exclude<TextKind, StatTextKind>` (so `const style: TextStyle = kind` still types). Nothing else.
- Tests:
  - `packages/story-core/src/__tests__/stat-measure.test.ts` (create). Stats: `s1 = { kind: 'stat', value: 400, label: 'for one parcel', prefix: '≈', suffix: ' m', sizedBy: 'box' }`, `s2 = { …, value: 1234567, label: '', sizedBy: 'box' }`, `s3 = { …, value: 4.6, decimals: 1, label: 'support requests answered a year', labelLines: 2, sizedBy: 'box' }`, `s4 = { …, value: 12, prefix: '$', label: 'per user a month', sizedBy: 'box' }`; `m = { measurer: perCharMeasurer(0.5), font: 'inter' }`:
    - the estimate, literal numbers of today (computed on the base 2026-12-18): `measureStat(s1)` → size `{ 708, 350 }`, `min` 20/56, `most` 2; `s2` → `{ 893, 268 }`, `min` 40/150; `s3` → `{ 611, 414 }`; `s4` → `{ 608, 350 }`; `measureStat(sN, ESTIMATE_MEASURING)` equals `measureStat(sN)`; `statFit(s1, 600, 300)` → `{ scale: 0.847457627118644, lines: 1 }`; `statFit(s4, 300, 400)` → `{ scale: 0.7407407407407407, lines: 2 }`; `statFit(s4, undefined, 350)` → `{ scale: 1, lines: 1 }`;
    - a real-like measurer: `measureStat(s1, m).size` → `{ 562, 350 }` (number `≈400 m` 6 × 75 = 450, label 14 × 28 = 392, + 112); `measureStat(s3, m).size.width` → 560 (label split `support requests` / `answered a year`: 448 and 420; number 225); `measureStat({ ...s1, width: 900 }, m).size.width` → 900; `measureStat(s2, m)` → number only (`1,234,567` 9 × 75 = 675 → 787);
    - `statFit(s1, 562, 350, m)` → `{ scale: 1, lines: 1 }`; `statFit(s1, 281, 350, m)` → `{ scale: 0.5, lines: 1 }`; `statFit(s1, 562, 350)` (estimate) → scale 562/708;
    - the styles asked for (`recordingMeasurer`): kinds `stat-number` (size 150, weight 750, `numerals: 'tabular'`, `room` 0, rule `{ slack: 1.1 }`) and `stat-label` (size 56, weight 600, `room` 0, rule `{ slack: 1.05 }`);
    - `naturalSize(statElement, [statElement], m)` equals `measureStat(content, m).size`; without `m` equals `measureStat(content).size`;
    - `withSharedStatWidths`: three stats `a` (`$`, 1 200 000, `revenue`), `b` (42, `new customers`), `c` (4.6, decimals 1, `rating`), snapshot `{ contents: { main: { arrange: 'row', ids: ['a', 'b', 'c'] } } }` → with `m` each `content.width` 862; without measuring 990 (today's number);
    - `assembleFreeStory` of a one-picture answer (title in `header`, the three stats in `main`, `arrange: 'row'`, template `header-main`) with `{ measurer: perCharMeasurer(0.5), font: 'inter' }` → each stat's `content.width` 862; with the estimate 990.
  - `packages/story-core/src/__tests__/text-styles.test.ts` (change): the expected rows get `numerals: 'proportional'`; two new expected rows (D1); `TEXT_KINDS` equals the keys (unchanged case); `textKindOf` never returns a stat kind (`{ style: 'stat-number' }` → `statement`).
  - `packages/story-core/src/__tests__/measure.test.ts` (change): `measureStyle('stat-number', 'inter', {}, { slack: 1.1 })` → `size` 150, `box` 150, `numerals` `'tabular'`, `room` 0; `measureStyle('title', …)` → `numerals` `'proportional'`; `measureStyle('stat-number', 'lora', {}, …).weight` → `drawnWeight` of Lora at 750 (700).
  - Every other test passes unchanged, the golden test included.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *Text styles*: the two stat rows and `numerals`; *The measurer seam*: stats measured (`measureStat`, `statFit`, `withSharedStatWidths` take a `Measuring`; room `2 × STAT_SIDE`); remove stats from *Still on the estimate in P2*.
  - `packages/story-core/AGENTS.md`: the `measure.ts` row names `numerals`.
- Acceptance: `pnpm check` passes; the new and changed tests pass; `estimate-golden.txt` unchanged (`git diff --stat` does not list it); `git diff --stat apps/` lists only `measure-probes.ts`.
- Commit: `feat(story): stats measured with the measurer (TM P5.2)`
- Parallel: no

### [x] P5.3 Stats in the browser measurer and on `/lab/measure`

- Files:
  - `apps/story/src/lib/measure/canvas-measurer.ts` (change): D2 (`tabularExtra`, used by `wordsWidth`). Stays under 140 lines.
  - `apps/story/src/components/StatFace.tsx` (change): the sized-by-box branch reads its sizes, weights and line heights from `TEXT_STYLES['stat-number']` and `TEXT_STYLES['stat-label']` (`CAPTION_LINE` removed: the row's `lineHeight`); the marks of D4 (`data-text-kind`, `data-text`). `statFit` is still called without measuring (P5.4). The fixed branch is unchanged.
  - `apps/story/src/components/lab/measure/measure-probes.ts` (change): `export interface StatProbe { source: FrameAreaId | 'extra'; elementId: string; content: StatContent }`; `export const EXTRA_STATS: readonly StatContent[]` (`{ value: 1234567, prefix: '$' }`, `{ value: 0.5, decimals: 1, suffix: '%' }`, `{ value: 1111, label: 'ones only' }`, `{ value: 8080, suffix: ' px' }`, `{ value: 42, label: 'Квартальный рост' }`, each `kind: 'stat'`, `sizedBy: 'box'`, `label` `''` where not given); `export function statProbes(): StatProbe[]` (every `stat` with `sizedBy: 'box'` among the elements of the twelve `frameAreaStory(id)`, then the extras; each content rebuilt with only `kind`, `value`, `label`, `prefix`, `suffix`, `decimals`, `sizedBy`, so no `width` and no `labelLines`); `export const STAT_PARTS = ['stat-number', 'stat-label'] as const`; `export function statPartText(content: StatContent, part: StatTextKind): string` (`statText(content)` or `content.label`); `export function statCaseStyle(part: StatTextKind, font: FontId): MeasureStyle` (`measureStyle(part, font, {}, { slack: 1 })`); `export function statProbeBox(content: StatContent): { width: number; height: number }` (`height = statHeight(content)`, `width = 2 × measureStat(content).size.width`, so `statFit` gives scale 1 and one label line).
  - `apps/story/src/components/lab/measure/MeasureProbes.tsx` (change): a prop `stats: readonly StatProbe[]`; for each, `<div data-stat-case={index} style={{ fontFamily, width, height }}>` with `<StatFace content={probe.content} accent="#2563eb" muted="#475569" width={width} height={height} />` (box from `statProbeBox`).
  - `apps/story/src/components/lab/measure/dom-measure.ts` (change): `measureFont(root, font, backend, cases, wraps, stats)`; the sample for `loadFont` also holds every stat part's text; per stat probe and part with non-empty text: DOM width `domTextWidth(root.querySelector('[data-stat-case="<i>"] [data-text-kind="<part>"]'))` (throw `No stat probe <i> <part>` when missing), canvas width `measurer.wordsWidth(text, statCaseStyle(part, font))`; label `` `${probe.source}/${probe.elementId} · ${part} · "${text.slice(0, 40)}"` ``, `variant` = part, `isAsDrawn` true. The text cases are untouched.
  - `apps/story/src/components/lab/measure/measure-report.ts` (change): `FontReport` gains `stats: WidthSummary` and `statParts: ReadonlyArray<{ part: StatTextKind; summary: WidthSummary }>`; the summary table gains the columns *Stats: max error* and *Stats: narrower*; each font section gains a *Stats* table (per part: count, max error, mean error, narrower) and its worst stat cases.
  - `apps/story/src/components/lab/measure/MeasureCheck.tsx` (change): passes `statProbes()` to `MeasureProbes` and `measureFont`.
- Tests:
  - `apps/story/src/lib/measure/__tests__/canvas-measurer.test.ts` (change, new cases; fake `textWidth` = sum of per-character widths, `'1'` → 6, every other character → 10): with `numerals: 'tabular'` (`measureStyle('stat-number', 'inter', {}, { slack: 1 })`), `wordsWidth('101')` → 30 (22 + 2 × 4), `wordsWidth('1,011')` → 50 (38 + 3 × 4), `wordsWidth('abc')` → 30 (no digits, no change), `wordsWidth('')` → 0; the same texts with a proportional style → 22, 38, 30; letter spacing 0.1 on a tabular style adds `0.1 × size × codePoints` on top; the digits' widths are cached (a counting fake is called once per digit and font).
  - `apps/story/src/components/lab/measure/__tests__/measure-probes.test.ts` (change): `statProbes()` holds `fa-quarterly-results`' three stats and `fa-place-route`'s one before the five extras; no probe content has `width` or `labelLines`; `statPartText` of `{ value: 1234567, prefix: '$' }` → `$1,234,567` and of the label part → the label; `statCaseStyle('stat-number', 'inter')` has size 150, `numerals` `'tabular'`, `room` 0; `statFit(content, …statProbeBox(content))` → `{ scale: 1, lines: 1 }` for every probe.
  - `apps/story/src/components/__tests__/stat-face.test.ts` (create, node, `renderToStaticMarkup`): a stat sized by its box → one span with `data-text-kind="stat-number"` and `data-text="≈400 m"` (counted 0.5: the visible span shows the counting value, `data-text` the final one), one with `data-text-kind="stat-label"`; the number span's style has `font-size: 150px` at `width` 708 and `height` 350 (scale 1), `font-weight: 750`, `line-height: 1`; the label `font-size: 56px`, `font-weight: 600`, `line-height: 1.15`; no label and `lines` 1 → no label span; a stat without `sizedBy` → no `data-text-kind`.
  - `apps/story/src/components/lab/measure/__tests__/measure-report.test.ts` (change): a report with stat results shows the two new summary columns and the *Stats* table; a report whose `stats.count` is 0 shows `—` in those columns.
  - `apps/story/src/components/lab/measure/__tests__/measure-check.test.ts`: passes (change only what the new prop forces, e.g. the probes container holding `data-stat-case`).
  - The golden test unchanged.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *The browser measurer*: tabular digits (D2); *Accuracy check*: the stat probes.
- Acceptance: `pnpm check` passes; the new tests pass. Preview (dev server of this worktree on port 3011: `.claude/launch.json` config `story-3011`): http://localhost:3011/lab/measure, Inter: the text cases' numbers equal P3's (*Accuracy* in [P3-browser.md](./P3-browser.md), all and as drawn), the *Stats* table shows every stat case, no stat case where the canvas is narrower by more than 1 px; write max and mean stat error and the gap of the tabular rule into *Preview notes*. No console errors. Stop the server.
- Commit: `feat(story): stats in the browser measurer and the accuracy check (TM P5.3)`
- Parallel: no

### [x] P5.4 The stage fits stats with the layout's measurer; drift reads stats

- Files:
  - `apps/story/src/components/stage-measuring.tsx` (create): D3. Under 30 lines.
  - `apps/story/src/components/StatFace.tsx` (change): `statFit(content, width, height, useStageMeasuring())`.
  - `apps/story/src/lib/measure/measured-layout.ts` (change): `ready` gains `measurer: TextMeasurer`; `assembleMeasured` sets it; `textBoxChanges` counts `stat` elements (D4).
  - `apps/story/src/components/use-layout-choice.ts` (change): `LayoutState.measuring` (D3).
  - `apps/story/src/components/StoryViewer.tsx` (change): wraps its output in `StageMeasuringProvider` with `layout.measuring`. Stays under 310 lines.
  - `apps/story/src/components/lab/drift/DriftStory.tsx` (change): the measured still's `Stage` inside a provider with `{ measurer: measured.measurer, font: measured.font }`.
  - `apps/story/src/lib/measure/drift.ts` (change): the two kinds (D4).
  - `apps/story/src/lib/measure/drift-dom.ts` (change): D4 (spans an article owns, `data-text`).
  - `apps/story/src/components/lab/drift/drift-report.ts` (change): the per-kind table (D4), `### By kind`, between the summary and *Overflowing texts*.
- Tests:
  - `apps/story/src/components/__tests__/stage-measuring.test.ts` (create, node): `useStageMeasuring()` read by a probe component without provider → `ESTIMATE_MEASURING` (`toBe`); inside a provider with `{ measurer: perChar-like fake, font: 'lora' }` → that object.
  - `apps/story/src/components/__tests__/stat-face.test.ts` (change): inside a provider with a fake measurer (`lineWidth = ceil(chars × 0.5 × size + room)`, `wrap` via `wrapText`), the stat `s1` at `width` 281, `height` 350 has number `font-size: 75px` (scale 0.5); without the provider `font-size` = 150 × 281/708 px.
  - `apps/story/src/lib/measure/__tests__/measured-layout.test.ts` (change): `assembleMeasured(…, fake, 'inter')` ready → `measurer` is `fake` (`toBe`); `textBoxChanges` on `frameAreaStory('fa-quarterly-results')`: `texts` counts its stats (greater than the count of its texts and lanes alone), a stat's width + 0.5 in a key snapshot → `changed` 1 with `ids` `['<snapshot>/<stat id>']`; the "leaves out other elements" case excludes `stat` too when it picks `other`.
  - `apps/story/src/components/__tests__/layout-switch.test.ts` (change): the `ready` literal gets `measurer: estimateMeasurer`. Nothing else.
  - `apps/story/src/components/__tests__/use-layout-choice.test.ts` (create, jsdom; stubs as in `story-viewer-layout.test.ts`): without an answer → `measuring` is `ESTIMATE_MEASURING`; ready and chosen measured → `measuring.measurer` is the canvas measurer of the layout and `font` `'inter'`; `setChoice('stored')` → `ESTIMATE_MEASURING`; a rerender with the same props keeps the same `measuring` object.
  - `apps/story/src/components/__tests__/story-viewer-layout.test.ts` (change, one case): `frameAreaStory('fa-quarterly-results')` with its answer: once measured, the `font-size` of the first `[data-text-kind="stat-number"]` in the main stage differs from the same viewer with *Stored* chosen.
  - `apps/story/src/lib/measure/__tests__/drift-dom.test.ts` (change): an article owning a `stat-number` span (with `data-text="12"` and text `012`) and a `stat-label` span → two `DrawnText`s, kinds in DOM order, the number's `text` `12`; an outer article holding an inner `article[data-element-id="inner"]` with a marked span → one `DrawnText`, `elementId` `inner`; the two existing cases pass unchanged.
  - `apps/story/src/lib/measure/__tests__/drift.test.ts`: passes; add `DRIFT_KINDS` holds the two stat kinds.
  - `apps/story/src/components/lab/drift/__tests__/drift-report.test.ts` (change): the *By kind* table lists `title` and `stat-number` rows for a story with both, stored and measured columns, `—` for measured when there is no measured check.
  - `measured-layout-stored.test.ts`, `story-viewer-font.test.ts`, the golden test: unchanged.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *Layout in the browser*: the stage fits stats with the shown layout's measurer (D3), elsewhere the estimate; *Drift check*: the stat kinds, every span an article owns, stats counted in "text boxes differ"; *Code* table: `stage-measuring.tsx`.
  - `AGENTS.md` feature map row *Story text and fonts*: code `apps/story/src/components/stage-measuring.tsx` (the measurer a stage fits stats with); tests `stage-measuring.test.ts`, `stat-face.test.ts`, `use-layout-choice.test.ts`.
- Acceptance: `pnpm check` passes; the new and changed tests pass; the golden test unchanged. Preview (port 3011): http://localhost:3011/ → *Frame areas* → *Quarterly results, v3 by hand*: *Measured here* and *Stored* draw the numbers at different sizes, nothing cut; the inspector's *Check text fit* lists `stat-number` and `stat-label` rows; `/lab/drift` runs to its report with the *By kind* table. No console errors. Stop the server.
- Commit: `feat(story): the stage fits stats with the layout's measurer (TM P5.4)`
- Parallel: no

### [x] P5.5 Composites and styled texts on the measurer; unknown styles do not crash

- Files:
  - `packages/story-core/src/measure.ts` (change): `{ fixed: number }` in `EstimateRule` (estimate and room, D5); `measuredSize(…, estimate = 'letters')`; the doc comment of `EstimateRule` names `{ fixed }`.
  - `packages/story-core/src/verbs/children.ts` (change): D5 (measuring threaded; `textSize` calls of composites replaced; the text branch of `naturalSize` by `textKindOf`). `textSize`, `statementSize`, `groupWidthFor`, `groupCell` stay as they are (older callers). Stays under 560 lines.
  - `packages/story-core/src/verbs/bare-list.ts` (change): `bareListLayout(…, measuring)`; `widthOf` measures with `measuredSize(measuring, text, textKindOf(content), height)`.
  - `packages/story-core/src/free/helpers.ts` (change): `withChildren(…, measuring)` in `expandSnapshot`.
- Tests:
  - `packages/story-core/src/__tests__/composites-measured.test.ts` (create; `m = { measurer: perCharMeasurer(0.5), font: 'inter' }`):
    - the estimate is unchanged: for a group with a title, an icon and two cards, a list of three title rows (from `listElements`), a bare list, a text card with a caption: `naturalSize`, `compositeLayout`, `childLayout`, `withChildren` with `ESTIMATE_MEASURING` equal the calls without it;
    - styled texts: `naturalSize` of a title `Short` with `m` → `{ 560, 64 }`; of a title of 60 characters → width `ceil(60 × 0.5 × textFont(64) + 0.4 × 64)` (1024), height 64; with `lines: 2` → height 96, width the wider of its two lines measured so (and at least 560); a caption of 60 characters → box 50; a body of 60 characters → `{ 560, 120 }` with `m` and without; without `m` every one of them is today's (`{ 560, 64 }`, `{ 560, 96 }`, `{ 560, 50 }`, `{ 560, 120 }`);
    - a list whose row has 60 characters: `naturalSize(list, …, m).width` > with the estimate, and equals the row's `naturalSize` with `m` plus the padding the estimate's list has around its 560-wide rows (`naturalSize(list).width − 560`);
    - a group with a title and an icon: the title box from `compositeLayout(group, els, undefined, m)` is as wide as `measuredSize(m, title, 'title', 72).width` when that fits the band (a short title), and differs from the estimate's;
    - a text card with a caption: the label box width equals `measuredSize(m, text, kind, LABEL_HEIGHT).width` (import `LABEL_HEIGHT` from `verbs/card-text.ts`);
    - nested: a list holding an `icon-left` card: `childLayout` of the card with `m` equals without (fixed card), the list's own boxes differ when a title row is long;
    - `recordingMeasurer`: `naturalSize` of a group holding a title text asks for kind `title` (the measuring reached the child).
  - `packages/story-core/src/__tests__/unknown-style.test.ts` (create): `naturalSize` of `{ kind: 'text', text: 'Hello', style: 'heading' }` (cast through `unknown`) does not throw and equals `naturalSize` of the text without style; `assembleFreeStory` of each of three answers (a dark panel holding a `'heading'` text, the same in a light panel, two `'heading'` texts in an arranged row; the shapes in the Context's check, one picture with template `header-main`) does not throw, gives `project` null and a fault matching `/content\.style: Invalid option: expected one of "title"\|"body"\|"caption"/`; the same with `{ measurer: perCharMeasurer(0.5), font: 'inter' }`.
  - `packages/story-core/src/__tests__/measure.test.ts` (change): `{ fixed: 560 }`: the estimate's `lineWidth` → 560 for any text; `measureStyle(…, { fixed: 560 }).room` → `0.4 × box`; `measuredSize(ESTIMATE_MEASURING, 'a b c d', 'title', 64, 2, undefined, { fixed: 560 })` → `{ 560, 96 }`.
  - `packages/story-core/src/__tests__/free-measured-list.test.ts` (create): a one-picture answer with a title in `header` and in `main` the inline list `{ id: 'notes', content: { kind: 'list', title: 'Feedback', items: ['Deliveries arrive late on Mondays and Fridays across the region', 'Packaging', 'The app asks for the address twice'] } }`: with the estimate, `states['notes-1'].x` in `p1` is 0.045 (to 3 places) and the faults hold `text cut off` for `notes-1` (today's numbers); with `perCharMeasurer(0.5)`, `states['notes-1'].x` is smaller (the list is wider for its rows).
  - Every other test passes unchanged, `measure-seam.test.ts` (its unknown-style case) and the golden test included.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *The measurer seam*: composites measured (which, and the fixed card variants that measure no text), styled natural sizes (`{ fixed }`, at least the old width, body fixed until P6), unknown styles reported by validation; remove them from *Still on the estimate in P2* (rename it *Still on the estimate*: diagrams until P5.6, and the older verbs).
  - `docs/product-modules/story/element-library.md`: one sentence where natural sizes of composites are described: measured with the project's measurer on the areas path, the estimate elsewhere.
- Acceptance: `pnpm check` passes; the new tests pass (`unknown-style.test.ts` fails on the code before this step); the golden test unchanged; `measured-layout-stored.test.ts` and `frame-areas.test.ts` pass unchanged.
- Commit: `feat(story): composites and styled texts measured; an unknown style is a fault, not a crash (TM P5.5)`
- Parallel: no

### [x] P5.6 Diagrams measure their items

- Files:
  - `packages/story-core/src/verbs/place-size.ts` (change): D6 (`itemSpec(…, measuring)`, `smallestScale(…, measuring)`, the internal helpers).
  - `packages/story-core/src/areas/diagram.ts` (change): `DiagramInput.measuring?`; `specsOf` passes it to `itemSpec`.
  - `packages/story-core/src/areas/contents.ts` (change): `diagramBoxes(entry, leaf.box, { …, measuring: input.measuring })` (omit the key when `input.measuring` is undefined).
- Tests:
  - `packages/story-core/src/__tests__/areas-diagrams-measured.test.ts` (create; the scene helpers of `areas-diagrams.test.ts` copied, not imported): a picture whose `main` is a `diagram` of plain titles (no panels; four items of 12 to 40 characters, the form `areas-diagrams.test.ts` uses for a row or a flow): with `perCharMeasurer(0.5)` the item boxes differ from the estimate's and every item box is at least as wide as `measuredSize(m, text, 'title', 64).width × <the diagram's scale>` (check: the longest item's box is the widest); with `ESTIMATE_MEASURING` passed explicitly the project equals the one without measuring; a diagram of panels (the `templates` of `areas-diagrams.test.ts`) gives the same boxes with and without the measurer (panels are sized by `sizes`).
  - `packages/story-core/src/__tests__/place-size-measured.test.ts` (create): `itemSpec(draft, id, 'whole', 1, m)` for a title text → `size.width` = `measuredSize(m, text, 'title', 64).width`; for a stat → `measureStat(content, m).size.width`; without `m` the same as `ESTIMATE_MEASURING`; `smallestScale` of a stat with `m` uses `measureStat(content, m)`.
  - `replay.test.ts`, every `areas-*.test.ts`, `frame-areas.test.ts`, the golden test: unchanged.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *Still on the estimate*: only the older verbs remain; diagrams measured through `itemSpec`.
  - `docs/product-modules/story/frame-areas/README.md`: where diagrams are described, one sentence: their items are measured with the project's measurer (panels keep their own size).
- Acceptance: `pnpm check` passes; the new tests pass; the golden test and `measured-layout-stored.test.ts` unchanged.
- Commit: `feat(story): diagram items measured with the measurer (TM P5.6)`
- Parallel: no

### [x] P5.7 Run the checks in the browser and record them

- Files:
  - `docs/product-modules/story/plans/text-measure/P5-composites.md` (change): *Results* filled.
  - `docs/product-modules/story/text-and-fonts.md`, `docs/product-modules/story/README.md`, `docs/product-modules/story/roadmap.md`, `AGENTS.md`, `packages/story-core/AGENTS.md` (change): the docs below.
- What to run (dev server on port 3011, Chromium of the Browser pane):
  - http://localhost:3011/lab/measure: every font; record per font the text summary (must equal P3's for Inter) and the stat summary (max, mean, narrower) and the per-part table for Inter and Lora.
  - http://localhost:3011/lab/drift in Inter and in Lora: paste each report's summary table, *By kind* table and *Overflowing texts* into *Results*; record against P4 (17 of 335 text boxes, Launch review's three note titles): how many boxes changed (texts and lanes alone, and with stats), assembly ms (the slowest story), overflowing texts per kind and their max px, mean slack per kind; name every stat overflow and every new overflow, with the cause (a fixed card's title, a body, a frame value with more digits than `content.value`).
- Tests: none new. `pnpm check` passes.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *Measurers*, Browser row: Status `Done` with "P3: the measurer; P4: layout and drift check; P5: composites"; *Used by* adds stats on the stage; *Still on the estimate*: the older verbs only (`place`, spec v2, mixed mode's `assembleFreeScene`) and the fixed card variants' text fit (P6); *Left for later*: drop what P5 did; US-TF-002 → `Done` ("done with P5: stats, composites, styled texts and diagrams measured; the stage fits stats with the layout's measurer"); the module's status stays `InProgress` (P6, P7).
  - `docs/product-modules/story/README.md`, `roadmap.md` (row TM): unchanged status `InProgress`; the TM row's text names P5 done.
  - `AGENTS.md` feature map row *Story text and fonts*: code `verbs/stat-size.ts` (stats measured), tests `stat-measure.test.ts`, `composites-measured.test.ts`, `unknown-style.test.ts`, `free-measured-list.test.ts`, `areas-diagrams-measured.test.ts`, `place-size-measured.test.ts`, `apps/story/src/lib/__tests__/estimate-golden.test.ts`.
  - `packages/story-core/AGENTS.md`: the `areas/` row: diagrams measured through `itemSpec`; the `measure.ts` row: `{ fixed }`.
- Acceptance: `pnpm check` passes; *Results* has both fonts' drift reports and the measure numbers; the Browser row and US-TF-002 are `Done`. By hand: in the player, *Quarterly results* and *Place and route* in both layouts, no stat cut; record anything odd in *Preview notes*.
- Commit: `docs(story): composites on the measurer, results (TM P5.7)`
- Parallel: no

## Results

<!-- P5.7: /lab/measure stat numbers; /lab/drift reports (Inter, Lora) with the By kind tables; comparison with P4 -->

Recorded 2026-12-18 (P5.7), Chromium 156 of the Browser pane, `next dev --port 3011` of this worktree at P5.6 (cdaeb59), Inter and Lora, `offscreen` canvas. No console errors.

### `/lab/measure`, all twelve fonts

| Font | Cases | As drawn (v3): max | All: max | All: mean | Over 1% | Min canvas − DOM px | Wrap mismatches | Stats: max error | Stats: narrower (over 1 px) |
|---|---|---|---|---|---|---|---|---|---|
| Inter | 1408 | 0.373% | 0.715% | 0.018% | 0 | -0.07 | 0 | 7.822% | 0 |
| Roboto | 1408 | 0.563% | 0.577% | 0.008% | 0 | -0.06 | 0 | 0.005% | 0 |
| Open Sans | 1408 | 0.020% | 0.022% | 0.004% | 0 | -0.06 | 0 | 0.005% | 0 |
| Source Sans 3 | 1408 | 0.024% | 0.026% | 0.004% | 0 | -0.06 | 0 | 0.005% | 0 |
| IBM Plex Sans | 1408 | 0.022% | 0.022% | 0.004% | 0 | -0.06 | 0 | 0.004% | 0 |
| Manrope | 1408 | 0.608% | 0.643% | 0.009% | 0 | -0.07 | 0 | 7.419% | 0 |
| Noto Sans | 1408 | 0.020% | 0.022% | 0.004% | 0 | -0.06 | 0 | 0.004% | 0 |
| Montserrat | 1408 | 0.022% | 0.022% | 0.004% | 0 | -0.07 | 0 | 2.251% | **9** |
| Nunito | 1408 | 0.021% | 0.023% | 0.004% | 0 | -0.06 | 0 | 0.003% | 0 |
| Source Serif 4 | 1408 | 0.092% | 0.384% | 0.011% | 0 | -0.07 | 0 | 0.005% | 0 |
| Lora | 1408 | 0.021% | 0.022% | 0.004% | 0 | -0.06 | 0 | 18.462% | **6** |
| JetBrains Mono | 1408 | 0.020% | 0.020% | 0.003% | 0 | -0.07 | 0 | 0.004% | 0 |

The text columns for Inter equal P3's (0.373% as drawn, 0.715% all, mean 0.018%). Text accuracy is unchanged by P5. The "Stats: max error" is the largest absolute error; its sign is in the per-case tables below.

**Stats, Inter and Lora** (per part: cases, max, mean, canvas narrower by over 1 px):

| Font | Part | Cases | Max | Mean | Narrower |
|---|---|---|---|---|---|
| Inter | stat-number | 9 | 7.822% | 4.354% | 0 |
| Inter | stat-label | 6 | 0.002% | 0.001% | 0 |
| Lora | stat-number | 9 | 18.462% | 7.186% | 6 |
| Lora | stat-label | 6 | 0.004% | 0.002% | 0 |

Stat numbers, DOM px / canvas px (Inter, all wider): `1,200` 427.89 / 461.35, `$1,234,567` 857.52 / 913.10, `42` 193.80 / 204.93, `1,111` 427.89 / 447.67, `0.5%` 387.46 / 404.57, `8,080 px` 648.41 / 668.24, `+24%` 444.07 / 455.41, `400 m` 468.98 / 479.59, `3%` 250.27 / 255.83. Lora: `3%` 195.00 / 231.00 (over), `400 m` 520.50 / 463.65, `8,080 px` 699.91 / 627.45, `$1,234,567` 877.50 / 831.00, `1,200` and `1,111` 438.75 / 419.10, `+24%` 390.00 / 403.20, `0.5%` 341.25 / 358.80, `42` 195.00 / 190.80. Narrower by over 1 px in Lora: `400 m` (56.9 px), `8,080 px` (72.5), `$1,234,567` (46.5), `1,200` and `1,111` (19.7 each), `42` (4.2). Montserrat: all nine numbers narrower, the largest `+24%` 433.66 / 423.90 (9.8 px, 2.25%); Manrope over by up to 7.4%, never narrower. The labels are within 0.005% in every font.

### `/lab/drift`, Inter

| Story | Stills | Texts | Boxes changed | Assembly ms | Checks | Stored: overflow | Stored: max px | Measured: overflow | Measured: max px | Stored: mean slack | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Agenda | 1 | 7 | 0 of 7 | 14.9 | 0 | 0 | 0.0 | 0 | 0.0 | 532.8 | 532.8 |
| Quarterly results | 4 | 17 | 0 of 11 | 9.0 | 0 | 0 | 0.0 | 0 | 0.0 | 513.2 | 512.3 |
| Now, next, later | 3 | 23 | 0 of 23 | 10.8 | 0 | 0 | 0.0 | 0 | 0.0 | 387.0 | 387.0 |
| Four-corner assessment | 1 | 9 | 0 of 9 | 5.9 | 0 | 0 | 0.0 | 0 | 0.0 | 477.8 | 477.8 |
| Old way and new way | 2 | 15 | 0 of 15 | 5.8 | 0 | 0 | 0.0 | 0 | 0.0 | 443.9 | 443.9 |
| Monthly planning board | 12 | 133 | 0 of 144 | 30.4 | 0 | 0 | 0.0 | 0 | 0.0 | 283.2 | 283.2 |
| Food bank history | 2 | 12 | 0 of 12 | 7.5 | 0 | 0 | 0.0 | 0 | 0.0 | 439.4 | 439.4 |
| Org chart | 2 | 14 | 0 of 14 | 7.2 | 0 | 0 | 0.0 | 0 | 0.0 | 325.5 | 325.5 |
| Zoom into Genetics | 3 | 16 | 2 of 16 | 11.7 | 0 | 0 | 0.0 | 0 | 0.0 | 382.0 | 381.6 |
| Launch review | 4 | 19 | 9 of 19 | 3.7 | 0 | 0 | 0.0 | 0 | 0.0 | 393.5 | 394.8 |
| Goal stays visible | 5 | 15 | 4 of 15 | 5.9 | 0 | 0 | 0.0 | 0 | 0.0 | 391.4 | 386.5 |
| A place with a route | 11 | 52 | 0 of 58 | 16.3 | 0 | 0 | 0.0 | 0 | 0.0 | 715.3 | 715.3 |
| All | 50 | 332 | 15 of 343 | 30.4 | 0 | 0 | 0.0 | 0 | 0.0 | 411.0 | 410.8 |

By kind:

| Kind | Stored: texts | Stored: overflow | Stored: max px | Stored: mean slack | Measured: texts | Measured: overflow | Measured: max px | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|
| title | 302 | 0 | 0.0 | 375.5 | 302 | 0 | 0.0 | 375.3 |
| lane | 14 | 0 | 0.0 | 1346.5 | 14 | 0 | 0.0 | 1346.5 |
| stat-number | 8 | 0 | 0.0 | 189.1 | 8 | 0 | 0.0 | 188.1 |
| stat-label | 8 | 0 | 0.0 | 339.0 | 8 | 0 | 0.0 | 338.3 |

Overflowing texts: none.

### `/lab/drift`, Lora

Same run, the rows that differ from Inter (the other stories have the same boxes, 0 changed and 0 checks), and *All*:

| Story | Texts | Boxes changed | Assembly ms | Stored: mean slack | Measured: mean slack |
|---|---|---|---|---|---|
| Quarterly results | 17 | 0 of 11 | 8.5 | 537.3 | 503.5 |
| Zoom into Genetics | 16 | 4 of 16 | 10.7 | 385.4 | 383.6 |
| Launch review | 19 | 9 of 19 | 4.9 | 407.7 | 401.6 |
| Goal stays visible | 15 | 4 of 15 | 4.9 | 407.9 | 397.3 |
| Monthly planning board | 133 | 0 of 144 | 31.2 | 288.5 | 288.5 |
| All | 332 | 17 of 343 | 31.2 | 418.4 | 415.7 |

| Kind | Stored: texts | Stored: overflow | Stored: max px | Stored: mean slack | Measured: texts | Measured: overflow | Measured: max px | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|
| title | 302 | 0 | 0.0 | 382.6 | 302 | 0 | 0.0 | 381.6 |
| lane | 14 | 0 | 0.0 | 1346.7 | 14 | 0 | 0.0 | 1346.7 |
| stat-number | 8 | 0 | 0.0 | 211.3 | 8 | 0 | 0.0 | 174.6 |
| stat-label | 8 | 0 | 0.0 | 350.8 | 8 | 0 | 0.0 | 315.6 |

Overflowing texts: none.

### Against P4

P4 (recorded before the overflow rule of the P5.4 follow-up, 8c8a2dd, and before stats were read) had 316 texts, 17 of 335 boxes changed in both fonts, and three overflowing texts (Launch review's two-line note titles, +2.0 px in Inter, +5.0 px in Lora; slowest assembly 27.8 ms Inter, 22.3 ms Lora). The numbers are not like for like:

- **Texts and boxes**: 332 texts (+16: the 8 stat numbers and 8 stat labels), 343 boxes (+8: 6 stats in *Quarterly results* 5 → 11, 2 in *A place with a route* 56 → 58; a stat's number and label are one box). Changed boxes: Inter 17 → 15 (*Zoom into Genetics* 4 → 2, which is P4.fix's compact names, not P5); Lora 17 → 17. In both fonts the changed boxes are in the same three stories as P4 (*Zoom into Genetics*, *Launch review*, *Goal stays visible*), all compact panel names; no stat box changes (0 of 11 in *Quarterly results*, 0 of 58 in *A place with a route*).
- **P5.5 and P5.6**: the totals equal the P5.4 follow-up's (Inter 15, Lora 17) and the stories that changed are the P4 ones, so composites (cards, groups, lists) and diagrams moved no box of the twelve stories: their cards, lists and diagrams are panels sized by `sizes` (Context). The estimate's numbers did not move either (`estimate-golden.txt` unchanged since P5.1).
- **Overflow**: P4 3 (the note titles), now 0 in both fonts. That is the rule change (overflow counts only what is cut or leaves the article's box), not a fix by P5: the same note titles are in the same place (checked in the P5.4 follow-up: the span's glyphs reach below its line box, the article clips nothing and scrolls nothing). Before the rule change, the same run had 3 title, 8 stat-number (max 25.0 / 26.0 px) and 7 stat-label (max 3.0) false overflows from a stat's line height (P5.4 notes).
- **Assembly**: slowest 30.4 ms Inter and 31.2 ms Lora (*Monthly planning board*), against 27.8 and 22.3 ms in P4: a few ms more, from the extra measuring of stats and composites, nothing near 50 ms. Every other story takes 3.7 to 16.3 ms (Inter).
- **Mean slack**: *All* 411.0 / 410.8 px in Inter (P4: 419.3 / 417.6, over 316 texts without stats) and 418.4 / 415.7 px in Lora (P4: 426.0 / 423.5).

### Stat slack from the widest-digit rule

A stat's box is its words plus `2 × STAT_SIDE`. At natural size (`/lab/measure`, Inter) the rule makes the four numbers of the real stories wider than the DOM by: `1,200` +33.5 px (7.8%), `+24%` +11.3 px (2.6%), `400 m` +10.6 px (2.3%), `3%` +5.6 px (2.2%). The estimate it replaces added 10% to every number (rule `{ slack: 1.1 }`), so in Inter the measured box is not wider than the stored one: boxes changed 0 in both stories with stats, the stat numbers' type size is within 0.2% (*Quarterly results*, player, Inter: `+24%` 241.46 px measured, 241.04 stored; `1,200` 226.83 / 226.44; `3%` 149.13 / 148.87), and the mean slack of a stat number is 188.1 px measured against 189.1 stored (drift page). The slack the rule adds is therefore at most the estimate's own. In Lora the measured number is *narrower*: 174.6 px mean slack measured against 211.3 stored, and (see above) six of nine numbers are under-measured on the measure page. No stat is cut or leaves its article in the twelve stories in either font.

### Tabular widths read from the page (P5.fix-tabular)

Recorded 2026-12-18, same browser and server setup (`next dev --port 3011` of this worktree), after the fix.

**Why the widest-digit rule failed** (read in the DOM at 100 px, proportional against `tabular-nums`): under `tabular-nums` a font draws other glyphs, not proportional ones padded to one width. (1) The tabular digit can be wider than every proportional digit: Lora 0.650 em against at most 0.636 (`0`), Montserrat 0.700 against 0.695 (`4`); Inter's is narrower (0.646 against 0.683), hence its over-measure. (2) Separators, signs and the space change too: Lora widens `,` (0.25 → 0.325 em), `.`, `$`, `+` and the space (0.263 → 0.600 em) and narrows `%` (0.904 → 0.650); Inter narrows `,` and `.` (0.343 → 0.269) and `+` and widens the space. (3) Tabular glyphs are not kerned, proportional figures are (Inter kerns around `1,`, Manrope `11`, Lora and Montserrat `%` and `+`): a first fix that added per-character deltas to the canvas width still missed by up to 3.2% (Inter `1,111`, 13.7 px narrower) for that reason. Summing tabular widths read from the DOM, with the runs of other characters measured on the canvas, matches the DOM within 0.1 px.

**The fix:** `apps/story/src/lib/measure/tabular-widths.ts` reads the width of each character of `TABULAR_PROBE_CHARS` with `tabular-nums` from hidden DOM spans, once per font and tabular weight, after the faces load (`useTextMeasurer`, and `/lab/measure`'s `measureFont`); the canvas measurer takes the table (`tabular` option) and sums it for a tabular style. Without a DOM or layout it keeps the widest-digit rule.

`/lab/measure`, stat numbers (9 per font), before → after:

| Font | Max error | Narrower by over 1 px | Canvas − DOM px (after) |
|---|---|---|---|
| Inter | 7.822% → 0.010% | 0 → 0 | 0.01 to 0.09 |
| Roboto | 0.005% → 0.008% | 0 → 0 | 0.00 to 0.03 |
| Open Sans | 0.005% → 0.012% | 0 → 0 | 0.01 to 0.08 |
| Source Sans 3 | 0.005% → 0.007% | 0 → 0 | 0.01 to 0.04 |
| IBM Plex Sans | 0.004% → 0.002% | 0 → 0 | 0.00 to 0.01 |
| Manrope | 7.419% → 0.004% | 0 → 0 | 0.00 to 0.03 |
| Noto Sans | 0.004% → 0.002% | 0 → 0 | −0.01 to 0.02 |
| Montserrat | 2.251% → 0.005% | 9 → 0 | 0.01 to 0.03 |
| Nunito | 0.003% → 0.002% | 0 → 0 | −0.01 to 0.01 |
| Source Serif 4 | 0.005% → 0.005% | 0 → 0 | 0.01 to 0.02 |
| Lora | 18.462% → 0.001% | 6 → 0 | −0.01 to 0.00 |
| JetBrains Mono | 0.004% → 0.000% | 0 → 0 | 0.00 |

(The "before" column is the summary's *Stats: max error*, numbers and labels together; the labels were within 0.005% and did not change.) The target is met: no number narrower than the DOM by more than 1 px, max error under 1% in all twelve fonts. The text columns are unchanged (Inter 0.373% as drawn, 0.715% all). No console errors.

`/lab/drift`, Lora, after: no overflowing text in either layout; 17 of 343 boxes changed (as before: the compact names); slowest assembly 28.7 ms (*Monthly planning board*); *Quarterly results* measured mean slack 517.2 px (503.5 before, 537.3 stored); stat-number mean slack 187.4 px measured (174.6 before, 211.3 stored), stat-label 331.9 (315.6 before); *All* 418.4 stored / 416.4 measured.

## Plan items for the lead (P5.7)

- Overflow: none, in Inter or Lora, in either layout, on `/lab/drift`.
- Layout pass over 50 ms: none (slowest 30.4 ms Inter, 31.2 ms Lora, on the drift page; the player's dev build is about three times slower, P4).
- Tabular gap: **fixed** in P5.fix-tabular (see *Tabular widths read from the page*). Before: the widest-digit rule over-measured Inter by up to 7.8% and Manrope by 7.4%, and under-measured Lora (6 of 9 numbers, up to 72.5 px) and Montserrat (9 of 9, up to 9.8 px). After: every font's stat numbers within 0.012%, none narrower than the DOM.

## Preview notes

<!-- P5.3, P5.4, P5.7 -->

**P5.3** (2026-12-18, `next dev -p 3011` of this worktree, Chromium of the Browser pane, `/lab/measure`, Inter, `offscreen` canvas):

- Text cases as P3: 1408 cases, as drawn (v3) max 0.373%, all max 0.715% (bold `Straße, Œuvre, Ångström, Łódź`), mean 0.018%, none over 1%, min canvas − DOM −0.07 px, none narrower by over 1 px, no wrap mismatch.
- Stats: 15 stat cases (9 numbers: the 4 of the v3 stories and the 5 extras; 6 labels), none where the canvas is narrower by more than 1 px. `stat-label`: max 0.002%, mean 0.001%. `stat-number`: max 7.822% (`1,200` of *Quarterly results*: DOM 427.89, canvas 461.35 px), mean 4.354%, always wider than the DOM.
- The gap of the tabular rule: in Inter at 750 and 150 px the widest proportional digit is `0` (102.47 px; `1` is 65.41 px) while a tabular digit is drawn 96.90 px wide, so each digit is measured 5.57 px (0.037 em, 5.7%) wider than drawn. The rule never under-measures; the slack is the risk named in *Risks* (a closer rule is left to P6 if it shows).
- No console errors from the page (one `getComputedStyle` error came from the Browser pane's own injected script, not the app). The server's only warning is the existing `instrumentation.ts` Edge-runtime note.

**P5.4** (2026-12-18, `next dev --port 3011` of this worktree, Chromium of the Browser pane, Inter):

- Player, *Frame areas* → *Quarterly results, v3 by hand*: status `Measured here in Inter: 0 of 11 text boxes differ` (11 now counts the stats). The numbers are drawn at different sizes in the two layouts (box widths equal): `+24%` 241.46 px measured, 241.04 px stored; `1,200` 226.83 / 226.44 px; `3%` 149.13 / 148.87 px. Nothing cut: no number or label has horizontal scroll overflow, the articles clip nothing, the still looks whole.
- The inspector's *Check text fit* lists `stat-number` and `stat-label` rows beside the title.
- `/lab/drift` (Inter) runs to `Done`; its report has the *By kind* table: title 302 texts (3 overflow, max 2.0 px: Launch review's three note titles, as P4), lane 14 (0), stat-number 8 (8 overflow, max 25.0 stored / 26.0 measured), stat-label 8 (7 overflow, max 3.0). Boxes changed: 15 of 343 (texts, lanes and stats; P4: 17 of 335 texts and lanes; P4.fix changed the compact names). Slowest assembly 33.2 ms (*Monthly planning board*).
- **Every stat overflow is a false one, downward only** (→ 0.0 everywhere): the `clipped` term reads `span.scrollHeight − span.clientHeight`, and a stat's number has `line-height: 1` (label 1.15) while Inter's content area is taller (ascent + descent about 1.1 to 1.2 em), so the span's scroll height exceeds its box by 15 to 26 px (number) and 1 to 3 px (label) though its `overflow` is `visible` and nothing is hidden. A text span of `SlotFace` has a larger line height, so P4 never met it. Left for the lead to decide (e.g. count a span's own scroll overflow only when its `overflow` is not `visible`); P5.7 must read stat rows with this in mind.
- No console errors.

**P5.4 follow-up: the overflow rule** (2026-12-18, same server and browser; lead's decision):

- The rule: scroll overflow of a span, or of an element up to its article, counts only on an axis where that element's computed `overflow-x` / `overflow-y` clips (not `visible`: "…" and line clamps count); where nothing clips, a text overflows by how far its drawn lines (the `Range` rects, design px) reach past the article's own box (border box), no longer past the room or the span's line box. Tolerance 1 px, as before. `DrawnText` gains `roomAt` (the room's top left in the article's box).
- Launch review's two-line note titles (P4: +2.0 px Inter, +5.0 px Lora), checked in the player on frame 2 before the change: the span is `overflow: visible`, `-webkit-line-clamp: none`, `text-wrap: balance`, a flex child of its article; `scrollHeight` 162 against `clientHeight` 160 (the glyphs below the two line boxes). The article clips (`overflow: hidden`) but scrolls nothing (`scrollHeight` 201 = `clientHeight` 201, the span 160 px tall in a 201.24 px article), and the word rects stay inside the article's box (about 20 px of the article's height above and below, as seen in the rail). Nothing is cut and nothing leaves the box, so under the new rule they are not overflows. P4's +2/+5 came from the span's own scroll overflow alone.
- `/lab/drift`, Inter: no overflowing text. *By kind*:

| Kind | Stored: texts | Stored: overflow | Stored: max px | Stored: mean slack | Measured: texts | Measured: overflow | Measured: max px | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|
| title | 302 | 0 | 0.0 | 375.5 | 302 | 0 | 0.0 | 375.3 |
| lane | 14 | 0 | 0.0 | 1346.5 | 14 | 0 | 0.0 | 1346.5 |
| stat-number | 8 | 0 | 0.0 | 189.1 | 8 | 0 | 0.0 | 188.1 |
| stat-label | 8 | 0 | 0.0 | 339.0 | 8 | 0 | 0.0 | 338.3 |

  *All*: 50 stills, 332 texts, 15 of 343 boxes changed, slowest assembly 26.7 ms (*Monthly planning board*), mean slack 411.0 stored / 410.8 measured. Before the change, on the same server: title 3 overflow (max 2.0), stat-number 8 (max 25.0 / 26.0), stat-label 7 (max 3.0), *A place with a route*'s stat 4 overflow (max 16.0).
- Lora, same run: no overflowing text either (*All*: 17 of 343 boxes changed), the note titles included.
- No console errors.

**P5.7** (2026-12-18, `next dev --port 3011` of this worktree, Chromium of the Browser pane): the player, *Quarterly results, v3 by hand* and *A place with a route, v3 by hand*, *Stored* and *Measured here*: every stat number and label lies inside its article (the drawn words are 5 to 105 px short of each side), none is cut; the type sizes differ by under 0.3% between the layouts (`+24%` 241.46 / 241.04 px). Nothing odd seen. Server stopped, tab closed.

## Risks and edge cases

- **The tabular rule over-measures.** Where a font's tabular digits are narrower than its widest proportional digit, a stat's measured box has slack (D2). P5.7 showed the rule also under-measures (Lora, Montserrat); P5.fix-tabular replaced it in the browser by tabular widths read from the DOM, and it remains only as the fallback without a DOM.
- **A frame value wider than `content.value`.** `StatFace` draws `value ?? content.value`; `measureStat` measures `content.value`. A count to a longer number on one frame can overflow in both layouts, as today. The drift check now shows it.
- **Fixed card variants.** `icon-left`, `icon-top`, `title-only`, `icon-title-body` and `stop` keep fixed part boxes; a long title in them is cut with "…" in both layouts. No v3 reference story uses them (panels instead); the gallery's older versions do. Their fit is P6 (overflow policy).
- **A wider list or group.** With a real measurer a list of long rows, or a group of long titles, is wider at its natural size, so its aspect changes and an area may draw it smaller. That is the intended outcome (no cut row); P6 decides heights and what happens when it no longer fits.
- **Stats beside each other.** `withSharedStatWidths` makes numbers of one entry one width with the measurer as it did with the estimate; the stage's `statFit` then gives them one type size, in each layout.
- **Contexts.** A stage rendered outside `StoryViewer` and `DriftStory` (gallery stills, judge stills, storyboard sheet, `/review/frames`) has no provider and fits stats with the estimate: right, since they draw stored projects. A new place that draws a measured project must add the provider.
- **More marked spans per article.** The drift check now reads every span an article owns; if an article ever held another article (nested elements), P4 could have read a child's text for its parent. P5.7 compares the counts with P4's.
- **Unknown styles elsewhere.** The validation fault covers what the model writes; the stage still draws an unknown style as a statement (`SlotFace`), so a project that slipped through draws without crashing.

## Deviations from the master plan

All approved by the product owner on 2026-12-18; the sizes left on the estimate (item 8) move to P6, they stay in scope.

1. **Seven steps instead of three.** Master P5.1 (stats) is split into P5.2 (the engine), P5.3 (the browser measurer, `StatFace`'s marks and the stat probes of `/lab/measure`) and P5.4 (the stage fits stats with the shown layout's measurer, the drift check reads stats). Master P5.2 is P5.5, master P5.3 is P5.6. Two steps are added: P5.1 writes golden numbers of the estimate over every stored project and script before any change (the proof that the estimate does not move), and P5.7 runs `/lab/measure` and `/lab/drift` and records them, as P3 and P4 did.
2. **Stats are text kinds.** The number and the label of a stat get rows in the text-style table (`stat-number`, `stat-label`), with a new field `numerals` (also on `MeasureStyle`); `TextKind` grows and `textKindOf`'s return type narrows to `'statement' | TextStyle`.
3. **Tabular digits in the canvas measurer.** A canvas cannot draw `tabular-nums`; the canvas measurer counts every digit as wide as the widest (D2). Not in the master plan; needed for `StatFace`'s numbers.
4. **The player's stage gets the measurer through a React context** (`StageMeasuringProvider`), set by `StoryViewer` and `DriftStory` from the shown layout. Elsewhere stages keep the estimate.
5. **The drift check reads stats and every marked span**, not only the first span of an article; `textBoxChanges` counts stats, so the switch's "text boxes differ" includes them.
6. **Styled-text natural sizes:** `title` and `caption` are at least as wide as their measured words, never narrower than the old 560; `body` keeps its fixed size until P6 (heights). This needs a new estimate rule `{ fixed }` and an `estimate` parameter on `measuredSize`.
7. **Diagrams:** the measurer goes to `itemSpec` and its helpers, not to `placeBody`, which measures no text. No reference story changes: every diagram item in the twelve is a panel.
8. **Left on the estimate on purpose:** the fixed card variants (no text measured; P6), `groupWidthFor`, `groupCell`, `stopNeed`, `chipWidth`, the chips of panels, maps and legends, `entrySize`, and the older verbs (ADR-009).
9. **P5.2 touches `apps/story`** (`measure-probes.ts`: its kinds exclude the stat kinds, so its `TextStyle` assignment still types).
10. **P5.4 follow-up, the drift overflow rule** (8c8a2dd, lead's decision): scroll overflow counts only on an axis where an element clips; where nothing clips, a text overflows by how far its drawn lines pass the article's own box (`DrawnText.roomAt`). It removed the false stat and note-title overflows (*Preview notes*, P5.4 follow-up).
11. **P5.5 changed `measure-seam.test.ts`**, a test file the step did not name: its case "keeps composites on the estimate" asserted the behaviour P5.5 replaces; it now checks that the estimate is unchanged (a measurer × 1) and that composites follow the measurer (× 2 is wider).
12. **P5.6 changed `bare-list.ts` and `composites-measured.test.ts`**, files of P5.5: a bare list's rows are measured at their `look.weight`, as the other composites are (a bold row was measured as regular), with a test for it.
13. **P5.fix-tabular** (75f9310, added after P5.7 showed the widest-digit rule under-measures Lora and Montserrat): `apps/story/src/lib/measure/tabular-widths.ts` reads each character's width under `tabular-nums` from hidden DOM spans, once per font and tabular weight after the faces load; the canvas measurer sums it for a tabular style (option `tabular`) and keeps the widest-digit rule without a DOM. D2 is changed by it.
14. **P5.fix moved the widest-digit fallback** (`widestDigitExtra`) from `canvas-measurer.ts` to `tabular-widths.ts`, so `canvas-measurer.ts` stays under its 140 lines (131).

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (2026-12-18)

0 blocking, 8 nits, all fixed in P5.fix; 1 plan item.

Nits:

1. **Tests that could not fail.** "composites: the estimate is unchanged" (`composites-measured.test.ts`), "is the estimate when the estimate is passed" (`areas-diagrams-measured.test.ts`) and "is the estimate without a measuring" (`place-size-measured.test.ts`) compared a call with `ESTIMATE_MEASURING` to the same call with the default, so a change of the estimate passed them, and bare lists had no other coverage. Fixed: literal numbers computed on `fe73d09` (the branch's base, in a scratch worktree) for `naturalSize` and `compositeLayout` of a group, a list, a bare list and a text card, for the four items of the plain-title diagram, and for `itemSpec` (title, stat) and `smallestScale`. A +1 px change of the bare list's `widthOf` now fails "a bare list".
2. **"stats in the shown layout"** (`story-viewer-layout.test.ts`) passed with a provider that always gives the estimate, since the measured boxes differ already. Fixed: a new case draws the same measured project in a viewer without an answer (its stage fits with the estimate) and expects a different number size from the measured layout's; it fails when `useStageMeasuring` returns the estimate.
3. **`drift-dom.ts` `clippedBy`** counted an article's scroll overflow for every span it owns, so a stat's label was blamed for its number. Fixed (option 1): the span's own scroll overflow still counts where the span clips; for each element above it up to the article, only how far the span's own word rects pass that element's padding box on a clipping axis. Dropping the article's term (option 2) was not taken: an element between the span and the article that clips would not be covered by the spill check against the article's box. New jsdom case: a two-span article where only the number overflows, the label fits; the case "counts what a clipping article cuts" now places the words past the article.
4. **`use-text-measurer.ts`** read the tabular table from the page inside `useMemo`, during render. Fixed: the table is read in the effect, when the load settles (or at once when the faces are already loaded), and kept in state with the font and load it belongs to; the memo only builds the measurer. New case: with a pending font set, `glyphWidths` is not called before the load settles, then once per font, never while rendering.
5. **`StatFace.tsx`** had no `'use client'` (it uses a hook). Added.
6. **Phase file**: D2 marked "changed in P5.fix-tabular"; deviations 10 to 14 added (the P5.4 drift-rule follow-up, P5.5's change to `measure-seam.test.ts`, P5.6's `bare-list.ts` look weight and test, P5.fix-tabular, the fallback moved).
7. **`AGENTS.md`**, row *Story text and fonts*: `tabular-widths.ts` and `tabular-widths.test.ts` added.
8. **Sizes**: `DriftStory` was 52 lines; the two drawn layouts moved to `useDrawnLayouts`, it is 48. `canvas-measurer.ts` was 145 lines; the widest-digit fallback moved to `tabular-widths.ts`, it is 131.

Plan item (moved by the lead to P6.4):

- **Group and list titles never widen their box.** A title band is as wide as the body or the rows, so a long title is cut. Probe "Everything the regional teams delivered this quarter": a title band of 720 px against 1003 px of measured title, and of 560 px against 1003 px.

Fix commit: P5.fix (`fix(story): P5 review findings (TM P5.fix)`).
