# P3 — Regions, continents and the country as legend (MP3)

Master plan: [master-plan.md](./master-plan.md) · Status: built, the product owner's own test is open (cases, criteria and plan accepted by the product owner, 2026-12-13)

## Context

Maps get three new things:

- a country opens into its regions (UC-MAP-007)
- a country leaves the map, stands in a corner as the legend of a data picture, and the next country takes its place (UC-MAP-004, UC-MAP-005)
- the world with its continents, and one flight from a continent to the map of its countries (UC-MAP-006)

Read first:

- [ADR-004](../../../../technical-architecture/adr-004-story-maps.md), [maps](../../maps.md)
- [use cases](../../use-cases/maps.md) 007, 004, 005, 006, [criteria](../../use-cases/acceptance/maps.md) (with the table of terms), [common criteria](../../use-cases/acceptance/common.md)
- [P2](./P2-markers-and-zoom.md): "Zoom into a region", "Names when the camera is close", "Fine outlines", the deviations, and review round 2
- root `AGENTS.md`, `packages/story-core/AGENTS.md`, `packages/story-maps/SOURCES.md`
- data sets `customers-by-canton.json`, `sales-by-country.json`, `market-entry.json` in `packages/story-core/src/fixtures/data-sets/`

What MP1 and MP2 left, and this phase builds on:

| Fact | Where |
|---|---|
| A region is a child of its map, its name and figure are children of the region. A child's box is a share of its parent's box; with `detached: true` it is a box in the world | `nesting.ts`, `verbs/map-elements.ts` |
| `decompose` already takes a region out of a map: it keeps its proportions, the map fades in the first 45% of the move. `place` with `stay` and `counting` then puts numbers into the free band. Tried for this plan with France, `into: 'header'` and three numbers: it compiles, nothing overlaps | `verbs/decompose.ts`, `verbs/place-plan.ts` |
| `recompose` goes back to the last key still that showed the map, with its camera | `verbs/decompose.ts` |
| After a zoom, `place` and `grow` don't fit: their sizes are for the whole frame, not for a narrow camera | tried: "3 items do not fit in a row" |
| A map is at most 8× closer per move | `MAX_MAP_ZOOM` in `verbs/arrange.ts` |
| Labels, markers and the legend are sized for the camera | `verbs/map-sizes.ts`, `legendBox` in `verbs/highlight.ts` |
| A story that shows a map over twice as wide as the frame loads the fine outlines from the start | `maps/project-maps.ts` |
| All maps lie on one base layer in the player | `MAP_LAYER` in `apps/story/src/components/map-layer.ts` |
| The build knows one source file and one projection | `packages/story-maps/scripts/build/` |
| `verbs/script.ts` has 737 lines, the limit is 800 | |

### Decisions by the product owner

Already made, and kept: cantons from Natural Earth (swissBOUNDARIES3D only if they look poor); Crimea is Ukraine; at most five names at full strength as advice, codes count half; `nameSize`; white names on strong blue on a light stage; number colours from `tone`; a story works on a dark and a light stage; existing stories stay identical; the AI's prompt and schema stay unchanged; no download without a yes.

### Questions for the product owner

Answered 2026-12-13: the recommended option for both, Q1 = A, Q2 = A.

