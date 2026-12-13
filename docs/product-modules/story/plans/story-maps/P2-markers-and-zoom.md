# P2 — Map markers, zoom and numbers (MP2)

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

The map of MP1 gets three things: offices as markers (UC-MAP-012), a deep zoom into a country, and numbers that count up beside it (UC-MAP-003).

Read first:

- [ADR-004](../../../../technical-architecture/adr-004-story-maps.md), [maps](../../maps.md)
- [use cases](../../use-cases/maps.md) 012 and 003, [criteria](../../use-cases/acceptance/maps.md) (with the table of terms), [common criteria](../../use-cases/acceptance/common.md)
- [P1](./P1-highlight-and-colour.md): "Design", and nit N4 of its review
- root `AGENTS.md`, `packages/story-core/AGENTS.md`
- data sets `offices.json`, `sales-by-country.json` in `packages/story-core/src/fixtures/data-sets/`

What MP1 left, and this phase builds on:

| Fact | Where |
|---|---|
| A map, its regions and their labels are elements. A child's box is stored as a share of its parent's box. Every still is finished in `commitStill`, `parked` and `viaSnapshot`: `withChildren` → `withValues` → `withLooks` | `verbs/builder.ts`, `verbs/children.ts`, `verbs/map-look.ts` |
| The names of regions wait hidden (`held`) until a step shows them | `verbs/map-elements.ts` (`regionLabels`) |
| A camera window moves evenly between two stills, in x, y, width and height. With the ease `glide`, boxes and camera follow the same curve; with `settle` the sizes lag behind | `camera.ts`, `interpolate.ts` |
| A story waits for its outlines before anything is drawn, so seeking never shows an empty map | `use-map-outlines.ts`, also used by `apps/web` |
| Longitude and latitude become map units with `projectLonLat` | `maps/projection.ts` |

### Decisions by the product owner

Answered on 2026-12-13:

