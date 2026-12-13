# P1 — Maps that highlight and colour (MP1)

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

The story engine gets its first map: Western Europe, drawn as SVG from boundary data. Countries light up (UC-MAP-001), one is in focus while the others step back (UC-MAP-002), and countries are coloured by value with a legend (UC-MAP-011).

Read first:

- [ADR-004](../../../../technical-architecture/adr-004-story-maps.md): all decisions, including "Details accepted with the criteria"
- [use cases](../../use-cases/maps.md), [criteria](../../use-cases/acceptance/maps.md), [common criteria](../../use-cases/acceptance/common.md)
- `packages/story-core/AGENTS.md` (pure functions of time, exports through `src/index.ts`, file size) and the root `AGENTS.md`
- data sets `market-entry.json`, `sales-by-country.json` in `packages/story-core/src/fixtures/data-sets/`

From MP0: the checker (`pnpm --filter @visual-flow/story-core lint`) needs a running test for every *auto* criterion of a `Supported` map case, named by its ID, in `packages/story-core/src/__tests__/acceptance/`. IDs elsewhere don't count.

**Decided by the product manager on 2026-12-13** (the recommended answer each time):

| # | Question | Answer | Needed for |
|---|---|---|---|
| Q1 | Download one Natural Earth file and install the packages listed under [Source data](#source-data-and-build)? | Yes | MP1.1a |
| Q2 | Extra criterion AC-MAP-011-13 (*auto*): "Each step of the demo's scale is used by at least one country"? | Yes | MP1.5a |
| Q3 | How are the number of steps and their limits chosen? See [Colour scale](#colour-scale) | Four steps, limits in the natural gaps of the data, rounded; the author may choose three or five, or give the limits | MP1.5a |

## Design

### Overview

```
Natural Earth file (not in git)
   │  packages/story-maps/scripts (by hand, build-time only)
   ├──► story-core/src/maps/generated/western-europe.index.json     boxes, anchors, names, projection
   └──► story-maps/src/generated/western-europe.coarse.json         outlines as SVG paths
story script ─compileScript (story-core, index only)─► Project ─stateAt─► boxes, highlight, dim
Stage (apps/story, also used by apps/web) ─loadOutlines (story-maps)─► draws
```

`story-core` never imports `story-maps`. `story-maps` imports types from `story-core`.

### Source data and build

**One source file** for all detail levels. Coarse (MP1) and fine (MP2) are two simplifications of the same lines, so the country does not jump when they cross-fade, and MP2 needs no new download. The 1:50m file is not used: its coast is drawn separately.

| | |
|---|---|
| File | `ne_10m_admin_0_countries.geojson`, Natural Earth `v5.1.2`, public domain |
| URL | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson` |
| Size | 13,287,234 bytes on disk, 4,725,936 bytes transferred (gzip). Read with HTTP HEAD on 2026-12-13 |
| Identity | git blob `5ebc66e25fc1af01edaebe9375c546655e04cf1e` (SHA-1 of `blob <size>\0<bytes>`), from the GitHub contents API |

This is Natural Earth's own repository at a fixed tag. The zip on naturalearthdata.com is smaller (4.9 MB) but has no version in its address and needs two more packages (unzip, shapefile).

**Packages**, all `devDependencies` of `packages/story-maps`, exact versions:

| Package | Version | Licence | For |
|---|---|---|---|
| `d3-geo` | 3.1.2 | ISC | Projection and clipping |
| `topojson-server`, `topojson-client` | 3.0.1, 3.1.0 | ISC | Shared borders |
| `topojson-simplify` | 3.0.3 | ISC | Simplifying without gaps between neighbours |
| `@types/d3-geo`, `@types/topojson-server`, `@types/topojson-client`, `@types/topojson-simplify`, `@types/topojson-specification`, `@types/geojson` | 3.1.1, 3.0.4, 3.1.5, 3.0.3, 1.0.5, 7946.0.16 | MIT | Types |

Together about 0.6 MB unpacked. They bring `d3-array`, `internmap` (ISC) and `commander` 2 (MIT). `tsx`, `typescript`, `vitest`, `@types/node` are already in the workspace; use the same ranges as `story-core` and `apps/story`.

**Where the source lives:** `packages/story-maps/sources/`, ignored by git. Committed: `sources.json` (per file: name, url, bytes, gitBlob, licence) and `SOURCES.md` (source and licence in words). `fetch:sources` downloads only what is missing and refuses a file whose size or blob hash is different.

**Scripts** in `packages/story-maps/package.json`: `fetch:sources`, `build:maps` (add `--check`: compare with the committed files, write nothing), `lint` (echo, as in `packages/shared`), `test`, `typecheck`. **Never name a script `build`**: `turbo build` and `dependsOn: ["^build"]` would run it in CI, where there is no source file.

**Build rules:**

1. Config per map: `{ id, title, centre: [lon, lat], width: 1920, height: 1080, margin: 24, regions: [{ code, adm0, name, mainPart?, anchor? }] }`. `adm0` is matched with the property `ADM0_A3` (`ISO_A2` is missing for France). `code` is ISO 3166-1 alpha-2.
2. `western-europe`: centre 4°E 48.5°N; PT, ES, FR, IE, GB, BE, NL, LU, DE, CH, AT, IT, DK in the order of `sales-by-country`, names as in that data set.
3. Main part: keep the polygons whose box centre lies in `mainPart` `[west, south, east, north]`; drop the region's other polygons. FR `[-5.5, 41.2, 10, 51.3]` (with Corsica), ES `[-10, 35.95, 4.6, 44]` (with the Balearics; without Ceuta, Melilla, the Canaries), PT `[-10, 36.5, -6, 42.5]`, GB `[-9, 49.5, 2, 61]` (with Shetland), NL `[3, 50.5, 7.5, 53.8]`, DK `[7.5, 54.4, 15.5, 58]`, IT `[6.4, 36.5, 18.8, 47.3]`. No `mainPart`: all polygons.
4. Projection: Lambert azimuthal equal-area (`geoAzimuthalEqualArea`, `precision(0)`), sphere. Fit the box of all main parts into the map minus `margin`, centred. Expected scale about 2.6 km per unit; Western Europe takes the middle half of the width, with open Atlantic on the left for the legend.
5. Clip to the map plus 40 units on each side. The map has the shape of the frame, so a full-size map has no cut edges.
6. Every other country in the window is "land": plain, can't be highlighted.
7. Project first, then build the topology, then simplify in the plane: minimum triangle area 0.8 units² (planned 0.35; raised for the budget of rule 11), drop rings under 4 units², but never a region's largest ring. Round to 0.1. Rings as `M x y L x y … Z`, absolute, one path per region, fill rule `evenodd`.
8. `geoPath(projection).context(collector)` gives planar rings with no extra package.
9. Anchor, on the region's largest ring: at the height of its centre of area, the middle of the longest piece of land there, or the projected `anchor` of the config.
10. Before any map: the corrections of `corrections.ts` move land between countries of the source (Crimea to Ukraine, product owner 2026-12-13).
11. Budget: outlines file at most 200 KB, index at most 10 KB. Over it: raise the triangle area, not the budget.

**Generated formats** (JSON, one region per line, marked `linguist-generated=true -diff` in `.gitattributes`):

```ts
// story-core/src/maps/index.ts (Zod schema `mapIndexSchema`, parsed on import like the data sets)
interface MapIndex {
  id: string;                 // 'western-europe'
  title: string;              // 'Western Europe'
  source: string;             // 'Natural Earth v5.1.2, ne_10m_admin_0_countries'
  attribution?: string;       // text that must be shown on the map; none for Natural Earth
  hash: string;               // first 16 hex digits of the SHA-256 of the outlines' content
  width: number; height: number;
  projection: { type: 'lambert-azimuthal-equal-area'; centre: [number, number]; scale: number; translate: [number, number] };
  regions: MapRegion[];
}
interface MapRegion { code: string; name: string; shownCode?: string /* 'UK' for GB */; box: Box; anchor: { x: number; y: number }; labelRoom: number /* width of land at the anchor */; labelSide?: 'below' /* labels under the region; Luxembourg only */ }  // map units

// story-maps/src/index.ts
interface MapOutlines { id: string; detail: 'coarse'; hash: string; regions: Record<string, string>; land: string }
```

`hash` is the SHA-256 of `JSON.stringify({ regions, land })` with regions in index order. It is taken from the content, not the bytes, so line endings don't matter.

**In step and tested in CI without the source:** one build writes both files. `packages/story-maps/src/__tests__/generated.test.ts` reads only the committed files: same id, codes and order; `hash` recomputed and equal in both; each index box equals the box of its path (0.1); each anchor is inside its path; the projection settings reproduce `d3-geo`; the size budget.

### Kinds and types (`types.ts`)

```ts
| { kind: 'map'; map: string; scale?: ColorScale }
| { kind: 'region'; region: string;      // '<map id>/<code>', split at the last '/'
    value?: number | null;                // null: no data; omitted: not coloured by value
    nameId?: string; figureId?: string }  // its label's `text` children
| { kind: 'legend'; mapId: string;        // element id of the map whose scale it explains
    title?: string; prefix?: string; suffix?: string; decimals?: number; noData?: string /* omitted: 'No data' */ }

export interface ColorScale { min: number; max: number; breaks: number[]; tone?: ToneRole }
// breaks: lower limits of steps 2…n, ascending, 2 to 4 of them; a value on a limit belongs to the higher step
// ElementState
highlight?: number;  // region only, 0 quiet … 1 its colour. Omitted: 0
dim?: number;        // map only, 0 normal … 1 invisible; children keep their opacity. Omitted: 0
```

| Kind | `baseSize` | `isCard` | `isStroke` | `canHaveChildren` | Title |
|---|---|---|---|---|---|
| `map` | 1920×1080 | no | no | yes | the map's title |
| `region` | 200×200, replaced by the index box | no | no | yes | the region's name |
| `legend` | 420×150, replaced by `legendSize` | yes | no | no | `title` |

Labels are ordinary `text` elements (style `title`, `align: 'center'`, `tone: 'light'`), children of the region. So `stateAt` gives their box and opacity like any other element, and they follow the country when it moves (MP3). No separate label kind.

### Layout

In `verbs/map-layout.ts`, called from `children.ts` (`naturalSize`, `compositeLayout`):

```ts
export function regionBox(content: ContentOf<'region'>): Box;             // map units
export function mapLayout(map: Element, elements: readonly Element[]): CompositeLayout;
export function regionLayout(region: Element, elements: readonly Element[]): CompositeLayout;
export function legendSize(legend: Element, elements: readonly Element[]): Size;
export function mapBoxIn(window: Box): Box;                               // largest 16:9 box, centred
export function cornerBox(size: Size, view: Camera, corner: Corner): Box; // 5% of the view's height from both edges
```

- A region's box is its index box as fractions of the map. Boxes of neighbours overlap; that is expected.
- Label: name box 54 units high (font 28), figure box 70 high (font 36), both as wide as `textSize` says, centred across on the anchor. The font of a name is 28, 22 or 18 (`maps/label-size.ts`): the largest at which the estimated words are at most 1.4 × `labelRoom`, else 18. A name of several words takes two lines (`lines: 2`) when that makes it larger or when it does not fit. Boxes, figure and overlap scale with the font. With `labelSide: 'below'` the font is 18 and the labels start 2 units under the region's box, centred on that box. Name alone: centred on the anchor. A region that has a figure: name above figure, overlapping by 8, the pair centred on the anchor, **also while the figure is hidden**, so the name does not move when it appears. Label boxes may be larger than the region's.
- `start`: a map fills the view (`mapBoxIn(camera)`), without the 10% margin. Other shown elements are arranged over it as today. The camera is fitted to those others only; otherwise it would zoom out. Two maps in one `start` is an error.
- Other verbs treat a map as an ordinary element of 1920×1080.

### Highlight and dim over time

- `interpolateElementState` tweens both like `selection` (missing = 0), and keeps the value also when it is 0.
- `verbs/map-look.ts` gives every still its look, at the three places where `builder.ts` calls `withValues`:

```ts
export interface MapLook { highlight?: number; dim?: number; opacity?: number }
export function withLooks(elements, states, looks: Readonly<Record<string, MapLook>>): Record<string, ElementState>;
export function carriedLooks(elements, previous: Readonly<Record<string, ElementState>> | undefined, held: ReadonlySet<string>): Record<string, MapLook>;
// CommitOptions gains: looks?: Record<string, MapLook>
```

`commitStill` uses `{ ...carriedLooks(previous still), ...options.looks }`: other verbs keep the map as it is, and `back` and `return` go on from the still they show. Looks come from the still, not from a new field of the draft. `withLooks` writes `highlight` on every region and `dim` on every map, so `stateAt` always has them, and leaves every other kind alone. The opacity of a held or hidden label is not carried.

### Colours (`story-core`)

`packages/story-core/src/theme.ts` takes `DEFAULT_PALETTE` from `apps/story/src/components/theme.ts`, which re-exports it; values unchanged.

`packages/story-core/src/maps/colors.ts`:

```ts
export const MAP_COLORS = { dark: { land: '#2b374a', noData: '#94a3b8' }, light: { land: '#cbd5e1', noData: '#a3afc0' } } as const;
export const MAP_FOCUS = { steppedBack: 0.35, dim: 0.55, labelOpacity: 0.5 } as const;
export function scaleColors(base: string, steps: number, look?: 'dark' | 'light'): string[];              // light → dark
export function regionFill(color: string, highlight: number, dim: number, quietLand: string): { color: string; opacity: number };
export function relativeLuminance(hex: string): number;
```

`packages/story-core/src/maps/paint.ts`:

```ts
export interface RegionPaint { color: string; step?: number /* 1-based */; isNoData: boolean }
export function regionPaint(project: Pick<Project, 'story' | 'theme'>, regionId: string): RegionPaint;
```

- **Paint of a lit region:** its map has a `scale` and it has a `value`: the step's colour, or `noData` for `null`. Otherwise its `tone`, or `primary`. A palette entry that is not `#rrggbb` falls back to `DEFAULT_PALETTE`.
- **Stepped-back rule of ADR-004:** quiet land at opacity `1 − dim`, with the paint over it at opacity `highlight`. `opacity = h + (1 − h)(1 − dim)`, each sRGB channel `= (h · paint + (1 − h)(1 − dim) · land) / opacity`. At `highlight` 0 a region equals the dimmed land exactly.
- **The backdrop leaves out the regions that have their own element**, otherwise a half-clear region would show the land under it.
- **Colour steps:** in OKLab, lightness evenly from 0.86 to 0.54, hue of the scale's tone, chroma factor from 0.4 to 1, reduced by 3% at a time until the colour fits sRGB. So steps get darker for every brand colour, also in greyscale. With the default blue and four steps: `#bad2fe`, `#84aefe`, `#5489f6`, `#2361e9`. The darkest keeps at least 1.8:1 against the land.
- **No data:** grey with diagonal hatching in the country and the legend, so it differs from every step in greyscale too.
- **Light and dark:** the stage is dark unless the theme sets a `background` (added after the MP1.5b preview). `mapColors(project)` gives land, border and "no data" for the stage of the project; `MAP_COLORS` has the greys of both looks, and `regionFill` takes the quiet land as its last argument.

### Colour scale

`packages/story-core/src/maps/scale.ts`:

```ts
export function naturalBreaks(values: readonly number[], steps: number): number[][]; // sorted groups
export function roundLimit(below: number, above: number): number;                     // below < limit ≤ above
export function resolveScale(values: readonly (number | null)[], wish?: { steps?: 3 | 4 | 5; breaks?: number[]; tone?: ToneRole }): ColorScale;
export function scaleStep(scale: ColorScale, value: number): number;                  // 1 … breaks.length + 1
```

**Decided (Q3):**

- Steps: 4 unless the author says 3 or 5. With only three different values: 3. Fewer than three is an error that suggests lighting the countries without values. More steps than different values is an error.
- Limits: the split with the least spread inside the groups (Jenks natural breaks; exact, by dynamic programming over the sorted values; on a tie the first split). Then the roundest number in each gap: step sizes 5, 2, 1 × powers of ten from large to small, the first with a multiple in `(below, above]`; of several, the one nearest the middle.
- For the demo: 6 · 41 · 45 · 52 | 74 · 88 · 121 | 176 · 187 · 214 | 368 · 412, limits **60, 150, 300**. The darkest step is exactly Germany and France, as the line says. Every step is used, always.
- Rejected: equal widths (with five steps, one is empty for this data) and equal counts (Spain would share the step of Germany and France).

### Legend

```ts
export interface LegendModel { title?: string; steps: Array<{ step: number; color: string }>; labels: string[]; noData?: { label: string; color: string } }
export function legendModel(project: Pick<Project, 'story' | 'theme'>, legendId: string): LegendModel; // in maps/paint.ts
```

`labels` has one entry more than `steps`: minimum, limits, maximum, written with `formatStat`. `noData` is there when a region of the map has the value `null`. The player draws exactly this model: title (font 28), a bar of cells 84×26 with the labels (font 24) under the cell edges, then a hatched cell with "No data". No paper behind it. The measures are exported as `LEGEND` from `map-layout.ts`, so size and drawing agree.

### Writing a map in a script

Inline form, expanded like inline cards (`verbs/map-elements.ts`, called from `expandCards`):

```ts
interface InlineMapContent {
  kind: 'map'; map: string;
  regions: Array<string | { code: string; name?: string; figure?: string; value?: number | null; tone?: ToneRole }>;
  names?: 'full' | 'code';   // omitted: full; also on one region; a region's own `name` wins
  scale?: { steps?: 3 | 4 | 5; breaks?: number[]; tone?: ToneRole };  // omitted: default scale when a region has a value
}
```

It becomes the `map`, one `region` per entry (`<map>-<code in lower case>`), `<region>-name` (from the index unless given) and `<region>-figure`. `regions` is required in the inline form. The object in `elementSchema` is strict, so a mistake in `regions` is reported and not silently dropped. Names and figures wait hidden (`revealLater`) until a step shows them.

New verb (`verbs/highlight.ts`):

```ts
export interface HighlightStep {
  on: string[];                              // regions of one map, or the map itself: all its regions
  others?: 'keep' | 'dim';                   // omitted: keep
  label?: 'none' | 'name' | 'figure';        // omitted: name; figure: name and figure
  legend?: string;                           // a legend that appears with this step
  legendAt?: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';  // omitted: bottom-left
  line: string; title?: string; seconds?: number /* 1 */; ease?: TransitionEase /* settle */;
}
```

- `keep`: the named regions go to 1, the map's `dim` to 0, stepped-back regions back to 1, shown labels stay.
- `dim`: the named regions go to 1; every other region with `highlight` above 0 to 0.35 with its name at opacity 0.5; its figure hides; quiet regions stay quiet; the map's `dim` goes to 0.55.
- All named regions start together, without timing windows. The label starts with its region.
- Map, regions and camera do not move. The legend enters by fading in place.
- Errors: not a region or a map; regions of two maps; map not on screen; `figure` for a region without one; a legend of another map or already on screen.

Other changes to verbs: `start` (above). `compileScript` holds the labels. `focus`, `grow`, `zoom` and the others are unchanged. `highlight` and the map kinds are **not** in `agentScriptSchema`: AI-authored maps are out of scope, and the model's schema must stay the same.

**The three demos**, short form (`apps/story/scripts/<id>.script.json`, with `title` and `intent`):

```jsonc
// uc-map-001                     elements: europe
{ "id": "europe", "content": { "kind": "map", "map": "western-europe", "regions": ["FR", "DE", "ES"] } }
"start": { "show": ["europe"], "line": "These are our markets in Western Europe." }
{ "verb": "highlight", "on": ["europe-fr"], "line": "We started in France." }
{ "verb": "highlight", "on": ["europe-de"], "line": "Then Germany." }
{ "verb": "highlight", "on": ["europe-es"], "line": "And this year, Spain." }

// uc-map-002                     same element
"start": { "show": ["europe"], "line": "This is where we work." }
{ "verb": "highlight", "on": ["europe-fr", "europe-de", "europe-es"], "line": "We are in three countries: France, Germany and Spain." }
{ "verb": "highlight", "on": ["europe-de"], "others": "dim", "line": "Let's talk about Germany." }
{ "verb": "highlight", "on": ["europe-es"], "others": "dim", "line": "Now Spain." }

// uc-map-011
{ "id": "europe", "content": { "kind": "map", "map": "western-europe", "regions": [
  { "code": "PT", "value": 52 }, { "code": "ES", "value": 214 }, { "code": "FR", "value": 368, "figure": "368" },
  { "code": "IE", "value": null }, "… all 13 with their values from sales-by-country; DE has the figure 412, no other country has one" ] } }
{ "id": "legend", "content": { "kind": "legend", "mapId": "europe", "title": "Revenue, M EUR" } }
"start": { "show": ["europe"], "line": "Here is Western Europe." }
{ "verb": "highlight", "on": ["europe"], "label": "none", "legend": "legend", "line": "This is our revenue by country." }
{ "verb": "highlight", "on": ["europe-de", "europe-fr"], "label": "figure", "line": "The strongest are Germany and France." }
```

Checked against the design: every *auto* criterion of the three cases can be read from these scripts with `stateAt`, the index, `regionPaint` and `legendModel`.

### Drawing (`apps/story/src/components/`)

- `MapFace.tsx`: one SVG, `viewBox` = the map; land and the regions without an element as paths in `land`, stroked with `border`; opacity `1 − dim`. When the map is narrower than the frame, a mask fades its outer 6%, so it has no cut edges.
- `RegionFace.tsx`: the region's path with the `viewBox` of its index box and `overflow: visible`; fill from `regionFill(regionPaint(…))`; hatching over it at opacity `highlight` for no data. Pattern ids from `useId`.
- Borders: 1.5 px on the frame. Stroke width in map units = 1.5 × map width in units ÷ (drawn width of the map × camera scale). Neighbours share the same simplified line, so double strokes coincide.
- `LegendFace.tsx`: draws `legendModel`.
- Labels: white, with a dark halo (`text-shadow`), the same on every fill, so nothing flips while a colour changes. `onPaper` is false for a child of a region; their article has `overflow: visible`.
- Order (`map-layer.ts`): everything inside a top-level map stays under strokes and other elements (z below 9999): map 0, regions 3000 + 1000 × `highlight`, labels 6000. Today's order by depth (200,000 per level) would put a country above a title or the legend. A region that has gone elsewhere (`focus`) lies above boxes and cards and under words (30000 + its width, at most 4999); the labels of all such regions lie above all of them (35000).
- `SlotFace` returns `null` for the three kinds; `Stage` renders the faces.

### Loading outlines

```ts
// packages/story-maps/src/index.ts
export function loadOutlines(mapId: string): Promise<MapOutlines>;      // fetch of the file's address (not `import()`, see Review B1); one promise per map; a failed one is forgotten
export function outlinesOf(mapId: string): MapOutlines | undefined;     // what is loaded, synchronous
// story-core
export function projectMaps(project: Project): string[];                // distinct map ids of the `map` and `region` elements
// apps/story/src/components/use-map-outlines.ts
export function useMapOutlines(project: Project | null): { status: 'ready' | 'loading' | 'failed'; retry: () => void };
```

- **`Stage` waits, so every place is covered:** player, lab, storyboard, print view, contact sheet, and the slide editor in `apps/web`, which imports this `Stage`. Until all outlines are there it shows the empty stage with "Loading the map…", never a picture without its map. On failure: "The map could not be loaded." and a *Try again* button. Today's body of `Stage` becomes `StageView` in the same file, unchanged.
- A project without a map is `ready` on the first render, with no effect and no request.
- **The clock waits too:** `StoryViewer` disables its buttons, time slider and keys until `ready`. `use-story-playback.ts` in `apps/web` starts playing by itself, so its clock runs only when `ready`.
- A seek right after opening keeps its time; the first drawn frame is the one at that time.
- The index is part of `story-core`, so `stateAt`, the outline and the step stops work before the outlines arrive.

### Lints, and existing stories

- `lint.ts`: `map` joins `BACKDROPS`. Attached regions are not checked already. New: labels of regions **are** checked (a child of a region counts as standing on its own), so two country names on top of each other, or a name under the legend, are found. The name and the figure of one region are not compared with each other: they overlap by design.
- `name-advice.ts`: `nameAdvice(project)` reports key pictures with more than five names at full strength (a two-letter name counts half) with suggestions. Report only, printed by `compile-script`; nothing else reads it. Limits: `NAME_LIMITS`.
- `motion-lint.ts`: no code change needed. A region's and a label's root is its map, so they never cross each other. Tests prove it.
- Nothing changes for stories without a map: new fields are optional, `withLooks` touches only maps and regions, `BACKDROPS` and the new lint rule name only the new kinds, `Stage` passes straight through. Proof: `replay.test.ts` snapshots and all present tests unchanged.

## Steps

`pnpm check` is green after every step. Commit format: `feat(story): <what> (MP1.<n>)`.

### [x] MP1.1a Package `story-maps`: source list and build script
- Files: `packages/story-maps/` `package.json`, `tsconfig.json` (with `src` and `scripts`, Node types), `vitest.config.ts` (tests in `src/**` and `scripts/**`), `sources.json`, `SOURCES.md`, `scripts/fetch-sources.ts`, `scripts/build-maps.ts` (command line only), `scripts/build/config.ts`, `geometry.ts` (main parts, projection fit, planar rings), `outlines.ts` (topology, simplify, paths, hash), `build-map.ts` (`buildMap(features, config): { index: MapIndex; outlines: MapOutlines }`), `src/types.ts` (`MapOutlines`), `src/index.ts` (types only for now) (create; `story-core` is a workspace dependency); `.gitignore` (`packages/story-maps/sources/`); `pnpm-lock.yaml`. `MapIndex` is declared in `packages/story-core/src/maps/types.ts` (create) and exported from `index.ts`
- Tests: `scripts/build/__tests__/build-map.test.ts` with a small hand-written GeoJSON (two countries that share a border, one with an overseas part, one neighbour, one tiny island): the shared border has the same points in both paths; the overseas part is dropped and does not stretch the box; the neighbour is land, not a region; the tiny island goes, a small country's largest ring stays; the anchor of a U-shaped country is inside it; two runs give the same result; an unknown `adm0` is an error that names it. `fetch-sources.test.ts`: the blob hash of a known text; wrong size or hash is refused, without network
- Docs: `SOURCES.md`: file, version, URL, date, public domain, suggested credit, disputed borders as drawn by Natural Earth, how to rebuild
- Acceptance: `pnpm check` green on a clone without `sources/`; `pnpm build` does not start the map build
- Parallel: no

### [x] MP1.1b Build `western-europe`, index in `story-core`
- Files: `packages/story-core/src/maps/generated/western-europe.index.json`, `packages/story-maps/src/generated/western-europe.coarse.json` (generated, committed); `packages/story-core/src/maps/index.ts` (create: `mapIndexSchema`, `MAP_IDS`, `getMap(id)`, `getRegion(ref)`, `splitRegionRef(ref)`), `maps/projection.ts` (create: `projectLonLat(index, lon, lat): { x; y }`), `src/index.ts`; `packages/story-maps/src/index.ts` (`loadOutlines`, `outlinesOf`); `.gitattributes`
- Tests: `packages/story-maps/src/__tests__/generated.test.ts` (the list under "In step"), plus: France's box is narrower than 450 and holds Brest, Nice and Bastia; `projectLonLat` equals `d3-geo` within 0.05 for six cities. `outlines.test.ts`: `outlinesOf` is empty before and filled after loading; two calls share one promise; an unknown map is rejected and can be asked again. `packages/story-core/src/__tests__/maps.test.ts`: 13 codes with the names and codes of `sales-by-country`; every box inside the map; every anchor inside its box; `getRegion('ch/cantons/ZH')` splits at the last slash and returns nothing for an unknown map
- Docs: `docs/product-modules/story/maps.md`: which parts are drawn (Corsica, Balearics, Shetland yes; overseas parts, Canaries, Azores, Madeira, Ceuta, Melilla, Lampedusa no); ADR-004: source file and version
- Acceptance: `build:maps --check` reports no difference; both budgets hold; open the outlines once as an SVG (temporary file, not committed) and look at all 13 countries, the shared borders and the edges
- Parallel: no

### [x] MP1.2 Engine: kinds `map`, `region`, `legend`; boxes; validation; script form
- Files in `packages/story-core/src/`: `types.ts`, `kinds.ts`, `validate.ts`; `validate-maps.ts` (create: `mapIssues(project)`, called from `referenceIssues`); `maps/project-maps.ts` (create: `projectMaps`); `verbs/map-layout.ts` (create), `verbs/children.ts` (call it), `verbs/map-elements.ts` (create), `verbs/cards.ts` (`ScriptElement`, `expandCards`), `verbs/script.ts` (inline form in the schema, labels in `revealLater`), `verbs/start.ts`, `verbs/place-size.ts` (`legend` in `FIXED_TYPE`), `index.ts`
- Files outside, so that every switch over kinds compiles: `apps/story/src/components/SlotFace.tsx` (`null`), `apps/web/src/components/dev/story-structure.ts` (`contentDetail`: map id, region ref, `legend of <mapId>`)
- Types: all three kinds and `ColorScale` as above. Until MP1.5a the inline form rejects `scale` and `value` with "not supported yet"
- Validation: unknown map or region; a region that is not the child of a `map` with the same map id; the same region twice in one map; `nameId` and `figureId` are `text` children; `legend.mapId` is a `map` with a `scale`; `breaks` ascending, 2 to 4, between `min` and `max`; `highlight` and `dim` between 0 and 1, `highlight` only on regions, `dim` only on maps
- Tests: `map-elements.test.ts` (ids, names, figure, string and object entries, unknown code names the map, a mistake in `regions` is reported), `map-layout.test.ts` (region boxes equal the index at 1920×1080 and scale with the map; label alone and with a figure; the name does not move when the figure shows; Luxembourg's label may be larger than its box), `maps-start.test.ts` (map fills the view, the camera stays the frame; a title over a map; two maps fail; a `place` step with a map in `center` compiles), `validate-maps.test.ts` (each rule), `story-structure.test.ts` in `apps/web` (three kinds)
- Docs: `vocabulary-and-theme.md` (kinds), `packages/story-core/AGENTS.md` (file table: `maps/`, `verbs/map-*.ts`, `validate-maps.ts`)
- Acceptance: `agentScriptJsonSchema()` is the same as before (compare once by hand); a script with a quiet map compiles with `compile-script` and gives no warnings
- Parallel: no

### [x] MP1.3 Engine: `highlight`, `dim`, the verb `highlight`, lint
- Files in `packages/story-core/src/`: `interpolate.ts`; `verbs/map-look.ts`, `verbs/highlight.ts` (create); `verbs/builder.ts` (`CommitOptions.looks`, three calls), `verbs/script.ts` (step, schema with the literal `verb: z.literal('highlight')`, because the checker reads it; not in `agentSteps`; `actedOn` gives `[]`); `theme.ts`, `maps/colors.ts`, `maps/paint.ts` (create; tone and land; steps come in MP1.5a); `lint.ts`; `index.ts`; `apps/story/src/components/theme.ts` (re-export of `DEFAULT_PALETTE`)
- `legend` and `legendAt` of the verb are accepted from MP1.5a
- Tests: `map-look.test.ts` (both values tween, 0 is kept, an element without them gets none; a child's opacity at `dim` 1; looks carried by `zoom`, by `zoom.return` and by `back`), `verbs-highlight.test.ts` (keep adds up; dim steps the others back; keep after dim restores; map id means all regions; labels none, name, figure; the figure of the others hides; each error), `map-colors.test.ts` (`regionFill` at the corners of both values; at `highlight` 0 it equals the dimmed land for five values of `dim`; at 1 the paint with opacity 1; a theme tone; a palette entry that is not hex), `map-lint.test.ts` (neighbouring regions with overlapping boxes: no still and no motion issue; two names on top of each other, and a name under another element: found; the name and figure of one region: not; a story without maps: same issues as before)
- Docs: `motion-verbs.md` (`highlight`, with the three `others` and `label` behaviours), `model.md` (two new state values)
- Acceptance: `replay.test.ts` snapshots unchanged; no file over 800 lines (`script.ts` has 636 now)
- Parallel: no

### [x] MP1.4a Player: outlines loaded before anything is drawn
- Files: `apps/story/src/components/use-map-outlines.ts` (create), `Stage.tsx` (`Stage` waits, `StageView` draws), `StoryViewer.tsx`; `apps/story/package.json`, `next.config.ts`, `apps/web/package.json`, `next.config.ts` (dependency and `transpilePackages`), `apps/web/src/components/slide-editor/story/use-story-playback.ts`; `pnpm-lock.yaml`
- Tests: `apps/story/src/components/__tests__/map-loading.test.ts` with `renderToStaticMarkup`: before loading, `Stage` at 0 s and at a later time shows the loading text and **no** element; after `loadOutlines` the same call draws the elements; `StoryViewer` has its buttons and slider disabled before and enabled after; a project without a map is drawn at once and `loadOutlines` is not called. Failure: text and button
- Docs: `storyline-playback.md`: the player waits for map outlines
- Acceptance: both apps start. With the network slowed in the browser tools, open a quiet-map script in `/lab` and seek at once: the loading text, then the frame at that time (the map itself is drawn from MP1.4b on). Story frames in the slide editor play as before
- Parallel: yes, together with MP1.5a (no file in common except `pnpm-lock.yaml`, which MP1.5a does not touch). In one worktree: one after the other

### [x] MP1.4b Player: map, countries, labels. **Preview before the commit**
- Files in `apps/story/src/components/`: `MapFace.tsx`, `RegionFace.tsx`, `map-layer.ts`, `map-border.ts` (`borderWidth(map, drawnWidth, cameraScale)`) (create), `Stage.tsx`, `label-color.ts`; `apps/story/scripts/uc-map-001.script.json`, `uc-map-002.script.json` (create)
- Tests: `map-stage.test.ts`: the backdrop has no path for a region with its own element; fill of a region at 0, half-way and 1; dim 0.55 is on the backdrop and not on the region or the label; order map < region < label < stroke < title, and a lit region above a quiet one; border width halves at twice the camera scale; pattern ids differ between two stages; an inset map has the edge mask, a full one has not. `picture-lint.test.ts` picks up both scripts by itself
- Preview: `/lab?script=uc-map-001` and `uc-map-002`, tab Play, also seeking back and forth. Screenshots of each key snapshot and the middle of each move. The product manager sees them before the commit and looks at: quiet land visible enough, lit against quiet, dimmed map still recognisable, label halo
- Acceptance: criteria AC-MAP-001-9, -10 and AC-MAP-002-9, -10 look right; existing demos (`beyond-slides`, one use-case demo, `verbs-demo`) look the same as before
- Parallel: no

### [x] MP1.5a Engine: colour by value and the legend
Needs the answers to Q2 and Q3.
- Files in `packages/story-core/src/`: `maps/scale.ts` (create), `maps/colors.ts` (`scaleColors`), `maps/paint.ts` (steps, no data, `legendModel`), `verbs/map-elements.ts` (`value`, `scale`), `verbs/map-layout.ts` (`legendSize`, `LEGEND`, `cornerBox`), `verbs/highlight.ts` (`legend`, `legendAt`), `index.ts`
- Tests: `map-scale.test.ts` (demo data gives 60, 150, 300; three and five steps; every step used for twenty fixed lists, with equal values, negative values and decimals; a value on a limit; `null` skipped; too few values; own limits; `roundLimit` for (52, 74], (121, 176], (214, 368], (0.2, 0.4], (−3, 2]), `map-colors.test.ts` (each step darker than the one before for 3 to 5 steps and eight base colours, also pale yellow and near black; the darkest at least 1.8:1 against the land; "no data" is no step's colour), `legend.test.ts` (labels, format, "No data" only when there is a `null`, size, all four corners inside the view, enters by fading in place, a legend of another map)
- Docs: `use-cases/acceptance/maps.md`: add AC-MAP-011-13 (Q2), then `check-use-cases --write-index`; ADR-004: how steps and limits are chosen (Q3), shape of `legend` and labels; `motion-verbs.md`, `vocabulary-and-theme.md`
- Acceptance: `pnpm check` green
- Parallel: yes, with MP1.4a

### [x] MP1.5b Player: coloured countries and legend. **Preview before the commit**
- Files: `apps/story/src/components/LegendFace.tsx` (create), `RegionFace.tsx` (hatching), `Stage.tsx`; `apps/story/scripts/uc-map-011.script.json` (create)
- Tests: `map-stage.test.ts`: four cells, five labels and "No data"; the legend's colours equal the regions' fills; the legend lies above the map; hatching only for Ireland
- Preview: `/lab?script=uc-map-011`, in colour and in greyscale (browser tools: emulate achromatopsia). The product manager checks one point in particular: **the stage is dark and the strongest countries have the darkest colour, as accepted. Do Germany and France still stand out?** If not, the first adjustment is the lightness range in `scaleColors`, then the land colour; turning the scale round changes AC-MAP-011-3 and needs a decision
- Acceptance: AC-MAP-011-10 to -12 look right
- Parallel: no

### [x] MP1.5c Maps on light backgrounds, `theme.background`
Asked for by the product owner on 2026-12-13, after the MP1.5b preview.
- Files: `packages/story-core/src/`: `types.ts`, `validate.ts` (`Theme.background`), `theme.ts` (`stageBackground`, `stageLook`), `maps/colors.ts` (two looks, `retint`, `mixColors`), `maps/paint.ts` (`mapColors`), `maps/label-size.ts` (`labelsFitLand`), `maps/label-ink.ts` (create: `regionInk`); `apps/story/src/components/`: `Stage.tsx`, `MapFace.tsx`, `RegionFace.tsx`, `LegendFace.tsx`, `MapHatch.tsx`, `SlotFace.tsx`, `label-color.ts`, `theme.ts`; `apps/story/scripts/`: `map-light`, `map-light-focus`, `map-greyscale` (create)
- Tests: `map-colors.test.ts`, `label-ink.test.ts`, `map-stage.test.ts`, `label-color.test.ts`
- Docs: `maps.md` (Colours), `vocabulary-and-theme.md`, ADR-004
- Acceptance: a story without a `background` draws the same markup as before; the product owner approved the light look and the greyscale example, with white names on strong countries
- Parallel: no

### [x] MP1.6a Tests named by criterion
- Files: `packages/story-core/src/__tests__/acceptance/maps-helpers.ts` (demo scripts by case, `stillAfter(project, line)` = end of that line, `startOf(project, id, value)` sampled at 1/60 s, `litRegions`), `maps.test.ts`, `common.test.ts` (create)
- Tests: one or more per ID, the ID at the start of a plain string name (`it('AC-MAP-001-1 …')`, `it.each(DEMOS)('AC-COMMON-1 %s …')`); no `skip`, no renamed `it`

| IDs | Read from |
|---|---|
| AC-MAP-011-1, -8 | `highlight`, `regionPaint`, opacity and text of `<region>-name` and `-figure`, compared with the data set |
| AC-MAP-011-2, -3, -4, -13 | `regionPaint` (`step`, `color`), `relativeLuminance` |
| AC-MAP-011-5, -6, -7 | `legendModel` |
| AC-MAP-011-9, AC-MAP-001-4, AC-MAP-002-7 | box of the map (and countries), camera; 001-4 also sampled through every move |
| AC-MAP-001-1, -2, -3, -5, -6, -7 | `highlight` at the end of each line, start times, entry years from `market-entry`, label box against region box |
| AC-MAP-001-8 | small script in the test: France, then Germany, Austria and Switzerland in one step |
| AC-MAP-002-1 to -6 | stills after the two focus lines; the move between them sampled at 1/60 s (falls, rises, one crossing, `dim` never lower, never both full) |
| AC-MAP-002-8 | small script in the test with the entry years as figures |
| AC-COMMON-1 to -6 | every demo in the list; `resolveTimeline`, `crowdedSnapshots`, `motionIssues`, `silences`, `stateAt` twice |

  `common.test.ts` also checks that every `uc-map-*.script.json` is in the list, so a later demo can't be forgotten
- Docs: none
- Acceptance: all green. As a check of the tests themselves, set `others` of one step in `uc-map-002` to `keep` and `steppedBack` to 0.6, see the right tests fail, and undo it
- Parallel: no

### [x] MP1.6b *Eye* check, cases `Supported`, docs
- Files: `use-cases/maps.md` for 011, 001, 002: Engine `Supported`, Complexity `S`, Verbs `start`, `highlight`, Elements `map`, `region`, `text` (and `legend`), Demo `script:uc-map-…`, Gaps: the variants that are not built (smooth scale, lowest to highest, outline of the focused country) or `—`; index with `--write-index`; `roadmap.md` (MP1 `Done`), `maps.md` (`InProgress`, how to write a map, limits), `docs/product-modules/story/README.md`, `element-library.md`; ADR-004 (final numbers); root `AGENTS.md` (Feature map row, Workspace table, `story-maps`), `packages/story-core/AGENTS.md`
- Eye check: each *eye* criterion of the three cases in the player, at each key snapshot and in the middle of each move, also in greyscale for 011-11 and at projector size (full screen, seen from 4 m) for readability. Screenshots and a yes or no per ID in the phase report
- Acceptance: `pnpm check` green with the cases `Supported`; existing stories look unchanged
- Parallel: no

## Risks and edge cases

| Risk | Handling |
|---|---|
| Dark stage and "darkest = strongest" | Looked at in the MP1.5b preview, with named adjustments |
| Labels on small countries | A name is larger than Luxembourg and about as wide as Switzerland. The demos label only large ones; the lint finds names that collide. Labels beside the country are MP2 |
| Austria and Switzerland named together (AC-MAP-001-8) | About 6 units between the two boxes by estimate. If the lint reports them, set an `anchor` for Austria in the build config |
| A generated file edited by hand | The hash test fails |
| Another Node version rounds differently | Rounded to 0.1. `--check` runs by hand only, never in CI |
| Rings wound the wrong way would fill the whole sphere | The build fails when a country's projected box is larger than the window |
| `text-shadow` in many frames | Few labels; look at the frame rate in the MP1.4b preview |
| Several stages on one page (storyboard) | One promise per map, so one request; pattern ids are unique |
| For MP2: during a `travel`, the edge mask of a full-size map ends in a straight line (`edgeMask` in `MapFace.tsx`) | Not fixed in MP1 (Review N4). The mask follows the share of the frame's width, and a map as wide as the frame has none, also while it leaves the view. Look at it together with the zoom of MP2 |
| "Never looks brighter than the land around it" (ADR-004) | Read as: the quiet part of the blend is the dimmed land. A stepped-back country still has 35% of its colour, so it is seen |

## Deviations from the master plan

1. **Six steps became ten commits** (1.1a/b, 1.4a/b, 1.5a/b, 1.6a/b): the six were too large for one commit each. The scope is the same.
2. **The script syntax for highlighting is in MP1.3**, not MP1.2, because it needs the new state values. A new verb `highlight`; `focus` and the others stay as they are.
3. **The demo scripts come with their preview** (MP1.4b, MP1.5b); MP1.6 adds the tests by criterion and the statuses.
4. **The download is 13.3 MB on disk, 4.7 MB transferred**, from Natural Earth's repository at a fixed tag, not "about 10 MB or less" from naturalearthdata.com. Countries only; region files are asked for in MP3.
5. **`motion-lint.ts` needs no change**, and `hyperframes/seek.ts` has no list of kinds to extend (it draws only the four-cards story). Both are covered by tests or left alone.
6. **`projectLonLat` is written in MP1.1b**, not MP2, so that the stored projection is proved against the build.
7. **New criterion AC-MAP-011-13** (Q2).
8. **New step MP1.5c**: maps on light backgrounds and `theme.background`, requested by the product owner on 2026-12-13.

Approved by the user on 2026-12-13: 1, 2 and 7, and the download in 4. The others follow from the detailed design and change no scope.

## Eye check (MP1.6b, 2026-12-13)

Looked at by an AI agent in the player, at each key snapshot and in the middle of each move, at 1920×1080. Not looked at by a person with a projector from 4 m; instead the pictures were made smaller (six and eight screen heights away) and paler (a bright room).

| ID | Yes or no | Why |
|---|---|---|
| AC-MAP-001-9 | yes | Strong blue against dark grey, 2.3 : 1, also in the paler picture |
| AC-MAP-001-10 | yes | Names readable at eight screen heights; borders are one even thin line, also between two lit countries |
| AC-MAP-002-9 | yes, narrowly | On a screen the coast and the borders are still clear. The dimmed land is only 1.2 : 1 against the sea, and almost gone in the paler picture |
| AC-MAP-002-10 | yes | One cross-fade: Germany falls while Spain rises, the rest stays still. Played at full frame rate without a long frame |
| AC-MAP-011-10 | yes | Neighbouring steps at least 1.45 : 1, in the paler picture still 1.37 : 1 |
| AC-MAP-011-11 | yes | Four greys apart; the stripes keep "No data" from looking like the second step |
| AC-MAP-011-12 | yes, narrowly | Names and figures lie inside Germany and France. The numbers of the legend (24 px) are the smallest words: good to about six screen heights, not more |

Existing stories: eleven scripts without a map give the same markup as on `dev` at seven moments each.

**Open:**

- **Slow network (acceptance of MP1.4a):** opening a map with the network slowed and seeking at once was not checked in the browser. The product owner put it off on 2026-12-13. The tests of `map-loading.test.ts` cover the waiting.
- **Production build of `apps/web` fails**, and did so before this phase: `slide-play-video/page.tsx` (parked deck video, last changed in #6) uses `next/dynamic` with `ssr: false` in a server component, which Next.js refuses. With that page set aside for a test, the build passes without any environment variable, and the story frames in the slide editor play. CI does not run this build.
- **Real projector:** the two narrow answers above should be looked at once in a real room.

## Review

### Round 1 (2026-12-13)

Reviewed: the phase up to `ead91b6`. 3 blocking findings and 7 nits. Fixed in the commit that adds this record (MP1.fix), except where the table says otherwise.

| # | Finding | Result |
|---|---|---|
| B1 | *Try again* never sent a new request in a production build: Turbopack keeps the failure of an `import()` until the page is reloaded | Fixed: `loadOutlines` fetches the file's address (`new URL(…, import.meta.url)`), past the browser's cache after a failure. It checks the HTTP status, the map's id and that the hash is the one in the index. Tried in a browser with the request blocked, answered with an error and answered with other data: production build of `apps/story`, webpack dev server, production build of `apps/web` |
| B2 | After `zoom` or `focus`, a country covered its own name | Fixed: the layer of a label follows its region. A region in its place on the map keeps its map layer, so a zoom changes no layer and a title stays on top; one that has gone elsewhere lies above boxes and under words |
| B3 | The legend rounded its limits to whole numbers | Fixed: as many decimals as the limits and the ends need (at most 3 for the ends, unless two numbers would read the same). The author's own `decimals` are reported when a limit reads as another number or two different numbers as the same |
| N1 | A region without a value looked like the highest step | Fixed: an error on a map with a scale, unless the region has a `tone` |
| N2 | Values outside the scale, or without a scale, were accepted | Fixed: both are errors |
| N3 | Other children of a map or a region never showed, without a word | Fixed: an error |
| N4 | The edge mask of a full-size map ends in a straight line during `travel` | Not now: see Risks, for MP2 |
| N5 | `regionLabels` in `compileScript` seemed redundant with `withQuietLabels` | Both are needed: only `regionLabels` hides the names on a map inside a group. A test shows it |
| N6 | Fixed colours in the loading and failure message | Fixed: the ink and the background of the stage |
| N7 | The `name-advice.ts` row of `packages/story-core/AGENTS.md` has two cells | No change: at `ead91b6` the row has its three cells, like all others |

### Round 2 (2026-12-13)

Reviewed: `87de775`. 1 blocking finding and 4 nits. Fixed in the commit that adds this record (MP1.fix2).

| # | Finding | Result |
|---|---|---|
| B1 | Of several regions that had left the map (`decompose`), a wide one covered the name of a narrow neighbour, as each label was only one layer above its own region | Fixed: the labels of all regions that have left lie above all those regions, still under words. Tested with four neighbours, apart and back together, held and in the middle of each move |
| N1 | "It would never show" was not true for a child that a step places | Fixed: the message states the rule, and says to leave out `parentId` to place the element over the map |
| N2 | The message about a missing value did not offer a `tone` | Fixed |
| N3 | The advice could name more decimals than the six a legend may have, and a limit of a third printed nine digits | Fixed: at most six. A limit that needs more is an error, with or without `decimals`; the message says to round the `breaks` or use another unit |
| N4 | A negative number that rounds to zero read "-0", and next to a very large value a limit of 17.5 read 18 | Fixed: zero has no sign, and what counts as left over from calculating is measured by each number itself |

Also checked: a map loads in `apps/web` in dev mode (Turbopack), also after a failed request.

### Round 3 (2026-12-13)

Reviewed: `87de775..4331664`. No blocking findings, 1 nit.

| # | Finding | Result |
|---|---|---|
| N1 | `maps/scale.ts`: a lowest or highest data value that differs from a round limit only beyond six decimals (for example 0.6000000238 next to 0.6) is refused, and the advice to round the `breaks` does not help | Open, rare: accept it, or say "round the values" |
