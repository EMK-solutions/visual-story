# Text and fonts

**Status:** `InProgress` · Decision: [ADR-009](../../technical-architecture/adr-009-text-measure-and-fonts.md) (Proposed) · Plan: [text measure](./plans/text-measure/master-plan.md)

How the story engine knows how large a text is, and which font a project uses.

## Why

The engine places every element itself and stores the result as boxes. A text's box comes from an estimate of its width. With real measurements:

- an `auto` row or a panel is as high as its content;
- a text that does not fit is known, and shrinks, is cut to its lines or is reported to the model;
- an author's edit reflows the picture at once;
- a story can be laid out again for another aspect ratio.

## Measurers

| Measurer | Where | Used by | Status |
|---|---|---|---|
| Estimate | everywhere | `estimateMeasurer`, today's numbers: the engine's default; the model's checks on the server; the older verbs | `Done` (today's numbers) |
| Browser | player, lab (`apps/story/src/lib/measure/`) | the player's Frame areas stories and the gallery's v3 versions (*Play*), laid out in the browser (`assembleFreeStory(…, { measurer, font })`); the stage's stats, fitted with the shown layout's measurer; the drift check; live edits (later) | `Done` (P3: the measurer; P4: layout and drift check; P5: composites; P6: heights and overflow) |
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

**Heights from content (TM P6).** `packages/story-core/src/text-lines.ts` holds the lines of a text: a `body` is drawn at 30 px with a line height of 1.35 across its whole box, so its height at a width is its wrapped lines × `BODY_LINE` (40.5), wrapped with `bodyStyle(font)` (rule `{ slack: 1 }`, no room) by `bodyHeight`; `bodyLines(height)` is how many whole lines a box holds. `hasContentHeights(measuring)` says whether a body takes its height from its lines: with a real measurer (any measurer but `estimateMeasurer`, as `cutTolerance` tells them apart). Then a body alone in a leaf (`loneTextBox`) takes the leaf's width and its wrapped height, centred; a body in an arranged cell (`arranged`) takes the cell's width and its wrapped height, placed by `align` (`fit: 'fill'` still takes the whole cell); its natural size (`naturalSize`) is 560 × its wrapped height at 560; `auto` rows and columns ask a body's wrapped height at the width its cell gets (`areas/needs.ts`), and its one-line width, at most 560, on the width axis. A body alone in an area takes its wrapped height with every measurer, the server's estimate too (product owner, 2026-12-19); elsewhere the estimate keeps today's heights (the natural 560 × 120 scaled into a cell). A body is not judged too small by its box: its letters are 30 px whatever the box. A body placed by `free` shares or in a panel keeps the model's box.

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
| One-line text cut | key pictures, as seen (`sizeFaults`, `design-faults.ts`) | `Picture "<title>": text cut off with "…": "<id>" (<width>) (the width it needs at its height). Make its box that wide, lower its box, or say it in fewer words.` |
| Two-line text that needs a third line | every still, key and interim, world boxes (`twoLineFaults`); one fault per still, the texts in element order | `Picture "<title>": text cut off after two lines: "a", "b". Make its box wider, lower its box, or say it in fewer words.` |
| Body longer than its box | once per body, at its resting box (`bodyCutFaults`) | `Picture "<title>": body text longer than its box, <fits> of its <lines> lines fit: "<id>". Give its box more height or width (a body keeps its type size), or say it in fewer words.` |

A text counts as seen in a still when its world box has an opacity above 0.001 and a width and height. The **resting box** of a body is its world box in the first snapshot (in story order) that shows it, as the stage's `restingBoxes`: the stage draws a body at that box and scales it, so its lines are the same in every still and it gets one fault, never one per still. `<lines>` are its wrapped lines at the resting width (`wrappedBodyLines`), `<fits>` the lines its resting height holds (`bodyLines`, 0 for a box lower than one line). `stillFaults` lists camera shape, text overlap, two-line cuts and body cuts, in that order.