| # | Question | Answer | Needed for |
|---|---|---|---|
| Q1 | How do markers with a name count in the advice "at most 5 names per picture"? | In full, in one sum with the country names: at most five full names at full strength. Two-letter country names still count half; dimmed or hidden names don't count. Criterion AC-MAP-012-6 (at most ten labelled markers) stays as the hard limit | MP2.1d |
| Q2 | Load the fine outline from the start instead of a cross-fade during the zoom? | Yes. All [deviations from the master plan](#deviations-from-the-master-plan) are approved too | MP2.3 |

## Design

Paths without a package are in `packages/story-core/src/`. "px" is a pixel of the 1920 × 1080 frame.

### The marker

```ts
// types.ts, SlotContent
| {
    kind: 'marker';
    lon: number;              // degrees east
    lat: number;              // degrees north
    /** Diameter in px, the same at every zoom. Omitted: 16. */
    size?: number;
    /** Where its label stands. Omitted: `right`. */
    labelAt?: MarkerSide;     // 'right' | 'left' | 'above' | 'below'
    nameId?: string;
    figureId?: string;
  }
```

- A marker is a child of a `map`. Its name and figure are `text` elements and children **of the map**, not of the marker, so they don't grow with it.
- `ElementState.highlight` is also allowed on a marker: 0 normal, 1 emphasised. There is no new state value.
- The look is a **dot**, not a pin: its middle is exactly on the city. Colour: `tone`, omitted `accent` (amber, so it stands out on a lit blue country). A dark ring of 2 px lies inside `size`: the stage background on a dark stage, the strong ink on a light one.
- `kinds.ts`: `marker` is not a card, cannot have children, base size 16 × 16.

**In a script**, markers are written in the inline map. `regions` stays required and may be `[]`.

```ts
// verbs/map-elements.ts, InlineMapContent
markers?: Array<{ name: string; lon: number; lat: number; id?: string; figure?: string; value?: number; tone?: ToneRole; labelAt?: MarkerSide }>;
/** `same` (omitted): all 16 px. `value`: the area follows `value`. */
markerSize?: 'same' | 'value';
```

- Ids: `<map>-<slug>`. The slug is `id`, or the name in lower case, without accents, every run of other characters replaced by `-` (`Frankfurt am Main` → `europe-frankfurt-am-main`). Labels: `<marker>-name`, `<marker>-figure`.
- Errors, each with the map's id and the marker's name: an id that exists already (also a region's or a label's); a point outside the map (`projectLonLat` outside `0…width` or `0…height`); `markerSize: 'value'` with a missing or negative `value`, or with no value above 0; a `value` without `markerSize: 'value'`.
- Size by value: `Math.max(14, 48 * Math.sqrt(value / largest))`. A larger value is never a smaller marker.
- `agentSteps` and `agentScriptSchema` do not change: an authoring model does not get maps yet.

### Sizes on the frame

New file `verbs/map-sizes.ts`:

```ts
/** Width of the whole map on the frame over the frame's width: 1 when it fills the view, 6.5 close to Switzerland. */
export function mapZoom(map: Box, camera: Camera): number;
/** The states with the boxes of markers and labels on a map, at their size on the frame for this camera. */
export function withMapSizes(elements: readonly Element[], states: Record<string, ElementState>, held: ReadonlySet<string>, camera: Camera, frame: Frame): Record<string, ElementState>;
```

It runs after `withLooks` in the three places of `verbs/builder.ts`, each time with the camera of that still (`cameraOrFrame` where it may be missing). Without a map among the elements it returns `states` itself, so all other stories stay byte-identical. It computes from content, `highlight`, `held` and camera only, never from the box that is there, so running it twice changes nothing. Detached elements are skipped.

| Element | Size |
|---|---|
| Marker | `size` px × (1 + 0.6 × `highlight`), its middle on the city |
| Waiting marker (`held`) | the same, 40 px higher, `opacity` 0: it drops in |
| Marker name and figure | type of 22 px and 28 px, at a fixed distance from the dot (next section). Waiting: the same box, `opacity` 0 |
| Region name and figure, zoom up to 1 | as in MP1, not touched |
| Region name and figure, zoom above 1 | see [Names when the camera is close](#names-when-the-camera-is-close) |

px become world units with `camera.width / frame.designWidth`, then a share of the map's world box (of the region's box for its labels).

**Why the size is exact in a zoom:** it is proportional to the camera's width at both ends, and both move on one curve under `glide`. `zoom` into a region and `back` use `glide`.

### Labels of markers

New file `maps/marker-labels.ts`, pure:

```ts
export type MarkerSide = 'right' | 'left' | 'above' | 'below';
export const MARKER_LABEL = { nameFont: 22, figureFont: 28, gap: 6, overlap: 6 } as const; // type by nameSize since MP2.1f
export interface MarkerLabel {
  at: { x: number; y: number };
  /** The largest the dot gets. */
  radius: number;
  name: Size;
  figure?: Size;
  /** Set by the author. */
  side?: MarkerSide;
}
/** Boxes of name and figure around a dot, in px. */
export function markerLabelBoxes(label: MarkerLabel, side: MarkerSide): { name: Box; figure?: Box };
/** One side per marker, in their order. `avoid`: names of regions. */
export function chooseSides(markers: readonly MarkerLabel[], avoid: readonly Box[], map: Size): MarkerSide[];
```

- The height of a box is its type size over 0.52; the width comes from `textSize`, as for region names. `radius` is that of the emphasised dot, for every marker, so a name never moves when its marker grows, and the grown dot covers no letter.
- `right`, `left`: the name is centred on the dot's height, the figure stands under the name, both start at the dot's side. `above`, `below`: both are centred on the dot and stacked away from it, with the name next to the dot for `below` and the figure next to the dot for `above`, so the name is always the upper one. Name and figure share 6 px.
- **Choice.** Start with `right` for all. Go through the markers in order, give each the cheapest side, and repeat until nothing changes, at most 10 rounds; of two equal sides the earlier in this list wins. Cost: 0, 1, 2, 3 for right, left, above, below; +100 for each overlap with any dot at its largest, with a box of another marker's label, or with the edge of the map; +10 for each overlap with a box in `avoid`. A side from the author is fixed and counts as an obstacle for the others.
- The choice is made **once**, in `mapElements`, for a map that fills the frame and with every label counted as shown. It is written into the content as `labelAt`. So a label keeps its side in every still and every zoom. The text's `align` follows: right → `left`, left → `right`, else `center`.
- Tried with the five offices: Zurich, Frankfurt, Madrid and Antwerp right, Brussels left, no overlap. The dots of Brussels and Antwerp are 15.7 px apart, so at 16 px they share 2% of their boxes; the lint allows 5%. This is why the dot is 16 px and not larger.

### The verb `mark`

`verbs/mark.ts`, in `script.ts` as a `z.strictObject` with `verb: z.literal('mark')` (the checker reads the literal).

```ts
export interface MarkStep {
  /** Markers of one map in the order they appear, or the map: all its markers. */
  markers: string[];
  /** Omitted: `name`. `figure` is name and figure. */
  label?: 'none' | 'name' | 'figure';
  /** All at once. Omitted: one after the other. */
  together?: true;
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}
```

- One move: each marker drops in with its label, in the order given. `staggerWindows(ids)`; a label has the window of its marker. Seconds: `Math.min(2.4, 0.5 + 0.3 * count)`, or 0.8 with `together`. Ease `settle`. So five offices take 2 s, under the silence limit of 2.5 s.
- One marker per sentence: several `mark` steps.
- Markers and their labels wait hidden until then: `regionLabels` becomes `mapLabels` and also gives markers, their names and their figures.
- Errors: an id that is neither a marker nor a map, markers of two maps, a map that is not on screen, a map without markers, a marker that shows already, `label: 'figure'` for a marker without a figure.

Every other verb that would lift a marker or its label out of the map is refused in `applyVerb`: `"focus": "europe-zurich" is a marker; it stays on its map`. A connector to a marker is neither refused nor tested in this phase.

### `highlight` and the name advice

`on` may also name markers that show already (else: `show it with "mark" first`). The map's id still means all its **regions**.

| | Named marker | Other markers that show, `keep` | Other markers that show, `dim` |
|---|---|---|---|
| `highlight` | 1: 1.6 times as large | stays | 0 |
| `opacity` of dot and label | 1 | 1 | 0.5 |
| Figure | shown with `label: 'figure'` | stays | hidden |

Regions and the map's `dim` follow the rules of MP1, also when only markers are named. `label: 'figure'` needs a figure on everything named.

**Name advice** (`name-advice.ts`): names of markers at full strength and in view count in full, also those of two letters (there is no code for a city), in one sum with the names of countries. `NameAdvice` gets `markers: number`. With markers on the picture the message says `names of countries and markers`.

### Zoom into a region

`zoom` and `drill` into a region **in its place on a map that shows** take a new route, `verbs/zoom-region.ts`. `applyVerb` does not lift that region out of the map. A region that has left its map keeps today's route.

```ts
export function isRegionInPlace(draft: StoryDraft, id: string): boolean;
export function zoomRegion(draft: StoryDraft, step: ZoomStep, verb: string): StoryDraft;
// new fields of ZoomStep, refused for anything else than a region in its place
others?: 'fade' | 'keep';                 // omitted: fade
label?: 'none' | 'name' | 'figure';       // omitted: name. Not with `keep`
revealAt?: 'right' | 'left';              // omitted: right. Only with `reveal` (MP2.4)
```

**Camera.** `fill` omitted is 0.5: the larger of the region's share of the view in width and in height. The window has the frame's shape and is centred on the region.

- `MAX_MAP_ZOOM = 8` in `verbs/arrange.ts`: the map is drawn at most 8 times as wide as the frame, and a move gets at most 8× closer than the view it leaves. `MAX_ZOOM_PER_MOVE` (4) stays and limits everything else as today.
- The window may be wider than the view it leaves, so a story can go from Switzerland to France.
- Without `carry` and `reveal` the window is moved back inside the map's box when it fits in it, so no edge shows. The region may then stand off centre.
- `carry` (a title that keeps its place on the frame) works as in `zoomToFill`, with `carried` and `clearWindow`. Not together with `reveal`.
- Refused with a clear message: `fadeFirst` (use `others`), `arrange`, `size`, `enterFrom`, `enterStyle`, `entrance`.
- Ease `glide`, also for `return`. 1.8 s each way; `seconds` overrides. The region is whole in the first and in the last window, so it is whole in between (AC-MAP-003-3).

Zoom for half the view, measured: CH 6.51, BE 6.41, NL 4.69, AT 4.53, DK 4.14, IE 3.48, PT 2.48, DE 1.67, ES 1.61, FR 1.33, IT 1.24, GB 1.21. Luxembourg would need 17.4 and stops at 8, at about 23% of the view.

**Looks.**

| | `fade` (default) | `keep` |
|---|---|---|
| The region | `highlight` 1, `opacity` 1, with its label | unchanged |
| The map | `dim` 0.92 | unchanged |
| Other regions | `highlight` 0, `opacity` 0.15, labels `opacity` 0 | unchanged |
| Markers outside the region's box, with their labels | `opacity` 0 | unchanged |
| Other elements on screen that are not in `carry` (title, legend) | `opacity` 0 | unchanged |

Regions and other elements fade in the first 40% of the move (`FADE_WHILE_LEAVING`). Markers and their labels get no window of their own, or their size would leave the curve of the camera. For the same reason `backTiming` in `verbs/back.ts` gives markers and their labels no window.

Numbers: `MAP_CLOSE = { dim: 0.92, others: 0.15 } as const` in `maps/colors.ts` (the criterion asks for at least 0.9 and at most 0.2).

**Keeping the looks.** `StoryDraft` and `View` get one new field:

```ts
/** Opacity other than 1 of regions, markers and labels on a map, until a step changes it. */
faint: Readonly<Record<string, number>>;
```

- `commitStill` gives `withLooks` the looks of the still before, then `faint` as `opacity`, then `options.looks`, merged **per id and field**. `withLooks` now also writes `opacity` to a region, a marker and a marker's label, and `highlight` to a marker (0 unless a look says otherwise). `opacity` is written only when a look has one. Held elements keep opacity 0.
- `highlight` empties `faint` for its map and sets 0.5 for markers that step back, with their labels. `mark` removes what it shows. `zoomRegion` with `fade` replaces it for its map.
- `back` restores `faint` from the view. `return` sets `held` and `faint` back to what they were before the zoom.
- Entries of an element that the still before does not have are dropped, so a map that left and comes back is normal.

`back` shows the snapshot of the overview again, so the picture is exactly the first one (AC-MAP-003-7).

### Names when the camera is close

`NAME_CLOSE_FONT = 40` in `maps/label-size.ts`. `nameFont`, `regionNameFit`, `regionNameFont`, `labelsFitLand` and `regionLayout` get a last parameter `zoom`; omitted or up to 1 they answer exactly as today.

- Above a zoom of 1 the land counts as `labelRoom × zoom` wide, and the type is chosen in px on the frame from 28, 22 and 18, from a zoom of 2 also 40. The figure keeps its ratio to the name (36 : 28). The number of lines stays the one in the content.
- **Luxembourg:** its name goes onto the country as soon as it fits there at 18 px with the usual tolerance, which is from about 7.2×. So it is there at the closest zoom, and below the country otherwise. It slides there during the move.
- A region that has left its map keeps today's scaling.

**White or dark names on a light background.** `regionInk` decides by "do the labels fit the land", which now depends on the zoom. It gets a parameter `fits?: number`, 0 to 1 (omitted: today's answer); the share of white is multiplied by it. New export `regionLabelsFit(project, regionId, zoom): boolean`. During a move the player gives a value between the answers of both stills, by the share of the way the camera's width has gone, so no name flips.

### Player

Files in `apps/story/src/components/`:

| File | What changes |
|---|---|
| `MarkerFace.tsx` (new) | One `<circle>` in an SVG; the ring's width comes from the drawn size, so that it is 2 px on the frame |
| `Stage.tsx` | `marker` is bare like a region; labels of markers take the stage ink and the halo of region labels (`haloStrength` 1), never white; passes `fits` to `regionInk` and `detail` to the faces |
| `map-view.ts` (new) | `stillZoom` (zoom of a map on a still), `moveShare` (of the camera's width), `edgeFades`, `frameRest` |
| `map-layer.ts` | marker: `MAP_LAYER + 7000 + max(0, 999 − round(px))`, so a small one lies above a large one; marker label: `MAP_LAYER + 8500`. All under strokes and other elements |
| `label-color.ts` | `onPaper` is false for a text that is a child of a map |

**Sizes at rest (`frameRest`).** `restingBoxes` takes the size an element has in the first still that shows it. An element that first shows at 6.5× would get type of 4 px, and a card far too round corners. So in a project with a map, when that still's camera is closer than the frame, the rest box is scaled around its middle by `frame.designWidth / camera.width`. Not for `map` and `region`, and not in stories without a map.

**Edges of the map (N4).** The fade is computed for each side instead of for the whole map:

- `gap` = how far the map's edge is inside the view on that side, in px
- fade in px = `0.06 × min(size of the map on the frame, size of the frame) × min(1, gap / (0.05 × size of the frame))`, with widths for left and right, heights for top and bottom. No fade when the edge is at or outside the view

A full map at rest has no fade, as today. A map of 90% in the middle has the same fade as today. While a full map pans, the edge that comes into view turns soft gradually.

### Fine outlines

**Source:** the Natural Earth 10m countries file that is already in `packages/story-maps/sources`. No download, no new package.

**One more file per map,** `src/generated/western-europe.fine.json`, complete: the 13 countries and the land around them. A story loads **either** the coarse or the fine file.

| | Coarse (today) | Fine |
|---|---|---|
| Corners left out below, in square map units | 0.8 | 0.05 on lines of the 13 countries, 0.8 elsewhere |
| Grid, in map units | 0.1 | 0.01, elsewhere 0.1 |
| File | 198 KB | about 400 KB (272 countries, 129 land) |
| Sent over the network (gzip) | 72 KB | about 150 KB |

A story with a close zoom loads about 80 KB more than today. All others load what they do today. Limit: `MAX_FINE_BYTES = 420_000`, next to the other limits in `generated.test.ts`. The coarse file does not change by a byte.

**No cross-fade.** The fine file is loaded **before the first frame**, through the waiting that exists, and drawn during the whole story. Nothing is swapped, so nothing can jump, and seeking into the zoom shows the full picture at once. A cross-fade would need both files and would show two slightly different coasts at once half-way.

```ts
// story-core: maps/project-maps.ts
export type OutlineDetail = 'coarse' | 'fine';
/** Each map once, in story order. `fine`: a still with the map on it shows it more than 2 times as wide as the frame, and the index has a `fineHash`. */
export function projectOutlines(project: Project): Array<{ mapId: string; detail: OutlineDetail }>;
// story-core: MapIndex
fineHash?: string;
// story-maps
loadOutlines(mapId: string, detail?: OutlineDetail): Promise<MapOutlines>;        // omitted: coarse
outlinesOf(mapId: string, detail?: OutlineDetail): MapOutlines | undefined;
```

`projectMaps` stays. `requestOutlines` takes the list of `projectOutlines`. `useMapOutlines(project)` keeps its signature, so `apps/web` needs no change. Which level is drawn depends on the project only, never on what happens to be loaded.

**Build.** `outlines.ts` gets `simplifyDetailed(shapes, fineKeys)`: one topology; lines used by a region are simplified at 0.05, the others at 0.8. The two ends of a line are on the fine grid for both, so there is no gap where they meet. Both levels leave out islands under 4 square units. Boxes and anchors in the index stay those of the coarse level. Measured difference to the fine outline: at most 1.9 units (Netherlands), all others under 1.5.

### Numbers beside the country

`reveal` on a zoom into a region: one to three `stat` elements that are not on screen. Any other kind is refused. Only with `others: 'fade'`.

- One still, one line: the country on the left, the numbers in a column on the right. `revealAt: 'left'` swaps them.
- In px on the frame: 96 between country and column, 48 between numbers, at least 96 free on the left and right and 76 above and below. All numbers get the width of the widest, `widest`; `columnHeight` includes the gaps. Scale `s = min(1, (1728 − 96 − countryWidth) / widest, 928 / columnHeight)`. Country and column together are centred in the width of the view, each is centred in its height. Under `s` = 0.5: an error that says `use a smaller "fill"`.
- For Switzerland: country 849 px, numbers 660 px, `s` = 1.
- Sizes from `measureStat`. The verb sets `sizedBy: 'box'` on these elements in the draft, so their type follows the box.
- The boxes are world boxes of top-level elements, parked with `opacity` 0 in the same place, with the window 0.6 to 1 of the move and `counting: true`. They count from 0 while the line is spoken and are done at 60% of it.
- The window is not moved back inside the map; where it shows the map's edge, the edge is soft.

### Lint

`placedBoxes` in `lint.ts` also takes markers and their labels. Regions stay out. No other exception is needed: a dot and its own label do not overlap, and everything on one map shares the map as root in `motion-lint.ts`.

### Criteria checked against the design

No accepted criterion conflicts with the design. Worth knowing:

| Criterion | Remark |
|---|---|
| AC-MAP-012-2 | The markers drop in just before the words are heard. By the table of terms, the line includes that move |
| AC-MAP-012-4 | Holds: all five cities lie in their country's box |
| AC-MAP-012-5 | Limits the dot to 16 px, because of Brussels and Antwerp |
| AC-MAP-012-8 | Asks only for the order of sizes. With sizes by headcount, the dots of Brussels and Antwerp overlap on the overview, and the lint says so |
| AC-MAP-003-2 | Changed on 2026-12-13, see the deviations: `dim` 0.7 by default, 0.92 with `others: "fade"` |
| AC-MAP-003-11 | The level of detail never changes within a story, so the answer is "yes" by design |

## Steps

After every step: `pnpm check` is green, no file has over 800 lines, and the snapshots of `replay.test.ts` are unchanged. Commit message: `feat(story): <what> (MP2.<step>)`.

**Preview before the commit** means: start the story player, show the product owner the named moments on a dark and on a light background, wait for the answer, commit after it, and stop the server.

**Byte-identical** means: compile every `apps/story/scripts/*.script.json` before and after the step with a throw-away script outside the repository; the JSON is the same.

### [x] MP2.1a Engine: the marker, its position and its size
- Files: `types.ts`, `kinds.ts`, `validate.ts` (strict object), `validate-maps.ts` (a map may hold markers and their labels; label ids are text children of the same map; the point is on the map; `size` above 0; `highlight` allowed on markers); `verbs/map-elements.ts` (inline `markers` and `markerSize`; `regionLabels` → `mapLabels`); `verbs/map-layout.ts` (`mapLayout` also gives markers and their labels, at zoom 1); `maps/marker-labels.ts` (create: `MARKER_LABEL`, `markerLabelBoxes`); `verbs/map-sizes.ts` (create: markers and their labels only); `verbs/builder.ts` (three calls); `verbs/script.ts` (the rename; refuse to lift a marker); `index.ts`
- Places that list kinds: `apps/story/src/components/SlotFace.tsx` (nothing to draw yet), `apps/web/src/components/dev/story-structure.ts` (`<lon>, <lat>`) with its test, `apps/story/hyperframes/seek.ts` (the kinds it skips)
- `labelAt` is `right` in this step unless the author gives it
- Tests: `map-markers.test.ts` (create): the five offices lie within 0.1 unit of (1078.31, 592.12), (1075.22, 476.44), (700.14, 877.89), (957.72, 449.06), (958.99, 433.45); ids with accents and spaces; every error above; sizes by value go up with the value and the smallest is 14; a marker is 16 px in the full view, in a view 4× closer and on a map of half the width; `withMapSizes` twice changes nothing; a waiting marker is 40 px higher with opacity 0; a story without a map gets the same object back. `map-elements.test.ts`: `agentScriptSchema` refuses an inline map as before. `validate-maps.test.ts`: each new rule; another child of a map is still refused
- Docs: `packages/story-core/AGENTS.md` (file table), `vocabulary-and-theme.md` (kind, validation), `model.md` (`highlight` on markers)
- Acceptance: byte-identical, maps included
- Parallel: no

### [x] MP2.1b Engine: labels of close cities, lint
- Files: `maps/marker-labels.ts` (`chooseSides`), `verbs/map-elements.ts` (calls it; writes `labelAt` and `align`), `lint.ts` (`placedBoxes`)
- Tests: `marker-labels.test.ts` (create): the five offices give right, right, right, left, right, without an overlap; an author's `labelAt` is kept and the neighbour moves; a city at the right edge goes left; three cities within 20 px get three different sides; a region's name is avoided when another side is free; the same input gives the same output; ten markers spread over the map have no overlap. `map-lint.test.ts`: two labels forced onto each other are found; a dot and its own label are not; the dots of Brussels and Antwerp at 16 px are not
- Docs: `maps.md` (how labels find their side, `labelAt`)
- Acceptance: byte-identical
- Parallel: no

### [x] MP2.1c Engine: `mark`, and `highlight` for markers
- Files: `verbs/mark.ts` (create), `verbs/highlight.ts`, `verbs/highlight-markers.ts` (create: the marker part), `verbs/map-look.ts` (markers and their labels, `opacity` of regions), `verbs/builder.ts` (`faint` in `StoryDraft` and `View`, merge per field), `verbs/back.ts` (restores `faint`; no window for markers and their labels), `verbs/script.ts` (the step; `actedOn` gives `[]`; `runVerb`), `index.ts`
- Tests: `verbs-mark.test.ts` (create): start moments go up in the given order; a label starts with its marker; the seconds for 1, 5 and 10 markers; `together`; the map's id means all; a second `mark` adds to the first; each error; no overlap in `crowdedSnapshots` with the five offices shown. `verbs-highlight.test.ts`: 1.6 times the size, the middle stays; the name does not move when the figure appears; `keep` and `dim` as in the table; a waiting marker is refused; regions and markers in one step; `back` restores opacity and size. The existing tests of `highlight` stay as they are
- Docs: `motion-verbs.md` (the new verb, the marker table under `highlight`), `packages/story-core/AGENTS.md`
- Acceptance: byte-identical
- Parallel: no

### [x] MP2.1d Engine: markers in the name advice
- Files: `name-advice.ts`; `use-cases/maps.md` (UC-MAP-012, "Avoid": about five labelled markers)
- Tests: `name-advice.test.ts`: five marker names give no advice, six do; five country names and one marker name do; a marker at opacity 0.5 or outside the view does not count; the message and `markers`
- Docs: `maps.md#how-many-names-at-once`, `motion-verbs.md`
- Acceptance: the messages for maps without markers are unchanged
- Parallel: no

### [x] MP2.1e Player: markers; demo `uc-map-012` — **Preview before the commit**
- Files: `apps/story/src/components/`: `MarkerFace.tsx` (create), `Stage.tsx`, `SlotFace.tsx`, `map-layer.ts`, `label-color.ts`; `apps/story/scripts/uc-map-012.script.json` (create); `packages/story-core/src/__tests__/acceptance/maps-helpers.ts` (`DEMO_SCRIPTS`)
- Demo: a map with `regions: []` and the five offices in data order, Zurich with the figure `180 people`. Start: "This is where we work."; `mark` all: "We have five offices."; `highlight` Zurich with `label: 'figure'`: "Zurich is the largest."
- Tests: `map-stage.test.ts`: a marker is one circle in its box; the ring is 2 px on the frame at zoom 1 and 4; labels have the ink of the stage on both backgrounds; layers from below: region, region name, marker, marker label, title; the smaller of two markers is on top
- Docs: none in this step
- Acceptance: `acceptance/common.test.ts` is green for the demo
- Preview: the five offices; Brussels and Antwerp enlarged; Zurich with its figure. Ask about: a dot rather than a pin, its size and colour, whether it is clear which name belongs to which dot
- Parallel: no

### [x] MP2.1f Engine: a size for names
- Asked for by the product owner on 2026-12-13, after the preview: names keep their size, and it can be changed for all names or for one when a user says so
- `nameSize: 'small' | 'normal' | 'large'` on the inline map, and on a region or a marker, which wins. Omitted or `normal`: exactly as before. In a project it is on the content of the region or marker, when it is not `normal`
- Markers: 18/24, 22/28, 28/36 px. Countries: one step down or up from their own size in 18, 22, 28, 36, never under 18. Two lines when one does not fit the land at the new size. Figure and boxes scale along
- Sides of marker labels and the lint test the letters (`lettersBox`: the middle 60% of a line's box), not the whole box
- Files: `types.ts`, `validate.ts`, `maps/label-size.ts`, `maps/label-ink.ts`, `maps/marker-labels.ts`, `verbs/map-layout.ts`, `verbs/map-elements.ts`, `lint.ts`, `index.ts`
- Tests: `name-size.test.ts` (create): `normal` equals omitted; all large; one large; one small in a large map; real overlaps are reported; codes; Luxembourg; light stage; unknown values with their path
- Docs: `maps.md`, `vocabulary-and-theme.md`, `packages/story-core/AGENTS.md`
- Acceptance: byte-identical. The schema for an authoring model is unchanged

### [x] MP2.2a Engine: zoom into a region
- Files: `verbs/zoom-region.ts` (create), `verbs/zoom.ts` (hands over to it; new fields; exports `clearWindow` and `FADE_WHILE_LEAVING`; `return` sets `held` and `faint` back), `verbs/arrange.ts` (`MAX_MAP_ZOOM`), `verbs/script.ts` (`others` and `label` in `scriptZoomStep` only, not in `zoomFields`; `applyVerb`), `maps/colors.ts` (`MAP_CLOSE`), `index.ts`
- `drill` accepts a region too, with the defaults. `reveal` on a region is refused in this step
- Tests: `zoom-region.test.ts` (create): share 0.5 for every country but Luxembourg, which ends at zoom 8; `fill` 0.3 and 1; the window stays inside the map for the United Kingdom and Portugal; Switzerland to France and back to Switzerland; the looks of both `others`; markers inside and outside the country; `carry` keeps a title at its place on the frame, and the country clear of it; `highlight` after a zoom makes everything normal again; a second zoom into another country; `back` and `return` give the overview exactly, and the step after them has nothing faint; a map that left and came back is normal; a region that has left its map takes the old route; at 60 moments of the zoom in, a marker is within 0.01 px of its city and within 0.1% of its size, with `keep`; each refused field; an element that is no region refuses the new fields; the limit of 4 for every other element
- Change the tests that describe the old behaviour: in `map-look.test.ts` "is kept by a zoom, also into a region" (use `others: 'keep'`; drop its part with `reveal`), and the zoom in `map-stage.test.ts`
- Docs: `motion-verbs.md` (`zoom` into a region), `camera-and-paths.md` (the limit)
- Acceptance: byte-identical
- Parallel: no

### [x] MP2.2b Engine: names when the camera is close
- Files: `maps/label-size.ts`, `maps/label-ink.ts`, `verbs/map-layout.ts` (`regionLayout`), `verbs/map-sizes.ts` (labels of regions above zoom 1), `index.ts`
- Tests: `label-size.test.ts`: at zoom 1 every answer of today; Switzerland 22 px in the overview and 40 px at 6.5; a long name at 3; Luxembourg below at 6, and at 8 on the country at 18 px. `map-sizes.test.ts` (create): the middle of Luxembourg's name is in its box at 8; the figure keeps its ratio; a waiting label; the name of a region that has left the map is not touched. `label-ink.test.ts`: `fits` 0, 0.5 and 1; omitted as today; `regionLabelsFit` for Luxembourg at 6 and 8
- Docs: `maps.md` (name sizes, Luxembourg)
- Acceptance: byte-identical
- Parallel: no

### [x] MP2.2c Player: the close view — **Preview before the commit**
- Files: `apps/story/src/components/`: `map-view.ts` (create), `Stage.tsx`, `MapFace.tsx` (edges per side); `apps/story/scripts/map-zoom.script.json` (create). It is a lab script with the five offices and the regions CH, BE, FR, LU and PT: into Switzerland, back, into Belgium with `others: 'keep'`, back, into France, into Luxembourg, into Portugal, back
- Tests: `map-view.test.ts` (create): `edgeFades` for a full map, for 90% in the middle (as today), panned to one side, and zoomed in; `moveShare` with two equal cameras; `frameRest` for an element that first shows in a close view. `map-stage.test.ts`: a stat and a title that first show at 6.5× have their usual type size; the border is 1.5 px at both ends and half-way; the ink of a name on a light stage has no jump over 60 moments
- Docs: `storyline-playback.md` (stories with a map)
- Acceptance: the MP1 demos give the same markup as before at seven moments each. In a browser, look for blurred outlines, blurred words and dropped frames during the zoom; if there are any, stop and report
- Preview: Switzerland on the way in, close, and back; Belgium with its two offices; Luxembourg; Portugal at the map's edge. Say that the outlines are still angular and get smooth in MP2.3. Ask about: the speed, how far the others fade, the names
- Parallel: no

### [x] MP2.3a Fine outlines: build and load
- Files: in `packages/story-maps/`: `scripts/build/outlines.ts` (`simplifyDetailed`), `scripts/build/build-map.ts` (`BuiltMap.fine`, `fineHash`), `scripts/build/format.ts`, `scripts/build-maps.ts`, `src/types.ts` (`detail`), `src/index.ts`, `src/generated/western-europe.fine.json` (generated), `SOURCES.md`. In `packages/story-core/src/`: `maps/types.ts`, `maps/index.ts` (schema), `maps/project-maps.ts` (`projectOutlines`), `index.ts`, `maps/generated/western-europe.index.json` (generated: one new field)
- Tests: `generated.test.ts`: id and hash of both levels; the fine file is under its limit; the box of every fine region is within 2 units of its box in the index; neighbours share their points (CH and AT, FR and BE, AT and the land); the anchor of every country is inside its fine outline. The tests of `scripts/`: `simplifyDetailed` on two squares that share a side, one of them fine. `outlines.test.ts`: each level has its own request and its own failure; a file of the other level is refused; a map without a fine file. `project-outlines.test.ts` in story-core (create): coarse for the MP1 demos and for France at half the view, fine for Switzerland, each map once, coarse when the index has no `fineHash`
- Docs: ADR-004 (fine detail: one complete file, no cross-fade, and why), `SOURCES.md`
- Acceptance: a second run of the build changes no file; `western-europe.coarse.json` is unchanged; `pnpm check` works without the source file
- Parallel: no

### [x] MP2.3b Player: fine outlines
- Files: `apps/story/src/components/`: `use-map-outlines.ts`, `MapFace.tsx` and `RegionFace.tsx` (prop `detail`), `Stage.tsx`
- Tests: `map-loading.test.ts`: a story with a close zoom waits for the fine file, asks for it once and never for the coarse one; at a moment inside the zoom it shows "Loading the map…" first and then the zoomed picture; a failure and *Try again*; a coarse and a fine story on one page each draw their own level. `map-stage.test.ts`: the path of Switzerland is the fine one at the start and in the zoom
- Docs: `storyline-playback.md`
- Acceptance, looked at by the agent in a browser with `map-zoom`: the outline of Switzerland is smooth; no long frame during the zoom, measured with the browser's performance recording and written into this file; opening with a slowed network and seeking at once (left open in MP1). The same story plays in the slide editor's story frame (`apps/web`). If the zoom is slow, stop and report. The product owner sees the result in the preview of MP2.4
- Parallel: no

### [x] MP2.4 Numbers beside the country; demo `uc-map-003` — **Preview before the commit**
- Files: `verbs/region-numbers.ts` (create: the placing, pure), `verbs/zoom-region.ts`, `verbs/script.ts` (`revealAt`), `index.ts`; `apps/story/scripts/uc-map-003.script.json` (create); `acceptance/maps-helpers.ts` (`DEMO_SCRIPTS`)
- Demo: the 13 countries of `sales-by-country` without values, and two stats: 41 with the label `Revenue, M EUR`, and 27.5 with the label `Margin`, suffix ` %`, one decimal. Start: "These are our markets in Western Europe."; `zoom` into Switzerland with `reveal` of both: "Switzerland is one of our smaller markets, but the most profitable."; `back`: "Back to the whole picture."
- Tests: `region-numbers.test.ts` (create): one, two and three numbers; right and left; for all 13 countries at half the view no overlap with the country, and all inside the view; a `fill` that leaves no room is refused. `zoom-region.test.ts`: refused are another kind, a fourth number, one that shows already, `carry` and `others: 'keep'`; the numbers count from 0 to their value during the line; after `back` they are gone, and a later zoom can show others
- Docs: `motion-verbs.md`
- Acceptance: `acceptance/common.test.ts` is green for the demo
- Preview: the whole demo, now with the smooth outline. Ask about: place and size of the numbers, the pace
- Parallel: no

### [x] MP2.5a One test per *auto* criterion
- Files: `packages/story-core/src/__tests__/acceptance/maps-markers-zoom.test.ts` (create), `acceptance/maps-helpers.ts` (readers of the two data sets; size and position on the frame)
- Tests: AC-MAP-012-1 to -10 and AC-MAP-003-1 to -8, each named by its ID, with expected values read from the data sets. "Every moment" is every 1/60 s (`moments`). Variants are small scripts in the test: 012-8 with `markerSize: 'value'` and the headcounts; 012-9 and -10 with `regions: ['BE']`, `fill: 0.5`, `others: 'keep'`; 003-8 with France
- Docs: none
- Acceptance: each test fails when the value it checks is changed in the script or the code (try each once, then undo)
- Parallel: no

### [x] MP2.5b *Eye* criteria, cases `Supported`, docs
- By the agent, in the player at 1920 × 1080: AC-MAP-012-11 and -12, AC-MAP-003-9 to -12, on both backgrounds, at each key snapshot and half-way through each move. The answers with their reasons go under "Eye criteria" in this file. What is not "yes" is reported before the commit
- Files: `use-cases/maps.md` (012 and 003: Engine `Supported`, Verbs, Elements, Demo; Gaps empty or only what is not built), the index (`check-use-cases --write-index`), `maps.md`, `element-library.md`, `roadmap.md`, the story module's `README.md`, ADR-004 (marker, limit of 8, looks of the close view), root `AGENTS.md` (feature map)
- Tests: none new
- Acceptance: the use-case checker is green with both cases `Supported`
- Parallel: no

## Eye criteria

Looked at by the agent on 2026-12-13, in the script lab at 1920 × 1080, on the dark and the light stage: every still, and the middle of every move. The product owner saw and approved stills of both demos. **Nobody has watched the moves play at their real speed.** They were checked frame by frame instead, as said below.

| ID | Result | Reason |
|---|---|---|
| AC-MAP-012-11 | Yes | Each name starts beside its own dot. Antwerp has its name on the right and Brussels on the left, at the height of their dots, which touch but don't cover each other |
| AC-MAP-012-12 | Yes | Enlarged three times, all five dots lie on the land of their country. Antwerp, the nearest to a border and the sea, is clearly on Belgian land |
| AC-MAP-003-9 | Yes | Enlarged twice, before, half-way in, close, half-way back and after: lines of one thickness. Measured at 498 moments: 1.49 px at each. The borders between the stepped-back countries are paler, not thinner |
| AC-MAP-003-10 | Yes | No corners like cut paper at 6.5×, and the outline of Switzerland with its points in the south is known at once. The longest straight piece, in the north-east, is the border in Lake Constance |
| AC-MAP-003-11 | Yes, in frames | The detail never changes: the same outlines are drawn at all 498 moments from just before the zoom to after the way back. See the measurement below |
| AC-MAP-003-12 | Yes | The numbers have type of 150 px and labels of 56 px on a 1080 frame, 96 px beside the country, on cards of their own. On the light stage the shadow of the cards separates them |

**The moves of `uc-map-003`, frame by frame:** 110 pictures 1/60 s apart of the zoom in and 110 of the way back, each with the last picture before and the first after the move. The change from one picture to the next grows and falls evenly, starts and ends near zero, and no picture stands out, also not where the land starts to fade or the cards come and go. What this can't show is how the speed feels, and whether a slow computer drops frames. The frame rates are under "Found while building", MP2.3b.

## Risks

| Risk | Plan |
|---|---|
| Blurred outlines or words, or slow drawing, at 6 to 8× | Looked for at MP2.2c, measured at MP2.3b, before the demo depends on it |
| In a deep zoom the camera seems to speed up near the end, because its window shrinks evenly | Seen at the MP2.2c preview. `seconds` is what can be changed; another curve for the camera would break the exact marker size |
| In other camera moves (`grow` that widens the view, `zoom` into another element), which use `settle`, markers change size slightly on the way | Accepted. The criteria ask for zooms into a region, which are exact |
| In a zoom with `others: 'keep'`, a label can be cut at the edge of the view (Frankfurt next to Belgium) | The lint reports it; the author sets `labelAt` |
| On a map much smaller than the frame, labels can overlap: the sides are chosen for a full map | The lint reports it |
| On the light background, amber dots differ from the grey land in colour but little in brightness | The dark ring; looked at in the MP2.1e preview |
| Stories with a close zoom wait longer before they start (about 80 KB more) | Accepted; measured at MP2.3b |
| The stripes for "no data" get larger with the zoom | Accepted |
| `script.ts` has 660 lines | The new step and fields add about 30 |

## Deviations from the master plan

All approved by the product owner on 2026-12-13.

1. **Thirteen commits instead of five steps.** Each is small enough for one run. Order and scope stay.
2. **MP2.3: no cross-fade.** A story with a close zoom loads only the fine outline, before it starts, and draws it throughout. It loads less than both files together, and cannot jump.
3. **The fine file holds the whole map,** not only the zoomed country. One fine country alone would show gaps to its neighbours while they are still visible.
4. **A new verb `mark`,** and `highlight` also works on markers. The master plan names no verb.
5. **`zoom` into a region works differently from MP1:** it stops at half the view and fades the rest. `others: 'keep'` leaves the rest as it is.
6. **The demo scripts come with their previews** (MP2.1e, MP2.4) instead of in MP2.5.
7. **Added:** names at a readable size when the camera is close, Luxembourg's name on its country (promised in MP1), and soft map edges (nit N4 of MP1), in MP2.2b and MP2.2c.
8. **Three levels for the rest of the map in a zoom,** decided by the product owner at the MP2.2c preview (2026-12-13), instead of only `fade`: `others` is `dim` (0.7, default), `faint` (0.8), `fade` (0.92) or `keep`. `dim` and `faint` are for a country that stays in the centre and is explained further, `fade` for one that then travels to the top-right corner to become a legend. This replaces the numbers in "Looks" above; the values are in `MAP_CLOSE`. The other countries of the story are quiet and look like the land, so they no longer have an opacity of their own.
9. **AC-MAP-003-2 changed** for that on 2026-12-13, as the product owner's answer allows. Before: `dim` at least 0.9, other countries at `opacity` at most 0.2. Now: as faint as `others` says (0.7 by default, at least 0.9 with `fade`), other countries in the colour of the land around them.

**For the planner of MP3:** in MP3.3 (a region leaves the map for a corner) the rest of the map is at level `fade` by default, as the product owner decided.

Found while building:

- MP2.1a: a label keeps clear of the grown dot for every marker, not only for those with a figure. Otherwise a grown dot covers the first letter of its name.
- MP2.1e, asked for by the product owner after the preview (2026-12-13): 6 px instead of 2 between a grown dot and its name. Sizes, dots and colours stay.
- MP2.1f, asked for by the product owner (2026-12-13): a new step, the setting `nameSize`. The close names of MP2.2b must take it into account.
- MP2.1c: `highlight` on a map with markers has the default ease `glide` instead of `settle`, under which sizes lag behind and a growing dot leaves its city for a moment. Maps without markers keep `settle`.
- MP2.1c: marker labels set no limit to how small `place` may draw a map (`place-size.ts`), as they don't shrink with it. Before, such a map did not fit under a title.
- MP2.2a: the labels of the other regions wait (`held`) during and after a zoom with `fade`, instead of being at opacity 0 in `faint`. They look the same, but the next `highlight` would otherwise bring back the name of a region that is quiet by then.
- MP2.2a: the `dim` of the map has the same window as the other regions (the first 40% of the move), so that the land fades as one.
- MP2.2b: close names follow `nameSize` as decided by the product owner: 28, 40 or 52 px.
- MP2.2c: in a story that goes close, the map and its parts get their place by `transform` alone. With `left` and `top`, which a browser rounds to whole pixels, borders between a country of the story and the land were up to twice as thick as others at 6×.
- MP2.2c: timing windows can be for the opacity alone (`TimingWindow.only`). Names and markers need that: their size follows the curve of the camera, but they have to come and go in a part of the move.
- MP2.2c: only markers of the zoomed country stay, not all that lie in its box. A marker's country is the smallest one whose box holds it, or its own `country`. The exact answer would need the outlines, which `story-core` does not have.
- MP2.2c: the name of the country comes in the last 40% of the way and goes in the first 40% of the way back; other markers and names go and come with the land. `back` takes as long as the zoom, 1.8 s.
- MP2.2c: names close up are as large as fits on the land (Luxembourg 23 px, Portugal 32, up to 40), so the map index got the field `close`. That holds for the country a zoom goes into at every distance, so "France" has 40 px at 1.3×; the United Kingdom has 25, Italy 32. The coarse outlines did not change.
- MP2.2c: frame rate. A zoom ran at 40 to 47 frames a second in a production build, 26 to 29 with outlines twice as fine. The time went into painting lines, not into our code. With each border drawn once, no coastlines and no see-through layers it runs at 85 to 135, and 66 to 95 with the fine outlines. The fine outlines of MP2.3 need no more than that. Later runs of the same zoom on the same machine gave 63 to 112 with the coarse outlines, so one run says little: compare runs that alternate.
- MP2.4: numbers go with `dim` (the default), `faint` and `fade`, as the three levels came after the design, which names only `fade`. With `keep` they are refused.
- MP2.4: a number that a move brings in is in the picture at 0, hidden, from the first moment of that move. The test of AC-COMMON-5 looks at that moment too, and there passes over what is hidden. Just before it, at the end of the still, it looks at everything as before.
- MP2.4: the product owner saw the stills on 2026-12-13 and keeps the colours of the numbers as they are. An author sets others with the `tone` every element has; nothing new was needed, only a test and a word in the docs.
- MP2.3b: frame rate with the fine outlines, in the moves of `map-zoom`, 7 production runs each, alternating, 1920 × 1080, without a frame limit:

  | Median, frames a second | Into CH | Back | BE | Back | FR | LU | Back | Back | PT | Back | Lowest, highest |
  |---|---|---|---|---|---|---|---|---|---|---|---|
  | Coarse (5 runs) | 139 | 114 | 88 | 127 | 91 | 90 | 139 | 106 | 87 | 142 | 74, 156 |
  | Fine (5 runs) | 120 | 80 | 85 | 92 | 84 | 69 | 100 | 88 | 73 | 110 | 62, 125 |
  | Coarse (2 later runs) | 112 | 112 | 120 | 131 | 97 | 137 | 137 | 89 | 128 | 134 | 61, 137 |
  | Fine (2 later runs) | 93 | 97 | 97 | 99 | 73 | 105 | 107 | 71 | 112 | 115 | 70, 115 |

  The longest single frame was 56 ms with the fine outlines; the coarse runs had three of 400 to 970 ms, of unknown cause. In the typical move one fine frame in 20 took 18 to 29 ms or more. Not looked at in a browser: the story frame of the slide editor, which uses the same `Stage`, as no second server was to be started. With the fine file held back for 6 seconds and a jump into the zoom meanwhile, the player waits with "Loading the map…", asks for the fine file only, and then shows Switzerland close.
- MP2.2.fix: the name of the country a zoom goes into makes room for the markers of that country and their labels: the nearest free place on its land, then smaller type (`verbs/name-place.ts`). For this the map index says where the land is (`land`, 4 KB for 13 countries). With the capitals as markers, only Spain and the Netherlands change.

## Review

### Round 1 (2026-12-13)

Reviewed: the phase up to `41ee8c9`. 2 blocking findings and 7 nits. Fixed in the commit that adds this record (MP2.fix). Each was first shown by a failing test, most of them in `map-chains.test.ts` (create): stories of several steps, checked at 61 moments of every move.

| # | Finding | Result |
|---|---|---|
| B1 | A step that brings something in (a number, a legend) laid out the still before it again with its own labels, so the name or the figure of the country in that close view vanished | Fixed: a still keeps the markers and labels it has, and only what is added gets a box. Tested for every step of nine stories: whatever an earlier still shows stays as it was |
| B2 | With two zooms and two steps back, hidden markers took the box of the other still, which is right for its camera only: Madrid came back 88 px large instead of 16 | Fixed: what one still shows and the other hides is measured for the camera of each, so it has its size and its place all the way. The same for names of countries. A marker shown only close up (`mark` after a zoom) used to rise from its city on the way back; it now fades on it |
| N1 | A number that showed in an earlier picture changed its look there when a zoom revealed it | Refused, with a message. A number that an earlier zoom revealed is fine |
| N2 | A number revealed a second time slid in from its first place | Fixed, not by moving the box where it waits, as the review proposed: that still is also an end of the first zoom, whose number would then slide. The still has no box for the number instead, and in each move it comes and goes in its place |
| N3 | Without a `line` a number showed 0 and then jumped to its value | Fixed: it counts only while a line is spoken |
| N4 | `drill` dropped `others`, `label`, `revealAt`, `fill` and `carry` without a word | Fixed: in a script it takes all fields of `zoom`. The schema for an authoring model is unchanged |
| N5 | `exactlyPlaced` joined a place with `none`, which is not valid CSS | Fixed |
| N6 | With `return` the numbers faded all the way, with `back` only at its start | Fixed: both in the first 45% |
| N7 | A highlight after a zoom made the name of the country smaller (France 40 → 28 px) although the camera stood still | Fixed: the name keeps its size and place while the camera stays. The still says so with `closeUp` on the region, which the player reads for the ink of the name too |

**Random stories.** 2400 stories of 4 to 8 steps (`mark`, `zoom`, `drill`, `back`, `highlight`, `reveal`, `return`), 16,001 moves, made by a script that is not kept. No step changed what an earlier still shows; every marker had its size and lay on its city at 61 moments of every move, and so did its labels (left out: markers that `mark` is just dropping in, which start 40 px higher); no number slid. Of 15,975 names on the stills, 16 were cut at the edge of the view, none of them that of the country zoomed into: see Open.

**What looks different:** only the ways back in `map-zoom`. The project, the states and the markup of all other stories are identical, and so are 22 pictures of `uc-map-003` and `uc-map-012` on both backgrounds, to the pixel.

Open: a script can light a country that a close view shows only in part, such as France close to Switzerland. Its name is then cut at the edge of the view. `compile-script` reports it (`"France" is 31% outside the view`); the script has to leave that name out.

Also worth knowing: a marker that was shown only close up and is marked again on the overview, after `back`, fades in on its city there instead of dropping in. Its box on that still has to be right for the way back.

### Round 2 (2026-12-13)

Reviewed: `41ee8c9..3fa43f1`. No blocking findings; all findings of round 1 are fixed (about 9,100 random stories by the reviewer's own script). Four nits, left open:

1. `closeUp` is also kept on a region whose map got small or that left its map (`verbs/map-sizes.ts`, `liftNested` in `verbs/builder.ts`). No visible effect today; fix before MP3.3.
2. Luxembourg's name is white on a light stage after `decompose` takes it out of the map from a close view (`map-view.ts`). Fix before MP3.3.
3. A number that a zoom revealed slides in when `grow` or `travel` brings it back after `back`. The engine treats every element this way after `back`.
4. Not a map fault, there since KL2: `count`, then `back`, then a step that brings something in, rewrites the number on an earlier still (`parked` in `verbs/builder.ts`). A fix of its own outside MP2. Fixed (2026-12-13): a still keeps the numbers it has; tests in `count-back.test.ts`.
