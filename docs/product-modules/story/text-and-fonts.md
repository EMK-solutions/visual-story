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
| Estimate | everywhere | the engine's default; the model's checks on the server; the older verbs | `Done` (today's numbers) |
| Browser | player, lab | stories with areas laid out in the browser, live edits, the drift check | `ToDo` (P3, P4) |
| Server | Node | the model's checks, runners, export, with the same font files | `ToDo` (roadmap) |

## Project fonts

A project picks its font by `Theme.font`, an id from the catalogue. Fonts are self-hosted (`@fontsource-variable/*`), never loaded from Google's servers. The default is Inter.

| Kind | Fonts |
|---|---|
| Sans | Inter (default), Roboto, Open Sans, Source Sans 3, IBM Plex Sans, Manrope, Noto Sans |
| Display | Montserrat, Nunito |
| Serif | Source Serif 4, Lora |
| Mono | JetBrains Mono |

All are variable and cover Latin and Cyrillic. Later: a heading font and a body font as a pair, and fonts a user uploads.

## Code

| Part | Path |
|---|---|
| Font catalogue (`FONT_CATALOGUE`, `fontOf`, `fontStack`, `drawnWeight`, `fontIssues`, `withFont`) | `packages/story-core/src/fonts.ts` |
| Tests | `packages/story-core/src/__tests__/fonts.test.ts` |

Font ids: `inter`, `roboto`, `open-sans`, `source-sans-3`, `ibm-plex-sans`, `manrope`, `noto-sans`, `montserrat`, `nunito`, `source-serif-4`, `lora`, `jetbrains-mono`. An unknown `Theme.font` is not an error: the story is drawn in Inter and `compile-script` warns.

## User stories

#### US-TF-001: A project uses the font its author picked — `ToDo`
The player draws every text of a project in its `Theme.font`; without one, in Inter.

#### US-TF-002: Text sizes come from the real font — `ToDo`
In the browser, a story with areas is laid out with the measured sizes of its texts; a drift check lists texts whose box and drawn size differ.

#### US-TF-003: Content decides heights, and overflow is handled — `ToDo`
A body text gets the height it needs at its width; a text that does not fit shrinks, is cut or is reported, by the role of its area.

#### US-TF-004: An edited text reflows at once — `ToDo`
In the lab, changing a text lays the picture out again in the browser, without a round trip.

#### US-TF-005: A story reflows to another aspect ratio — `ToDo`
A story with areas plays in 16:9, 9:16, 1:1 and 4:5.
