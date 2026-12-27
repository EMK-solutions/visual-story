# Text and fonts

**Status:** `InProgress` · Decision: [ADR-009](../../technical-architecture/adr-009-text-measure-and-fonts.md) (Proposed) · Plan: [text measure](./plans/text-measure/master-plan.md)

How the story engine knows how large a text is, and which font a project uses.

## Why

The engine places every element itself and stores the result as boxes. A text's box comes from an estimate of its width. With real measurements:

- an `auto` row or a panel is as high as its content;
- a text that does not fit is known, and shrinks, is cut to its lines or is reported to the model;
- an author's edit reflows the picture at once;
- other aspect ratios are not in this plan: a story per ratio comes later ([roadmap](./roadmap.md#text-measure-later)).

## Measurers

| Measurer | Where | Used by | Status |
|---|---|---|---|
| Estimate | everywhere | `estimateMeasurer`, today's numbers: the engine's default; the model's checks on the server; the older verbs | `Done` (today's numbers) |
| Browser | player, lab (`apps/story/src/lib/measure/`) | the player's Frame areas stories and the gallery's v3 versions (*Play*), laid out in the browser (`assembleFreeStory(…, { measurer, font })`); the stage's stats, fitted with the shown layout's measurer; the drift check; live text edits (P7) | `Done` (P3: the measurer; P4: layout and drift check; P5: composites; P6: heights and overflow) |
| Server | Node | the model's checks, runners, export, with the same font files | `ToDo` (roadmap) |

The estimate was tuned on Segoe UI. The cut-offs found under Inter are listed in [P1-fonts.md](plans/text-measure/P1-fonts.md#cut-offs-under-inter) and are fixed by the measurer (P2 to P5), not by retuning.

## Project fonts

A project picks its font by `Theme.font`, an id from the catalogue. Fonts are self-hosted (`@fontsource-variable/*`), never loaded from Google's servers. The default is Inter.

| Kind | Fonts (id) |
|---|---|
| Sans | Inter (`inter`, default), Roboto (`roboto`), Open Sans (`open-sans`), Source Sans 3 (`source-sans-3`), IBM Plex Sans (`ibm-plex-sans`), Manrope (`manrope`), Noto Sans (`noto-sans`) |
| Display | Montserrat (`montserrat`), Nunito (`nunito`) |
| Serif | Source Serif 4 (`source-serif-4`), Lora (`lora`) |
| Mono | JetBrains Mono (`jetbrains-mono`) |

All are variable and cover Latin and Cyrillic. Later: a heading font and a body font as a pair, and fonts a user uploads.

### How fonts load

`apps/story/src/app/project-fonts.ts` imports all twelve packages' CSS once, from the root layout. Each package declares `@font-face` rules only (one per script, with `unicode-range`, `font-display: swap`), so the browser downloads a `.woff2` only when the page draws that family in that script; Next serves the files from `/_next/static/media/`, never from Google. The stage sets `font-family` from `fontOf(project.theme)` on its root, the app's own UI uses Inter; judge stills wait for `document.fonts.ready`. `useTextMeasurer(fontId, sample)` loads the font's faces for the scripts in `sample` at every weight the stage draws (`document.fonts.load`), and gives the estimate until they are loaded.

Weights the stage draws (the weights of texts live in `packages/story-core/src/text-styles.ts`: `TEXT_STYLES`, `textWeight`; see [Text styles](#text-styles)):

| Weight | Where |
|---|---|
| 400 | body texts and any text that sets none |
| 450 | texts with `look.weight: 'regular'` |
| 500 | captions (`style: 'caption'`) |
| 600 | stat labels, legend labels |
| 650 | statements, shape labels, lane titles, icon-label labels |
| 700 | titles, headings, chips, `LabelGhost`, the legend title |
| 750 | texts with `look.weight: 'bold'`, stat numbers |

All twelve fonts cover 400 to 700; IBM Plex Sans and Lora draw 750 as 700 (`drawnWeight`).

## Text styles

`packages/story-core/src/text-styles.ts` holds one table of the text kinds the stage draws. The renderer (`SlotFace.tsx`, `LabelGhost.tsx`) and the engine's checks (`free/still-faults.ts`) read the same values, so the two cannot drift apart. A "box" size follows the height of its box: `textFont(height, lines) = height × 0.52 / (lines === 2 ? 1.5 : 1)`, which `Stage.tsx` sets as the font size of every text but `body`.

| Kind | Drawn for | Font size | Weight | `look.weight` regular / bold | Letter spacing | Padding | Line height | One line |
|---|---|---|---|---|---|---|---|---|
| `statement` | `text` without `style` | box (`textFont`) | 650 | 450 / 750 | 0 | none drawn | 1.15 | may wrap; two lines: `text-wrap: balance` |
| `title` | `text`, `style: 'title'` | box (`textFont`) | 700 | 450 / 750 | 0 | `0.12em` above and below a one-line text (`DESCENDERS`) | 1.15 | cut with "…" (`nowrap`); two lines: balance |
| `caption` | `text`, `style: 'caption'` | box (`textFont`) | 500 | 450 / 750 | 0 | as `title` | 1.15 | as `title` |
| `body` | `text`, `style: 'body'` | 30 px, fixed | 400 | not applied | 0 | none | 1.35 | wraps; its height: its wrapped lines × 40.5 with a real measurer (P6), fixed with the estimate |
| `lane` | a lane's title | 40 px, fixed | 650 | not applied | 0 | 36 px from the lane's corner | 1.2 (CSS `normal`) | wraps |
| `stat-number` | the number of a `stat` with `sizedBy: 'box'` | 150 px at natural size (the type scales with the stat, `statFit`) | 750 | not applied | 0 | `STAT_SIDE` (56 px) each side, × the stat's scale | 1 | `nowrap` |
| `stat-label` | the label under that number | 56 px at natural size (scales as the number) | 600 | not applied | 0 | as `stat-number` | 1.15 | `nowrap`; a label of two lines is split by the engine (`labelLines`) |

Every row also says how its digits are drawn (`numerals`): `tabular` for `stat-number` (CSS `font-variant-numeric: tabular-nums`, every digit as wide, so a counting number does not move), `proportional` for every other kind. `MeasureStyle` carries it, so a real measurer can count tabular digits; the estimate ignores it. `textKindOf` never returns a stat kind (a `text` with `style: 'stat-number'` is a statement): the stat kinds are drawn only by `StatFace`.

The statement's estimate room (0.4 × the box height) is not drawn padding: it belongs to the estimate, not to the table.

Left for later (drawn, but not measured on the areas path yet; they keep their constants where they are): the shape label (`Stage.tsx`), chips (`ChipFace.tsx`), stats without `sizedBy` (the fixed branch of `StatFace.tsx`), the older kinds `copy`, `chapter`, `detail` and icon labels, legend texts (`LegendFace`). They join the table when they are measured.

## The measurer seam

`packages/story-core/src/measure.ts` defines how the engine asks for the size of a text:

- **`TextMeasurer`**: `lineWidth(text, style)` (the width of the box one line needs: the words as drawn plus `style.room`), `wrap(text, style, maxWidth, maxLines?)` (the words broken into lines) and an `id` (`estimate` or `canvas`). Synchronous: the same answer for the same arguments.
- **`MeasureStyle`**: a text style resolved for one text (`measureStyle(kind, font, { box, look }, rule)`): kind, font, font size (from the box through `textFont`, or the kind's fixed size), the weight the font draws (`drawnWeight`), letter spacing and line height from `TEXT_STYLES`, and `room`: the side room the estimate's `glyphs` and `letters` rules hold (`STATEMENT_PADDING × box`, 0.4 × the box height in all) and 0 under `{ slack }`. The estimate ignores `room`, its formulas already include it; a real measurer adds it in `lineWidth` and rounds up, never in `wrap`.
- **`Measuring`**: the measurer and the project's font (`measuringFor(theme, measurer?)`: `fontOf(theme)`, Inter when omitted or unknown). It is passed in, never global; `ESTIMATE_MEASURING` (the estimate in Inter) is the default.
- **`estimateMeasurer`** gives today's numbers exactly. Today's call sites estimate one text in different ways, so each keeps its own rule (`EstimateRule`, read only by the estimate): `glyphs` (`textWidth`: letters × an average glyph, with room), `letters` (`letterWidth`: the larger of that and the letter table with 4% slack), `{ slack }` (the letter table × the font size × the slack; with `font: 'box'` the font size is `textFont(box)` whatever the kind, as the compact look and the cut-off check measured a `body` text before the measurer), `{ fixed }` (a fixed width whatever the words, with the room of `letters` for a real measurer: the natural width of a styled text). The slack is the estimate's own allowance; a real measurer ignores it and gives the words alone. Room a layout wants with every measurer is `room` (rules `glyphs`, `letters` and `{ fixed }`) or a factor the caller applies to `lineWidth`'s answer (the compact look's 8%). It calls the very primitives the old call sites called, in the same order, so the result is the same number, not a close one. It ignores the font and the weight. `measuredWidth` and `measuredSize` are what `textWidth` and `textSize` give under the estimate (`measuredSize` takes the rule as its last argument, `letters` by default).
- **`wrapText`** breaks lines greedily for every measurer: white space collapses; a line may end after a space or after a hyphen between two letters (`3-4` does not break); a word wider than the line stays whole and the text `overflows`; lines past `maxLines` are dropped (no "…") and the text overflows. Height: lines × font size × line height.

**Where the measurer goes.** The layout of pictures with areas takes a `Measuring` through its input objects; each function resolves the default (`ESTIMATE_MEASURING`) once and passes it on:

- `expandFreeScene(scene, { measuring })` (a free scene, its free `arrange` helper and its pictures with areas);
- `PictureContext.measuring` (`resolvePicture`): the needs of `auto` tracks, the contents placed in leaves, the compact look of panels and the size of corner pins;
- `NeedsInput.measuring` (`contentNeeds`): a text needs one line of the role's height, measured;
- `PlaceInput.measuring` (`placeContents`): a text alone in a leaf (`loneTextBox`) and texts in cells (`arranged`, `naturalSize`);
- `compactSize`, `compactChildren`: the label of a compact panel, measured as the cut-off check measures it (`{ slack: 1 }`), then given 8% room by the caller, with every measurer (TM P4.fix);
- `assembleFreeStory(answer, segments, id, { measurer, font })`: the layout and the checks of an answer measure with `measurer` (the estimate by default) in `font` (Inter by default). When `font` is given (a catalogue id; anything else counts as none), the assembled project's `theme.font` is set to it (the palette kept), so the player draws the font the layout was measured in; without it the project has no `theme.font`;
- stats that follow their box (`sizedBy: 'box'`): `measureStat(content, measuring?)`, `statFit(content, width, height, measuring?)` and `withSharedStatWidths(elements, snapshots, measuring?)` (called by `expandFreeScene` with its measuring), and `naturalSize`'s stat branch. The number (at its final value) and the label are measured as the kinds `stat-number` and `stat-label` without room (rules `{ slack: 1.1 }` and `{ slack: 1.05 }`, the estimate's numbers of before); the room beside the words is `2 × STAT_SIDE` with every measurer, the padding `StatFace` draws. The stage's `StatFace` fits a stat's type with the measuring of the layout it draws (see *Layout in the browser*);
- the checks of a free answer: `freeFaults(…, measurer?)`, `designFaults(project, compact?, measurer?)` (the width a one-line text needs, for the cut-off fault; a text up to `CUT_TOLERANCE` = 1 px wider than its box as seen is not cut, as a real measurer rounds up at the seen height) and `stillFaults(project, measurer?)`, `textOverlapFaults(project, measurer?)` (a lane's title), each in the project's font (`measuringFor(project.theme, measurer)`);
- composites (TM P5.5): `naturalSize(element, elements, measuring?)` passes its measuring down the whole tree, through `compositeLayout(parent, elements, width?, measuring?)`, `childLayout(…, measuring?)` and `withChildren(…, measuring?)` (called by `expandFreeScene` with its measuring) and `bareListLayout(…, measuring?)`. Groups (their children and the title beside an icon), lists (their rows), bare lists (label and points) and text cards (label and caption) measure their texts with `measuredSize` (rule `letters`, room `STATEMENT_PADDING × box`) in the kind of the text (`textKindOf`: `statement` for an unstyled label). The fixed card variants (`icon-left`, `icon-top`, `title-only`, `icon-title-body`, `stop`) keep their part boxes and widen to their measured words (TM P6.6, below);
- styled texts (TM P5.5): the natural size of a `title` or a `caption` is at least as wide as its measured words (one line, or the wider of two), with `STATEMENT_PADDING × box` beside them, and never narrower than the old 560 (rule `{ fixed: 560 }`, so the estimate gives 560 as before). A `body` is 560 wide; its height comes from its lines with a real measurer (below, TM P6.1), 120 with the estimate. A list of long rows is then wider instead of cutting them;
- a text with a style the engine does not know (a model's `'heading'`) is sized as a statement wherever the expansion meets it (a panel, an arranged row); nothing throws, and `validateProject` reports `content.style: Invalid option`, which the assembly returns as a fault.

**Heights from content (TM P6).** `packages/story-core/src/text-lines.ts` holds the lines of a text: a `body` is drawn at 30 px with a line height of 1.35 (or its `lineHeight`) across its whole box, so its height at a width is its wrapped lines × `bodyLine` (40.5 with no keyword), wrapped with `bodyStyle(font)` (rule `{ slack: 1 }`, no room) by `bodyHeight`; `bodyLines(height)` is how many whole lines a box holds: a line counts when its letters fit, so a box may be 2.25 lower than its lines × 40.5 (the space under the last line's letters, (40.5 − 1.2 × 30) / 2; a box 120 high holds 3 lines, TM P6.fix). `hasContentHeights(measuring)` says whether a body takes its height from its lines: with a real measurer (any measurer but `estimateMeasurer`, as `cutTolerance` tells them apart). Then a body alone in a leaf (`loneTextBox`) takes the leaf's width and its wrapped height, centred; a body in an arranged cell (`arranged`) takes the cell's width and its wrapped height, placed by `align` (`fit: 'fill'` still takes the whole cell); its natural size (`naturalSize`) is 560 × its wrapped height at 560; `auto` rows and columns ask a body's wrapped height at the width its cell gets (`areas/needs.ts`), and its one-line width, at most 560, on the width axis. A body alone in an area takes its wrapped height with every measurer, the server's estimate too (product owner, 2026-12-19); elsewhere the estimate keeps today's heights (the natural 560 × 120 scaled into a cell). A body is not judged too small by its box: its letters are 30 px whatever the box. A body placed by `free` shares or in a panel keeps the model's box.

**Cards, groups and lists widen to their words** (TM P6.6, `verbs/card-widths.ts`). `partWords(part, lineBox, measuring)` is the width the words of a card's title or caption need at the box of one line, measured with the rule `{ fixed: 0 }`: 0 under the estimate, the words + 0.4 × the line box with a real measurer; `widened(today, words, beside)` keeps today's width unless the measured words and what stands beside them need more. So with the estimate every card is as wide as before (the golden test pins it), and with a real measurer `icon-left`, `title-only`, `icon-top`, `icon-title-body` and `stop` (`stopLayout(…, measuring)`) widen to their title or caption; the bodies of `icon-top` and `icon-title-body` take their wrapped height (`bodyHeight`) and the card grows by the difference. `groupLayout` and `listLayout` widen their body to the measured title (`TITLE_BAND`), beside the icon of a group.

**Preset chips** (TM P6.7, `free/panel.ts`): the status chip and the plan badge of a panel preset are `CHIP_SIDE` (60) + their words, measured as a title at `CHIP_LINE_BOX` (50, so the type is the chip's 26 px, `CHIP_FONT_SIZE`) with the rule `{ fixed: letters × perLetter }`: under the estimate exactly `60 + n × 26` (status) and `60 + n × 22` (badge) as before, with a real measurer their words. `expandPanels(written, measuring)` gets the measuring from `expandedElements` and `expandFreeScene`.

**Diagrams** (TM P5.6): a diagram in an area measures its items through `itemSpec(draft, id, form, unit, measuring)` and `smallestScale(…, measuring)` (`verbs/place-size.ts`): a title or statement item is as wide as its measured words, a stat by `measureStat`, a composite by `naturalSize` and `compositeLayout`. `DiagramInput.measuring` carries the scene's measuring from `areas/contents.ts`; a panel item keeps its own size. A bare list measures its rows at their `look.weight`, as the other composites do.

**Still on the estimate** (TM P6, D9; approved by the product owner on 2026-12-19): `groupWidthFor`, `groupCell` (`spec-fit.ts`), `stopNeed` (`spec-stop.ts`, `layouts/entries/timeline.ts`), `chipWidth` (`card-marks.ts`: `spec-content.ts`, `spec-peers.ts`), `entrySize` (`verbs/common.ts`: `focus`, `regroup`), map labels (`markerLabel`, `regionLayout`, `regionNameFont`, `labelBlock`) and legends (`legendLayout`, `legendSize`). They are reached only from spec v2, the story-script verbs and the map verbs, which run on the server with the estimate; no v3 answer reaches them and the browser lays out only v3 answers, so measuring them would change nothing anyone sees until those paths get a measurer (roadmap: *Older verbs on the measurer*). The older verbs themselves (`place`, spec v2, mixed mode's `assembleFreeScene`) call `itemSpec` and the rest without a measuring. Under the estimate a body's height also stays as before in cells, at its natural size and in cards (a lone body takes its wrapped height with the estimate too, P6.2b).

## Overflow

What happens when a text does not fit its box (TM P6). The checks run with every measurer, in the project's font: on the server with the estimate (what the model is told), in the browser with the measured layout (the inspector).

**The shared cut measure** lives in `packages/story-core/src/text-lines.ts`, so the checks and the shrink (P6.4) use one function: `oneLineNeed` (the width a one-line text needs at its box height, rule `labelRule(kind)`: the letter table at the box's font, a caption with the slack `CAPTION_LETTERS` 0.94), `twoLineFits` (whether two lines hold a text at its box: `wrap` at the box of one line, at most two lines), `labelFits` (either, by `lines`; a body and a non-text always fit) and `cutTolerance` (1 px for a real measurer, 0 for the estimate, P4.fix).

**The faults** (a model reads them; `free/still-faults.ts` and `free/design-faults.ts`):

| Fault | Where | Wording |
|---|---|---|
| One-line text cut | key pictures, as seen (`sizeFaults`, `design-faults.ts`) | `Picture "<title>": text cut off with "…": "<id>" (<width>) (the width it needs at its height). Make its box that wide, lower its box, or say it in fewer words.` On a panel it adds how to let the panel grow; on a panel drawn small, to shorten the first text (TM P8.10). |
| Two-line text that needs a third line | every still, key and interim, world boxes (`twoLineFaults`); one fault per still, the texts in element order | `Picture "<title>": text cut off after two lines: "a", "b". Make its box wider, lower its box, or say it in fewer words.` |
| Body longer than its box | once per body, at its resting box (`bodyCutFaults`) | `Picture "<title>": body text longer than its box, <fits> of its <lines> lines fit: "<id>". Give its box more height or width (a body keeps its letter size), or say it in fewer words.` On a panel it adds the types that grow for a body (TM P8.10). |

A text counts as seen in a still when its world box has an opacity above 0.001 and a width and height. The **resting box** of a body is its world box in the first snapshot (in story order) that shows it, as the stage's `restingBoxes`: the stage draws a body at that box and scales it, so its lines are the same in every still and it gets one fault, never one per still. `<lines>` are its wrapped lines at the resting width (`wrappedBodyLines`), `<fits>` the lines its resting height holds (`bodyLines`, 0 for a box lower than one line). `stillFaults` lists camera shape, text overlap, two-line cuts and body cuts, in that order.

**The stage clamps cut texts** (TM P6.5, `SlotFace.tsx`). A `body` with a box shows the lines its box holds and then "…" (`-webkit-line-clamp: max(1, bodyLines(height))`, so a box lower than one line still shows its first line, clipped by the article); a two-line title, caption or statement shows two lines and then "…" (`-webkit-line-clamp: 2`, `text-wrap: balance` kept). The two-line clamp has `padding: 0.12em 0` for the descenders of its second line and takes it back with `margin: -0.12em 0`, so its lines stay where they were (without it, the clamp clipped the descenders of *Launch review*'s note titles by 2 px). A text with a halo (map names) is not clamped: `overflow: hidden` would cut its halo. The stage and the body fault count the same lines (`bodyLines` from `@visual-flow/story-core`), and the drift check counts a clamped text as overflowing, as the faults do.

### The policy by role (TM P6.4)

The product owner's answer A: titles and labels shrink down to a minimum size, a body is cut to its lines, everything else gets a fault, and the model learns about every cut.

| Text | When its words do not fit | Past the limit |
|---|---|---|
| A text alone in a leaf (a `header` title, a title card, any lone text but a body) | Shrinks to fit its width, as before (`loneTextBox`) | Never below its role's floor as seen (`minTextHeight`: 80, 56 in a footer; × `unit`); it keeps the floor, is cut with "…" and the one-line cut fault names it. An `auto` row needs at least the floor (`contentNeeds`) |
| A label in a panel (a one- or two-line title, caption or statement placed by panel units) | Shrinks in steps of 5% (`SHRINK_STEP`) of its box, down to whichever is larger: 70% of its box (`SHRINK_FLOOR`, 56 / 80) or the panel label's readable height, 56 as seen through the snapshot's camera (`DESIGN_LIMITS.panelTextHeight`; `leastShare`, `labelShare`, `shrunkLabels`). A label whose box is seen below 56 already does not shrink, and keeps the "too small" fault (product owner, "never below readable", TM P6.fix) | Cut with "…" and faulted, never called too small for its shrink (one line: the cut fault; two lines: `twoLineFaults`) |
| `body` | Never shrunk (its letter size is fixed) | Cut to the lines its box holds, `bodyCutFaults` |
| Anything else (texts at the model's `states`, in arranged cells, card parts) | No shrink | The faults above |

**How a text shrinks.** The type of a title, caption or statement follows its box height, so shrinking is a lower box, the width kept, about its middle: `{ y: y + height × (1 − share) / 2, height: height × share }`. `areas/overflow.ts` writes it into the snapshot states (`free/helpers.ts` `placed`, in every snapshot, key and interim, whatever the opacity); the stage draws it as any box. A share from the world box applies to the panel fraction alike. The shrink uses `labelFits`, the cut check's own measure with its tolerance, so a label that shrank never gets a cut fault, and one at its least share that still does not fit does. The seen scale comes from the written `camera` (1920 / its width; 1 without one), as the areas read it, of a key snapshot: key frames decide (product owner, TM P6.fix2). An interim snapshot takes the scale of the key snapshot before it in the written order (else the first key after it; its own when the scene has no key), and the steps of a `reveal` share their snapshot's camera, so a label keeps the size its key frame gives it; between key frames whose cameras need different sizes, it changes size smoothly during the move (the timeline moves its box as any other). The tolerance of the shrink is the cut tolerance in world units, while the one-line cut check allows 1 px as seen: they differ by less than a pixel for a real measurer while the camera shows the world at less than twice its size (see the phase file's *Risks*).

**What the model is told.** The faults reach it through `freeFaults` on the server (estimate), and the inspector shows the measured layout's faults in the browser. The v3 guide (`apps/story/mixed/v3/core.md`) states the least readable size of a lone text (80 high as seen, 56 in a footer) under *What a leaf holds*, and the rest in *Panels*, *Words that do not fit*: a title or label in a panel is drawn smaller down to 70% of its box and never below 56 high, then cut with "…"; a body in a panel shows the lines that fit, then "…"; a `badge`, `note`, `card` or `bar` (or `"hug"`) grows first; the checks name every cut.

## Labels, line height and fit

Decided in [ADR-011](../../technical-architecture/adr-011-templates-variants-text-fit.md); plan [templates and text](./plans/templates-and-text/master-plan.md).

### Labels

A label is a text child of a panel (card) in one of the styles `title`, `caption` or `statement` (`isLabel`, `areas/overflow.ts`).

- Its box is fixed: the template or panel sets it, and it never grows.
- Its font size is never written down. It follows the box height: 0.52 x height for one line, divided by 1.5 for `lines: 2` (by 1.5 × L / 1.15 with a `lineHeight` of multiple L, `twoLineBox`; `textFont`, `text-styles.ts`).
- `lines` is 1 (the default) or 2. With 2, the words wrap, the lines are balanced, and anything past the second line is cut with "...".
- When the words do not fit, the engine lowers the box about its middle in 5% steps, down to 70% (never below 56 px as seen; `shrunkLabels`); copies of one template part take one size (`fit`). A lower box means a smaller font. Past 70% the words are cut and a check names the text.
- A card can hold several labels: in a step card, "04" is a `caption` label and "Team session" is a `title` label.
- `body` text has a fixed size (30) and never shrinks.

### `lineHeight` — `Done` (TT P2)

A text's `lineHeight` takes only the Tailwind `leading-*` keywords:

| Keyword | Multiple of the font size |
|---|---|
| `none` | 1 |
| `tight` | 1.25 |
| `snug` | 1.375 |
| `normal` | 1.5 |
| `relaxed` | 1.625 |
| `loose` | 2 |

There is no custom number. **Legacy rule:** with no value a style keeps its own spacing (1.15 for box-scaled text, 1.35 for `body`), so no existing story changes. The rule lives in the engine and these docs only; the guide lists the six keywords and never says to leave the field out. Editing it by hand in the inspector is a later plan.

**The rule (built, TT P2.2).** Let L be the keyword's multiple.

- *Two lines in a fixed box* (`lines: 2`): the font is `0.52 × height / (1.5 × L / 1.15)`. The two lines always fill the same share of the box, so a larger line height means smaller letters and a smaller one larger letters. Letters against today's: `none` 1.15, `tight` 0.92, `snug` 0.836, `normal` 0.767, `relaxed` 0.708, `loose` 0.575. With no value the numbers are exactly today's.
- *Two-line boxes the engine sizes* (natural size, `auto` tracks, a lone text in a leaf, titles of cards except those of an `icon-top` card, which keeps the legacy two-line box): the box grows instead, by `twoLineBox(keyword)`, so the letters stay.
- *One line*: the font does not depend on the keyword; the line is centred in its box.
- *Body*: the letters stay 30 px; one line is `30 × L` high (`bodyLine`), so the same words need more height.
- *Readable-size checks* judge a two-line text by its letters: `readableHeight`.

The guide teaches it in `apps/story/mixed/v3/core.md`, *Line height* (the storyboard guide carries it through the overlay). Editing it by hand is a later plan.

### `fit` — `Done` (TT P3)

`fit` on a text says how its label fits when the words do not:

- `shrink`: each label on its own (today's rule).
- `same`: all copies of one template part (`template.id` + `part`) in a snapshot share one size as seen. Each copy first works out its own share with its own `lines`; the group's size is the smallest box height × share among them (in the world, so as seen in that picture), and every copy takes it. A copy drawn larger is lowered to it even when its words fit, never below 56 as seen; a copy whose words need less keeps its own (70% floor, then "..."). The default for labels of template copies. Until the TT test round (2026-12-21) the copies shared one share of their own box, so a larger card had larger words.
- `none`: full size always, cut with "...".

Labels that are not template copies default to `shrink`. `lines` works with any fit. A box that grows with its words is in the [roadmap](./roadmap.md).

**The rule (built, TT P3.3; `labelFit`, `fitGroup`, `shrunkLabels` in `areas/overflow.ts`).**

- Each label first works out its own share of its box, as `shrink` does: measured with its own `lines` and `lineHeight`, in 5% steps, down to its own floor (70%, and 56 as seen in its key frame, judged on its letters).
- The `same` labels of one template part in a snapshot form a group (`fitGroup`: the template's id and the part). The group's size is the smallest world height × share among them; each takes that size (`size / height` of its own box), but never less than 56 as seen (`readableShare`) and never more than its own share.
- A `none` label is never lowered and does not lower the others; a `shrink` label keeps its own share and stays out of any group.
- Groups are made per snapshot. The children of panels drawn compact in that picture form groups of their own. Every copy placed in the picture counts, seen or not (one waiting for its step, one at opacity 0), so the size holds across the steps of a picture (except a `reveal` with `"reflow": true`, whose step pictures place only the copies that have arrived).
- A `same` text without a template acts as `shrink` (a group of one).
- `fit` is for labels in panels. A text alone in an area keeps its own rule (`loneTextBox`).
- The cut checks do not change: a `same` label is never above its own share (it can only get the same or a lower box), so words that fit alone still fit; a `none` label that does not fit is cut and faulted.
- A text fit written on the element instead of its content is a fault: `"fit" belongs inside "content"` (`free/fields.ts`). The element's own `fit` (`scale`, `reflow`: how the renderer paints a moving element) is another field and stays allowed.

The guide teaches it in `apps/story/mixed/v3/core.md`, *Labels of copies* (under *Templates*, with a two-line step card); both the v3 and the storyboard guide carry it.

## Panel types and size

Every panel of a spec v3 answer names its `type`; the type and the cell its area gives it decide how large it is on screen (TM P8, [P8-panel-size.md](plans/text-measure/P8-panel-size.md)). A panel's `width` and `height` are its **units**: the space its children's boxes are written in, and its shape, never its size on screen. The guide teaches it in *Panels* ([core.md](../../../apps/story/mixed/v3/core.md)).

| Type | For | Width in its cell | Height in its cell | Grows for | Paper |
|---|---|---|---|---|---|
| `card` | an item among others: an icon with its name, a person, a step, a topic | the cell in a spread row, column or grid, else its shape | the cell across a spread row or in a grid, else its shape | a body (height) | dark |
| `tile` | a number or one key fact | its shape | its shape | — | dark |
| `bar` | a strip across its area: an agenda line, a row of a list read left to right | the cell | its shape | a body (height) | dark |
| `note` | a block of running text, a body | the cell in a spread line, else its shape | its shape | a body (height) | light |
| `badge` | a short tag: a year, a status, one or two words | its shape | its shape | its label (width) | dark |
| `generic` | anything else | the cell in a spread line, else its shape | the same | — | light |

- **The default is the grid and flex model of CSS.** In a row, column or grid that spreads its cells (no `align`, or `spread`), a panel takes its cell's share along the line and fills across it; packed at one end, in `center` and alone, it keeps its shape. The type refines this per axis. The table is one constant, `PANEL_TYPES` (`free/panel-types.ts`), and one code path (`plannedBox`, `free/panel-size.ts`).
- **The cell** is the leaf for `center` (or its `size` share), one equal cell of a `row`, `column`, `grid` or `stack`. A panel placed by its own box (`free`, `slots`, a diagram, `states`, a box in a parent panel) takes that box whatever its type. `fit` no longer applies to panels.
- **`sizing`** overrides the type per axis: `"shape"`, `"fill"`, a share of the cell from 0.1 to 1, or `"hug"` (its shape, longer when its words need it, up to the cell). `"match": "<name>"` gives panels that one picture's `contents` places with the same name one width and height: the largest, but no larger than the smallest cell (`areas/panel-match.ts`).
- **In an `auto` track a growing panel grows longer** (fit-content, product owner 2026-12-19, TM P8.fix X1): the track gives it the room its words ask for, and the panel takes its scale from that grown size, so its letters keep their size and its name or body fits; it is not scaled up as a whole. A badge in an `auto` column gets longer; a note in an `auto` row gets taller. Two limits (TM P8.fix2): an `auto` track is at most half its area (`AUTO_MOST`), and when its cell does not hold the grown length at the scale its other axis gives (at most the unit the track was measured at), the panel takes the plain rule instead, the scale of its units in the cell, and grows only up to the cell, so a capped row does not scale a note down and cut its body; and a panel on its grown size takes at most the unit the track was measured at, its letters no larger than its units give them on screen, wherever it lies in the track (TM P8.fix3); the panels of one entry that grow there share one scale, the smallest any of them takes alone (`fitContentScale`), so a short badge beside a grown one keeps its letter size, and `match` applies after that. A panel that does not grow in the track (a `tile`) is as large as its cell allows, as in any cell. A track that is not `auto` stops a growing panel at its cell. The first picture that decides a body's height is laid out again with that height, so two equal pictures are equal (B4).
- **A type per picture**: a snapshot's `types` (`{ "audience": "bar" }`) draws a panel as another type from that picture on, as `texts` does. It changes sizing only; the paper stays the element's.
- **The children keep their size** when the panel's box has another shape than its units (`spreadPlaces`): on an axis where none of them can take room, they keep their places, centred; otherwise each keeps its distance to the side it is near (left, middle, right third). Texts take the new room on their width, a body on both; panels and shapes inside grow, but a circle stays round; icons, figures, drawings keep their size (`child-stretch.ts`). **Also mid-move** (TM P8.fix B1, P8.fix2): while a panel moves, a child keeps its length on each axis where it would on a stretched panel (an icon on both, a text that is not a body on its height): its length there blends between its two ends on its panel's clock, where its panel is seen for a panel anchored to the view, and its centre rides the panel (`nesting.ts`). A title never swells past its two heights, and an icon stays square all the way. Panels are therefore left out of the shape check between key pictures; cards keep it.
- **Growing works with every measurer, the estimate included**, so the server's stored layout and faults agree with the browser's. On width, a panel grows for its one-line labels (`badge`, `"hug"`); on height, for its bodies (`card`, `bar`, `note`, `"hug"`), decided by the first **key** picture that places it (key frames decide, TM P8.fix X2; an interim picture before it takes the key's height) and kept after, as the stage keeps a body's lines from its resting box. A decided height is the panel's least height whatever type a later picture draws it as (B5): a note drawn as a `tile` stays tall enough for its body.
- **The compact look stays in its cell** (`compactBoxes`, `compactPlacesIn`, `areas/compact.ts`): a panel drawn small is one row 110 high when its cell holds it, else the cell's height; at most the cell's width. A long first text is drawn smaller to 56 as seen, then cut with "…": *Launch review* with `audience` renamed "Audience and partners" keeps its panel 378 × 110 in `nav`, its icon 78, and gets one fault (the cut) instead of two.
- **The checks say how** to make a panel larger: a larger cell (a larger area, fewer panels beside it, a closer camera) or a taller box in the units. A cut label points at `hug` or `badge`, a cut body at `card`, `bar` and `note` (the names come from `PANEL_TYPES`), but only for a panel whose box in that picture is shorter than its cell on that axis and that does not grow on it already (`roomToGrow`, `ExpandedScene.room`, TM P8.fix B2). Otherwise a cut body gets a larger cell (its letters keep their size), and a cut label, whose letters follow its panel so that a larger cell of the same shape scales its need and its room together, gets a lower or wider box in the panel's units, or fewer words; a wider cell of the same height only for a panel whose box is wider for its height than its units, as its width then follows its cell (TM P8.fix2). A panel placed by its own box (a box in `states` too) is told of a box: wider for its height for a label, larger for a body; one a diagram places, whose box the diagram sets in the shape of its units, only of its text's box in the units or fewer words. A text on a panel gets only its panel's sentence, in the panel's units, not the generic one (TM P8.fix3). A label on any panel, light ones included, is checked against 56. "Compact panels" are "panels drawn small" in the faults. A panel `width` or `height` that is not a positive number is a fault in spec v3 that points at `"sizing": { "width": "hug" }` (B3); mixed mode, whose guide teaches no `sizing`, reads it as the preset's size, as before P8.
- **Mixed mode** (`assembleFreeScene`) and the storyboard studio's key frames (`assembleKeyFrames`) read a missing type as `generic`; spec v3 (`assembleFreeStory`) requires it.

## The browser measurer

`apps/story/src/lib/measure/canvas-measurer.ts`: `createCanvasMeasurer()` is a `TextMeasurer` with id `canvas`. It measures each line with canvas `measureText`, in the CSS font of its `MeasureStyle`:

- **Canvas**: an `OffscreenCanvas` by default, the element canvas (`document.createElement('canvas')`) on request; without `OffscreenCanvas` it falls back to the element canvas, and `canvasBackend` names which one is used. The canvas call is passed in (`TextWidthFn`), so tests use a fake; no canvas is made at import or when the measurer is created, only at the first non-empty measurement.
- **Font string**: `<weight> <size>px <font stack>`, weight already the one the font draws. The fonts are variable with the weight axis only, so the weight in the string selects it.
- **White space** collapses as CSS does (runs of space, tab and line breaks become one space, none at either end; no-break spaces stay). **Letter spacing** is added by hand per code point.
- **Tabular digits** (TM P5, P5.fix-tabular): a canvas has no `font-variant-numeric`, so it measures proportional glyphs while `StatFace` draws a stat's number with `tabular-nums`. Under `tabular-nums` a font draws other glyphs than the proportional ones: its tabular digits can be wider than every proportional digit (Lora 0.65 em against at most 0.636, Montserrat 0.70 against 0.695), it can swap the separators and signs too (Lora widens `,` `.` `$` `+` and the space, from 0.26 to 0.60 em, and narrows `%`; Inter narrows `,` `.` `+`), and tabular glyphs are not kerned while proportional figures are (Inter kerns `1,`, Manrope `11`). So `useTextMeasurer`, once the faces are loaded, reads the width of every character of `TABULAR_PROBE_CHARS` (the digits, the separators, signs, currency signs, `%` and the spaces) with `tabular-nums` from hidden DOM spans at 100 px, once per font and tabular weight (`readTabularWidths`, `tabular-widths.ts`; one layout for all spans), and gives the table to the canvas measurer (`tabular` option; `/lab/measure` does the same). For a style with `numerals: 'tabular'`, `wordsWidth` then sums each probe character's tabular width (ems × size) and measures the runs of other characters (letters such as ` px`) on the canvas; the measurer stays synchronous and its cache holds only canvas widths (the table is fixed per measurer, and the hook makes a new measurer when the font changes). Where there is no table (the server, jsdom, a page without layout, a weight the table does not hold) it keeps the P5 rule: every digit as wide as the widest proportional digit, which is not an upper bound (it under-measured Lora by up to 72.5 px).
- **`lineWidth`** = the words plus `room`, rounded up to a whole pixel, so a one-line title never shows "..." for a sub-pixel. **`wrap`** breaks on the words' own widths through `wrapText`, with no room.
- **Cache**: widths by font string and text, 5000 entries, the oldest out first; a new measurer starts empty.
- **The hook** `useTextMeasurer(fontId, sample)` (`use-text-measurer.ts`) returns the estimate on the server, on the first render in the browser and until the font's faces are loaded; then a canvas measurer, a new one (with an empty cache) after each load, the same object otherwise. A failed load counts as loaded, since the fallback is what is drawn.

### Accuracy check

The page `/lab/measure` (not in the site bar) measures, for the font and canvas chosen, every text of the twelve v3 stories as the stage draws it (`SlotFace` in the DOM, the width of a `Range` over its words) and with the canvas measurer. Each text is also measured as every other kind and weight the stage draws (the v3 texts are all titles and lane titles), twelve extra texts bring in Cyrillic, Greek, Vietnamese, signs, dashes, tabs and a long word, and the body line breaks are compared at 240, 480 and 720 px. Run it with `pnpm dev:story` (from a worktree: `next dev -p 3011` in `apps/story`), open `/lab/measure`, pick *Canvas* (`offscreen` or `element`) and press *Measure* (the chosen font) or *All fonts*; the page prints a Markdown report. The target is a width within 1% of the DOM's. Results: see [P3-browser.md](plans/text-measure/P3-browser.md) *Accuracy*.

**Stats** (TM P5): every stat that follows its box (`sizedBy: 'box'`) in the twelve stories (three in *Quarterly results*, one in *Place and route*) and five extra stats (a long number with `$`, a decimal with `%`, a number of ones only, `8080 px`, a Cyrillic label) are drawn by the stage's `StatFace` at natural size (scale 1, one label line). Their number (`stat-number`: tabular digits) and their label (`stat-label`) are each measured in the DOM (the span marked `data-text-kind`) and with the canvas measurer. The report adds *Stats: max error* and *Stats: narrower* to the summary and a *Stats* table per font: per part the count, the largest and mean error, and the cases where the canvas is narrower by more than 1 px, then the worst stat cases.

Result (2026-12-18, Chromium 156): Inter, `offscreen` canvas, 1408 cases (11 style variants, 128 texts each): largest error 0.715% (a bold `Straße, Œuvre, Ångström, Łódź`), mean 0.018%, none over 1%, no body line break differs from the browser's. The `element` canvas gives the same numbers. All twelve fonts stay under 1% (largest 0.715% in Inter), and no wrap mismatch in any font.

Result for stats (TM P5.7, 2026-12-18, Chromium 156, `offscreen` canvas, 15 stat cases per font: 9 numbers and 6 labels): the labels are within 0.005% in every font, as the texts are. The numbers are outside the 1% target where a font's tabular digits are not as wide as its widest proportional digit: Inter over-measures by up to 7.8% (`1,200` at 150 px: DOM 427.9 px, canvas 461.4 px; mean 4.4%, never narrower), Manrope by up to 7.4%, and **Lora and Montserrat under-measure**: Montserrat is narrower than the DOM in all nine cases (largest 2.3%, 9.8 px, `+24%`), Lora in six (up to 10.9%, 72.5 px: `8,080 px` DOM 699.9 px, canvas 627.5 px), while its `3%` is 18.5% wider. In those two fonts the widest-digit rule is not an upper bound, so a measured stat box is narrower than the drawn number, which then reaches into the box's side padding (`STAT_SIDE`, 112 px each side at natural size). In the twelve stories nothing leaves its box in either font (see *Drift check*). Details: [P5-composites.md](plans/text-measure/P5-composites.md) *Results*. **After P5.fix-tabular** (same browser, tabular widths read from the page): the numbers are within 0.012% in every font (Inter 0.010%, Lora 0.001%, Montserrat 0.005%, Manrope 0.004%), canvas − DOM between −0.01 and +0.09 px, none narrower by over 1 px; `/lab/drift` in Lora: no overflow, mean slack of a stat number 187.4 px measured (174.6 before) against 211.3 stored.

## Layout in the browser

Stories with frame areas are laid out again in the browser with the browser measurer (TM P4), so what is drawn uses real text sizes:

- **The answer reaches the browser** through `GET /api/frame-areas?id=<fa-id>` for the player's twelve *Frame areas* stories (it answers `{ answer }`, the hand-written `frame-areas/<id>.answer.json`; the id is checked against the twelve with Zod; `useFrameAreaAnswer` loads it when the story is selected), or through the gallery's version route (`source.kind === 'v3'`) for the gallery's v3 versions. The segments and the story id come from the stored project (`speech.segments`, `story.id`), so only the answer is sent.
- **Which stories qualify** (`layoutSourceOf`): a stored project with an answer, no `voice` and no segment with `durationSeconds` (the assembly would not recreate them).
- **`assembleMeasured`** runs `assembleFreeStory(answer, segments, id, { measurer, font })`, timed (assembly only), and compares the text, lane and stat boxes of every key snapshot with the stored layout (`textBoxChanges`: a change of 0.5 px or more in x, y, width or height). Its faults are shown, never blocking; an answer that does not assemble, or an assembly that throws, is a failed layout and the stored one stays.
- **`useMeasuredProject`** never lays out on the server or on the first render in the browser, and never with the estimate (that is the stored layout already): it waits until `useTextMeasurer` gives the canvas measurer for the answer's characters, then assembles once per measurer, source and font.
- **Stats on the stage** (TM P5): `StatFace` fits a stat's type with `statFit(content, width, height, measuring)`, where `measuring` comes from `StageMeasuringProvider` (`stage-measuring.tsx`; `useStageMeasuring`). `useLayoutChoice` gives the shown layout's measuring (`measuring`: the measured layout's canvas measurer and font when *Measured here* is shown, else the estimate) and `StoryViewer` wraps the stage, the key-frame rail and the inspector in the provider; `/lab/drift` does the same for each measured still. So the engine that sized a stat's box and the stage that draws its type agree, in both layouts. Every other stage (gallery and judge stills, `/review/frames`, the storyboard sheet) has no provider and fits stats with the estimate, the measurer their stored projects were laid out with.
- **Guarantee**: with `estimateMeasurer` and Inter, the browser path gives every stored project (the twelve hand stories and the ten model drafts) with `theme.font` set to Inter, no faults and no box changed (`measured-layout-stored.test.ts`).

### The layout switch

Under the stage, beside the timing and sound switches, **Layout: Stored | Measured here** (`LayoutSwitch`, state in `useLayoutChoice`) picks what is drawn: the stored layout (made on the server with the estimate) or the one made here. *Measured here* is chosen by default; until it is ready (the font's faces are loading) the stored layout is drawn, then the measured one replaces it on the same frame. A status line says what the layout made here is: `Measuring in <font>…`, then `Measured here in <font>: <n> of <m> text boxes differ, <ms> ms` (with `, <k> checks` when the assembly's checks found something; they are listed under *Checks of the layout made here*, never blocking). A layout that does not assemble keeps the stored one: `Not laid out here (<n> faults); stored shown`, and *Measured here* is disabled (dimmed, with a tooltip saying why). Switching keeps the key frame (beat ids are the same in both layouts) and pauses there. The choice is for this viewer only: another story or a reload starts on *Measured here* again; nothing is saved.

What follows the shown layout: the stage, the captions, the storyline strip, the key-frame rail and the inspector. Where it is: the Frame areas stories, section *Static-slide presets* (with their answer loaded, the inspector also names their areas) and the gallery's v3 versions (hand versions and model drafts) in *Play*. Not in the gallery's stills, the judge's stills, `/review/frames` or the Script lab: those draw the stored layout.

### Drift check

The inspector (*How this frame was made* → *Text fit*) checks each text drawn on the current key frame against the room its box gives it, on demand: the button *Check text fit* is enabled while the story is paused. For each text it compares, in design pixels:

- **room**: the content box of the text's parent (the element's `article`, or a lane's inset), without padding;
- **words**: the rects of the drawn words (a `Range` over the text's span), grouped into lines, so a two-line title, a balanced statement and a body are measured as the browser broke them;
- **clipped**: what the browser cuts: the scroll size minus the client size of the span and of each element up to its article, counted on an axis only where that element's computed `overflow-x` / `overflow-y` clips (not `visible`), which catches a one-line title cut with "…" and a line clamp;
- **box**: the element's own box (the article's border box).

A text overflows when its drawn lines reach past the element's box (both sides of an axis together), or something cuts it, by more than 1 px (`DRIFT_TOLERANCE`: sub-pixel layout and the canvas error); else its **slack** is the room left beside its widest line. Since TM P5.4 a span's own scroll overflow no longer counts where nothing clips it: a stat's number (`line-height: 1`) and label (1.15), and a two-line title, have glyphs taller than their line boxes, so their scroll height exceeds their height although nothing is cut and nothing leaves the box (P4 counted that, and the room was the limit then). The texts are found by `data-text-kind` (`statement`, `title`, `caption`, `body`, `lane`), which `SlotFace` puts on the span of the words, and `stat-number`, `stat-label`, which `StatFace` puts on a stat's number and label (TM P5; the number is read by its `data-text`, the final value, since its span also holds the counting one). Every marked span an article owns is read (not one of an article inside it), so a stat gives two texts. Shape labels, chips and card parts are not read: they are not on the measurer yet. The switch's "text boxes differ" counts stats with texts and lanes. An element is read when it is seen (opacity above 0.01) and meets the stage frame; the rail's small stages are never read.

The part shows one summary line per layout (`<layout>: <n> texts, <k> overflow (max <px> px), mean slack <px> px`, `1 text` for one, or `not checked yet`), the shown layout first, the other one where a measured layout exists, and a table of the shown layout's texts: overflowing first (largest first), then by slack. Results are kept per layout, key frame and font, so checking, switching the layout and checking again shows both. It is not limited to development builds: it only reads the page. After a text edit in the *Texts* part ([Live text edits](#live-text-edits)) the inspector checks the frame by itself; the results are kept per edit.

The page `/lab/drift` (not in the site bar) runs the same check on every key still of the twelve v3 reference stories, one story at a time: it loads the story's answer, lays it out here in the chosen font (as the player does), draws each key still in the stored and the measured layout (`Stage` with whole text, a third of the design width: 640 px, or 360 px for a vertical story) and reads every text once fonts are loaded and the stills are painted. It prints a Markdown report: one row per story and an *All* row with the stills, the texts, the text boxes the measured layout changed (`<changed> of <texts>`), the assembly time, the checks of the assembly, and per layout the overflowing texts, the largest overflow and the mean slack; then a table *By kind* (per kind of text that occurs: texts, overflowing, largest overflow and mean slack, stored and measured), then every overflowing text (story, still, layout, element, kind, overflow → / ↓, words). A story whose answer cannot be loaded shows `—` for the measured columns. Run it as `/lab/measure`: `pnpm dev:story` (from a worktree: `next dev -p 3011` in `apps/story`), open `/lab/drift`, pick the font and press *Run*; the status ends with `Done`. *Speaker stories* runs the five test projects with a [speaker](./speaker-room.md) (*With a speaker* in the player), each in its own shape. A word is read only where the animation shows (`.stage-viewport`), and none under a speaker who fills the picture. Results: see [P4-client-layout.md](plans/text-measure/P4-client-layout.md) *Drift results*.

Result (2026-12-18, Chromium 156): 50 key stills, 316 texts of the twelve stories, in Inter and in Lora. The measured layout changes 17 of 335 text boxes (all compact panel names in *Zoom into Genetics*, *Launch review* and *Goal stays visible*; the others keep every box). The only overflows, stored and measured alike, were three two-line note titles of *Launch review* (+2.0 px down in Inter, +5.0 px in Lora; none is cut with "…"); under the rule of TM P5.4 they are not overflows: their spans do not clip (`overflow: visible`, no line clamp), their article clips but scrolls nothing, and their lines stay about 20 px inside the article's box (re-run 2026-12-18: no overflowing text in Inter or Lora). The browser assembly takes 3.4 to 27.8 ms per story on the drift page (the largest, *Monthly planning board*, 27.8 ms), 32 to 107 ms in the player's dev server. *Zoom into Genetics* got one check of the assembly in the measured layout ("`evolution--name`" cut off), and none in the stored one; it was a false fault, fixed in P4.fix: with a real measurer the compact look dropped its 8% room around the name (the room was the estimate's `slack`, which a real measurer ignores), and the cut-off check rounded in the seen space while the layout rounded before the camera's scale, with no tolerance. Now the compact look gives the room with every measurer and the check lets a text be up to 1 px wider than its box as seen (`CUT_TOLERANCE`); the estimate's numbers are unchanged. Details: [Drift results](plans/text-measure/P4-client-layout.md#drift-results).

Result (TM P5.7, 2026-12-18, Chromium 156), with stats and under the overflow rule of TM P5.4: 50 key stills, 332 texts (302 titles, 14 lanes, 8 stat numbers, 8 stat labels), in Inter and in Lora: **no overflowing text in either layout, in either font**. The measured layout changes 15 of 343 text boxes in Inter and 17 of 343 in Lora (texts, lanes and stats; the 8 more boxes than in P4 are the stats): the same compact panel names in *Zoom into Genetics*, *Launch review* and *Goal stays visible*, and no stat box. P5.5 and P5.6 changed no box of the twelve (their cards, lists and diagrams are panels sized by their own `sizes`). The slowest assembly is 30.4 ms in Inter and 31.2 ms in Lora (*Monthly planning board*), so no layout pass is over 50 ms on the drift page. Mean slack by kind, stored / measured: Inter stat numbers 189.1 / 188.1 px, Lora 211.3 / 174.6 px. Details: [P5-composites.md](plans/text-measure/P5-composites.md) *Results*.

**Text edit timing** (TM P7.5). Under the drift check, *Time text edits* times what an edit costs, for three reference stories (*Monthly planning board*, *A place with a route*, *Launch review*) in the chosen font: the answer is assembled once with a fresh canvas measurer (the first layout), then 20 times with one text edited each time (string fields spread over the story; "and more" added once more each round) and the measurer kept, so only the changed text is measured anew. The time is that of `assembleMeasured` (assembly, checks and box comparison), the number the inspector shows. The report has a row per story: text fields, edits, first layout ms, median ms, largest ms and how many edits took over 50 ms (`EDIT_TARGET_MS`, the target for the layout pass). The status ends with `Done`; a story whose answer cannot be loaded or laid out ends the run with `Error: …`.

**The long-text fixture** (TM P6.8). A second button, *Run the long-text fixture*, runs one made-up v3 answer instead of the twelve stories: `apps/story/frame-areas/fixtures/long-texts.json` (`tm-long-texts`, *Long texts (fixture)*; `long-texts.ts` reads it and assembles its stored layout with the estimate, so it needs no request). Its four pictures show the overflow policy in both layouts: a long header title that shrinks and stays whole (`title-fits`) and a longer one held at the floor of 80 and cut (`title-cut`); three panel labels, one that fits (`north--name`), one that shrinks to 90% (95% with a real font, `south--name`) and one held at 70% and cut (`east--name`); a short body in a `note` and a 256-letter body in a `tile`, which keeps its shape, so the body is cut after two lines (`note-long--words`; a `note` would grow to hold it, TM P8); the same 256 letters alone in `main`, 3 lines and 1760 × 121.5 in both layouts (`summary`); a two-line title that shrinks to 75% so it needs no third line (`quote-words`). The texts the measured layout cuts are the ones its checks name: `title-cut` and `east--name` (text cut off with "…") and `note-long--words` (body text longer than its box). The report ends with a section *Faults of the measured layout* (`- <story>: <fault>`) whenever a measured layout has faults; for the twelve stories it is absent when they have none.

**Expected faults of the long-text fixture besides its cuts** (TM P8 review, lead decision). Its report also has, in Inter and Lora: picture *Cut*, "the bottom 33% of the frame is empty" (its two panels keep their shape in a 770-high row); picture *Body*, "the bottom 38% of the frame is empty"; and "2 moves pass through an empty view". They predate P8 and come from the fixture's own layout, which exists to show cut texts; they are expected, and the fixture is not changed for them.

Result (TM P6.9, 2026-12-19, Chromium): the twelve stories as in P5 (no overflow in either layout or font; 15 of 343 boxes changed in Inter, 17 in Lora; slowest assembly 33.5 ms Inter, 36.6 ms Lora). The fixture, in Inter and Lora: exactly `title-cut`, `east--name` and `note-long--words` overflow in both layouts, and the measured layout's faults name the same three; `summary` is 3 lines, 1760 × 121.5, in both layouts. Details: [P6-overflow.md](plans/text-measure/P6-overflow.md) *Results*.

**The panel-size fixture** (TM P8.12). A third button, *Run the panel-size fixture*, runs `apps/story/frame-areas/fixtures/panel-sizes.json` (`tm-panel-sizes`, *Panel sizes (fixture)*), read and assembled as the long-text fixture is. Its twelve pictures show how a panel's type and its area decide its size ([Panel types and size](#panel-types-and-size)):

| Picture | What it shows |
|---|---|
| p1, p2 *Generic* | Three `generic` panels take their cells in a spread row; packed at the start (`align: start`) they keep their own shape. |
| p3, p4 *Cards* | Three `card` panels fill the row's height; in a spread column they take the column's width at their own height. |
| p5 *Tiles* | Two `tile` panels with figures keep their shape side by side. |
| p6 *Bars* | Three `bar` panels in a list packed at the top take the leaf's whole width. |
| p7 *Badges* | Three `badge` panels in a spread column: the first keeps its shape, the second grows to hold its name, the third stops at its cell (a spread column's cell is not `auto`) and its name is cut; the fault says a larger cell or fewer words, not `hug`. |
| p8 *Match* | Two badges with `"sizing": { "match": "teams" }` take one size. |
| p9 *Note* | A `note` alone in `center` grows to hold its 256-letter body; nothing is cut. |
| p10 *Types* | p1's row with `"types": { "generic-1": "tile" }`: the first keeps its shape, the other two fill. |
| p11, p12 *Drawn small* | Three `card` panels in a row, then moved into the `nav` column of `nav-main`, where they are drawn small: one row 110 high each; "Audience and partners" and "Audience and partners in every region of the world" are cut, never shrunk below readable. |

## Live text edits

An author can change a text and see the picture reflow in the browser at once (TM P7), without a round trip.

- **Where.** In the player's inspector (*How this frame was made*) of the Frame areas stories (section *Static-slide presets*) and of the gallery's v3 versions in *Play*: wherever `StoryViewer` lays a story out here and the caller names it with `editKey` (`frame-areas/<fa-id>` in the player, `gallery/<patternId>/<versionId>` in the gallery). Not in the Script lab (it compiles older story scripts on the estimate and holds no v3 answer), not on the stage (typing into a box under a camera is the editor's work), and not in gallery stills, judge stills, `/review/frames` or `/lab/drift`'s drift run, which show stored layouts.
- **What is editable.** The words the engine measures, at their place in the spec v3 answer (`answerTextFields`, `withTextEdits` in `free/text-fields.ts`): texts, lane titles, figure labels, prefixes, suffixes and values, chips, a preset panel's words and a picture's `texts`. Not editable: speech and captions, snapshot and scene titles, the story's title, words inside drawings, a figure's per-picture count value, icons, tones and every other field.
- **Where an edit is drawn.** Only in *Measured here*; *Stored* stays the file as the server made it. While there are edits the switch says so: `<n> local text edit(s): only in Measured here; the story's files are unchanged`.
- **Storage.** One `localStorage` entry per story and browser origin, `visual-story:text-edits:v1:<editKey>`, holding `{ version: 1, edits: { <field key>: { from, to } } }`, checked with Zod on read (at most 200 edits, 1000 characters a text). An edit is read after mount (so the server markup is unchanged), written at every change and never sent anywhere. The story's files never change.
- **Stale edits.** An edit is applied only while its field still holds its `from` value. When the stored story changed under it (a regenerated draft, a hand edit), it is kept apart as stale, never applied, and the author discards it.
- **The *Texts* part.** In the inspector, right after the font picker: the texts of the current key frame (those of the elements it shows; a picture's own `texts` only on its pictures), or every text of the story with *Every text of the story*; one box per element (a template's words under `template <name> (used by …)`), a textarea for words and a number input for a figure's value. Typing shows at once; the edit is applied to the layout 200 ms after the last keystroke, and at once on Enter or when the field is left. An edited field shows `edited` and *Stored words* (back to the stored words); *Discard all edits* asks first. A text that cannot be saved (empty, with `{{ }}`, too long, too many edits) keeps the stored words and shows a notice. Saved edits that no longer match the stored story are listed apart (*n saved edits no longer match the stored story*) with *Discard* each. The faults of the layout made here are listed under the element they name, and under the switch (*Checks of the layout made here*).
- **Drift check and timing.** After each change the author makes, the inspector checks the frame's text fit by itself (on a paused still, in the layout made here); its results are kept per edit. A line under the part says what the last edit cost: `Last edit: laid out in <ms> ms, on screen after <ms> ms` (red above the 50 ms target of the layout pass; the *on screen* time adds React's drawing).
- **New letters.** An edit that brings a character whose face is not loaded makes the measurer wait; `useLayoutChoice` keeps the last measured layout of the same project and font drawn meanwhile (`isRefreshing`; the status line ends ` · measuring new letters…`) instead of falling back to the stored layout. A change of font still shows the stored layout until the new font is measured.

**Result** (TM P7.6, 2026-12-19, the dev server in the desktop app's built-in browser, Chrome 156): an edit's layout pass (assembly, checks and box comparison, with a warm measurer) stays under the **50 ms target** in the three reference stories, in Inter and in Lora. Medians: *Monthly planning board* 12.6 to 13.5 ms (largest 23.2 to 28.5), *A place with a route* 5.4 to 6.4 ms (largest 7.3 to 9.7), *Launch review* 2.3 to 3.5 ms (largest 5.9 to 7.7). The slowest edit by hand was 42.0 ms: a planning-board label made long enough to be cut in 11 pictures. Most of the time until the edit is on screen goes to React drawing the key-frame rail and the inspector, about 100 ms for the planning board in the dev build. See [P7 *Results*](./plans/text-measure/P7-live-edit.md#results).

### Text edits in Review (TE)

In the studio's *Review* an author changes texts on the picture, and the edits are saved with the version: [storyboard-review.md](./storyboard-review.md#7-change-a-text-by-hand), [ADR-024](../../technical-architecture/adr-024-text-edits-by-hand.md). What it adds to the drawing of texts:

- `ElementLook.text` (`weight`, `italic`, `align`, `size`) is the author's look of a text. A model that writes it gets a fault. It wins over the style, the kind's weight and `align`.
- The size of a title, caption or statement is still the height of its box, so another size is another height about the same middle, in every snapshot. A body has a size of its own there (`look.text.size`), which its line height and its wrapping follow.
- Italic files are loaded for the fonts that have them; the others are slanted by the browser.
- A colour of the author (`tone`) also counts for words on a card, which else take the colour that reads there.

## Font picker

The player's inspector (*How this frame was made*, shown where a story has key frames: the player and the gallery's versions, not the Script lab) opens with a **Project font** picker. It redraws the stage and the rail in the chosen catalogue font, or in the project's own font (*As in the project*). The choice is for the session only: it is never saved, and another demo or a reload starts in its own font. Under the select, a preview line shows Latin, Cyrillic and digits at two weights in the shown font. When the project's `theme.font` is not a catalogue id, a note shows the same warning as `compile-script`, and the story is drawn in Inter. A story laid out here (*Layout in the browser*) is laid out again in the chosen font.

## Code

| Part | Path |
|---|---|
| Font catalogue (`FONT_CATALOGUE`, `fontOf`, `fontStack`, `drawnWeight`, `fontIssues`, `withFont`) | `packages/story-core/src/fonts.ts` |
| Text styles (`TEXT_STYLES`, `textFont`, `textWeight`, `textKindOf`, `DESCENDERS`) | `packages/story-core/src/text-styles.ts` |
| The browser measurer (`createCanvasMeasurer`, `canvasFont`, `collapseSpaces`, `browserTextWidth`) | `apps/story/src/lib/measure/canvas-measurer.ts` |
| The accuracy check page (`/lab/measure`: probes, report, DOM side) | `apps/story/src/app/lab/measure/page.tsx`, `apps/story/src/components/lab/measure/` |
| Waiting for the font (`useTextMeasurer`, `sampleChars`, `fontLoads`, `isFontLoaded`, `loadFont`) | `apps/story/src/lib/measure/use-text-measurer.ts`, `font-loading.ts` |
| The measurer seam (`TextMeasurer`, `MeasureStyle`, `Measuring`, `estimateMeasurer`, `measureStyle`, `measuredWidth`, `measuredSize`, `wrapText`; the estimate primitives `textWidth`, `letterWidth`) | `packages/story-core/src/measure.ts` |
| Layout in the browser (`layoutSourceOf`, `answerText`, `textBoxChanges`, `assembleMeasured`; the hook `useMeasuredProject`) | `apps/story/src/lib/measure/measured-layout.ts`, `use-measured-project.ts` |
| The layout switch (`LayoutSwitch`; the choice `useLayoutChoice`) | `apps/story/src/components/LayoutSwitch.tsx`, `use-layout-choice.ts`, `StoryViewer.tsx` (`layoutAnswer`, `editKey`) |
| The *Texts* part and the timing of an edit (`TextEditPart`, `StaleEditList`, `EditTimingLine` with `useEditTiming`; the check after an edit in `StoryViewer`, the `edition` of `useTextFit`; the inspector's details kept between edits in `FrameDetails`, the rail drawn after the stage) | `apps/story/src/components/TextEditPart.tsx`, `StaleEditList.tsx`, `EditTimingLine.tsx`, `use-edit-timing.ts`, `use-text-fit.ts`, `FrameInspector.tsx`, `FrameDetails.tsx`, `JsonTree.tsx` |
| The edit timing run (`timedFields`, `editedWords`, `timeEdits`, `markdownEditTimes`, `EDIT_TARGET_MS`; `EditTimingRun`, `EditTimingStory`) | `apps/story/src/lib/measure/edit-timing.ts`, `apps/story/src/components/lab/drift/EditTimingRun.tsx`, `EditTimingStory.tsx`, `apps/story/src/app/lab/drift/page.tsx` |
| Live text edits (the text fields of an answer `answerTextFields`, `withTextEdits`; the store `readEdits`, `writeEdits`, `splitEdits`, `parsedEdit`; the frame's fields `frameFields`, `fieldGroups`; the hooks `useTextEdits`, `useEditDrafts`) | `packages/story-core/src/free/text-fields.ts`, `apps/story/src/lib/text-edits/`, `apps/story/src/components/use-text-edits.ts`, `use-edit-drafts.ts` |
| The measuring a stage fits stats with (`StageMeasuringProvider`, `useStageMeasuring`; read by `StatFace`) | `apps/story/src/components/stage-measuring.tsx`, `StatFace.tsx` |
| The drift check (`drawnLines`, `textDrift`, `driftSummary`, `sortDrifts`; the DOM side `readDrawnTexts`, `afterPaint`, `checkTextFit`; the hook `useTextFit`; the inspector part `TextFitPart`; the marks `data-text-kind` in `SlotFace`) | `apps/story/src/lib/measure/drift.ts`, `drift-dom.ts`, `apps/story/src/components/use-text-fit.ts`, `TextFitPart.tsx`, `FrameInspector.tsx`, `SlotFace.tsx` |
| The drift check page (`/lab/drift`: every key still of the twelve stories in both layouts, the report; `keyStillsOf`, also used by the gallery's `KeyStills`) | `apps/story/src/app/lab/drift/`, `apps/story/src/components/lab/drift/`, `apps/story/src/lib/key-stills.ts` |
| Body heights and the line checks of a text (`hasContentHeights`, `BODY_LINE`, `bodyLines`, `bodyHeight`, `bodyWidth`, `bodyBox`; `oneLineNeed`, `twoLineFits`, `labelFits`, `cutTolerance`) | `packages/story-core/src/text-lines.ts` |
| Shrink and floors (`minTextHeight`, `labelShare`, `shrunkLabels`, `SHRINK_FLOOR`, `SHRINK_STEP`) | `packages/story-core/src/areas/overflow.ts` |
| The faults of a cut text (`twoLineFaults`, `bodyCutFaults`) | `packages/story-core/src/free/still-faults.ts` |
| Cards widened to their words (`partWords`, `widened`) | `packages/story-core/src/verbs/card-widths.ts` |
| The drift check's fixtures (`LONG_TEXTS_ID`, `PANEL_SIZES_ID`, `isDriftFixture`, `fixtureSource`, `fixtureStored`, `driftLabel`, `longTextsSource`, `longTextsStored`; `useDriftSource`) | `apps/story/frame-areas/fixtures/long-texts.json`, `panel-sizes.json`, `apps/story/src/components/lab/drift/long-texts.ts`, `use-drift-source.ts` |
| Panel types (`PANEL_TYPES`, `PANEL_TYPE_NAMES`, `readPanelType`, `readPictureTypes`) | `packages/story-core/src/free/panel-types.ts` |
| A panel's size (`readPanelSizing`, `panelPlan`, `plannedBox`, `resolvedPlans`, `huggedSizes`, `decidedPlans`, `spreadPlaces`, `spanGain`, `SIZING_SHARE`), what the advice of faults knows of a panel's place (`roomToGrow`, `PanelRoom`), matched panels (`matchedBoxes`), what a child does on a stretched axis (`stretchAxes`) | `packages/story-core/src/free/panel-size.ts`, `packages/story-core/src/free/panel-room.ts`, `packages/story-core/src/areas/panel-match.ts`, `packages/story-core/src/child-stretch.ts` |
| The compact look in its cell (`compactBoxes`, `compactPlacesIn`, `COMPACT_HEIGHT`) | `packages/story-core/src/areas/contents.ts`, `areas/compact.ts` |
| Types in the stored answers, and the drafts' gallery projects | `apps/story/scripts/panel-types.ts`, `apps/story/src/lib/server/panel-type-table.ts`, `apps/story/scripts/v3-drafts.ts` |
| The hand answers in the browser (`GET /api/frame-areas`, `readFrameAreaAnswer`, `useFrameAreaAnswer`) | `apps/story/src/app/api/frame-areas/route.ts`, `apps/story/src/lib/server/frame-areas.ts`, `apps/story/src/components/use-frame-area-answer.ts` |
| Where the fonts are imported (one side-effect import per package) | `apps/story/src/app/project-fonts.ts` |
| The stage's font (`stageStyle`) | `apps/story/src/components/Stage.tsx` |
| The font picker | `apps/story/src/components/FontPicker.tsx`, `FrameInspector.tsx`, `StoryViewer.tsx` (`fontId`) |
| Tests | `packages/story-core/src/__tests__/fonts.test.ts`, `apps/story/src/app/__tests__/project-fonts.test.ts`, `apps/story/src/components/__tests__/stage-font.test.ts`, `font-picker.test.ts`, `story-viewer-font.test.ts`, `packages/story-core/src/__tests__/text-styles.test.ts`, `apps/story/src/components/__tests__/slot-face-text.test.ts`, `packages/story-core/src/__tests__/measure.test.ts`, `measure-seam.test.ts`, `apps/story/src/lib/measure/__tests__/canvas-measurer.test.ts`, `font-loading.test.ts`, `use-text-measurer.test.ts`, `use-text-measurer-ssr.test.ts`, `apps/story/src/components/lab/measure/__tests__/measure-probes.test.ts`, `measure-report.test.ts`, `measure-check.test.ts`, `apps/story/src/lib/measure/__tests__/measured-layout.test.ts`, `measured-layout-stored.test.ts`, `use-measured-project.test.ts`, `use-measured-project-ssr.test.ts`, `apps/story/src/app/api/frame-areas/__tests__/route.test.ts`, `apps/story/src/components/__tests__/use-frame-area-answer.test.ts`, `layout-switch.test.ts`, `story-viewer-layout.test.ts`, `stage-measuring.test.ts`, `stat-face.test.ts`, `use-layout-choice.test.ts`, `use-text-fit.test.ts`, `text-fit-part.test.ts`, `apps/story/src/lib/measure/__tests__/drift.test.ts`, `apps/story/src/components/lab/drift/__tests__/drift-report.test.ts`, `drift-check.test.ts`, `drift-check-run.test.ts`, `long-texts.test.ts`, `panel-sizes.test.ts`, `panel-sizes-button.test.ts`, `packages/story-core/src/__tests__/panel-types.test.ts`, `panel-spread.test.ts`, `panel-box.test.ts`, `panel-hug.test.ts`, `panel-hug-height.test.ts`, `panel-types-required.test.ts`, `panel-types-picture.test.ts`, `areas-compact-cell.test.ts`, `panel-faults.test.ts`, `panel-review-fix.test.ts`, `apps/story/src/lib/__tests__/frame-layout-panels.test.ts`, `apps/story/src/lib/server/__tests__/panel-types-stored.test.ts`, `v3-guide.test.ts`, `packages/story-core/src/__tests__/text-lines.test.ts`, `body-heights.test.ts`, `areas-body-needs.test.ts`, `areas-overflow.test.ts`, `still-faults.test.ts`, `card-widths.test.ts`, `free-panel.test.ts`, `apps/story/src/lib/__tests__/key-stills.test.ts`, `apps/story/src/lib/server/__tests__/frame-areas.test.ts` |

An unknown `Theme.font` is not an error: the story is drawn in Inter and `compile-script` warns.

## User stories

#### US-TF-001: A project uses the font its author picked — `Done`
The player draws every text of a project in its `Theme.font`; without one, in Inter.

#### US-TF-002: Text sizes come from the real font — `Done`
In the browser, a story with areas is laid out with the measured sizes of its texts; a drift check lists texts whose box and drawn size differ. Done with P5: stats, composites, styled texts and diagrams measured; the stage fits stats with the layout's measurer.

#### US-TF-003: Content decides heights, and overflow is handled — `Done`
A body text gets the height it needs at its width; a text that does not fit shrinks, is cut or is reported, by the role of its area. Done with P6: body heights from content (with a real measurer; a lone body on the server too), the faults of a cut text, titles and labels shrink to a floor, the stage clamps cut texts, cards, groups, lists and preset chips measured; the long-text fixture on `/lab/drift` (results in [P6-overflow.md](plans/text-measure/P6-overflow.md) *Results*).

#### US-TF-004: An edited text reflows at once — `Done`
In the player's inspector, changing a text lays the picture out again in the browser, without a round trip; the edits stay in this browser. Done with P7: edits in the player's inspector, drawn in the layout made here, kept in this browser; an edit's layout takes 12.6 to 13.5 ms (median) and at most 28.5 ms in the slowest reference story (*Monthly planning board*, 20 timed edits per run, Inter and Lora; [P7 *Results*](./plans/text-measure/P7-live-edit.md#results)).

#### US-TF-006: A panel's size follows its type — `Done`
Every panel names its type; the type and its area decide its size; `sizing` overrides it; a long name is cut, never shrinks its panel below readable. Done with P8: six types, the grid and flex default, `sizing` with `hug` and `match`, a type per picture, children that keep their size, the compact look in its cell, checks that say how, the guide's *Panels* section built on the types; the panel-size fixture on `/lab/drift` (results in [P8-panel-size.md](plans/text-measure/P8-panel-size.md) *Results*).

#### US-TF-005: A story reflows to another aspect ratio — `Parked`
A story with areas plays in 16:9, 9:16, 1:1 and 4:5. Dropped from the plan (the product owner, 2026-12-19: only 16:9 is needed for now, and another ratio mostly needs its own animation, generated for that ratio, not a reflow of the 16:9 one); see the [roadmap](./roadmap.md#text-measure-later).
