# Feature: Vocabulary and theme

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

The vocabulary is what a story is drawn with: shapes, icons, text, connectors and paths. A theme decides the colours. It is designed so that an agent can write it (names and roles, never pixel styling) and so that no single icon library is a limit.

## Content kinds

| Kind | Use |
|------|-----|
| `shape` | `rect`, `rounded`, `circle`, `pill`, `line`, with an optional `label`. Slides, plates, bars, bullets, the glowing "idea" dot. A wider shape stacks behind a smaller one. |
| `icon` | A round badge with a glyph (see icon references below). |
| `icon-label`, `detail`, `chapter`, `copy`, `plate`, `lane` | Card-like pieces from the earlier fixtures. |
| `text` | A line of type scaled to its box. `style: 'title'` is left-aligned (a card's title); `style: 'body'` is running text at a fixed size. |
| `connector` | A stroke between two elements that follows them as they move. It can draw (`draw` 0 to 1) and flow; `route: 'elbow'` runs it in horizontal and vertical segments. |
| `path` | A fixed polyline, such as the route in a journey picture. |
| `group` | A titled box that holds other elements (`parentId`) and moves with them as one. Its title is a child element named by `titleId`; its size comes from its children. See [element library](./element-library.md#titled-group-box). |
| `card` | A card whose icon, title, body and flag are child elements, so they can leave it (`decompose`). See [element library](./element-library.md#card). |
| `stat` | A big number and its label. The number shown is tweened between stills (`count`). |
| `list` | One card whose rows are child elements, revealed one by one with `grow`. |
| `chip` | A short pill-shaped tag in its tone colour, e.g. a card's flag. |
| `map` | A [built-in map](./maps.md#built-in-maps) (`western-europe`, `world`, `ch/cantons` or `de/laender`), drawn as one quiet backdrop. Only the regions the story acts on are elements. A script lists them in `regions` (`["FR", { "code": "DE", "figure": "412" }]`), and they become `<map>-fr`, `<map>-de` with the labels `<region>-name` and `<region>-figure`, which wait hidden. In `start`, a map fills the view. A region with a `value` (`{ "code": "PT", "value": 52 }`, `null` for no data) gets the colour of its step on the map's scale: four steps, light to dark, with rounded limits in the natural gaps of the data. `scale` changes that: `{ "steps": 3 }` (or 5), your own `breaks`, or another `tone`. At least three different values are needed. See [maps](./maps.md). |
| `map-region` | One region of a map (`western-europe/CH`), a child of its `map`. Its box comes from the map index. Its colour when lit: the step of its `value`, the "no data" grey for `null`, else its `tone`, or a [`photo`](./maps.md#a-photo-inside-a-country) in place of the colour. On a map with a scale it needs a `value` (or `null`, or a `tone`); without a scale it takes none. It holds its name and figure only. |
| `marker` | A place on a map, such as an office: a dot whose middle is on its `lon` and `lat` (degrees east and north). It is as large on the frame at every zoom (`size` in pixels, 16 if omitted). A script lists markers in the `markers` of an inline map (`{ "name": "Zurich", "lon": 8.5417, "lat": 47.3769, "figure": "180 people" }`), and they become `<map>-zurich` with the labels `-name` and `-figure`, which stand beside it and wait hidden. Two markers of one name need an `id`. `nameSize` (`small`, `normal`, `large`) sets how large the labels are; on the inline map it counts for all names, also those of countries. `country` (`CH`) says which country it is in; omitted, it is the smallest one on the map whose box holds it. `markerSize: "value"` makes the area follow each marker's `value`. A marker and its labels are children of the map, and no verb can take them out of it. |
| `legend` | Explains the colour scale of a map (`mapId`): `title`, a cell per step with the limits under the edges, and "No data" (`noData` renames it) when a region has none. `prefix`, `suffix` and `decimals` write the numbers; without `decimals` they get as many as the limits and the ends need. A `decimals` that makes a limit read as another number is an error. A `highlight` step shows it. |

## Icon references

`icon` is a string `"<set>:<name>"`:

- `lucide:<name>` uses [Lucide](https://lucide.dev) (MIT), with kebab-case names such as `lucide:chart-column`. Language models know these names well.
- `custom:<id>` points at `Project.assets.icons[id] = { viewBox, paths, strokeWidth? }`, a stroked SVG drawn for this story. An agent or an author uses it when no preset fits the meaning (the demo's `custom:slide-cut`).
- A bare name (`sun`, `leaf`, …) is a legacy built-in glyph from the early fixtures.

The renderer keeps an icon-set registry (`ICON_SETS` in `apps/story/src/components/IconGlyph.tsx`). Adding Iconify, Phosphor or a brand set means registering one entry. The project document doesn't change. An unknown icon draws a dashed placeholder instead of failing.

## Tone roles and theme

An element's `tone` is a role: `primary`, `accent`, `neutral`, `surface`, `ink`, `positive`, `warning` or `negative`. `Project.theme.palette` maps the roles to colours, and a role it leaves out falls back to the player's default palette. A brand kit later only swaps the palette. Labels on a pale shape are set dark, and on a strong colour they're set light. Elements without a tone keep the early fixtures' colour-by-position.

**Colours of a drawing** (ADR-007): the model chooses them, and the code repaints none. A drawing's `tone:<role>` is the theme's colour of the role, and it may also use `tone:light` (the theme's near-white, the palette's `surface`), `tone:dark` (its near-black, the palette's `ink`) and `tone:stage` (the stage background), in fills, strokes and gradient stops (`drawingToneColour`). The ids of its gradients are made unique per picture on the page (`DrawingFace`), so the same drawing can stand there in several themes. The guide asks for a theme colour as its tone, never its hex code, so it follows a change of theme; hex is for colours the theme does not have (a brand, a flag). The code rewrites no hex, and the contrast fault names only the theme tone to use (TT round, user decision 2026-12-21). A check (`drawing-contrast.ts`, `drawingContrast`) sends words back to the model when they hardly show (contrast under 3), but only where the ground is sure: bare stage only: a word is judged only when its letters (sized by the text measurer) touch no other part of the drawing and lie over no other element, straight on the stage; anything else (a shape, a tint, paper, another drawing or text behind, a transform, a fade, a gradient) is skipped. Words in a meaning tone are never a fault: they are warnings kept with the version (`input.run.warnings`) and shown in the studio's version menu as "N contrast warnings" for the author's review.

`Project.theme.background` (`#rrggbb`, optional) is the colour of the stage. Without it the stage is dark (`#0b1220`), as in every story so far. On a light background the words that lie on the stage turn dark, and a map takes its light look (see [maps](./maps.md#colours)). A script sets both in `theme`: `{ "palette": {}, "background": "#f8fafc" }`. An AI author may not write a theme. Not tuned for a light stage yet: lines and arrows, the edges of group boxes, lanes, card shadows, and the parked video export.

`Project.theme.font` is an id of the font catalogue (`fonts.ts`; see [text-and-fonts.md](./text-and-fonts.md)). Without it, or with an id the catalogue doesn't know, the story is drawn in Inter. An unknown id is not a validation error: `fontIssues` gives a warning, which `compile-script` prints as `WARNING (font):`.

The Storyboard studio offers six **theme presets** (`theme-presets.ts`): Midnight (today's dark navy stage and default palette), Daylight and Sunset (light stages) and Slate, Ocean and Forest (dark). `withThemePreset(project, id)` sets all eight palette roles and the background, replaces any palette the project had, and keeps the font; `null` (*Let the model choose*) leaves the project, so the answer's palette is used. Tests hold, for every preset: `ink` on `surface` at least 7:1, each colour tone against the background at least 2:1, `primary` against white at least 3:1, five distinct tone colours, and words on the stage (`stageInk`) at least 7:1 against the background.

## Validation

`validateProject(value)` is the contract for an agent-written project. A Zod schema (`projectSchema`) checks shapes and types, and reference checks then report:

- repeated ids (elements, snapshots, beats, speech segments, transitions);
- a beat whose snapshot or speech segment doesn't exist;
- a transition or `via` that names an unknown snapshot;
- a snapshot state for an unknown element, or an unknown parent;
- a connector whose end isn't an element;
- an unknown map or region, a region outside its map or twice on it, a marker that is not on its map or whose labels are not texts of that map, a legend of a map without a scale, scale limits that don't go up;
- an icon that isn't `"<set>:<name>"`, or a `custom:` icon missing from `assets.icons`;
- a timeline that can't be built, such as a missing move between two beats.

`loadProject(json)` and `parseProject(value)` migrate schema 1, validate, and throw a `ProjectValidationError` that lists every issue.

## Code

| Kind | Path |
|------|------|
| Types | `packages/story-core/src/types.ts` (`ShapeKind`, `ToneRole`, `Theme`, `CustomIcon`), `theme.ts` (default palette and background, `stageLook`), `theme-presets.ts` (the six theme presets), `fonts.ts` (font catalogue, `fontOf`) |
| Validation | `packages/story-core/src/validate.ts`, `validate-maps.ts`, `load.ts` |
| Renderer | `apps/story/src/components/IconGlyph.tsx`, `theme.ts`, `Stage.tsx`, `SlotFace.tsx`, `app/project-fonts.ts` |
| Tests | `packages/story-core/src/__tests__/validate.test.ts` |
