# ADR-004: Story maps: regions drawn from geographic data

**Date:** 2026-12-13
**Status:** Accepted
**Deciders:** Product Owner

## Context

Business presentations often show a map: countries coloured by value, countries lit in turn, a zoom into one country, a country that becomes the legend of a data picture. The story engine has no map element.

The goal is to show the capability on Western Europe, not to cover the world. The use cases come first and serve as the test cases ([master plan](../product-modules/story/plans/story-maps/master-plan.md), [use cases](../product-modules/story/use-cases/README.md)).

## Options considered

| | A. Finished SVG files | B. Geo data → SVG regions | C. B + 2.5D | D. Real 3D (WebGL) |
|---|---|---|---|---|
| How | Draw or buy SVGs, show as one picture | A build script turns boundary data into paths, boxes and anchors per region | The engine computes a tilted plane; paths get thickness | three.js, or MapLibre / deck.gl / Cesium |
| Highlight, dim, zoom | Only if the file has clean ids | Yes | Yes | Yes |
| Country flies to a corner | Awkward | Yes, natural | Yes, and it straightens as it leaves | Yes, but must hand over to the HTML layer |
| View from an angle, camera move | Simple CSS tilt | Simple CSS tilt | Yes, with upright labels and raised countries | Yes, free camera |
| New map | Manual work each | One config entry | Same | Same data |
| Rough effort (estimate) | Days | 2–3 weeks | +1–2 weeks | +4–8 weeks |
| Verdict | Not as the base | **Start here** | **Next** | Later, if a trigger below applies |

Live map tiles (Mapbox, Google) are not an option as the base. They load asynchronously, which works against exact seeking and export, and they bring usage fees and attribution. They also look like a navigation app, not a slide.

### What SVG can do without real 3D

| Effect | Possible? | How / limit |
|---|---|---|
| Look at the map from an angle | Yes | CSS `perspective` + `rotateX`, or a projection computed by the engine |
| Camera move: flat → tilted → zoom | Yes | Tween the angle like any other value. Good to about 50–60°; beyond that the flat sheet shows |
| Labels that stay upright on a tilted map | Yes | Project only the anchor point and draw the label flat |
| Raised country, map with thickness, shadow | Yes | Offset copies of the outline, or computed side walls |
| Data columns standing on countries | Yes, simple ones | Draw back to front. Breaks down with many overlapping columns |
| Rotating globe with flat colours | Yes | Reproject the paths each frame (d3-geo, orthographic) |
| Photo inside a country outline | Yes | `<image>` with a `<clipPath>` of the country. The photo can fade in and slowly pan or zoom |
| Video inside an outline | Possible, not first | Needs frame-exact seeking for export |
| Mountains, satellite globe, real light and shadow | No | This is where 3D starts |

Two quality risks to test early: borders get thicker as the camera zooms (the width must be divided by the zoom), and tilted CSS layers can look blurry when enlarged.

### When real 3D is a clear advantage

Any one of these is enough:

1. Terrain or satellite imagery on a curved or tilted surface.
2. A continuous flight from globe to city, with detail loading on the way.
3. A free orbit around the map, where objects hide each other correctly.
4. Hundreds of columns or arcs at once, or animating tens of thousands of outline points.
5. City scenes with buildings.
6. An angle of more than about 60°, where a flat sheet looks like one.

Highlights, zooms, a tilted map, raised countries and a few columns do not need it. 3D also costs a large extra library, a GPU for export, a second text and theme system, and a hand-over whenever a country becomes a slide element.

## Decision

Option B first, then option C. Option D only if a trigger above applies.