**The stage clamps cut texts** (TM P6.5, `SlotFace.tsx`). A `body` with a box shows the lines its box holds and then "…" (`-webkit-line-clamp: max(1, bodyLines(height))`, so a box lower than one line still shows its first line, clipped by the article); a two-line title, caption or statement shows two lines and then "…" (`-webkit-line-clamp: 2`, `text-wrap: balance` kept). The two-line clamp has `padding: 0.12em 0` for the descenders of its second line and takes it back with `margin: -0.12em 0`, so its lines stay where they were (without it, the clamp clipped the descenders of *Launch review*'s note titles by 2 px). A text with a halo (map names) is not clamped: `overflow: hidden` would cut its halo. The stage and the body fault count the same lines (`bodyLines` from `@visual-flow/story-core`), and the drift check counts a clamped text as overflowing, as the faults do.

### The policy by role (TM P6.4)

The product owner's answer A: titles and labels shrink down to a minimum size, a body is cut to its lines, everything else gets a fault, and the model learns about every cut.

| Text | When its words do not fit | Past the limit |
|---|---|---|
| A text alone in a leaf (a `header` title, a title card, any lone text but a body) | Shrinks to fit its width, as before (`loneTextBox`) | Never below its role's floor as seen (`minTextHeight`: 80, 56 in a footer; × `unit`); it keeps the floor, is cut with "…" and the one-line cut fault names it. An `auto` row needs at least the floor (`contentNeeds`) |
| A label in a panel (a one- or two-line title, caption or statement placed by panel units) | Shrinks in steps of 5% (`SHRINK_STEP`) of its box, down to 70% (`SHRINK_FLOOR`, 56 / 80): `labelShare`, `shrunkLabels` | Cut with "…" and faulted (one line: the cut fault; two lines: `twoLineFaults`) |
| `body` | Never shrunk (its type is fixed) | Cut to the lines its box holds, `bodyCutFaults` |
| Anything else (texts at the model's `states`, in arranged cells, card parts) | No shrink | The faults above |

**How a text shrinks.** The type of a title, caption or statement follows its box height, so shrinking is a lower box, the width kept, about its middle: `{ y: y + height × (1 − share) / 2, height: height × share }`. `areas/overflow.ts` writes it into the snapshot states (`free/helpers.ts` `placed`, in every snapshot, key and interim, whatever the opacity); the stage draws it as any box. A share from the world box applies to the panel fraction alike. The shrink uses `labelFits`, the cut check's own measure with its tolerance, so a label that shrank never gets a cut fault, and one at 70% that still does not fit does.

**What the model is told.** The faults reach it through `freeFaults` on the server (estimate), and the inspector shows the measured layout's faults in the browser. The v3 guide (`apps/story/mixed/v3/core.md`) says that a long title or caption is drawn smaller down to 70% in a panel and to the least readable size alone in an area, then cut with "…"; that a body in a box the model gives shows the lines that fit, then "…"; and that the checks name every cut.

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

The part shows one summary line per layout (`<layout>: <n> texts, <k> overflow (max <px> px), mean slack <px> px`, `1 text` for one, or `not checked yet`), the shown layout first, the other one where a measured layout exists, and a table of the shown layout's texts: overflowing first (largest first), then by slack. Results are kept per layout, key frame and font, so checking, switching the layout and checking again shows both. It is not limited to development builds: it only reads the page.

The page `/lab/drift` (not in the site bar) runs the same check on every key still of the twelve v3 reference stories, one story at a time: it loads the story's answer, lays it out here in the chosen font (as the player does), draws each key still in the stored and the measured layout (`Stage` with whole text, 640 px wide) and reads every text once fonts are loaded and the stills are painted. It prints a Markdown report: one row per story and an *All* row with the stills, the texts, the text boxes the measured layout changed (`<changed> of <texts>`), the assembly time, the checks of the assembly, and per layout the overflowing texts, the largest overflow and the mean slack; then a table *By kind* (per kind of text that occurs: texts, overflowing, largest overflow and mean slack, stored and measured), then every overflowing text (story, still, layout, element, kind, overflow → / ↓, words). A story whose answer cannot be loaded shows `—` for the measured columns. Run it as `/lab/measure`: `pnpm dev:story` (from a worktree: `next dev -p 3011` in `apps/story`), open `/lab/drift`, pick the font and press *Run*; the status ends with `Done`. Results: see [P4-client-layout.md](plans/text-measure/P4-client-layout.md) *Drift results*.

Result (2026-12-18, Chromium 156): 50 key stills, 316 texts of the twelve stories, in Inter and in Lora. The measured layout changes 17 of 335 text boxes (all compact panel names in *Zoom into Genetics*, *Launch review* and *Goal stays visible*; the others keep every box). The only overflows, stored and measured alike, were three two-line note titles of *Launch review* (+2.0 px down in Inter, +5.0 px in Lora; none is cut with "…"); under the rule of TM P5.4 they are not overflows: their spans do not clip (`overflow: visible`, no line clamp), their article clips but scrolls nothing, and their lines stay about 20 px inside the article's box (re-run 2026-12-18: no overflowing text in Inter or Lora). The browser assembly takes 3.4 to 27.8 ms per story on the drift page (the largest, *Monthly planning board*, 27.8 ms), 32 to 107 ms in the player's dev server. *Zoom into Genetics* got one check of the assembly in the measured layout ("`evolution--name`" cut off), and none in the stored one; it was a false fault, fixed in P4.fix: with a real measurer the compact look dropped its 8% room around the name (the room was the estimate's `slack`, which a real measurer ignores), and the cut-off check rounded in the seen space while the layout rounded before the camera's scale, with no tolerance. Now the compact look gives the room with every measurer and the check lets a text be up to 1 px wider than its box as seen (`CUT_TOLERANCE`); the estimate's numbers are unchanged. Details: [Drift results](plans/text-measure/P4-client-layout.md#drift-results).

Result (TM P5.7, 2026-12-18, Chromium 156), with stats and under the overflow rule of TM P5.4: 50 key stills, 332 texts (302 titles, 14 lanes, 8 stat numbers, 8 stat labels), in Inter and in Lora: **no overflowing text in either layout, in either font**. The measured layout changes 15 of 343 text boxes in Inter and 17 of 343 in Lora (texts, lanes and stats; the 8 more boxes than in P4 are the stats): the same compact panel names in *Zoom into Genetics*, *Launch review* and *Goal stays visible*, and no stat box. P5.5 and P5.6 changed no box of the twelve (their cards, lists and diagrams are panels sized by their own `sizes`). The slowest assembly is 30.4 ms in Inter and 31.2 ms in Lora (*Monthly planning board*), so no layout pass is over 50 ms on the drift page. Mean slack by kind, stored / measured: Inter stat numbers 189.1 / 188.1 px, Lora 211.3 / 174.6 px. Details: [P5-composites.md](plans/text-measure/P5-composites.md) *Results*.

**The long-text fixture** (TM P6.8). A second button, *Run the long-text fixture*, runs one made-up v3 answer instead of the twelve stories: `apps/story/frame-areas/fixtures/long-texts.json` (`tm-long-texts`, *Long texts (fixture)*; `long-texts.ts` reads it and assembles its stored layout with the estimate, so it needs no request). Its four pictures show the overflow policy in both layouts: a long header title that shrinks and stays whole (`title-fits`) and a longer one held at the floor of 80 and cut (`title-cut`); three panel labels, one that fits (`north--name`), one that shrinks to 90% (95% with a real font, `south--name`) and one held at 70% and cut (`east--name`); a short body and a 256-letter body in panels of fixed size, the second cut after two lines (`note-long--words`); the same 256 letters alone in `main`, 3 lines and 1760 × 121.5 in both layouts (`summary`); a two-line title that shrinks to 75% so it needs no third line (`quote-words`). The texts the measured layout cuts are the ones its checks name: `title-cut` and `east--name` (text cut off with "…") and `note-long--words` (body text longer than its box). The report ends with a section *Faults of the measured layout* (`- <story>: <fault>`) whenever a measured layout has faults; for the twelve stories it is absent when they have none.

Result (TM P6.9, 2026-12-19, Chromium): the twelve stories as in P5 (no overflow in either layout or font; 15 of 343 boxes changed in Inter, 17 in Lora; slowest assembly 33.5 ms Inter, 36.6 ms Lora). The fixture, in Inter and Lora: exactly `title-cut`, `east--name` and `note-long--words` overflow in both layouts, and the measured layout's faults name the same three; `summary` is 3 lines, 1760 × 121.5, in both layouts. Details: [P6-overflow.md](plans/text-measure/P6-overflow.md) *Results*.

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
| The layout switch (`LayoutSwitch`; the choice `useLayoutChoice`) | `apps/story/src/components/LayoutSwitch.tsx`, `use-layout-choice.ts`, `StoryViewer.tsx` (`layoutAnswer`) |
| The measuring a stage fits stats with (`StageMeasuringProvider`, `useStageMeasuring`; read by `StatFace`) | `apps/story/src/components/stage-measuring.tsx`, `StatFace.tsx` |
| The drift check (`drawnLines`, `textDrift`, `driftSummary`, `sortDrifts`; the DOM side `readDrawnTexts`, `afterPaint`, `checkTextFit`; the hook `useTextFit`; the inspector part `TextFitPart`; the marks `data-text-kind` in `SlotFace`) | `apps/story/src/lib/measure/drift.ts`, `drift-dom.ts`, `apps/story/src/components/use-text-fit.ts`, `TextFitPart.tsx`, `FrameInspector.tsx`, `SlotFace.tsx` |
| The drift check page (`/lab/drift`: every key still of the twelve stories in both layouts, the report; `keyStillsOf`, also used by the gallery's `KeyStills`) | `apps/story/src/app/lab/drift/`, `apps/story/src/components/lab/drift/`, `apps/story/src/lib/key-stills.ts` |
| Body heights and the line checks of a text (`hasContentHeights`, `BODY_LINE`, `bodyLines`, `bodyHeight`, `bodyWidth`, `bodyBox`; `oneLineNeed`, `twoLineFits`, `labelFits`, `cutTolerance`) | `packages/story-core/src/text-lines.ts` |
| Shrink and floors (`minTextHeight`, `labelShare`, `shrunkLabels`, `SHRINK_FLOOR`, `SHRINK_STEP`) | `packages/story-core/src/areas/overflow.ts` |
| The faults of a cut text (`twoLineFaults`, `bodyCutFaults`) | `packages/story-core/src/free/still-faults.ts` |
| Cards widened to their words (`partWords`, `widened`) | `packages/story-core/src/verbs/card-widths.ts` |
| The long-text fixture (`LONG_TEXTS_ID`, `driftLabel`, `longTextsSource`, `longTextsStored`; `useDriftSource`) | `apps/story/frame-areas/fixtures/long-texts.json`, `apps/story/src/components/lab/drift/long-texts.ts`, `use-drift-source.ts` |
| The hand answers in the browser (`GET /api/frame-areas`, `readFrameAreaAnswer`, `useFrameAreaAnswer`) | `apps/story/src/app/api/frame-areas/route.ts`, `apps/story/src/lib/server/frame-areas.ts`, `apps/story/src/components/use-frame-area-answer.ts` |
| Where the fonts are imported (one side-effect import per package) | `apps/story/src/app/project-fonts.ts` |
| The stage's font (`stageStyle`) | `apps/story/src/components/Stage.tsx` |
| The font picker | `apps/story/src/components/FontPicker.tsx`, `FrameInspector.tsx`, `StoryViewer.tsx` (`fontId`) |
| Tests | `packages/story-core/src/__tests__/fonts.test.ts`, `apps/story/src/app/__tests__/project-fonts.test.ts`, `apps/story/src/components/__tests__/stage-font.test.ts`, `font-picker.test.ts`, `story-viewer-font.test.ts`, `packages/story-core/src/__tests__/text-styles.test.ts`, `apps/story/src/components/__tests__/slot-face-text.test.ts`, `packages/story-core/src/__tests__/measure.test.ts`, `measure-seam.test.ts`, `apps/story/src/lib/measure/__tests__/canvas-measurer.test.ts`, `font-loading.test.ts`, `use-text-measurer.test.ts`, `use-text-measurer-ssr.test.ts`, `apps/story/src/components/lab/measure/__tests__/measure-probes.test.ts`, `measure-report.test.ts`, `measure-check.test.ts`, `apps/story/src/lib/measure/__tests__/measured-layout.test.ts`, `measured-layout-stored.test.ts`, `use-measured-project.test.ts`, `use-measured-project-ssr.test.ts`, `apps/story/src/app/api/frame-areas/__tests__/route.test.ts`, `apps/story/src/components/__tests__/use-frame-area-answer.test.ts`, `layout-switch.test.ts`, `story-viewer-layout.test.ts`, `stage-measuring.test.ts`, `stat-face.test.ts`, `use-layout-choice.test.ts`, `use-text-fit.test.ts`, `text-fit-part.test.ts`, `apps/story/src/lib/measure/__tests__/drift.test.ts`, `apps/story/src/components/lab/drift/__tests__/drift-report.test.ts`, `drift-check.test.ts`, `drift-check-run.test.ts`, `long-texts.test.ts`, `packages/story-core/src/__tests__/text-lines.test.ts`, `body-heights.test.ts`, `areas-body-needs.test.ts`, `areas-overflow.test.ts`, `still-faults.test.ts`, `card-widths.test.ts`, `free-panel.test.ts`, `apps/story/src/lib/__tests__/key-stills.test.ts`, `apps/story/src/lib/server/__tests__/frame-areas.test.ts` |

An unknown `Theme.font` is not an error: the story is drawn in Inter and `compile-script` warns.

## User stories

#### US-TF-001: A project uses the font its author picked — `Done`
The player draws every text of a project in its `Theme.font`; without one, in Inter.

#### US-TF-002: Text sizes come from the real font — `Done`
In the browser, a story with areas is laid out with the measured sizes of its texts; a drift check lists texts whose box and drawn size differ. Done with P5: stats, composites, styled texts and diagrams measured; the stage fits stats with the layout's measurer.

#### US-TF-003: Content decides heights, and overflow is handled — `Done`
A body text gets the height it needs at its width; a text that does not fit shrinks, is cut or is reported, by the role of its area. Done with P6: body heights from content (with a real measurer; a lone body on the server too), the faults of a cut text, titles and labels shrink to a floor, the stage clamps cut texts, cards, groups, lists and preset chips measured; the long-text fixture on `/lab/drift` (results in [P6-overflow.md](plans/text-measure/P6-overflow.md) *Results*).

#### US-TF-004: An edited text reflows at once — `ToDo`
In the lab, changing a text lays the picture out again in the browser, without a round trip.

#### US-TF-005: A story reflows to another aspect ratio — `ToDo`
A story with areas plays in 16:9, 9:16, 1:1 and 4:5.
