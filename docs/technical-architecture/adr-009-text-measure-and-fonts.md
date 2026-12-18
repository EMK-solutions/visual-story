# ADR-009: Text measurement and project fonts

**Date:** 2026-12-18
**Status:** Proposed
**Deciders:** Product Owner

Module doc: [text and fonts](../product-modules/story/text-and-fonts.md). Plan: [text measure](../product-modules/story/plans/text-measure/master-plan.md).

## Context

The story engine lays a picture out with its own code ([ADR-008](./adr-008-frame-areas.md): areas, tracks, arrangements). It never asks the browser where things are: a picture is data, made by pure functions that run in Node and in the browser alike. That is what lets the model's checks, the batch runners and the tests run without a browser.

Text is the weak spot. Its size comes from an estimate: `textWidth` is the number of letters times a glyph factor (`verbs/children.ts`), `lineEms` a table of letter widths. No real font is measured. The player draws in `'Segoe UI'`, a system font that Linux and macOS don't have, so even a perfect measurement on one machine would be wrong on another. `auto` rows, panel sizes, the overflow checks fed back to the model and text that wraps all rest on the guess.

Two needs make this urgent: live editing (an author changes a word and the picture reflows at once) and heights and reflow from content (a body text in a narrow column, another aspect ratio).

## Options considered

| Option | For | Against |
|---|---|---|
| **A. Browser lays out with CSS**, the engine reads the boxes back | Exact text; CSS grid and flex for free | Layout needs a DOM: the model's checks and the runners would need a headless browser; results change with browser and system; a picture is no longer pure data |
| **B. Better estimate** (more letter tables) | No new moving parts | Still a guess; differs per font |
| **C. A measurer passed into the engine**: the engine keeps its layout and asks a `TextMeasurer` for text sizes; the browser gives canvas metrics of the real font, Node the estimate now and font-file metrics later | Real sizes where it matters; the engine stays pure and synchronous; the same layout code on both sides | Two measurers must agree: they read the same font files |

## Decision

Option C.

1. **Measurer seam.** story-core defines `TextMeasurer` (synchronous: the width of a line; the lines, width and height of a text wrapped to a width). It is passed into layout (`assembleFreeStory`, the areas path). Without one, the engine uses `estimateMeasurer`, which gives today's numbers exactly. One table of text styles (font size from the box, weight, letter spacing, padding) is shared by the renderer and the measurer.
2. **Browser first.** The player and the lab measure with the canvas of the loaded font and lay stories with areas out in the browser. That serves live editing without a round trip. A server measurer on the same font files (fontkit or HarfBuzz as WASM) is in the roadmap; until then the model's checks on the server keep the estimate.
3. **Project fonts.** Fonts are self-hosted web fonts from Google Fonts (SIL Open Font License), shipped as `@fontsource-variable/*` packages and never loaded from Google's servers (GDPR). A project picks one by `Theme.font`, a catalogue id; the default is **Inter**. The catalogue starts with twelve variable fonts that all have Cyrillic.

## Consequences

- The older verbs (`place`, spec v2, mixed mode) keep the estimate until they move onto the measurer.
- A story laid out in the browser may differ slightly from the one stored on the server; the player can show both, and a drift check lists texts whose box and drawn size differ.
- The font files are part of the app; their versions change sizes and are pinned.
- Load: layout in the browser takes little from the server (a layout takes milliseconds); the gain is no headless browser on the server and edits without a round trip.