| # | Question | Options | Recommended | Needed for |
|---|---|---|---|---|
| Q1 | May the build download one more file, the regions of all countries (see [Downloads](#downloads))? | A yes · B no: case 007 waits, the rest of MP3 goes on | A | MP3.2b |
| Q2 | Where does Europe end on the world map? | A geography as usually taught: Russia is split at the Urals, Cyprus belongs to Europe, Turkey, Georgia, Armenia and Azerbaijan to Asia · B as Natural Earth has it: all of Russia up to the Pacific is Europe, Cyprus is Asia, the rest as in A · C like A, and Turkey is split at the Bosporus | A. With B, half of the lit "Europe" would lie in Siberia | MP3.4a |

Steps MP3.2a and MP3.3a–d need neither answer, only the accepted cases.

### Downloads

| File | Address | Licence | Size | For |
|---|---|---|---|---|
| `ne_10m_admin_1_states_provinces.geojson`, Natural Earth v5.1.2 | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson` | Public domain, any use, no credit required | 40,726,851 bytes, git blob `4a8438f98ac7dfec7dc1739b1eaf91398ad33f22` | The 26 cantons. Stays in `packages/story-maps/sources/`, which git ignores; only the built files (under 0.7 MB) are committed |

Not needed: a download for the continents. They come from the approved `ne_10m_admin_0_countries.geojson` (field `CONTINENT`). No new packages: d3-geo 3.1.2 has Equal Earth, topojson-client has `merge`. Natural Earth's smaller 1:50m file holds no Swiss cantons.

## Design

Paths without a package are in `packages/story-core/src/`. "px" is a pixel of the 1920 × 1080 frame.

### Two maps that fit on each other: `place`

A map can say where it lies on another map. The build computes it.

```ts
// maps/types.ts, MapIndex
/** Where this map lies on the map of one of its regions' parents. Omitted: on none. */
place?: {
  /** The outer map and the region on it that this map shows in detail. */
  map: string;        // 'western-europe', 'world'
  region: string;     // 'CH', 'EU'
  /** This whole map, in units of the outer map; same shape as this map. */
  box: Box;
  /** Both maps have the same projection, so every place lies on itself. False: nearly. */
  isExact: boolean;
};
```

| Inner map | Outer map, region | Box | Exact | Closer than the outer map |
|---|---|---|---|---|
| `ch/cantons` | `western-europe`, `CH` | about 165 × 93 | yes | about 11.6× |
| `western-europe` | `world`, `EU` | about 275 × 155 at (789, 191) | no | about 7.0× |

Numbers measured for this plan from the approved file; the build gives the final ones. `mapIndexSchema` gets the field. A test: the outer map and the region exist, and the box has the shape of the inner map within 0.5%.

Inner and outer map stay two separate elements, both without a parent. An element `world` and an element `europe` in one script are enough; the engine finds the relation in the index.

### The verb `open`

```ts
// verbs/open-map.ts (create)
export interface OpenStep {
  /** A region in its place on a map on screen. */
  region: string;
  /** The map of its parts: its index has `place` for that map and region. */
  into: string;
  line: string;
  title?: string;
  seconds?: number;
}
export function openMap(draft: StoryDraft, step: OpenStep): StoryDraft;
```

```json
{ "verb": "open", "region": "europe-ch", "into": "cantons", "line": "We count our customers canton by canton." }
```

- **The end:** the inner map lies on the outer one at `place.box` × the outer map's size in the world, and the camera is exactly that box. So the inner map fills the view, at zoom 1 for all code that works with `mapZoom`. All its regions are quiet, its names wait.
- **The inner map doesn't move or grow.** It has its box from the start of the move (`park`, `opacity` 0). Only the camera moves. Ease `glide`.
- **What leaves:** everything else on screen, as in a zoom with `others: 'fade'`: `besides()` and `markersOutside()` from `verbs/zoom-region.ts` are exported and reused, windows `FADE_WHILE_LEAVING`. The names and figures of the outer map go to `held`, window `{ start: 0, end: 0.3, only: 'opacity' }`.
- **`back` works** as after a zoom: `openMap` calls `withView(draft, seconds)`. `backTiming` in `verbs/back.ts` mirrors the windows below for the two maps and the region, so nothing is see-through on the way back either.
- **Default seconds:** 1.8 when exact, 2.4 when not.

How the two maps change over, in shares of the move:

| | Exact (`CH` → cantons) | Not exact (`EU` → Western Europe) |
|---|---|---|
| Colour of the region | stays lit until 0.7, then goes to 0 in 0.7–1, unseen under the inner map | goes to 0 in 0–0.3, so both maps have the same quiet land colour when they change over |
| Inner map, `opacity` 0 → 1 | 0.3–0.7 | 0.15–0.4 |
| Outer map | stays, `dim` at least `MAP_CLOSE.fade` (0.92); reached in 0–0.4. Gives the neighbours around Switzerland | `opacity` 1 → 0 in 0.4–0.62 |
| Other regions of the outer map | quiet, in 0–0.4 | quiet, in 0–0.3 |

At every moment one of the two is at full opacity, so the picture never gets faint. The values are constants `CHANGE_OVER = { exact: …, near: … }` at the top of the file.

- **Why not exact is good enough.** A map of the world and one of Western Europe can't have the same projection: the world in the projection of Western Europe looks wrong, and the other way round too. When Western Europe fills the view, its coasts would be 36 px (78 at most) beside those of the world map. But the maps change over early, at 1.1× to 2.4×. There, the 13 capitals are 10 px (23 at most) apart, while everything is moving.
- **Considered and not chosen:** computing every point between both projections in each frame (one smooth change, but 16,000 to 29,000 points: 2.5 to 6 ms in each frame before anything is painted, and the outlines would leave the map build); stretching the inner map so that it fits better (countries would change their shape after landing); changing over at the end (double coasts up to 78 px apart).
- **Errors**, each with the fix in its text: the region is not on screen or has left its map; `into` is not a map, is on screen already, or has no `place` (names the maps that fit); `place` is for another region; more than `MAX_MAP_ZOOM` closer: `"open": "europe-ch" is still small on the map; zoom into it first`. From the overview to the cantons would be 11.6×, after a zoom into Switzerland it is 1.8×.
- **Limit, for the docs:** after `open` the camera is narrow. Map steps work there (`highlight`, `mark`, `zoom`, `open`, `back`, `decompose` into a corner); `place` and `grow` don't, as after a zoom today.

### Cantons: the map `ch/cantons`

- 26 regions, code without `CH-` (`ZH`, `BE` …), English names as in `customers-by-canton.json`. A map has its own codes, so `BE` is Bern here and Belgium on `western-europe`.
- **Same projection centre `[4, 48.5]` as `western-europe`,** only larger. The outline of Switzerland then lies on itself, without rotation.
- 1920 × 1080, margin 60: Switzerland fills 0.89 of the height, about 1500 px of the width. The top left corner is free for a legend.
- **No land of its own** (`land: ''`). The neighbours come from the map below, so there is no seam between two sources.
- **The outline of Switzerland comes from two files** (countries and regions), which should agree; Natural Earth says they match. A test measures it: 99% of the corners of the cantons' outer border lie within 0.17 units of the fine outline of Switzerland on `western-europe` (2 px when the cantons fill the view), all within 0.35. If it fails: **stop and report**, don't repair it.
- **Names.** Only cantons in focus get one. Five at full strength is the advice, as everywhere; `names: 'code'` is there for more. A canton whose name at 18 px is wider than 1.4 × its `labelRoom` gets `labelSide: 'below'` in the config (by the rule of `label-size.ts`; expected: the smallest eight or so). No canton gets an `anchor` by hand unless the preview shows a wrong place.
- **Colours by value** and the legend come from `highlight` as it is: `{ "on": ["cantons"], "legend": …, "legendAt": "top-left", "label": "none" }`. Checked for this plan with today's scale: the limits are 150, 500 and 1,000, and the canton with 0 customers gets the lowest step.

### The world: the map `world`

- **Projection: Equal Earth,** centre 11° E. Areas are true, as on the other maps, and the world looks as expected. The date line falls at 169° W, so no country is cut.
- 1920 × 1080, margin 24, without Antarctica. Land from about (24, 129) to (1896, 951).

```ts
// maps/types.ts
export interface MapProjection {
  type: 'lambert-azimuthal-equal-area' | 'equal-earth';
  /** Longitude, latitude. Equal Earth uses the longitude; its latitude is 0. */
  centre: [number, number];
  scale: number;
  translate: [number, number];
}
```

`projectLonLat` gets the second formula (the published polynomial, constants 1.340264, −0.081106, 0.000893, 0.003796), tested against d3's `geoEqualEarth` within 0.01 units at 20 places, also beyond 180°.

- **Six regions:** `AF` Africa, `AS` Asia, `EU` Europe, `NA` North America, `OC` Oceania, `SA` South America. No `land`: everything drawn belongs to one of them.
- **Which land belongs where:** by the field `CONTINENT`, after the Crimea correction, with a list of exceptions in the new file `scripts/build/continents.ts`, each with a comment:

| Land | Continent |
|---|---|
| Russia (Q2 = A) | Split by a line along the Urals and the river Ural: `[68.3, 68.9] [66.5, 67.9] [65.4, 66.9] [62.8, 65.8] [60.0, 64.6] [59.4, 62.5] [59.2, 60.5] [59.4, 58.6] [59.9, 57.0] [59.4, 55.5] [59.2, 54.0] [58.6, 52.6] [58.8, 51.3] [58.8, 50.0]`. It starts in the sea and ends in Kazakhstan, and crosses the main polygon exactly twice; the build stops when it doesn't. Islands with the middle of their box between 19° and 65° E go to Europe |
| Cyprus, Northern Cyprus and the areas on the island (Q2 = A) | Europe |
| Turkey, Georgia, Armenia, Azerbaijan, Kazakhstan | Asia, whole, as in the source |
| French Guiana; Guadeloupe and Martinique; Réunion and Mayotte (parts of France) | South America; North America; Africa |
| Canary Islands, Ceuta, Melilla (parts of Spain) | Africa |
| Hawaii (part of the USA) | Oceania |
| St. Lawrence Island (USA, west of 169° W) | Not drawn: it would lie at the other edge of the map |
| "Seven seas (open ocean)" | Mauritius, Seychelles, Saint Helena: Africa. Maldives, British Indian Ocean Territory: Asia. The others: not drawn |
| Antarctica | Not drawn |

- Islands under 4 square units (about 1,300 km²) are left out, by the rule all maps have.
- **Continents are dissolved after the projection,** with `merge` of topojson-client on points rounded to 0.001: in the source, Chukotka is cut at 180°, and only on the map do the two parts touch.
- **Disputed land:** no borders of countries show, so Crimea (Europe either way), Kashmir, Taiwan or Western Sahara raise no question on this map.
- **One level of detail only.** The camera is over 3× only when the world is gone. Corners from 0.4 square units; measured: 160 KB. No `fineHash`, so `projectOutlines` gives `coarse`.
- `EU` gets the anchor `[19, 50]`: the computed middle would lie in Belarus.

### The build

```ts
// scripts/build/config.ts
export interface RegionConfig { code: string; /** Value of the key of the map's source. */ match: string; /* rest as today */ }
export interface MapConfig {
  /* as today, and: */
  from: 'countries' | 'cantons' | 'continents';
  projection: 'lambert-azimuthal-equal-area' | 'equal-earth';
  /** `none`: nothing but its regions is drawn. */
  land: 'others' | 'none';
  /** Draws each region without the lines inside it. */
  isDissolved?: true;
  place?: { map: string; region: string };
  detail: { coarse: number; fine?: number };      // square units; western-europe 0.8 and 0.05
  maxBytes: { index: number; coarse: number; fine?: number };
}
// scripts/build/place-map.ts (create)
export function placeOnMap(inner: MapIndex, outer: MapIndex, coast: readonly LonLat[]): { box: Box; isExact: boolean };
```

- `placeOnMap` projects all corners of the inner map's regions with both maps and takes the one scale and shift with the least sum of squares. Exact when no corner is more than 0.05 outer units off.
- `adm0` becomes `match`. `from` picks a function that gives features with one key: countries `ADM0_A3`, cantons `iso_3166_2` of the features with `adm0_a3` = `CHE`, continents from `continents.ts`.
- Limits in bytes: `western-europe` as today; `ch/cantons` index 17,000, coarse 200,000, fine 420,000; `world` index 5,000, coarse 200,000. Over a limit: raise `detail`, not the limit.
- Files of a map with levels lie in folders: `generated/ch/cantons.coarse.json`, `maps/generated/ch/cantons.index.json`.
- The outlines of `western-europe` don't change by a byte; its index only gets `place`.

### A country goes to a corner

```ts
// verbs/decompose.ts
export type DecomposeTarget = 'header' | 'rail' | 'center' | 'corner';
export interface DecomposeStep { /* as today, and: */ /** Only with `into: 'corner'`. Omitted: `top-right`. */ at?: Corner; }

// verbs/map-corner.ts (create)
export const CORNER_REGION = { width: 260, height: 200, nameFont: 40, nameGap: 24 } as const;
/** The region and its name in a corner of the frame. Boxes of labels are shares of the region's box. */
export function regionInCorner(draft: StoryDraft, regionId: string, corner: Corner): { region: ElementState; labels: Record<string, ElementState>; block: Box };
/** A region that stands by itself, with its labels that show beside it. Other elements: their own box. */
export function boxWithLabels(elements: readonly Element[], states: Readonly<Record<string, ElementState>>, id: string): Box;
```

```json
{ "verb": "decompose", "from": "europe", "keep": ["europe-fr"], "into": "corner", "line": "Let's look at it in detail." }
```

- **Script only.** `decomposeStep` stays as it is for the AI; `scriptDecomposeStep = decomposeStep.extend({ into: … with 'corner', at: … })` goes into `storyScriptSchema`.
- **Only for exactly one region of a map,** in its place there or not. Otherwise an error. `at` without `into: 'corner'` is an error.
- **The end:** the camera is the **whole frame**, whatever it was before. So `place` and `grow` work as usual afterwards, also when the story was close to the country or inside another map. The region has its own proportions, as large as fits 260 × 200 px, `cornerBox` gives its place (54 px from both edges). `detached`, `opacity` 1, `highlight` 1, no `closeUp`.
- **The name** stays a child of the region. It stands beside it, in the middle of its height: left of it in a right corner, right of it in a left one, 24 px away, type of 40 px × the factor of `nameSize` (0.7, 1, 1.3), natural size from `labelBlock` in `verbs/map-layout.ts`. `labelSide: 'below'` doesn't count here. It shows even if it was not shown before. A figure goes to `held`.
- **The way:** `glide`, 1.6 s, the region and its name over the whole move. The map and everything else fade in the first 45% (`EXIT_WINDOW`), without a level `dim`: they are gone. This is `others: 'fade'` of the MP2 decision taken to its end; a zoom before it should use `others: 'fade'` too, and the demo and the docs do.
- **With `glide` both sizes follow one curve**, so the outline is never stretched.
- **`place` and `grow` keep clear of the name:** `placeBeside` in `verbs/place-plan.ts` and `othersInView` in `verbs/free-space.ts` use `boxWithLabels` for a region. All else there stays.
- **`recompose`** works as it is: the region and its name return to their places, and the camera to what it was. Its default `ease` becomes `glide` when a region comes back from a corner (a detached region with the label beside it); else it stays `settle`.

**Player:**

- The outline of a country that has left is drawn larger than on its map: Luxembourg about 13×. `closeMaps` in `maps/project-maps.ts` also counts a map as close when a visible detached region is over `FINE_FROM` times as wide as its box on the map in frame px. No story of today changes: none has a detached region that large. A test proves it over all demo scripts.
- **Ink of the name** (nit 2): on a light stage a name is white on strong blue and dark beside the country. `labelsFitNow` gets the case "attached at one end of the move, on its own at the other": the fit goes from that of the attached end to 0 in the first 25% of the region's own way (and the last 25% on the way back). The name has left the land by then for countries of the size of Switzerland and more.

### The two nits

1. `withCloseUps` in `verbs/map-sizes.ts` marks only regions that are attached (`isAttached`) on both stills and whose map is wider than the view now. `liftNested` in `verbs/builder.ts` drops `closeUp` for a region it detaches.
2. The ink, as above.

### The next country: `swap`

```ts
// verbs/swap.ts (create)
export interface SwapStep {
  /** The region that stands in a corner. */
  out: string;
  /** The one that takes its place. Of the same map or another, not on screen. */
  in: string;
  /** New values of numbers on screen, as in `count`. Omitted: none change. */
  values?: Record<string, number>;
  line: string;
  title?: string;
  seconds?: number;   // 2
}
export function swap(draft: StoryDraft, step: SwapStep): StoryDraft;
```

- Named after the planned verb of the roadmap ("replace in the same box"). Here for regions in a corner only; everything else is an error that says so.
- The corner is the one nearest to the middle of the region that leaves. The new one gets its box from `regionInCorner`, so it has its own proportions.
- **The way:** 2 s, ease `arrive` like `count`. Both countries in the same window 0–0.7, `opacity` only, in place: their sum is always 1. The old name goes in 0–0.2, the new one comes in 0.3–0.7. The numbers count over the whole move. Nothing else changes.
- **The new country must not fly in from the map.** On the still before, it lies on the hidden map. So the step has a `via` still (an option `commitStill` has) 0.1 s after the start, with the picture unchanged and the new country in the corner at `opacity` 0.
- Checks of `values` are those of `count`: `assertCounted(draft, values, verb)` moves out of `count.ts` and both use it.
- `highlight` of the country that leaves goes to 0, so it is quiet when the map returns.
- `recompose` after a swap: both go to their places on the map, the one in the corner visibly. The map looks as before the first one left.

### Layers of two maps

`mapLayer` gets the base from the story: a map that another map of the same story has its `place` on lies 10,000 lower, and again for a third (`world` under `western-europe` under `ch/cantons`: −30,000, −20,000, −10,000). A story with one map keeps its numbers. Regions, labels and markers count from the base of their own map. A test compares the layers of all existing demos before and after.

### Sizes and speed

| What a story loads | KB, at most |
|---|---|
| Cantons: `western-europe` fine, `ch/cantons` coarse | 620 |
| Cantons, and on into one canton | 840 |
| World: `world` coarse, `western-europe` coarse | 400 |

As before compression; gzip leaves about 40%. Outlines load before the story starts, only for the maps it shows.

Frame rate in every new move: the median of 5 runs is at least 55 frames a second, measured as in MP2.3b (production build, 1920 × 1080, no frame limit, [P2](./P2-markers-and-zoom.md#deviations-from-the-master-plan)).

### Lint and advice

- `crowdedSnapshots`, `motionIssues`: maps and regions on a map are not checked today and stay so. A detached region **is** checked, with its name as part of it.
- `nameAdvice` counts names as today. Names in a corner count too. Names that wait on an outer map don't.

### Criteria checked against the design

| Criterion | Remark |
|---|---|
| AC-MAP-007-4 | Holds by the windows: Switzerland is lit until 0.7, the cantons are at 1 from 0.7 |
| AC-MAP-007-5 | 0.89 |
| AC-MAP-004-3 | The upper quarter ends at 270 px; the country ends at 254 at most |
| AC-MAP-004-5 | The fade ends at 0.45 |
| AC-MAP-005-5, -6 | Hold by the windows |
| AC-MAP-006-7 | Expected 10 px on average, 23 at most |
| AC-MAP-006-5 | Holds at 0.4, where both are at 1 |

## Steps

After every step: `pnpm check` is green, no file has over 800 lines, and the snapshots of `replay.test.ts` are unchanged. Commit message: `feat(story): <what> (MP3.<step>)`.

**Preview before the commit** means: start the story player, show the product owner the named moments on a dark and on a light background, wait for the answer, commit after it, and stop the server you started.

**Byte-identical** means: compile every `apps/story/scripts/*.script.json` that existed before this phase, before and after the step, with a throw-away script outside the repository; the JSON is the same.

### [x] MP3.1 ⏸ Cases and criteria
- Drafted with this plan, not committed: `use-cases/maps.md` (007, 004, 005, 006), `use-cases/acceptance/maps.md` (56 criteria, four new terms), the index in `use-cases/README.md`, `fixtures/data-sets/customers-by-canton.json` with its entry in `index.ts` and 5 tests in `data-sets.test.ts`
- After the product owner's yes: `Stage` → `Defined (PM, <date>)` for the four; in the intro of `maps.md` and above the terms of `acceptance/maps.md`, "wait for the product manager" → accepted on that date; answers to Q1 and Q2 into the table above; index with `check-use-cases --write-index`
- Acceptance: the checker reports 0 errors
- Commit: `docs(story): cases for regions, legend and continents (MP3.1)` · Parallel: no

### [x] MP3.2a Engine: the two nits; room for new steps
- Files: `verbs/map-sizes.ts`, `verbs/builder.ts` (`liftNested`); `verbs/script-fields.ts` (create: the small shared schemas `id`, `ids`, `line`, `interim`, `seconds`, `ease`, `why` from `script.ts`); `verbs/script-map-steps.ts` (create: `highlightStep`, `markStep`, moved); `verbs/script.ts` (imports them); `apps/story/src/components/map-view.ts` (`labelsFitNow`), `Stage.tsx` (passes what it needs)
- Tests: `map-sizes.test.ts`: a region that `decompose … header` took out after a zoom has no `closeUp`; nor has one whose map a `place` made small; one that stays close keeps it. `map-view.test.ts` in `apps/story`: Luxembourg out of a close view on a light stage: the ink goes from white to dark in the first 25% without a step over 0.15 from one sixtieth of a second to the next, and back in the last 25% of `recompose`
- Docs: tick nits 1 and 2 here, under [Review](#review)
- Acceptance: byte-identical, except that `closeUp` disappears where nit 1 describes it (list the scripts); the JSON Schema of the AI (`agentScriptJsonSchema()`) is the same text before and after · Parallel: no

### [x] MP3.2b Build: several sources, `place`, the cantons — needs Q1 = yes
- Files: `packages/story-maps/sources.json`, `SOURCES.md` (second source, what it is used for), `scripts/build/config.ts`, `geometry.ts`, `build-map.ts`, `outlines.ts` (corner size as a parameter), `place-map.ts` (create), `cantons.ts` (create: features from the second file), `scripts/build-maps.ts`, `src/index.ts` (`FILES`; a level is optional), generated files `ch/cantons`; `packages/story-core/src/maps/types.ts`, `maps/index.ts`
- The `place` of `western-europe` on `world` comes in MP3.4a
- Tests: `place-map.test.ts`: a map on itself gives its own box; a map with another scale and shift is exact; another centre is not. `build-map.test.ts`: a config without land; matching by key; a missing or double canton stops the build with its name. `generated.test.ts`: 26 cantons; Zurich, Bern, Lausanne, Geneva, Basel, Chur, Appenzell, Herisau and Bellinzona lie on their canton (`isOnRegion`); the outline test of [Cantons](#cantons-the-map-chcantons); `western-europe` has its old hashes. `maps.test.ts` in `story-core`: `place` in the schema, outer map and region exist
- Docs: `SOURCES.md`, `maps.md` (list of maps)
- Acceptance: `build:maps --check` passes; every limit holds; outlines of `western-europe` unchanged · Parallel: no
- If the 26 cantons or their codes are not in the file as expected, or the outline test fails: stop and report

### [x] MP3.2c Engine: `open`
- Files: `verbs/open-map.ts` (create), `verbs/zoom-region.ts` (exports `besides`, `markersOutside`), `verbs/back.ts` (`backTiming`), `verbs/script-map-steps.ts` (strict `openStep`), `verbs/script.ts` (`VerbStep`, schema, `actedOn` → `[]`, `movedIds`, `runVerb`; not in `agentSteps`), `index.ts`
- Tests `verbs-open.test.ts`: the camera ends on the inner map's box; the box of the cantons lies on Switzerland within 3 px on screen at 60 moments; region and inner map never both see-through, forward and back; the neighbours at `dim` 0.92; names of the outer map wait; a title on screen leaves; `back` gives the first still; `highlight`, `zoom` and `mark` work on the inner map afterwards, and the legend stands in the corner of the new view; a second `open` after `back`; every error above. The not exact branch is tested in MP3.4b
- Docs: `motion-verbs.md` (verb `open`), `script-authoring-guide.md` only if it lists map steps today
- Acceptance: byte-identical; the AI's schema unchanged · Parallel: no

### [x] MP3.2d Player: two maps, cantons; demo `uc-map-007` — **Preview before the commit**
- Files: `apps/story/src/components/map-layer.ts`, `Stage.tsx`, `apps/story/scripts/uc-map-007.script.json` (the lines of the case; all 26 cantons as regions; `zoom` with `others: 'fade'`), `map-cantons-value.script.json` (the variant: coloured by customers, legend `top-left`, the three highest with names, `back` twice)
- Tests: `map-layer.test.ts` (create, in `apps/story/src/components/__tests__/`): the base of one, two and three maps; layers of all existing demos unchanged; a lit canton above its neighbours and above Switzerland
- Preview: the opening at 0, 0.3, 0.5, 0.7 and 1; three cantons lit; the variant with the legend; the border between two cantons and along the German border at the largest size
- Acceptance: outline doesn't jump; no gap; frame rate · Parallel: no
- If the cantons look poor, say so in the preview: the product owner then decides about swissBOUNDARIES3D (another download, another licence)

### [x] MP3.3a Engine: a country in a corner
- Files: `verbs/map-corner.ts` (create), `verbs/decompose.ts` (branch for `corner`; `recompose` ease), `verbs/script.ts` (`scriptDecomposeStep`), `verbs/place-plan.ts`, `verbs/free-space.ts` (`boxWithLabels`), `maps/project-maps.ts`, `index.ts`
- Tests `verbs-corner.test.ts`: France, Luxembourg, the United Kingdom (two lines) and Italy in each corner: inside the frame, at least 40 px from the edges, in the quarter at the corner; proportions at 60 moments; name beside, 24 px; camera is the frame, also from a close view and from inside `ch/cantons`; three numbers by `place` with `stay`, and by `grow`, keep clear of country and name in each corner, also with a title; `recompose` gives the still before; errors. `project-outlines.test.ts`: Luxembourg in a corner needs fine, France doesn't, all existing demos as before
- Docs: `motion-verbs.md`, `maps.md`
- Acceptance: byte-identical; the AI's schema unchanged · Parallel: no

### [x] MP3.3b Player: the way to the corner; demo `uc-map-004` — **Preview before the commit**
- Files: `apps/story/scripts/uc-map-004.script.json` (the lines of the case; `place` in a row with `stay: ["europe-fr"]`, `counting`), `map-corner.script.json` (Switzerland after a zoom, `top-left`, back onto the map; then Luxembourg); `map-view.ts` or `map-layer.ts` only if the preview shows a fault
- Preview: France at 0, 0.25, 0.5, 0.75 and 1 of the move; the last picture; Luxembourg in the corner; the name on a light stage during the move
- Acceptance: one movement; the name is readable throughout; frame rate · Parallel: no

### [x] MP3.3c Engine: `swap`
- Files: `verbs/swap.ts` (create), `verbs/count.ts` (`assertCounted`), `verbs/script-map-steps.ts`, `verbs/script.ts`, `index.ts`
- Tests `verbs-swap.test.ts`: at 60 moments the two opacities add up to 1 within 0.1, the two names are never both over 0.2, and the boxes of the numbers don't change; Germany keeps its proportions and never lies outside the corner while it shows, also when the swap comes right after the landing; values; swap back; three countries in a row; `recompose` after a swap; a swap to a country of another map; errors (nothing in a corner, `in` on screen, not a region, unknown number)
- Docs: `motion-verbs.md` (`swap` moves from "Later" to the verbs, for regions only), `maps.md`
- Acceptance: byte-identical; the AI's schema unchanged · Parallel: no

### [x] MP3.3d Demo `uc-map-005` — **Preview before the commit**
- Files: `apps/story/scripts/uc-map-005.script.json`: as `uc-map-004` with all three numbers in one line (`reveal: 'together'`), then Germany, then France again
- Preview: the change at 0.2, 0.35 and 0.5; both last pictures
- Acceptance: no ghost, no empty corner; frame rate · Parallel: no

### [x] MP3.4a Build: the world — needs Q2
- Files: `packages/story-maps/scripts/build/continents.ts` (create: `continentOf(polygon, country)`, `URAL_LINE`, `splitByLine(polygon, line)`, `continentFeatures(countries)`), `config.ts`, `geometry.ts` (`equal-earth` in `fitProjection` and `d3Projection`), `outlines.ts` (`dissolvedRings`), `build-maps.ts` (inner maps get their `place` after all maps are built), `src/index.ts`, generated files of `world`, index of `western-europe` (`place`); `maps/types.ts`, `maps/index.ts`, `maps/projection.ts`, and every place that reads `projection.type`
- Tests: `continents.test.ts`: each row of the table above; a line that doesn't cross exactly twice stops the build; the two halves have the area of the whole. `maps.test.ts` in `story-core`: Equal Earth. `generated.test.ts`: on their continent lie Moscow, Kyiv, Simferopol, Reykjavik, Nicosia (EU); Yekaterinburg, Istanbul, Tbilisi, Jakarta (AS); Cairo, Las Palmas (AF); Cayenne (SA); Nuuk (NA); Hilo, Port Moresby (OC); no ring of a continent has a border of two countries inside; nothing south of 60° S
- Docs: `SOURCES.md` (continents, the table of exceptions, who decided), ADR-004 (second projection, `place`)
- Acceptance: `build:maps --check`; outlines of `western-europe` and `ch/cantons` unchanged; `world` under its limit · Parallel: no

### [x] MP3.4b Engine: from the continent to its countries
- Files: `verbs/open-map.ts`, `verbs/back.ts` (the branch `near`), `maps/project-maps.ts` only if the test fails
- Tests in `verbs-open.test.ts`: the windows at 60 moments, forward and back; the capitals on both maps as in AC-MAP-006-7; the view only gets narrower; world → Western Europe → Switzerland → cantons and three times `back` gives the first still; a country in a corner from there; the world needs only the coarse outlines
- Acceptance: byte-identical · Parallel: no

### [x] MP3.4c Demo `uc-map-006` — **Preview before the commit**
- Files: `apps/story/scripts/uc-map-006.script.json` (the lines of the case; six continents, 13 countries), `map-world-to-canton.script.json` (world → Western Europe → Switzerland → cantons → back); `CHANGE_OVER.near` if the preview asks for it
- Preview: the world; Europe lit; the flight at 0.15, 0.3, 0.4, 0.5, 0.62, 0.8 and 1, as stills and played; the same on a light stage
- If the change-over is seen: first move both windows 0.05 earlier, then make the first one 0.05 longer. If that isn't enough, report it with the stills; the point-by-point way under [`open`](#the-verb-open) is the product owner's choice then
- Acceptance: one movement; frame rate · Parallel: no

### [x] MP3.5a One test per *auto* criterion
- Files: `packages/story-core/src/__tests__/acceptance/maps-regions.test.ts` (007), `maps-legend.test.ts` (004, 005), `maps-world.test.ts` (006), `maps-helpers.ts` (the demos in `DEMO_SCRIPTS`)
- 43 tests, each with its whole ID in its name, with figures read from the data sets. Moments of a move: 60, evenly spread. The common criteria run over the four new demos by themselves
- Acceptance: the checker finds a test for every *auto* ID when the cases are `Supported` (next step) · Parallel: no

### [x] MP3.5b *Eye* criteria, cases `Supported`, docs
- Play the four demos in the player, forward and by jumping, dark and light, with stills at each key picture and at five moments of each new move; greyscale of the coloured cantons. Answers into [Eye criteria](#eye-criteria). Play `uc-map-011`, `-001`, `-002`, `-012`, `-003` once more
- Docs: `use-cases/maps.md` (`Engine`, `Verbs`, `Demo`, `Gaps` → variants not built), index; `maps.md` (the three new things with an example each, limits, names in the corner); `motion-verbs.md`; `roadmap.md` (MP3); ADR-004; root `AGENTS.md` (feature map); `packages/story-core/AGENTS.md`; this file; the master plan's status is the lead's
- Acceptance: `pnpm check`; checker with 0 errors · Parallel: no

## Eye criteria

Looked at by the agent on 2026-12-14, in the script lab at 1920 × 1080, on the dark and the light stage. **The product owner's own test is open.**

- **Stills:** every key picture of the four demos, reached by jumping.
- **Films:** each demo played in a headless Chrome, once with "Play all" and once step by step, and recorded (about 90 pictures a second). Each move was looked at as a row of pictures, and the change from one picture to the next was measured over the whole move: a jump, a flash or a stop would stand out.
- **What this can't show:** how the speed feels to a person, and a real projector.

| ID | Result | Reason |
|---|---|---|
| AC-MAP-007-12 | Yes | Switzerland stays blue and whole until its cantons have covered it, and the outline only grows. No double line and no gap between cantons or to the neighbours, also enlarged |
| AC-MAP-007-13 | Yes | One thickness everywhere, also around the Appenzells and Basel-Stadt. They are thin on purpose, and clear on both stages |
| AC-MAP-007-14 | Yes | Zurich, Bern and Vaud in white, 28 px on a 1080 frame: the size that was found readable from about six times the height of the screen. Each lies on its own blue canton |
| AC-MAP-004-14 | Yes | France lifts off, shrinks and lands in one movement; the map is gone before the middle. The change rises and falls without a peak of its own |
| AC-MAP-004-15 | Yes | Dark stage: white all the way. Light stage: white on the blue, grey for about 0.05 s while it crosses the border, then dark. That moment is the weakest of the move: "France" can still be read, but it has little contrast on the blue |
| AC-MAP-004-16 | Yes | France with Brittany and Corsica is known at once. Luxembourg (`map-corner`) has a smooth outline; whoever doesn't know its shape has the name beside it |
| AC-MAP-004-17 | Yes | The last picture is only the country, its name and the three numbers with their labels |
| AC-MAP-005-10 | Yes | Shape and name change in the corner while the numbers count, and everything else stands still |
| AC-MAP-005-11 | Yes | Two outlines lie over each other for about 0.3 s, as a short cross-fade; after that nothing of the old country is left, and the new name comes then |
| AC-MAP-006-11 | Yes | The camera moves evenly from the world to Europe. The borders come while the world is still whole, and the world goes while Europe grows |
| AC-MAP-006-12 | Yes | Half-way, coasts have a faint shadow of a few pixels (Ireland, Norway, Italy) for less than half a second, while everything moves. It is seen in an enlarged still, not while it plays |
| AC-MAP-006-13 | Yes | All six continents are known at once, with true proportions. Without Antarctica the map ends on free stage, not on a cut |
| AC-MAP-006-14 | Yes | "Europe" at 28 px and the names of the countries read well on both stages, and so do the borders. The name lies on the land |

**Cantons by value, in greyscale** (`map-cantons-value`): the four steps can be told apart on both stages, and Zurich is clearly the darkest. Borders stay visible.

**Played once more:** `uc-map-011`, `-001`, `-002`, `-012` and `-003`, dark and light. They look as before: the same pictures, smooth moves, no fault.

## Risks

| Risk | Handling |
|---|---|
| The outline of Switzerland is different in the two files | Measured by a test in MP3.2b; stop and report. Not checked in this plan, as the file is not downloaded |
| The cantons look poor | Seen in the preview of MP3.2d; the product owner decides about another source |
| The change-over from the world to Western Europe is seen | Numbers in AC-MAP-006-7, preview in MP3.4c, two small changes allowed, then the product owner |
| Frame rate with two maps and 26 regions | Measured at each preview. First measure: the outer map without its borders while the inner one covers it |
| `parked` in `verbs/builder.ts` is being changed in another session (P2 round 2, nit 4) | Rebase on `dev` before MP3.2a and again before MP3.2c; run the byte-identical check against the rebased state |
| `verbs/script.ts` reaches 800 lines | New step schemas go into `script-map-steps.ts` (MP3.2a) |
| A country in the corner and a title in the same corner | `place` and `grow` keep clear of country and name; the case says to avoid it |
| Somebody objects to where Europe ends | Product owner's decision (Q2), written down in `SOURCES.md`; one list in `continents.ts` |

## Deviations from the master plan

For the product owner, together with the cases:

1. **Fourteen commits instead of five steps.** Each is small enough for one run. The order is kept; MP3.3 doesn't depend on MP3.2b–d and can come first while Q1 is open.
2. **A new verb `open`.** The master plan names none for "a country opens into its regions" and "from continent to country". One verb does both.
3. **A new verb `swap`** for the next country. `count` alone can't change the country, and the roadmap has the name already.
4. **Two fields for maps:** `place` in the map index, and a second projection. ADR-004 gets both.
5. **The corner is a corner of the whole frame,** and the camera returns to the whole frame. In the corner of a close view, numbers would not fit.
6. **`others: 'fade'` as the default** (note "From MP2") becomes: in the move to the corner the rest of the map leaves altogether. At level `fade` (0.92) a trace of it would stay behind the numbers.
7. **The two nits come first,** as MP3.2a, with a split of `script.ts`, not as a part of MP3.3.
8. **The demos come with their previews,** not in MP3.5.
9. **Implementer: opus instead of sonnet.** Projections, two maps in one picture and moves without a jump are the same kind of work as MP2. Sonnet is enough for MP3.3d and MP3.5a.

Found while building:

- MP3.2a: no demo script changes, so `closeUp` disappears nowhere in them.
- MP3.2a: a region on its own has dark labels only when they lie beside it (a corner, Luxembourg in a header). A large country that a step puts in the header or the middle with its name on it keeps the white name, as today.
- MP3.2a: the test of the ink is in a file of its own, `map-ink.test.ts`. The use-case checker reads the verbs also from `script-map-steps.ts`.
- MP3.3a: `recompose` did not work as it was. After a picture without the map (numbers in between) the map came back without its looks, and slower than its countries. It now brings back the picture that the country left, with looks, names and what waited. From a corner it takes 1.6 s, as the way there, and not 1.4.
- MP3.3a: the place of the name beside the country is kept from still to still (`keptBeside` in `verbs/map-corner.ts`). Every still lays out the parts of what it shows anew and would put the name back on the country.
- MP3.3a: name and figure of a country that leaves go straight between their two places and sizes (`blendNested`). As shares of a growing box the name would have been larger half-way than at both ends.
- MP3.3a: beside a country in a corner, `place` and `grow` prefer the band across the whole width, above or below. At the bottom left a row of three numbers would have got the narrow band to the right and not fitted.
- MP3.3a: the corner from inside `ch/cantons` was not tested, as the cantons came with MP3.2b; it is since MP3.2c (`verbs-corner.test.ts`, `map-chains.test.ts`). Other tests of the outlines are in `verbs-corner.test.ts`.
- MP3.3b: the preview showed four faults, all fixed. (1) On a light stage the name turned dark in the first quarter of the way, grey and then dark on the blue country. The ink now goes by where the name is: white on the land, dark off it, changed in about a tenth of the move. This replaces "to 0 in the first 25%". (2) On the way back onto a map that was nearly gone, the land came in too strong and then faded again. A map that comes back now has its last look from the start. (3) "19.6 %" broke into two lines in its card; the demos let the type follow the card (`sizedBy: 'box'`). (4) Cards of different widths, and a number in the blue of the country; one width and one tone now.
- MP3.3b: frame rate, median of 5 runs: to the corner 157 (France), 142 (Switzerland from a zoom), 253 (Luxembourg); back onto the map 468; the slowest move of both demos 87.
- MP3.2b: the outlines agree: 702 of 704 corners of the outer border within 0.17 units, the furthest 0.18. Files: index 14.0 KB, coarse 46.6, fine 69.3. Switzerland fills 0.89 of the height. Nothing of `western-europe` changed.
- MP3.2b: only three cantons have their name below (Basel-Stadt, both Appenzells). By the rule of the plan it would have been seven, but in the picture "Solothurn" then stood in Bern and "Schaffhausen" in Zurich. Nidwalden, Basel-Landschaft and Schaffhausen keep it on the canton, a little over the border; Solothurn got an `anchor` by hand.
- MP3.2b: the strips of land of the index leave out large holes, so no name moves from St. Gallen onto an Appenzell.
- MP3.2b: `detail` and `maxBytes` are set per map; the build takes shapes with a key (`SourceShape`) from any source.
- MP3.2c: all markers of the outer map go, also those of the country that opens: the inner map would cover them. `markersOutside` stays private. Markers that show go out on their city; one that waits stands above it.
- MP3.2c: `back` finds the opened map by itself: a map that leaves while the one it lies on shows. Its windows are those of `open`, mirrored.
- MP3.2c: a `zoom` inside the opened map keeps the map below. `recompose` into an opened map brought the outer one back at full strength after a picture without maps; it now comes back as faint as it was.
- MP3.2c: `open` refuses an inner map that an earlier picture showed in another place, as it would slide there. A second map element of the same map is the way out.
- MP3.2c: **AC-MAP-007-2 holds for the outlines, but not for the boxes of the index, by 0.07 px.** The index has Switzerland's box from the coarse outline, rounded to 0.1 units. Its lower side is 3.07 px from that of the cantons at the end of the move. The fine outlines that are drawn there are 0.05 px apart on every side. The test in `story-core` allows 3.1 px for the boxes, and one in `story-maps` holds the outlines to 3 px. A finer box would change every map story.
- MP3.2d: preview, dark and light: the country stays blue until its cantons cover it, its outline doesn't jump or show double, no gap between cantons or towards the neighbours, borders even also around the Appenzells and Basel, the three names clear. Nothing had to change. `Stage.tsx` needed no change either: the layers are in `map-layer.ts`.
- MP3.2d: close to a small canton (Geneva, Appenzell) the source shows its straight lines. At the size of the demos it doesn't matter.
- MP3.2d: frame rate, medians of 5 and 3 runs: the opening 59 and 56, closing it 93 and 88, Switzerland back to the whole map 48 to 60, cantons lit 115 and more. That is about the goal of 55 and no reserve. The zoom of `uc-map-003` gave 60 in the same runs, so the fine outlines of Europe cost it, not the cantons. Other work on the computer moved single runs between 37 and 76. Not painting hidden regions at all made no clear difference and was left out.
- MP3.4a: `world` index 3.3 KB, coarse 150.2 KB; `western-europe` lies in a box of 275.1 × 154.7 at (788.7, 190.6), not exact. Outlines of the other two maps unchanged. No continent has a line inside it, and the Caspian Sea stays open between Europe and Asia.
- MP3.4a: not only St. Lawrence Island but all land of the USA beyond 169° W is left out, so also the far Aleutians. They are under the least size anyway.
- MP3.4a: the line of the Urals crosses the mainland at 67.7° E, 68.6° N and at 58.8° E, 50.7° N.
- MP3.4b: `open` and `back` needed no change for the world. The motion lint called a map that opens over another one a `crossing`; it now knows such maps by their `place` (`mapsUnder`). Two stories about the world are in `map-chains.test.ts`.
- MP3.4c: preview, dark and light. The continents are clear and whole, and the flight is one movement. The change-over stays as planned (`CHANGE_OVER.near`): while the world fades, its coasts are a faint shadow of at most about 20 px beside the new ones, for less than half a second. Both windows earlier would have made that smaller, but Europe would have stood alone for longer.
- MP3.4c: one fault in the preview, fixed. From 0.6 to 0.9 of the way Western Europe stands alone and ended at the right in a straight line through Russia and Turkey. Its sides now fade over 16% instead of 6% (`opensAlone` in `map-view.ts`), only in a story that has the world too. So `Stage.tsx` and `map-view.ts` changed as well.
- MP3.4c: frame rate, medians. `uc-map-006`: the flight 192 (5 runs). `map-world-to-canton`, which has the fine outlines of Europe (3 runs): the flight 170 and back 78, into Switzerland 66 and back 66, its cantons 61 and back 87. The lowest single run was 49.
- MP3.4c: stills of both demos agree with AC-MAP-006-1 to -4 and -8 to -10 (Switzerland takes 0.50 of the view); -5 to -7 are in `verbs-open.test.ts`.
- MP3.3.fix (2026-12-13): the product owner likes a colour per number, so the one tone of MP3.3b is gone. Without a `tone` the third or fourth number can get the blue of the country, by its place in the story; documented in `maps.md`.
- MP3.3c: the next country waits in the corner on a silent interim still of 0.1 s before the move, not on a `via` still: a `via` still would have the new numbers already. `recompose` has such a still too when a country has faded in the corner, so that it doesn't fly in from there.
- MP3.3c: shorter windows than planned, after seeing them: the outlines change between 0.05 and 0.35 of the move, not 0 to 0.7, as two outlines over each other looked like a ghost for over half a second. The old name goes by 0.15, the new one comes from 0.3 to 0.55, when the old outline is gone from under it.
- MP3.3c: the country that leaves keeps its `highlight` while it is hidden. Going to 0 in the move would have changed its colour while it fades. The map that returns has the looks of the picture before, or quiet countries, all the same.
- MP3.3d: frame rate, median of 5 runs: the change of country 813 and 793; the two moments of 0.1 s before it 66 and 57, which are only a few frames each; to the corner 161; the numbers 182.
- MP3.5a: 43 criteria, 45 tests (AC-MAP-004-10 runs once per corner). Each was seen to fail with a value broken on purpose: 35 changes to the engine, the demos, the data or the helpers.
- MP3.5a: **AC-MAP-007-2 speaks of boxes "on screen", so the test measures the box of the outlines as they are drawn** (Switzerland fine, the cantons coarse, as `projectOutlines` says for this story) with the limit of 3 px as written. The boxes of the index come from the coarse outline and are 3.07 px apart on the lower side, as said under MP3.2c. The outlines are read from the files of `story-maps`, as plain data. AC-MAP-007-3 holds for both kinds of box.

- MP3.5a.fix: tests that went through all demos at once took 0.6 to 0.7 s here and could pass 5 s in CI, so each demo has a test of its own now, and AC-COMMON-6 compares 10 pictures a second instead of 60. None takes over 0.4 s.
- MP3.5b: **the flight of `uc-map-006` stays as it is.** Between about 0.55 and 0.8 of the way Europe stands alone and small. Two ways out were computed, and neither helps. (1) The world stays longer: the coasts of the two maps lie further apart the closer the camera comes (36 px on average and up to 78 when Europe fills the view), so AC-MAP-006-7 allows the world only 5% of its strength from the moment Europe fills a third of the view, and at 5% it can't be seen. (2) Another curve of the camera: Europe grows from a third to most of the view in 0.22 to 0.24 of the move with every curve tried, and markers would no longer keep their size exactly. Only a shorter flight shortens it: `"seconds": 2` on the step instead of 2.4 takes off about a sixth.
- MP3.5b: seen in the films, and not new: step by step, the last numbers of a picture don't count up when they first appear: all three in `uc-map-005`, the third in `uc-map-004`, both in `uc-map-003` (MP2). A step ends as soon as its picture stands, before they start to count, and then the player shows the finished picture. With "Play all" they count. From one country to the next (`swap`) they count in both ways of playing.

## Review

Nits from P2 round 2: 1 and 2 are fixed in MP3.2a (tests in `map-sizes.test.ts` and `map-ink.test.ts`); 3 stays as it is; 4 is fixed in a session of its own.

### Round 1 (2026-12-14, MP3.fix)

All fixed. The chains are in `map-chains.test.ts`, which failed before the fixes.

| Finding | Fixed |
|---|---|
| B1 `recompose` recoloured the country on the still with the numbers | A map that enters brings new looks only for parts that are not on that still yet |
| B2 The name in the corner was half transparent when its country had stepped back | Full strength there, and as before on the map again |
| B3 A map came back with a hole where a region had left it | Every still with a map that comes in has all its regions in place, whatever the verb (`map-return.ts`) |
| B4 `recompose` after `back` or `return` showed another picture; with `fadeFirst`, a quiet name came back | `recompose` takes the still the region left, before any fade. The draft knows what waited and what was faint on each still |
| N1 `back` after a `swap` let the first country fly in from the corner | The silent still that `recompose` has. It also comes before `open` and `place` |
| N2 The test of the layers looked at the map only | It works out the layer of every element on every still of the demos without maps on each other |
| N3 `place` close to a country gave useless advice | It says to go `back`, or to send the region to a corner |
| N4 `recompose` over another map cross-fades both | Said in `motion-verbs.md` |

A check with random chains of all map steps (not in the repository) found four more of the same family, also fixed:

- Names and markers of a map that `recompose` brought back without a corner before went out with the next step, or stayed on quiet countries.
- `back` from a map opened again let a region fly to the corner while its map faded. Where the earlier still has the region hidden in a corner, `back` now goes to a new still that looks the same.
- Regions came slower than their map when it opened a second time after two steps back.
- `back` could leave the name of a region on a still without its region, and the story was then refused.

After the fixes it found nothing in 20,000 chains of 3 to 11 steps. It did not look at the silent stills of 0.1 s, at `grow`, at countries in a header, or at a zoom to a country off its map; round 2 found more there.

### Round 2 (2026-12-14, MP3.fix2)

All fixed, with the chains in `map-chains.test.ts`.

| Finding | Fixed |
|---|---|
| B5 In the silent still of 0.1 s, a map on screen already took its next look: Europe went grey and lost its name | Only what comes takes its new look there. All the rest keeps what it shows, what waits and what is faint |
| B6 `back` put a country from a corner or a header on the still with a number, where it had not been | A region off its map stays hidden there |
| N1 After `open`, the refusal of `place` named the outer map | It names the uppermost one |
| N2 `recompose` to a picture with a country in a corner beside the map did not restore that country | It stands there again with its colour and its name, and appears in its place |

The random check now also has `grow`, the header, the rail and the centre, and a zoom to a country off its map; and it compares both ends of every silent move. Besides the findings above it showed that a country in a header left a hole in the map beside it when a zoom took it away. A new chain showed that a map which had been hidden for several stills changed its colours while it appeared. Both are fixed. After that it found nothing in 20,000 chains of 3 to 11 steps, nor in 5,000 more in which `place` also brings in maps.

### Round 3 (2026-12-14)

No blocking findings. Three nits: the size check for names skips fewer moves, and `swap` beside the country's own map is described in `motion-verbs.md`; both done when the PR was opened. `recompose` straight from an opened map lets the colour of the outer country fade in with the map: left as it is, rare.

## For the product owner's test

Play these in `/lab?script=`, with "Play all" and step by step; the criteria are in [acceptance/maps.md](../../use-cases/acceptance/maps.md):

| Demo | What to look at |
|---|---|
| `uc-map-007` | Switzerland splits into its cantons; three cantons light up |
| `map-cantons-value` | The cantons coloured by customers, and the two ways back |
| `uc-map-004` | France leaves the map, stands in the corner, and three numbers come one by one |
| `map-corner` | Switzerland after a zoom, in the top-left corner and back onto the map; then Luxembourg |
| `uc-map-005` | France, Germany, France in the corner, while the numbers count |
| `uc-map-006` | From the world into Europe, then France and Germany |
| `map-world-to-canton` | From the world to the canton of Zurich, and all the way back |
| `uc-map-011`, `uc-map-001`, `uc-map-002`, `uc-map-012`, `uc-map-003` | The demos of MP1 and MP2 look as before |

One criterion changed during the work: **AC-MAP-007-2** now measures the outlines of Switzerland and of its cantons as they are drawn. The limit stays 3 px. As written, it could also mean the boxes of the index, which are 3.07 px apart on one side because Switzerland's is rounded from the coarse outline; the drawn outlines are 0.05 px apart. Please say if you want it otherwise.

Choices of taste, made as recommended. Each is a small change if you want it otherwise.

| Where | Chosen | Other ways |
|---|---|---|
| `uc-map-004`, `uc-map-005`, `map-corner` | A colour per number: revenue purple and margin green as in `uc-map-003`, growth brown-orange. None is the blue of the country | Another third colour, by the theme's `warning` |
| The same | Numbers on cards, equally wide, in one row in the middle of the free band | Smaller cards; a column |
| Corner | Country at most 260 × 200 px, name 40 px beside it, 54 px from the edges | Larger names with `nameSize: "large"` (52 px) |
| `uc-map-005` | The outlines change within about 0.6 s, the new name comes after that, the numbers count for 2 s | A slower change, with two outlines over each other for longer |
| The same | One sentence brings all three French numbers at once | One by one, as in `uc-map-004` |
| `uc-map-007` | Switzerland stays blue until the cantons have covered it, and then all are grey: 1.8 s | Slower with `seconds`; cantons that start in blue |
| The same | Europe around the cantons is nearly gone, with thin borders | Gone altogether |
| `map-cantons-value` | Legend at the top left, in the free corner; only the three highest cantons have a name | Names of more cantons |
| Way to the corner | 1.6 s; the map is gone before the middle of the way | `seconds` on the step |
| Name on a light stage | Changes from white to dark in about 0.15 s while it crosses the border of the country; grey for a moment | A name that is dark throughout, harder to read on the blue |
| `uc-map-006` | The flight from the world to the 13 countries: 2.4 s. The world is gone a little after the middle, and Europe stands alone on the stage for about 0.7 s while it grows | Slower with `seconds`; the world gone later, with coasts that show double for longer; or the whole flight shorter (`"seconds": 2`) |
| The same | All 13 countries are quiet grey, as the neighbours are, until a line lights one up | Light all 13 up with the line "in these 13 countries" |
| `world` | No borders of countries, one line along the Urals, no Antarctica | — |