| Topic | Decision |
|---|---|
| Elements | Kind `map` `{ map: 'western-europe' }` draws all regions as one quiet backdrop. Kind `map-region` (named `region` until FA P1, [ADR-008](./adr-008-frame-areas.md)) `{ region: 'western-europe/CH' }` is a child of the map, made only for regions the story acts on, so 20 countries don't mean 20 boxes per snapshot |
| Emphasis | Two new tweened values on `ElementState`: `highlight` (0–1, quiet → the region's colour) and `dim` (0–1, backdrop only). Fading the map itself would fade its countries, because a child's opacity is multiplied by its parent's |
| Data in two places | A light index in `packages/story-core/src/maps/` (ids, names, boxes, label anchors, projection settings), so layout and `stateAt` stay pure. Outlines in a new package `packages/story-maps`, loaded only when a story uses that map |
| Build | A script in `packages/story-maps` turns source data into both outputs. Geo libraries are build-time only. Only generated files and source notes are committed |
| Projection | Equal-area, one per map (not Mercator). Markers convert longitude and latitude with one small pure function in `story-core`. A country in a corner reuses the same outline, so it does not change shape in flight |
| Projections | Two, named in the index (`projection.type`): Lambert azimuthal equal-area for a part of the world, Equal Earth for `world` (MP3). Both have true areas. `projectLonLat` knows both formulas; the tests compare them with d3-geo |
| Maps on each other | A map can have a `place`: the map and region that it shows in detail, the box in which it lies there, and whether it fits exactly (the same projection) or nearly. The build computes it, so a story needs no numbers, and the verb `open` goes from one map to the other (MP3). Rejected: one map with all levels (every story would load all outlines), and computing each point between two projections in every frame (2.5 to 6 ms before anything is painted) |
| Borders | Line width divided by the camera scale, so borders stay even during a zoom |
| Tilt | Belongs to the map, not the story camera, so titles stay flat. A region that leaves blends its tilt back to 0. The engine projects every point of the tilted plane itself, instead of a CSS transform (decided by a trial, 2026-12-14, see [below](#the-tilted-map)) |
| Detail levels | Coarse, or fine for a story that goes more than twice as close somewhere: one complete file per level, and one level for the whole story. No cross-fade (changed on 2026-12-13, see [below](#fine-outlines)) |
| Overseas territories | Each region has a "main part" that sets its box (French Guiana must not stretch France's box). The rest is optional |
| Region ids | The level is part of the id (`ch/cantons`), because regions change over time |

Maps, in this order: `western-europe` (countries), `world` (continents only), `ch/cantons`. `de/laender` (MP5). Optional: `fr/regions`.

Every new kind must be handled in: `types.ts`, `kinds.ts`, `validate.ts`, `lint.ts` (`BACKDROPS`) and `verbs/place-size.ts` in `story-core`; `Stage.tsx` and `SlotFace.tsx` in `apps/story`; `components/dev/story-structure.ts` in `apps/web`; `hyperframes/seek.ts` (skip list only, export is parked).

### Details accepted with the criteria

Accepted by the product manager on 2026-12-13 (step MP0.6), together with the [acceptance criteria](../product-modules/story/use-cases/acceptance/maps.md) that use them.

| Topic | Decision |
|---|---|
| `dim` | 0 = the backdrop looks normal, 1 = it is invisible. The map's children keep their full opacity at every value |
| Stepped-back country | With a `highlight` between 0 and 1, a country's colour blends towards the quiet colour as dimmed at that moment, not towards the normal one. So it never looks brighter than the land around it |
| More elements | A `marker` (an office or site, MP2) and a `legend` (the scale of a map coloured by value, MP1). Only the names are set here; their shape is decided in MP1 and MP2. A test must be able to read the position of every label from `stateAt` |
| Colour by value | `story-core` turns a value into a step of the colour scale, and holds the colour of each step and the "no data" colour, so a test can compare steps and colours without a browser (AC-MAP-011-2 to 011-4) |
| Stepped scale | The base of UC-MAP-011 is a stepped scale of three to five steps, light to dark, with a stepped legend. A smooth scale is a variant (AC-MAP-011-7). Four steps by default, with rounded limits in the natural gaps of the data; the author may choose three or five, or give the limits (PM, 2026-12-13) |
| Steps and limits | The values are split where the spread inside the groups is smallest (Jenks natural breaks), and each limit is the roundest number in the gap, so every step is used. A value on a limit belongs to the higher step. Three different values are the fewest; with exactly three there are three steps. For `sales-by-country`: 60, 150 and 300. Rejected: equal widths (an empty step for this data) and equal counts (Spain would share the step of Germany and France) |
| Colours of the steps | Made from one brand colour in OKLab: lightness goes down evenly from 0.86 to 0.54 (softened after the preview of 2026-12-13: the palest countries glowed on the dark stage), so the steps get darker for every colour, also in greyscale (`scaleColors`). On a light stage from 0.79 to 0.54 |
| Dark and light stage | A map takes its colours from the theme (`mapColors`): borders are the stage's `background`, quiet land and "no data" are greys in the tint of `neutral`, with one set for a dark and one for a light stage (`MAP_COLORS`) |
| Legend and labels | A `legend` is an element of its own that names its map (`mapId`). It shows a title, one cell per step with the lowest value, the limits and the highest value under the edges, and a row "No data" when a region has the value `null` (`legendModel`). Names and figures are ordinary `text` elements, children of their region |
| Emphasis in numbers | Built in MP1: a country that steps back has `highlight` 0.35 and its name opacity 0.5, the map gets `dim` 0.55 (`MAP_FOCUS`); a step takes 1 s |
| Names | A name is 28, 22 or 18 px on a 1920 frame, to fit its country, on one or two lines; a figure is 36 at the largest name. `labelSide: 'below'` puts the labels under a country smaller than any readable name (Luxembourg). `names: 'code'` shows two letters. On a light stage, names that stay on a strongly coloured country are white. More than five names at once gets advice (`nameAdvice`), never an error |
| Markers | Built in MP2: a `marker` is a child of its map with a longitude and a latitude, so its place is computed and never written by an author. It is 16 px on the frame at every zoom; with `markerSize: 'value'` its area follows a value, 14 to 48 px. Its name and figure are `text` children of the map. The engine picks their side once, for the whole map |
| Close view | Built in MP2: a zoom into a country takes the map to at most 8 times the width of the frame, and a move comes at most 8× closer; everything else keeps the limit of 4 per move. The country fills half of the view (Luxembourg about a quarter). The rest of the map gets `dim` 0.7, 0.8 or 0.92 (`MAP_CLOSE`, `others`), the other countries look like the land, and names have sizes of their own there |
| Numbers beside a country | Built in MP2: up to three `stat` elements in a column beside it, placed by the engine (`region-numbers.ts`), never on the country |
| Borders in numbers | 1.5 px on the frame, divided by the camera scale |
| A region opens into its map | Built in MP3: the verb `open` puts the inner map into its `place` from the start, and the camera goes to it. With the same projection one change-over is enough (30 to 70% of the way). With another one, the region goes quiet first, then the inner map comes (15 to 40%), then the outer one goes (40 to 62%), while both are small on the screen (`CHANGE_OVER`). Coasts of the two maps then lie further apart as the camera comes closer, so the outer map can't stay longer without showing double |
| Layers of two maps | Built in MP3: an opened map lies over the map below it, also when both are in one picture (`map-layer.ts`). A map that opens over another one is no fault for the motion lint (`mapsUnder`) |
| Region in a corner | Built in MP3: `decompose` with `into: "corner"` takes the region itself, with its outline and proportions, into at most 260 × 200 px of the frame, its name beside it. The map leaves completely and the camera returns to the whole frame, so the numbers have all the room. `recompose` brings back the picture as it was |
| Next region in the corner | Built in MP3: `swap` fades one outline into the other in place and counts the numbers on. The outlines are not reshaped into each other, as France and Germany have nothing in common that the eye could follow |
| Photo in a region | Built in MP5: a photo is the **paint** of its region (`photo` on the kind `map-region`), like its tone. It shows as strongly as `highlight`, so there is no new verb, kind or state, and every order of steps holds as before. It drifts on an ellipse that depends only on the time of the story (`photoBox`), so a jump gives the same picture. A script gives a file name and never an address. Rejected: a photo that comes in a step of its own after the colour (a new value in every verb), and a moving clock of its own (a still would no longer be the same picture twice) |
| Photo and data | A region has a `photo` or a `value`, never both: the photo would hide the colour that stands for the value |

### Built-in assets

Store boundary data, not drawings. Levels: world → continent or region (Europe, EU, DACH, Nordics, Asia…) → country with its regions (cantons, Länder, départements).

Licence status was checked on the source pages on 2026-12-13. Nothing was downloaded. The ADR input had these statements from search summaries; the "Changed" column says what the pages corrected.

| Source | Use | Licence (as read on the page) | Changed |
|---|---|---|---|
| [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) | World, continents, first-level regions. **Chosen for MP1** | Public domain, any use including commercial. Crediting is not required ("Made with Natural Earth" is the suggested text). Some other layers (not boundaries) come from third parties and have their own terms | Added: attribution not required |
| Natural Earth, [note on GADM](https://www.naturalearthdata.com/?p=3348) | First-level regions | The post (December 2009, may be out of date) says only three first-level attribute columns depend on GADM: English type, valid from, valid to. Delete them from the copy. The line work is Natural Earth's own | Narrowed from "some attribute columns" to three named columns. Not re-checked against the current data files |
| National open data, e.g. [swissBOUNDARIES3D](https://opendata.swiss/en/dataset/swissboundaries3d) | Better detail per country | The dataset page could not be read (HTTP 403): **not confirmed** on that page. The swisstopo [terms for free geodata](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices) were read: commercial use is allowed, and a source reference is mandatory (for example "©swisstopo"). That this dataset falls under those terms is not confirmed from the dataset page. Check each country separately | Commercial use and the exact credit are confirmed for swisstopo's free geodata in general, not for this dataset |
| [geoBoundaries](https://www.geoboundaries.org/index.html) | Filling gaps | Licence "gbOpen": each boundary is under a licence compatible with CC BY 4.0 or ODbL. Attribution is required. Each boundary carries its own source and licence record, to be checked before use. The project's repository text is CC BY 4.0 (code and derivatives); data files follow their own metadata | Corrected: "mostly CC BY 4.0" became "CC BY 4.0 or ODbL compatible", always per boundary |
| [GADM](https://gadm.org/license.html) | **Avoid** | Free for academic and other non-commercial use. Redistribution or commercial use is not allowed without prior permission (Austria is an exception: CC BY-SA 2.0) | Confirmed; the Austria exception was added |
| [Eurostat GISCO](https://ec.europa.eu/eurostat/web/gisco/geodata/statistical-units) | **Avoid** | Not for commercial use under these terms (for that, contact EuroGeographics). The notice "© EuroGeographics for the administrative boundaries" must be visible | Confirmed; the required notice was added |

**Source file of `western-europe`:** `ne_10m_admin_0_countries.geojson`, Natural Earth `v5.1.2`, from Natural Earth's own repository at that tag (public domain, no credit required). Size and hash are fixed in `packages/story-maps/sources.json`, and the build refuses any other file. All detail levels are simplified from this one file.

**`ch/cantons` and `de/laender`** come from `ne_10m_admin_1_states_provinces.geojson` of the same release, with the same licence.

### Fine outlines

Decided by the product owner on 2026-12-13, instead of the cross-fade planned first.

| | Coarse | Fine |
|---|---|---|
| Corners left out below, in square map units | 0.8 | 0.05 on the lines of the countries that can be acted on, 0.8 elsewhere |
| File (gzip) of `western-europe` | 198 KB (72 KB) | 401 KB (148 KB), limit 420 KB |
| Loaded by | Stories that stay within twice the whole map | Stories that go closer somewhere, before their first picture |

- **One complete file,** not one fine country on a coarse map: the country's border would leave gaps to its neighbours, which are still seen during the zoom.
- **No cross-fade,** because it would need both files and would show two slightly different coasts at once half-way. With one level for the whole story nothing can jump, and a jump into the zoom shows the full picture at once.
- **Boxes, names and figures stay** where the coarse level puts them, so the same story has the same project with both. A fine country is at most 2 map units larger or smaller than its box.
- `projectOutlines` in `story-core` decides from the project alone, never from what happens to be loaded.

Rules that follow: use Natural Earth first; do not ship GADM or GISCO data; if swissBOUNDARIES3D or any geoBoundaries file is used, re-read its page or record at that time and show the credit on the map. The source and licence of every shipped file go into a notes file in `packages/story-maps`.

Disputed borders: we follow Natural Earth, which draws who controls the territory, except for Crimea: it is drawn as part of Ukraine (product owner, 2026-12-13). The build moves it before any map is made. Business users will notice, so `maps.md` documents the choice. Variants may come later.

### The tilted map

Decided on 2026-12-14 (MP4.2) with a trial. All stored boxes, and so every verb, stay on the flat map; the tilt is applied **after** the flat camera.

**Geometry.** `u`, `v` are the place of a point on the frame with the flat camera, from the middle of the frame, right and down. θ is the angle, up to 55°, `D` the distance of the eye, 2200 px at every zoom, and `h` a height above the map:

- `s = D / (D − v·sinθ − h·cosθ)`
- `x = middle + u·s`
- `y = middle + (v·cosθ − h·sinθ)·s`

The middle of the frame stays where it is, so a country that a zoom centres stays centred and keeps its width. Rejected: a tilt in map space (every verb and box would change), and squeezing the map without perspective (looks like a wide, flat map).

**The trial.** Throw-away pages outside the repository with the real outlines: a flight of 1.8 s from all of Europe, flat, to Switzerland 6.5× closer at 50°, and back, three times each, at 1920 × 1080 without a frame limit. The figures vary a lot from run to run, so only large differences count.

| Way | Frames a second | Own code per frame | At the deepest zoom |
|---|---|---|---|
| Flat, as before, fine outlines | 70 to 127 | 0.03 ms | sharp |
| A: CSS `matrix3d`, fine | 84 to 156 | 0.03 ms | **blurred**, borders faint and unevenly thin |
| A, coarse | 96 to 208 | 0.03 ms | — |
| B: projected by the engine, fine | 75 to 115 | 2.1 to 2.5 ms | sharp, borders 1.5 px everywhere |
| B, coarse | 95 to 133 | 1.4 to 1.8 ms | — |
| B with three to five raised countries | 45 to 107 | 2.2 to 3.7 ms | sharp |
| B with eleven raised countries | 19 to 57 | 4.4 to 7.4 ms | — |

**B, the projection by the engine, is chosen.** CSS blurs close up, and upright labels and raised countries need the projected points anyway. These figures come from pages of their own, not from the story player; in the real player (MP4.3f, 2026-12-14) every move of `uc-map-009` and `map-tilt` ran at 74 to 116 frames a second with 4 to 5 ms of own code, so nothing is simplified while the picture moves.

**Raised countries.**

- A height is in px of the frame, as borders and markers are. It stays the same when the camera comes closer and does not grow into a tower. 36 and 72 px look right; above that, small islands turn into pillars.
- At most five at once: eleven were too slow, and too much to read.
- They are drawn from the lowest height to the highest, walls before tops, not from back to front. The viewer looks down, so on every line of sight the higher point is the nearer one. "Back to front" is wrong for neighbours that reach around each other, such as Italy and France.

**Built in MP4 (2026-12-14).**

| Topic | Decision |
|---|---|
| Where the tilt is | `tilt` on the state of the map, one for all maps of a picture; 45° by default, 55° at most. `stateAt` stays flat, `seenFrame` and `seenBoxes` say where a thing is seen. A part that leaves its map has a `tilt` of its own, which falls to 0 |
| Verbs | `tilt`, a field `tilt` on `zoom` into a region for one movement, and `raise` on `highlight` |
| What a height says | `even`: only "this one", 36 px for all. `value`: the same number as the colour, from 0, 72 px for the highest. Then the figure must show, and a legend on screen must explain the height. The check holds for every picture, whichever verb made it |
| Height when the map is flatter | The stored height is as seen from the side, so on the frame it is `raise × sin θ`, at every place in view and every zoom, from 20° on. Below, a country only passes through, and its height shrinks evenly to 0 |
| Frame rate | 53 to 120 pictures a second in all moves of the five demos, at 1920 × 1080. The slowest is the way back to five raised countries |
| Flat is the default | A story without a tilt is drawn by the same code as before, with the same markup |

**Real 3D was not needed** for any criterion of UC-MAP-009 and UC-MAP-010. Of the [triggers](#when-real-3d-is-a-clear-advantage), none came up: the angle stays under 60°, the camera doesn't turn round the map, at most five countries are raised, and no terrain is shown. They stay the test for a later wish.

## Consequences

- Maps, highlight, markers, zoom and a country that becomes the legend come from one set of kinds and two new tween values. Existing stories are unchanged.
- A new package, `packages/story-maps`, holds large generated files. Only maps that a story uses are loaded, and the player waits for the outlines before it plays, so seeking never shows an empty map.
- Overlapping boxes of neighbouring countries are not a fault for the lints (`lint.ts`, `motion-lint.ts`).
- A tilted map is drawn from projected points ([below](#the-tilted-map)). `stateAt` stays the flat truth; whoever draws or judges a picture puts the tilt on top of it.
- story-core still imports no deck types ([ADR-002](./adr-002-story-engine.md)).

## Out of scope

- routes between places (UC-MAP-013);
- AI-authored maps (a `map` layout in the storyboard spec);
- real 3D and live map tiles;
- other countries than the ones listed;
- video export of maps;
- acceptance criteria for existing use cases.
