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

The estimate was tuned on Segoe UI. The cut-offs found under Inter are listed in [P1-fonts.md](plans/text-measure/P1-fonts.md#cut-offs-under-inter) and are fixed by the measurer (P2 to P5), not by retuning.

## Project fonts

A project picks its font by `Theme.font`, an id from the catalogue. Fonts are self-hosted (`@fontsource-variable/*`), never loaded from Google's servers. The default is Inter.

| Kind | Fonts |
|---|---|
| Sans | Inter (default), Roboto, Open Sans, Source Sans 3, IBM Plex Sans, Manrope, Noto Sans |
| Display | Montserrat, Nunito |
| Serif | Source Serif 4, Lora |
| Mono | JetBrains Mono |

All are variable and cover Latin and Cyrillic. Later: a heading font and a body font as a pair, and fonts a user uploads.

### How fonts load

`apps/story/src/app/project-fonts.ts` imports all twelve packages' CSS once, from the root layout. Each package declares `@font-face` rules only (one per script, with `unicode-range`, `font-display: swap`), so the browser downloads a `.woff2` only when the page draws that family in that script; Next serves the files from `/_next/static/media/`, never from Google. The stage sets `font-family` from `fontOf(project.theme)` on its root, the app's own UI uses Inter; judge stills wait for `document.fonts.ready`.

Weights the stage draws (P2 moves them into `text-styles.ts`):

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

## Font picker

The player's inspector (*How this frame was made*, shown where a story has key frames: the player and the gallery's versions, not the Script lab) opens with a **Project font** picker. It redraws the stage, the rail and the inspector in the chosen catalogue font, or in the project's own font (*As in the project*). The choice is for the session only: it is never saved, and another demo or a reload starts in its own font. Under the select, a preview line shows Latin, Cyrillic and digits at two weights in the shown font. When the project's `theme.font` is not a catalogue id, a note shows the same warning as `compile-script`, and the story is drawn in Inter.

## Code

| Part | Path |
|---|---|
| Font catalogue (`FONT_CATALOGUE`, `fontOf`, `fontStack`, `drawnWeight`, `fontIssues`, `withFont`) | `packages/story-core/src/fonts.ts` |
| Where the fonts are imported (one side-effect import per package) | `apps/story/src/app/project-fonts.ts` |
| The stage's font (`stageStyle`) | `apps/story/src/components/Stage.tsx` |
| The font picker | `apps/story/src/components/FontPicker.tsx`, `FrameInspector.tsx`, `StoryViewer.tsx` (`fontId`) |
| Tests | `packages/story-core/src/__tests__/fonts.test.ts`, `apps/story/src/app/__tests__/project-fonts.test.ts`, `apps/story/src/components/__tests__/stage-font.test.ts`, `font-picker.test.ts`, `story-viewer-font.test.ts` |

Font ids: `inter`, `roboto`, `open-sans`, `source-sans-3`, `ibm-plex-sans`, `manrope`, `noto-sans`, `montserrat`, `nunito`, `source-serif-4`, `lora`, `jetbrains-mono`. An unknown `Theme.font` is not an error: the story is drawn in Inter and `compile-script` warns.

## User stories

#### US-TF-001: A project uses the font its author picked — `Done`
The player draws every text of a project in its `Theme.font`; without one, in Inter.

#### US-TF-002: Text sizes come from the real font — `ToDo`
In the browser, a story with areas is laid out with the measured sizes of its texts; a drift check lists texts whose box and drawn size differ.

#### US-TF-003: Content decides heights, and overflow is handled — `ToDo`
A body text gets the height it needs at its width; a text that does not fit shrinks, is cut or is reported, by the role of its area.

#### US-TF-004: An edited text reflows at once — `ToDo`
In the lab, changing a text lays the picture out again in the browser, without a round trip.

#### US-TF-005: A story reflows to another aspect ratio — `ToDo`
A story with areas plays in 16:9, 9:16, 1:1 and 4:5.
