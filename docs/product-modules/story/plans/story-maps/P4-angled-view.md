# P4 — Angled view (MP4)

Master plan: [master-plan.md](./master-plan.md) · Status: done (reviewed 2026-12-14); the product owner's test is open

## Context

Maps get two new things:

- the map tips back to an angled view, and the camera goes to a country on it (UC-MAP-009)
- countries rise out of the tilted map, each with its number (UC-MAP-010)

It stays SVG and 2.5D. **Flat is the default**: without a step that tilts, nothing changes. No new packages, no downloads.

Read first:

- [ADR-004](../../../../technical-architecture/adr-004-story-maps.md), [maps](../../maps.md), [motion verbs](../../motion-verbs.md)
- [use cases](../../use-cases/maps.md) 009, 010, [criteria](../../use-cases/acceptance/maps.md) (with the table of terms), [common criteria](../../use-cases/acceptance/common.md)
- [P2](./P2-markers-and-zoom.md): "Zoom into a region", and how the frame rate was measured (MP2.3b). [P3](./P3-regions-and-legend.md): the verb `open`, the corner, the deviations
- root `AGENTS.md`, `packages/story-core/AGENTS.md`, data set `sales-by-country.json`

What earlier phases left, and this phase builds on:

| Fact | Where |
|---|---|
| A region is a child of its map, its name and figure are children of the region. A marker and its labels are children of the map. A child's box is a share of its parent's box; with `detached: true` it is a box in the world | `nesting.ts` |
| The camera is a rectangle of the plane (`cameraView`: shift and scale). Every map index is 1920 × 1080 units | `camera.ts`, `maps/generated/` |
| How a map looks (`highlight`, `dim`) goes from still to still by itself; `back` restores it from the still | `verbs/map-look.ts` (`MapLook`, `withLooks`, `carriedLooks`), `verbs/builder.ts` (`commitStill` with `looks`) |
| A zoom gives the map a timing window (`FADE_WHILE_LEAVING`) for its `dim` | `verbs/zoom-region.ts` |
| Markers and labels are as large on the frame at every zoom | `verbs/map-sizes.ts` |
| In a story that goes close to a map (`goesClose`), the player paints solid colours, each border once and no coastlines, 1.5 px wide | `MapFace.tsx` (`isLight`), `RegionFace.tsx` (`close`), `packages/story-maps/src/borders.ts` |
| The edge of a map inside the view fades over 6%, for a map that opens alone 16% | `map-view.ts` (`edgeFades`, `opensAlone`) |
| A recorded voice stretches a move only when single items can wait | `voice/arrivals.ts` (`canWait`) |
| `verbs/script.ts` has 716 lines, `types.ts` 718, the limit is 800 | |

### Decisions by the product owner, kept

At most five names at full strength as advice; `nameSize`; white names on strong blue on a light stage; number colours from `tone`; every story works on a dark and a light stage; existing stories stay identical; the AI's prompt and schema stay unchanged; no download or package without a yes; the tilt belongs to the map, not to the story camera, so titles stay flat.

## Design

Paths without a package are in `packages/story-core/src/`. "px" is a pixel of the 1920 × 1080 frame.

### The geometry

The tilt is applied **after** the flat camera. All stored boxes, and so every verb, work on the flat map as today. For a world point, let `u`, `v` be its place on the frame with the flat camera, counted from the middle of the frame (right and down). With the angle θ, the eye distance `D` and a height `h` above the map:

- `s = D / (D − v·sinθ − h·cosθ)`
- `x = middle + u·s`
- `y = middle + (v·cosθ − h·sinθ)·s`

`D` is 2200 px at every zoom (`2200 / 1920` × the frame's width).

What follows from it:

- The middle of the frame stays where it is. A country that a zoom centres stays centred and keeps its width. Its height shrinks by `cosθ`.
- At 45° and a view of the whole map, the picture stands between about y = 215 and y = 1000: free stage above, for a title.
- Points far below the frame come behind the eye when the camera is close. So outlines are cut at `v = 1.2 · 540·D / (540·sinθ + D·cosθ)`, a little below the lower edge of the frame. The horizon is never in the frame up to 55°.

Chosen over a tilt in map space (every verb and box would change) and over squeezing the map without perspective (looks like a wide flat map).

New file `maps/tilt.ts`:

```ts
export const TILT = { most: 55, usual: 45, eye: 2200, /** Countries rise from this angle on. */ leastToRaise: 20 } as const;

export interface TiltPlane {
  tilt: number;
  /** A world point on the frame, in px; `height` above the map in px. `scale`: how much nearer than the middle. */
  toFrame(point: { x: number; y: number }, height?: number): { x: number; y: number; scale: number };
  /** The height at which the point stands `raise · sin(tilt)` px higher on the frame than its foot. 0 for a flat map. */
  heightFor(point: { x: number; y: number }, raise: number): number;
  /** World y below which nothing is drawn. Infinity for a flat map. */
  nearEdge: number;
}
export function tiltPlane(camera: Camera, frame: Frame, tilt: number): TiltPlane;

/** The tilt of a still: that of its visible maps. Undefined when it shows none. */
export function pictureTilt(elements: readonly Element[], states: Readonly<Record<string, ElementState>>): number | undefined;
/** The boxes as they are seen: labels and markers of a tilted map upright at their place on it. The same object when nothing is tilted. */
export function seenBoxes(elements: readonly Element[], world: Readonly<Record<string, ElementState>>, camera: Camera, frame: Frame): Readonly<Record<string, ElementState>>;
/** The same for a moment of the story. */
export function seenFrame(project: Project, frame: FrameState): FrameState;
```

`heightFor` solves exactly, so that heights on the frame stay in proportion wherever a country lies. With `Y0` the place of the foot below the middle, `r = raise · sinθ` and `Y = Y0 − r`: `h = (v·cosθ·D − Y·(D − v·sinθ)) / (sinθ·D − Y·cosθ)`.

**Why a pass of its own:** `stateAt` and `blendSnapshots` stay the flat truth and stay pure, so existing stories are the same by construction. The player, the two lints, the advice about names (`name-advice.ts`) and the question what is in view when `place` takes over (`isOnScreen` in `verbs/free-space.ts`, `unwantedLinks` in `verbs/place-plan.ts`) call `seenFrame` or `seenBoxes` after them. No other code needs them: `hyperframes/` is parked, and the slide editor shows no maps.

What `seenBoxes` does, only for maps with a tilt above 0:

| Element | Seen box |
|---|---|
| Name and figure of a region in its place | Same size. The region's `anchor` (map index) goes to `toFrame(anchor, height of the region)`; each label keeps its distance from the anchor in px. So name and figure stay stacked, and names that stand under their country stay under it |
| Marker and its labels | Same size. The city (`projectLonLat`) goes to its place on the plane, on top of its country when that is raised (`markerCountry`); dot and labels keep their distance from it |
| Labels of a region that is leaving or coming back | As for a region in its place, with the region's own tilt; the anchor is a share of the region's box now |
| Map, regions | Unchanged. The player projects their outlines |
| Everything else (titles, numbers, legend, cards, a region that stands in a corner) | Unchanged, flat |

The returned box is a world box that the flat camera shows at that place, so `Stage` draws it as it draws every label today.

### The state

In `ElementState` (`types.ts`, `validate.ts`, `validate-maps.ts`):

```ts
/** Only for a `map`: degrees it is tipped back, 0 to 55. On a region that is leaving its map it is set during the move only, never on a still. Omitted means 0. */
tilt?: number;
/** Only for a `region` in its place on a tilted map: how high it stands, 0 to 72 px, as seen from the side. Omitted means 0. */
raise?: number;
```

- Both are stored only when above 0, so no existing project changes.
- `lookIssues`: `tilt` only on a map without a parent; all visible maps of a still have the same tilt; `raise` only on an attached region whose `highlight` is above 0, on a map tilted by at least 20°; at most five regions with `raise` on a still.
- `MapLook` gets `tilt` and `raise`. `carriedLooks` carries both.
- `withLooks` drops what no longer holds (it gets the camera as a fourth argument, from `onMaps`): `raise` when the region is quiet or detached or the tilt is under 20°; `tilt` when the map no longer fills the view, that is, when it is under 90% as wide as the camera or does not hold the middle of the view. So a map that a `place` makes small lies flat there, and straightens on its way.

**Between two stills**

- `tilt` follows the **whole move** and its curve, as the camera does, not the map's timing window. Otherwise a zoom would tip the map in its first part only. `NestedMove` gets `progress: number` (without a window); `blendSnapshots` and `boxesAt` pass it.
- All maps of a picture share one tilt: from `pictureTilt` of the one still to that of the other. A still without a visible map takes that of the other still. So a map that fades in or out never tips while it does.
- A region detached at one end at least gets a `tilt` in the blended state: its map's where it is attached, 0 where it is detached, along the region's **own** progress. So it straightens on its way and tips back when it returns.
- `raise` is blended like `highlight`, with the region's window. Missing means 0.

### The steps

**New verb `tilt`** (`verbs/tilt-map.ts`, strict schema in `verbs/script-map-steps.ts`):

```ts
export interface TiltStep {
  map: string;
  /** 0 to 55 degrees. Omitted: 45. 0 lays it flat. */
  to?: number;
  line: string;
  title?: string;
  /** Omitted: 1.6. */
  seconds?: number;
}
export function tiltMap(draft: StoryDraft, step: TiltStep): StoryDraft;
```

Camera, boxes, `highlight` and `dim` stay. Curve `glide`. When maps lie on one another after `open`, all visible ones get the tilt. Laying the map flat lowers its countries. It adds no view for `back`; `"to": 0` is the way back.

Errors: `map` is not a map, is not on screen, is part of something, or does not fill the view ("`tilt` needs a map that fills the view; …"); the map has this tilt already.

**New field `tilt` on `zoom`** (0 to 55), only into a region in its place: the map tips while the camera moves, in one movement. It goes with every value of `others`, also `keep`. Omitted: the tilt stays as it is. An error for every other zoom. Script only (`scriptZoomFields`), for `drill` too.

**New field `raise` on `highlight`:**

| Value | Effect |
|---|---|
| omitted | Heights stay as they are |
| `"even"` | The named countries rise to 36 px |
| `"value"` | They rise to 72 px × value / highest value of the map's scale |
| `"none"` | The named countries go down |

None of this is in the AI's steps (`agentSteps`), as for all map steps.

### What a height means

A raised country must not say something it doesn't mean.

- **`even` says nothing about the value.** All raised countries stand equally high; the height only says "this one". The number on the country carries the value. This is the usual way, and that of UC-MAP-010.
- **`value` is a scale of its own:** in proportion to the value, and from 0. Twice the value is twice as high, everywhere on the map. The measure is the `max` of the map's colour scale and not the highest of the named countries, so heights of different steps can be compared.
- **Colour and height show the same number**, the region's `value`. There is no second number for the height. A higher country never has a lower step of the scale; two countries of one step may differ in height, as the height is exact and the colour has steps.
- With `value`, each raised country must show its figure, and a legend of this map on screen must explain the height: new optional field `heights` of the legend, a line of text under its colours, for example "Height: revenue, from 0".
- Never raised: a region without a number (`null`), with a negative value, a quiet one. Country area is not corrected: France looks larger than its number. So the figure is always there.

Errors of `highlight` with `raise`:

- the map is tilted by less than 20° ("tilt the map first")
- more than five countries raised after the step
- a marker or the map itself in `on`
- for `value`: no scale, no number, a negative value, a highest value of 0 or less, `label` is not `figure` and the figure does not show yet, a legend on screen or entering without `heights`
- both ways mixed on one map ("the raised countries must mean the same; …"), checked on the stored heights: all 36, or all in proportion

New file `maps/raise.ts`:

```ts
export const RAISE = { even: 36, most: 72, countries: 5 } as const;
/** The height of a value. Throws for a negative value or a scale that has no value above 0. */
export function raiseByValue(scale: ColorScale, value: number): number;
/** What the heights on a map say. */
export function raiseMeaning(elements: readonly Element[], states: Readonly<Record<string, ElementState>>, mapId: string): 'none' | 'even' | 'value' | 'mixed';
```

### Drawing a tilted map

**The player projects the outlines itself** (way B; the trial is [below](#the-trial)). As soon as the tilt of a picture is above 0, the `article` of each map covers the frame (the box of the camera), and `TiltedMapFace` draws the map and its attached regions into it in px. The articles of these regions stay, for their ids, and draw nothing.

- **Two SVGs over each other.** The lower one has the land and the regions without an element, and fades at the edges. The upper one has the regions with an element, with their borders, and everything raised. It doesn't fade, as regions don't today, so Spain keeps its south coast. While countries only rise, the lower one does not change.
- **No jump when the tilt starts.** A story in which any still has a tilt counts as close (`goesClose`), from its first picture to its last: solid colours, no coastlines, each border once. At 0° both ways draw the same.
- **Order of flat regions:** by `highlight`, the lit ones last, as `mapLayer` does. Colours, `dim`, "no data" and its hatching come from `regionFill` and `regionPaint` as in `RegionFace`. The hatching gets the shift and the scale of the region's anchor on the plane, down the frame × `cosθ`.
- **Edges:** a side of the map that lies inside the frame fades, with today's shares (6%, 16%) and today's rule for growing (`FULL_EDGE_AT`), measured in px on the picture as seen. For a slanted side, the gap is the largest distance by which it lies inside the frame. One gradient per side, square to the projected side. At 0° the same mask as today.
- **Layers:** `mapLayer` is unchanged. Labels and markers lie above all raised countries.

**Fast enough:** outlines are read into number arrays once per file; whole numbers in a `viewBox` of 19200 × 10800; a point nearer than 0.6 px to the last one is skipped; a ring whose box lies outside the cut view is skipped; nothing is computed again while tilt and camera stand still.

**Raised countries**, all in the upper SVG over the flat ones:

1. One shadow for all: their outlines on the map, shifted by 0.5 × height to the right and 0.35 × height down, black at 0.28 (dark stage) or 0.16 (light). One path, so shadows don't add up. No blur: it costs too much.
2. Then from the lowest height to the highest, with heights within 3 px of each other taken as one: the walls of every country from the height before to this one, then the tops that end here.

This is the right order for any shapes: the viewer looks down, so on every line of sight the higher point is the nearer one. "Back to front" by the southern edge is wrong for neighbours that reach around each other, such as Italy and France.

- **Wall:** for each piece of the outline one four-sided shape between the two heights, all drawn in the same direction in one path with `fillRule="nonzero"`. Without the same direction, stripes appear. No test for front or back is needed; the top covers the rest. Leaving some out by a wrong test gave stripes too in the trial. Colour: that of the region mixed with black, 45% on a dark stage and 30% on a light one.
- **Top:** as a flat region, with its borders at that height.
- The height of a region is one value for all its points: `heightFor(anchor, raise)`.

**A region that leaves or comes back** is projected with its own tilt in its own `article` (box of the camera, layer `LEFT` as today). At tilt 0 `RegionFace` takes over, with the same picture.

### How the tilt works with everything else

| With | Rule |
|---|---|
| `zoom`, `back`, `return` | The flat camera moves as today, under the tilt. `back` and `return` take tilt and heights from the still, so they restore them. A zoom makes the other countries quiet, so they go down |
| Height and zoom | A height is px on the frame, as borders and markers are. It stays the same when the camera comes closer, and does not grow into a tower |
| `mark`, markers | Upright, same size, on their city, also on a raised country. A hidden marker still drops 40 px straight down on the frame |
| `open`, exact and near | The inner map gets the tilt of the outer one. Both have the same tilt at every moment, so they stay on each other |
| World map | Nothing special. The change-over keeps its windows; its distances are tested again on the tilted picture |
| `decompose … corner`, `recompose`, `focus` and other ways out of the map | The region straightens on its way out, its height goes to 0, and it tips back when it returns |
| `swap` | Both countries stand flat in the corner. Nothing to do |
| `place` and other pictures without the map | The map fades with its tilt. Brought in anew, it is flat, as it is undimmed today |
| Colour scale, legend | Colours unchanged on the land and on tops. The legend is flat. `heights` adds a line |
| Dark and light stage | Wall and shadow have a value for each. Ink on a light stage: a name counts as lying on its land only if it fits with 20% to spare, as a tilted country is lower and a raised one shows its walls (`regionLabelsFit` gets a last parameter `room = 1`; tilted stills pass 0.8). The ink is looked up with the **flat** boxes |
| Coarse and fine outlines | Decided from the project alone, as today. On a tilted still the zoom counts × the scale at the lower edge of the frame (1.2 to 1.4), as the near side is drawn larger |
| `stateAt` | Unchanged in what it promises, and pure; `seenFrame` is pure too |
| Recorded voice | Times are scaled as for every move. A move in which a `tilt` or `raise` changes can't wait for single items, so it is never stretched (`canWait`). Map parts never wait, as today |
| Overlap and cut-off | `pictureIssues`, `crowdedSnapshots` and `motionIssues` judge labels and markers where they are **seen**. At 45° names come 30% closer together down the frame, so a picture that was fine flat can be reported. The author then shows fewer names or codes, or sets `nameSize` |
| `nameAdvice` | Unchanged: it counts names |
| Existing stories | No tilt: same projects, same states, same drawing code |

Not in this phase: a turn of the map, columns on a map, a drawn horizon or sea, a raised region with regions of its own, height for markers.

Known limit: a raised country covers up to 51 px of what lies north of it at 45°. At its height by revenue (33 px) Italy hides about half of Switzerland. The docs say: don't raise a country in front of a small one you talk about.

### The trial

Done while planning, with throw-away pages outside the repository: the real outlines, Chrome without a window and without a frame limit, 1920 × 1080, a flight of 1.8 s from all of Europe, flat, to Switzerland 6.5× closer at 50° and back, 3 times each. One page in plain SVG, not the real player. The figures vary a lot from run to run, so only large differences count.

| Way | Frames a second (in, back × 3) | Own code per frame | At the deepest zoom |
|---|---|---|---|
| Flat as today, fine outlines | 127, 77, 70, 78, 70, 85 | 0.03 ms | — |
| A: CSS `matrix3d`, fine | 156, 132, 84, 86, 96, 140 | 0.03 ms | **blurred**; borders faint and unevenly thin |
| A, coarse | 155, 177, 115, 208, 96, 158 | 0.03 ms | — |
| B: projected by the engine, fine | 115, 76, 96, 81, 92, 75 | 2.1–2.5 ms | sharp, borders 1.5 px everywhere |
| B, coarse | 133, 113, 95, 118, 103, 133 | 1.4–1.8 ms | — |

Both show the same geometry. Raised countries, way B, 45°, rising while the map tips:

| Picture | Frames a second | Own code |
|---|---|---|
| Three raised, same height | 100, 73, 51, 62, 56, 63 | 2.3–2.9 ms |
| Five raised, height by value | 83, 59, 50, 65, 52, 64 | 3.3–3.7 ms |
| Five rising, map already tilted | 107, 51, 61, 45, 52, 53 | 2.2–2.9 ms |
| Eleven raised, height by value | 57, 19, 41, 47, 45, 49 | 4.4–7.4 ms |
| Switzerland raised, zoom 6.5×, fine | 71, 64, 58, 62, 56, 69 | 3.6–4.3 ms |

Found by looking: heights of 36 and 72 px look right, small islands turn into pillars above that; a map without faded edges looks cut off; the fade must not touch lit countries; eleven raised countries are too slow and too much to read, hence at most five.

**Decision: B.** CSS blurs close up, and upright labels and raised countries need the projected points anyway. Its work per frame is about 2 ms, and the frame rate is near that of today's flat zoom.

**Decision rule, if the real player disagrees** (checked in MP4.3f, production build, 5 alternating runs, median). The implementer decides alone:

1. B gives at least 55 in every move of `uc-map-009` and in the zoom of `map-tilt`: keep B.
2. Under 55: one after the other, measured each time: skip points nearer than 1 px while the picture moves; leave out borders between countries without an element while it moves. Keep B as soon as it reaches 55.
3. Still under 55: build A for the flat parts as a trial, not committed. Take A only when it reaches 55 **and** is sharp in a still at the deepest zoom (no soft edge, border 1.2 to 1.8 px). Raised countries stay B.
4. Neither: keep B, write the figures into [Deviations](#deviations-from-the-master-plan) and go on. A sharp picture at 45 frames is better than a blurred one at 60.

## Use cases and criteria

Text for MP4.1, to be put into `use-cases/maps.md` and `use-cases/acceptance/maps.md` as it is.

### UC-MAP-009: The map tips back

Fields: `Sub-category` Angled view · `Labels` `camera` · `Frequency` `Low` · `Complexity` `L` · `Milestone` `MP4` · `Verbs` `start`, `highlight`, `tilt`, `zoom`, `back` · `Elements` `map`, `region`, `text` · `Summary` unchanged · `Demo` — (until MP4.5b).

**Audience sees:** A flat map of Western Europe. "Our three largest markets are Germany, France and Spain": the three light up with their names. "Let's take a closer look": the map tips back, as if it lay on a table in front of the viewer. The far north gets narrower, the south comes closer, and the names stay upright and as large as they were. "Germany comes first": in one calm movement the camera goes over the tilted map to Germany, the rest steps back, and Germany stands in the middle with its name. "And that is the whole picture": the camera goes back, and the map is still tilted.

**Author says:** "Show our three largest markets on the map, then tip the map back and go to Germany."

**Variants:** Tip and go in one movement; markers on the tilted map; lay the map flat again; a country leaves the tilted map for a corner and straightens on the way; from the tilted map on into the regions of a country; on a light stage.

**Avoid:** Comparing sizes of countries on a tilted map, as near ones look larger; tipping back and forth more than once in a story; many names in the north, where they come close together; tilting only for effect while the speaker explains numbers.

**Script sketch:** `start` the map → `highlight` Germany, France, Spain → `tilt` → `zoom` into Germany → `back`.

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-009-1 | Until the line "Let's take a closer look", the map is flat: tilt 0 | auto |
| AC-MAP-009-2 | After that line the tilt is between 40 and 50 degrees. The camera, and `highlight`, `dim` and `opacity` of everything, are as in the still before | auto |
| AC-MAP-009-3 | While the map tips, the tilt only grows and never passes its last value | auto |
| AC-MAP-009-4 | While the map tips, the three names stay upright and as large on screen as before, within 2% | auto |
| AC-MAP-009-5 | Every visible name is on its place at every moment of the story, within 1 px | auto |
| AC-MAP-009-6 | After the line "Germany comes first", Germany is lit with its name, the other two are quiet, the middle of Germany is at most 5% of the frame's width and height from the middle of the frame, and the tilt is as before | auto |
| AC-MAP-009-7 | During that zoom the tilt doesn't change, and the view only gets narrower | auto |
| AC-MAP-009-8 | After "the whole picture", camera, boxes, `highlight`, `dim`, `opacity` and tilt equal the still after the tilt | auto |
| AC-MAP-009-9 | Variant, in one movement (`zoom` with a tilt): at every moment, tilt and camera have come equally far, within 2% | auto |
| AC-MAP-009-10 | Variant, the five offices as markers: each marker is on its place within 1 px and as large on screen as on the flat map; no two labels cover each other | auto |
| AC-MAP-009-11 | Variant, Germany leaves the tilted map for a corner: its own tilt only falls, and is 0 when it lands, with the proportions of its outline on the flat map within 1% | auto |
| AC-MAP-009-12 | Variant, laid flat again: the picture equals the still before the tilt | auto |
| AC-MAP-009-13 | Variant, a title over the map: its box on screen is the same before, during and after the tilt | auto |
| AC-MAP-009-14 | The map looks like a plane seen at an angle, not like a squeezed picture, and doesn't look cut off at its edges | eye |
| AC-MAP-009-15 | The tilt starts and ends softly; no line jumps or flickers when it starts | eye |
| AC-MAP-009-16 | Outlines and borders are sharp at the deepest zoom, with borders equally thick near and far | eye |
| AC-MAP-009-17 | Names are readable on a dark and on a light stage | eye |

### UC-MAP-010: Countries rise out of the map

Fields: `Sub-category` Angled view · `Labels` `data`, `progressive` · `Frequency` `Low` · `Complexity` `L` · `Milestone` `MP4` · `Verbs` `start`, `tilt`, `highlight` · `Elements` `map`, `region`, `text` · `Summary` unchanged · `Demo` — (until MP4.5b).

**Audience sees:** A map of Western Europe. "Where did the money come from?": the map tips back. "Germany brought in 412 million euros": Germany lights up and rises out of the map like a piece of a puzzle, with sides and a shadow, its name and 412 on top. "France 368": France rises beside it. "And Spain 214": Spain rises. Then the three stand equally high over the grey map, each with its number.

**Author says:** "On the angled map, let Germany, France and Spain rise one after the other, each with its revenue."

**Variants:** Height by value on a map coloured by value, with a legend that says what the height means; go into a raised country; lay the map flat, and the countries go down; a raised country leaves for a corner; on a light stage.

**Avoid:** More than five raised countries; a raised country in front of a small one you talk about, as it hides it; height by value without figures; height and colour that show two different numbers.

**Script sketch:** `start` the map → `tilt` → `highlight` Germany with figure, `raise: even` → `highlight` France → `highlight` Spain.

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-010-1 | After each of the three lines, exactly the countries named so far are raised; before the first one, none is | auto |
| AC-MAP-010-2 | All raised countries are equally high on screen, within 1 px | auto |
| AC-MAP-010-3 | Each raised country shows its name and its revenue from the data (412, 368, 214), and no other country shows a figure | auto |
| AC-MAP-010-4 | Name and figure stand on the top of the raised country: on their place at its height, within 1 px, at every moment in which they show | auto |
| AC-MAP-010-5 | While a country rises its height only grows, and the countries raised before don't move | auto |
| AC-MAP-010-6 | Camera and tilt are the same in all three stills | auto |
| AC-MAP-010-7 | Variant, height by value: for any two raised countries, the heights on screen have the ratio of their values, within 2%; a country without data and a quiet one are not raised | auto |
| AC-MAP-010-8 | Variant, height by value: of two raised countries on different colour steps, the one with the higher step is the higher one; each shows its figure, and the legend has its line about the height | auto |
| AC-MAP-010-9 | Variant: height by value without the figure, without the line in the legend on screen, of a negative or missing value, or mixed with even heights is refused, with a reason | auto |
| AC-MAP-010-10 | Variant, laid flat, or sent to a corner: the height is 0 at the end | auto |
| AC-MAP-010-11 | Variant, into raised Germany: its height on screen stays the same within 2%, and the others go down | auto |
| AC-MAP-010-12 | A raised country looks solid and belongs to the map: sides in a darker shade of its colour, a shadow on the map, no stripes or gaps | eye |
| AC-MAP-010-13 | Where raised countries touch or stand behind each other, the nearer one covers the farther one, also while they rise | eye |
| AC-MAP-010-14 | The figure is the first thing one reads, so equal heights are not taken for equal numbers | eye |
| AC-MAP-010-15 | Colours of tops match the legend; names and figures are readable on a dark and on a light stage | eye |

New rows for the table of terms:

| Term | Meaning in the criteria |
|---|---|
| Tilt | The `tilt` of the map from `stateAt`, in degrees; 0 is flat. A country that is leaving its map has its own |
| On its place | On a tilted map: the box comes from `seenFrame`, the picture as it is seen. Its distance on screen from the projected label anchor of its country, or from its projected city, is the same as on the flat picture (`stateAt`) of that moment |
| Raised, height on screen | `raise` from `stateAt` is above 0. The height is the distance on screen between the country's label anchor on the map and on its top, from `tiltPlane` |

## Steps

After every step: `pnpm check` is green, no file has over 800 lines, and the snapshots of `replay.test.ts` are unchanged. Commit message: `feat(story): <what> (MP4.<step>)`, unless the step says otherwise.

**Byte-identical** means: compile every `apps/story/scripts/*.script.json` that existed before this phase, before and after the step, with a throw-away script outside the repository; the JSON is the same. Also `agentScriptJsonSchema()` is the same text.

**Look** means: start the story player, look at the named moments on a dark and on a light stage (`theme.background`), save the stills in the scratchpad, fix what is wrong, commit, stop the server you started. No one is asked.

**Frame rate** means: as in MP2.3b: production build, 1920 × 1080, no frame limit, median of 5 runs, at least 55.

### [x] MP4.1 Cases and criteria
- Files: `docs/product-modules/story/use-cases/maps.md` (009, 010), `use-cases/acceptance/maps.md` (two sections, three terms, the sentence above the terms), the index by `check-use-cases --write-index`
- `Stage` → `Defined (AI, <date>)`, not `PM`: the product owner asked for no stops and accepts at the end. One sentence in the intro of both files says so
- `Engine` stays `NotYet`, `Gaps` as today. Leave `tilt` out of `Verbs` until MP4.3b, as the checker knows only verbs that exist
- Acceptance: the checker reports 0 errors
- Commit: `docs(story): cases for the angled map (MP4.1)` · Parallel: no

### [x] MP4.2 The trial, into ADR-004
- Files: `docs/technical-architecture/adr-004-story-maps.md`: the tilt is projected by the engine; the figures and what was seen, short, from [The trial](#the-trial); the geometry in three lines; heights are px on the frame; why raised parts are drawn by height; the line "left to the trial in MP4.2" replaced; a remark that the figures come from a page of its own and the player is checked in MP4.3f
- Acceptance: no open sentence about the tilt choice left in the ADR
- Commit: `docs(story): the map is tilted by projection (MP4.2)` · Parallel: no

### [x] MP4.3a Engine: the plane, the state, the way between stills
- Files: `maps/tilt.ts` (create, as above; `seenBoxes` without heights of regions, which come in MP4.4a; `toFrame` and `heightFor` complete), `types.ts` (`tilt`), `validate.ts`, `validate-maps.ts` (`lookIssues` for `tilt`), `nesting.ts` (`NestedMove.progress`, the shared tilt, the tilt of a region that leaves; `interpolateElementState` does not know `tilt`), `timeline.ts` (passes `progress`), `index.ts`
- Tests `map-tilt.test.ts`: the middle of the frame stays; 0° gives the flat place within 1e-9; at 45° the corners of the map as computed by hand from the formulas; points left and right mirror each other; the near edge is below the frame and in front of the eye from 0 to 55° and zoom 1 to 11.6; `heightFor` gives `raise · sinθ` px at the top, middle and bottom of the frame, and 0 at 0°; a camera that is not at the origin. `seenBoxes`: the same object without a tilt; names, names under their country, two-line names, markers and their labels keep their size; a title, a legend and a region in a corner are untouched
- Tests `timeline-nesting.test.ts`: the tilt ignores the map's window and follows the curve of the camera; a map hidden at one end doesn't tip; two maps have one tilt; a region to a corner and back; a reversed move. `validate-maps.test.ts`: each new issue
- Docs: `packages/story-core/AGENTS.md` (`maps/tilt.ts`; whoever draws or judges a picture calls `seenFrame` or `seenBoxes`)
- Acceptance: byte-identical · Parallel: no

### [x] MP4.3b Engine: `tilt`, and `zoom` with a tilt
- Files: `verbs/tilt-map.ts` (create), `verbs/map-look.ts` (`MapLook.tilt`, `withLooks`, `carriedLooks`), `verbs/builder.ts` (`onMaps` passes the camera, `looksOfEntering`), `verbs/zoom-region.ts` (`RegionZoomFields.tilt`), `verbs/zoom.ts` (refuses it elsewhere), `verbs/open-map.ts` (the inner map takes the tilt), `verbs/decompose.ts` (`mapAsBefore`: the looks of a map hold `dim` and `tilt`), `verbs/back.ts` (`asOneWithMap`), `verbs/script-map-steps.ts` (`tiltStep`), `verbs/script.ts` (`VerbStep`, schema, `scriptZoomFields`, `actedOn` and `movedIds` → `[]`, `runVerb`; not in `agentSteps`), `index.ts`
- Tests `verbs-tilt.test.ts`:
  - default 45; `to: 0`; every error; the still differs from the one before only in `tilt`
  - after `highlight`, `mark`, `zoom`, `zoom` with `return`, two `back` in a row the tilt is as described; `zoom` with a tilt, then `back`, is flat; `zoom` with `others: "keep"` and a tilt
  - `open` exact (Switzerland) and near (world → Western Europe), and back: one tilt at 60 moments, and the limits of AC-MAP-006-7 on the tilted picture. Up to 10% over them is accepted and noted in Deviations
  - `decompose` to a corner and to the header, `swap`, `recompose`
  - a `place` that makes the map small lays it flat; `place` without the map, then the map again: flat
- Tests `map-chains.test.ts`: the chains also with a tilt
- Docs: `motion-verbs.md` (`tilt`, the field of `zoom`)
- Acceptance: byte-identical; the checker knows the verb `tilt`; add it to `Verbs` of both cases · Parallel: no

### [x] MP4.3c Engine: what is checked sees the tilt
- Files: `lint.ts` (`placedBoxes` reads `seenBoxes`), `motion-lint.ts` (every `stateAt` through `seenFrame`), `maps/project-maps.ts` (zoom × scale at the lower edge), `voice/arrivals.ts` (`canWait`), `maps/label-ink.ts` and `maps/label-size.ts` (`room` of `regionLabelsFit` and `labelsFitLand`, 1 when omitted)
- Tests: `map-lint.test.ts`: two names that are fine flat and overlap at 55° are reported, and not at 0°; a label pushed out of the frame by the tilt is cut off. `motion-lint.test.ts`: a title and a name that cross only on the tilted map. `project-outlines.test.ts`: zoom 1.8 at 45° needs fine, 1.8 flat does not, 1 at 55° does not. `voice-arrivals.test.ts`: a move that tilts and brings in a text does not wait; the same without a tilt does. `voice-timeline.test.ts`: a tilt that a voice makes shorter ends at its full angle. `label-ink.test.ts`: `room` 0.8
- Acceptance: byte-identical; results of both lints for every existing demo unchanged · Parallel: no

### [x] MP4.3d Player: projected outlines and edges, pure
- Files: `packages/story-maps/src/rings.ts` (create: `ringsOf(path: string): readonly OutlineRing[]`, `interface OutlineRing { points: Float64Array; box: { x; y; width; height } }`, kept per path), `packages/story-maps/src/index.ts`; `apps/story/src/components/tilt/tilted-path.ts` (create: `tiltedPath(rings, place: DrawnMap, plane: TiltPlane, options: { isClosed: boolean; height?: number; least?: number }): string`, with cutting, skipping and leaving out; `interface DrawnMap` is the map's world box and its size in units), `apps/story/src/components/tilt/tilted-edges.ts` (create: `tiltedEdgeMask(map, plane, camera, frame, isOpening): { maskImage: string; maskComposite: 'intersect' } | undefined`)
- Tests: `packages/story-maps/src/__tests__/rings.test.ts`. `apps/story/src/components/__tests__/tilted-path.test.ts`: at 0° the points of the flat path within 0.1 px; a ring cut at the near edge stays closed and has no point behind the eye; a ring outside is left out; skipping keeps the first point and a closed ring of three points; an open line stays open and is cut into pieces at the near edge. `tilted-edges.test.ts`: at 0° the shares of `edgeFades`; at 45° the top fades when the map fills the flat view; a side outside the frame doesn't fade; a map much larger than the view has no mask
- Acceptance: nothing uses the new files yet · Parallel: yes, beside MP4.3b or MP4.3c (no shared files; needs MP4.3a)

### [x] MP4.3e Player: the tilted map
- Files in `apps/story/src/components/`: `tilt/TiltedMapFace.tsx` (create: two SVGs, attached regions), `Stage.tsx` (the flat frame for ink, `seenFrame` for places; the article of a tilted map; regions on it draw nothing), `map-view.ts` (`goesClose` is true with any tilt; `labelsFitNow` passes 0.8 for a tilted still), `marker-ink.ts` (gets the flat boxes)
- A region that leaves is still drawn by `RegionFace`, flat, until MP4.3f
- Tests: `map-stage.test.ts`: just above 0° the tilted drawing and the flat one have the same fills in the same order; names are in front; a story without a tilt renders the same markup as before. `map-view.test.ts`, `map-ink.test.ts`
- Docs: `maps.md` (how a tilted map is drawn)
- Look: a test story with Germany, France and Spain lit at 0, 0.1, 15, 30, 45 and 55°, and at 6.5× in Switzerland
- Acceptance: no jump from 0 to 0.1°; sharp at 6.5×; existing demos draw the same · Parallel: no

### [x] MP4.3f Player: a region that leaves; demo `uc-map-009`
- Files: `apps/story/src/components/tilt/TiltedRegionFace.tsx` (create), `Stage.tsx`; `apps/story/scripts/uc-map-009.script.json` (the lines of the case, the regions of `uc-map-003`, a `start` line "These are our markets in Western Europe."), `apps/story/scripts/map-tilt.script.json` (the variants in one story: five offices on the flat map, `tilt`, `zoom` with `"tilt": 50` into Switzerland, `open` the cantons, `back` twice, Germany to the corner and back, `tilt` to 0)
- Tests: `map-stage.test.ts`: a leaving region is drawn at its own tilt, and by `RegionFace` at 0; the level of the outlines is the same throughout
- Look: the tilt at 0, 0.05, 0.25, 0.5, 0.75 and 1; the zoom at 0.25, 0.5, 0.75 and 1; Germany to the corner at the same moments; everything of `map-tilt`
- Frame rate in the tilt, the zoom and the way back, then the [decision rule](#the-trial). The result goes into ADR-004, one line
- Acceptance: `crowdedSnapshots` and `motionIssues` are empty for both scripts; frame rate, or rule 4 · Parallel: no

### [x] MP4.4a Engine: heights, all the same
- Files: `maps/raise.ts` (create: `RAISE`, `raiseMeaning`, `raiseByValue`), `types.ts` (`raise`), `validate.ts`, `validate-maps.ts`, `interpolate.ts` (`raise` by `blendLook`), `maps/tilt.ts` (`seenBoxes` with the height of a region, also for markers on it), `verbs/map-look.ts` (`raise`, and when it is dropped), `verbs/highlight.ts` (`raise`: `even` and `none`), `verbs/decompose.ts` and `verbs/back.ts` (`raise` goes with `highlight`), `verbs/script-map-steps.ts`, `voice/arrivals.ts`, `index.ts`
- Tests `verbs-raise.test.ts`: `even`, `none`, omitted; a flat map, 19° and 20°; a marker and the map in `on`; the sixth country; after `zoom`, `back`, `tilt` to 5° and to 0, `decompose`, `recompose`, `others: "dim"` (stepped back, still raised), and when quiet again. `map-tilt.test.ts`: labels and a marker on a raised country. `validate-maps.test.ts`: each new issue. `voice-arrivals.test.ts`: a move that raises does not wait
- Docs: `motion-verbs.md` (`raise`)
- Acceptance: byte-identical · Parallel: no

### [x] MP4.4b Engine: height by value, and what the legend says about it
- Files: `verbs/highlight.ts` (`raise: "value"`), `types.ts` and `validate.ts` (`heights?: string` of the legend, not empty), `verbs/map-layout.ts` (`legendLayout`: one line more at the bottom), `maps/paint.ts` (`legendText`, `legendModel.heights`), `verbs/script-map-steps.ts`, `apps/story/src/components/LegendFace.tsx` (draws the line)
- Tests `verbs-raise.test.ts`: every error for `value` in [What a height means](#what-a-height-means); mixed heights; the measure is the scale's highest value, also when only small countries are named; the highest value gives 72 and 0 gives 0; a step with `legend` that brings in one with and without `heights`; no legend at all is fine. `legend.test.ts`: without `heights` the same layout as before; with it one line more, and the longest line sets the width
- Docs: `maps.md` (what a height means), `motion-verbs.md`
- Acceptance: byte-identical · Parallel: no

### [x] MP4.4c Player: raised countries
- Files in `apps/story/src/components/tilt/`: `raised-paths.ts` (create, pure: `heightLevels(heights: readonly number[], gap?: number): number[]`, `wallPath(rings, place, plane, from, to): string`, `shadowPath(rings, place, plane, height): string`), `RaisedRegions.tsx` (create), `TiltedMapFace.tsx`; `packages/story-core/src/maps/colors.ts` (`wallColor(color: string, stage: 'dark' | 'light'): string`, `RAISE_SHADOW`)
- Tests `raised-paths.test.ts`: levels of equal, close and different heights; walls of a square: four shapes, all in the same direction; a ring in the other direction and a ring with a hole; nothing at height 0; the order of paths for France, Germany and Italy at three heights: no top before the walls under it. `map-colors.test.ts`: a wall is darker than its top on both stages, for every colour step
- Look: three even; five by value with Italy and France; all five while they rise, at 0.25, 0.5 and 0.75; Switzerland raised at 6.5×; an island; greyscale
- Acceptance: no stripes, no gaps, the nearer country covers · Parallel: no

### [x] MP4.4d Demos `uc-map-010` and `map-raise-value`
- Files: `apps/story/scripts/uc-map-010.script.json` (the lines of the case; one `highlight` per country with `label: "figure"` and `raise: "even"`; no colour scale), `map-raise-value.script.json` (map and legend of `uc-map-011` with `"heights": "Height: revenue, from 0"`; `tilt`; all countries coloured and flat; then Germany, France, Spain, Italy and the United Kingdom by value; into Germany; back; flat)
- Look: every still, and the rising at five moments
- Frame rate while countries rise and in the zoom to raised Germany. If under 55, one after the other: skip points nearer than 1 px in walls; take heights within 8 px as one while they rise; leave the shadow out while they rise. Still under 55: keep the best, note the figures in Deviations, go on
- Acceptance: both lints are empty; frame rate · Parallel: no

### [x] MP4.5a One test per *auto* criterion
- Files: `packages/story-core/src/__tests__/acceptance/maps-angled.test.ts` (009, 010), `demo-scripts.ts` (the two demos), `maps-helpers.ts` (`seenAfter`, `seenInto`: the same as `stillAfter`, `wayInto` through `seenFrame`)
- 24 tests, each with its whole ID in its name, figures read from the data set. Moments of a move: 60, evenly spread. No test goes through all demos at once (MP3.5a.fix). The common criteria run over both demos by themselves
- Acceptance: the checker finds a test for every *auto* ID once the cases are `Supported`
- Commit: `test(story): one test per criterion of the angled map (MP4.5a)` · Parallel: no

### [x] MP4.5b *Eye* criteria, cases `Supported`, docs
- Play the four new scripts in the player, with "Play all", step by step and by jumping, dark and light, as films with five moments of each new move. Answers into [Eye criteria](#eye-criteria). Play `uc-map-011`, `-003`, `-004`, `-006`, `-007` once more: unchanged
- Docs: `use-cases/maps.md` (`Engine` `Supported`, `Demo`, `Gaps` → variants not built), index; `maps.md` (the angled view: an example each, limits; it leaves "Not built yet"); `motion-verbs.md`; `roadmap.md` (MP4); ADR-004 (what was built; **when real 3D would be justified**: terrain or satellite pictures, a free turn of the camera, angles over 60°, hundreds of columns; none of it is needed for these cases); root `AGENTS.md` (feature map: files, tests); `packages/story-core/AGENTS.md`; this file. The master plan's status is the lead's
- Acceptance: `pnpm check`; checker with 0 errors
- Commit: `docs(story): the angled map is supported (MP4.5b)` · Parallel: no

## Eye criteria

Looked at by the agent on 2026-12-14, in the script lab at 1920 × 1080, on the dark and the light stage. **The product owner's own test is open.**

- **Stills:** every key picture of the five demos, reached by jumping.
- **Films:** each demo played in a headless Chrome, once with "Play all" and once step by step, and recorded. Each move was looked at as a row of five pictures, and the change from one picture to the next was measured over the whole move, also for single pictures that differ from both their neighbours. This found one fault, which is corrected (MP4.5a.fix); the films of that demo were then made again.
- **What this can't show:** how the speed feels to a person, and a real projector.

| ID | Result | Reason |
|---|---|---|
| AC-MAP-009-14 | Yes | The north is narrower, the south nearer, and the land fades out at the far side: it looks like a plane on a table. Weakest moment: in the first third of the tilt the upper edge of the land comes into the frame as a nearly straight line, for about 0.3 s, before its fade is wide enough |
| AC-MAP-009-15 | Yes | The change per 0.1 s rises and falls without a peak of its own, in the tilt, the zoom and the way back; no flicker |
| AC-MAP-009-16 | Yes | Sharp at the deepest zoom (Switzerland in `map-tilt`, at 50°). Borders are 1.5 px everywhere |
| AC-MAP-009-17 | Yes | Germany, France and Spain in white on their blue, on both stages, also while the map tips. In `map-tilt`, "Zurich" crosses the northern border of Switzerland close up; on a light stage it is dark with a light rim there, which reads, but is the weakest name |
| AC-MAP-010-12 | Yes | Sides are clearly darker than the tops, with one shadow to the lower right. No stripes and no gaps, also enlarged |
| AC-MAP-010-13 | Yes | France lies over the side of Germany from the first picture of its rise, and Spain over that of France; nothing changes places on the way |
| AC-MAP-010-14 | Yes | 36 px in white on the top; the figure is the largest thing on each country. Next to it one sees that all three are equally high |
| AC-MAP-010-15 | Yes | The tops have exactly the colours of the legend. White figures on Germany and France. On a light stage those of Spain, Italy and the United Kingdom are dark with a light rim; on Italy and the United Kingdom they cross the edge of the country, and read less well than the white ones |

**Played once more:** `uc-map-011`, `-003`, `-004`, `-006` and `-007`, dark and light. All 46 key pictures are the same as those of MP3, pixel by pixel, and the films run smoothly.

**Seen in passing, not new:** after a jump, the first picture after "Play" sometimes comes about 0.4 s late, and the move has then already begun. It happens in the development server with flat maps too (also in the films of MP3), and not with "Play all".

## Risks and edge cases

| Risk | Handling |
|---|---|
| Frame rate. The trial gave 45 to 107 for five rising countries, about the goal and no reserve | Limit of five; two SVGs; the remedies in MP4.3f and MP4.4d |
| A jump when the tilt starts, as another component draws the map | One way of painting for the whole story (`goesClose`); tested just above 0°; looked at from 0 to 0.1° |
| Someone draws or checks a picture without `seenFrame` | `Stage`, `lint.ts`, `motion-lint.ts`, `name-advice.ts`, `free-space.ts` and `place-plan.ts` do it. The last three were missing until the review (MP4.fix); the rule is in `AGENTS.md` |
| Labels of close cities meet on the tilted map | The lint reports it. The places of labels around a marker are not chosen anew for the tilt. If the five offices of `map-tilt` are reported, use four |
| After a zoom in the far north or south, the edge of the map comes into view | It fades. The zoom keeps its window inside the flat map as today |
| A raised country hides a small one behind it | A limit of the view, said in the docs and under "Avoid" |
| A name on a raised country crosses its edge | Labels keep their size and stand on the top's anchor; looked at in MP4.4c on both stages |
| A voice gives a tilt very little time | The move gets shorter, as every move does; the last picture is right |

## Deviations from the master plan

1. **More commits than five.** MP4.3 becomes 4.3a–f, MP4.4 becomes 4.4a–d, MP4.5 becomes 4.5a–b, so each is one commit and one run. The scope stays.
2. **No stops.** MP4.1 ⏸ and "You see the trial before the commit" don't stop the work, by the product owner's decision of 2026-12-13. The cases are `Defined (AI, …)` until the product owner accepts them.
3. **The trial was done while planning**, on pages of its own, and B is chosen. MP4.2 only writes it down; MP4.3f checks it in the real player with the rule above.
4. **Raised countries are drawn from low to high, not from back to front.** Back to front covers wrongly where neighbours reach around each other.
5. **At most five raised countries, as an error,** not as advice: eleven were too slow and hard to read.
6. **New names in the script:** the verb `tilt`, `tilt` on `zoom`, `raise` on `highlight`, `heights` on a legend. The master plan names only the state `tilt`.
7. **Demos come with their steps** (MP4.3f, MP4.4d) instead of MP4.5, as in MP2 and MP3.

Found while building:

- MP4.3a: `resolveWorldStates` and `blendNested` give a part that stands off its tilted map a `tilt` of its own, 0 at rest. World boxes don't say `detached`, so without it nobody could tell a country in a corner from one in its place. Stored stills never have it. The same holds for a name that a step takes off its country.
- MP4.3a: a point behind the eye counts as a tenth of the eye's distance away. Without that, the name of Spain would jump to the top of the frame when the camera is close to Switzerland.
- MP4.3b: since MP3's fix rounds, `mapAsBefore` of `decompose.ts` is `mapsAsBefore` in `verbs/map-return.ts`, for every verb that brings maps back. The tilt goes there. `looksOfEntering` needed no change: a map without a given tilt is flat. In `back.ts`, `asOneWithMap` needed none either, but `hiddenLike` did: it now leaves the tilt out.
- MP4.3b: a map fills the view from 90% of its width, with the middle of the view on the map. A map that lies on another shown one need not fill it, as the one under it does. Else opened cantons would lay Europe flat when the camera goes on to Portugal.
- MP4.3b: a view wider than the map lays it flat, also in a `zoom` without `tilt`. Of all built-in regions only Oceania on the world has such a view.
- MP4.3b: the maps of a tilted picture can't be part of a group, for `zoom` with `tilt` too.
- MP4.3b: the limits of AC-MAP-006-7 (12 and 25 px) hold on the tilted picture without the 10%.
- MP4.3b: a throw-away check ran random chains of 3 to 11 steps, 23,000 of them after the last fix. It found two faults: the opened cantons above, and a hidden map in a still of `back` that passed its tilt to a region off the map. Both are fixed and stand in `map-chains.test.ts`.
- MP4.3c: a move can't wait when the tilt differs between two pictures that both show a map. When a tilted map only comes or goes, its tilt stays as it is, so such a move may wait as before.
- MP4.3c, changed in MP4.3e: lines and the box of a country in its place were left flat. Now `seenBoxes` gives a country the box around its flat box as it is seen. So `connect`, `offFrameConnectors` and `motionIssues` go by what the audience sees. Whoever needs the flat box takes it from `stateAt` or the world states.
- MP4.3d: `tiltedPath` also gets the frame, to leave out rings outside it, and a place is a box in map units with its box in the world. So the same function draws a whole map and a region that leaves. The near side of a map that just fills the flat view lies inside the frame at 45° and fades too.
- MP4.3e: the far side and the slanted sides of a tilted map fade wider than the 6% of a flat one: up to 18% and 10% from 45° on, growing with the tilt. With 6% the map looked cut off in the empty stage above it.
- MP4.3e: the ink of a label changes along with the tilt when the camera stands still (`viewShare`), and the land under the name of a marker is looked up as the name covers it on the tilted map. Else "Zurich" was white on pale land in a light picture.
- MP4.3e: the tests of the tilted stage have a file of their own, `tilted-stage.test.ts`.
- MP4.3f: `map-tilt` has four offices, as the markers of Brussels and Antwerp touch at 45°, which the check of the pictures reports. And Germany goes to the corner before the offices appear: a country that leaves covers the names of offices on it at once, on a flat map too (since MP3, `map-layer.ts`). Whether that should change is open.
- MP4.3f: frame rate in the real player (production bundle of `Stage`, 1920 × 1080, no frame limit, median of 5 runs). `uc-map-009`: tilt 77, zoom 77, way back 74 frames a second. `map-tilt`: tilt 94, zoom at 50° 78, into the cantons 116, way back 86, flat again 87. Own code 4 to 5 ms. So B stays by rule 1, with no simplifications.
- MP4.4a: when a map comes or goes, its countries stay as high as where it shows, as with the tilt, so nothing is stored on a hidden map. `asOneWithMap` in `back.ts` needed no height for that.
- MP4.4a: a country that opens into its parts lies down in the first 30% of the move, before the inner map covers it, and rises in the last 30% on the way back. Else it would stand beside its own parts for a moment.
- MP4.4a: two more errors of `raise`: a country that stands off its map, and one under another map that shows (`open`): it would rise behind that map.
- MP4.4a: the seen box of a raised country goes from its foot to its top, so a line ends at what the audience sees.
- MP4.4b: when countries raised by value step back (`others: "dim"`), their figures go, so they lie down. Evenly raised ones stay up.
- MP4.4b: one more error: countries rise evenly while a legend on screen says what a height means. And the legend is checked in every `highlight`, also when it comes after the countries rose.
- MP4.4b: a country without data may rise evenly, as that height says nothing about its number. It can't rise by value.
- MP4.4b: a throw-away check ran random chains of 3 to 11 steps, 13,000 of them, with 5,300 pictures of raised countries. It found no fault; four chains stand in `map-chains.test.ts`.
- MP4.4c: `raised-paths.ts` first finds the corners of an outline that tell on the frame (`raisedOutline`), once per view; `wallPath`, `topPath` and `shadowPath` take these. So sides and top share their corners, and a country that rises doesn't look at its outline again. `raisedParts` gives the order of all shapes as data.
- MP4.4c: within 3 px of height, countries share a level but each keeps its own height. The sides of a higher level begin 1.5 px lower: where two levels met exactly, thin bright lines ran through the sides.
- MP4.4c: the paths of a tilted map moved from `TiltedMapFace` to `use-tilted-paths.ts`.
- MP4.4c: the ink of a marker's name needed no height: it is lifted as far as the land of its country.
- MP4.4d: frame rate, measured as in MP4.3f, of `map-raise-value`: five countries rise, into raised Germany, back, flat again. The first version of MP4.4c had 45, 40, 24 and 17 to 29 frames a second. Now it is 97, 72, 64 and 69; `uc-map-010` has 120 in the tilt and 200 or more while a country rises, `map-tilt-zoom` 113 and 101. The way back from raised Germany is the slowest and once measured 54. Three changes did that, none of which can be seen:
  - Only the sides that face the viewer are drawn (those at the back are always covered), and sides next to each other are one shape. For that, `outward-rings.ts` puts the land of every ring on the same hand. The plan had one shape per piece of the outline.
  - The first remedy of the step: corners nearer than 1 px are left out in raised countries. The other two remedies were not needed.
  - The borders of a tilted map have cut corners instead of round ones, at 1.5 px wide.
- MP4.4d: the sides of a country that lights up or steps back are as pale as its top. Before, pale countries had dark sides during a move.
- MP4.4d: the line about heights in the legend got a higher row: the box cut the tails off "g" and ",".
- MP4.4d: one more demo, `map-tilt-zoom`: `tilt` on `zoom`, from the flat map, in one movement.
- MP4.4.fix: what a height means is now checked in every picture (`validateProject`), and not only in the steps of `highlight`: one meaning per map, a number at each height by value, and a legend that fits. So `grow`, or a verb that comes later, can't bring in a legend that leaves the heights unexplained.
- MP4.4.fix: `explain` refuses a country, or any part, in its place on a tilted map, as the verb takes it off the map, where it would stand upright between lying neighbours. On a flat map and in a corner it works as before. After an `explain` on the flat map, a tilt is refused until `recompose` brings the country back. Drawing it right would need an `explain` that leaves its main item in place; nobody has asked for that.
- MP4.5a: the tests work out by themselves, with a turn in space, where a point of the tilted map is seen, so `maps/tilt.ts` is not its own judge. Each of the 24 criteria was seen to fail: more than 30 faults were put into engine and demos, one at a time (a label 3 px off, a tilt that jumps, heights that don't start at 0, a check left out).
- MP4.5a: in AC-MAP-009-10 the labels of the five offices are clear of each other at 45°, as the criterion says. The *dots* of Brussels and Antwerp touch, which the check of the pictures reports; so `map-tilt` has four offices.
- MP4.5a.fix: the films of MP4.5b showed Italy far too large for one picture, as the map of `map-raise-value` got flat. The height that makes a country look `raise` px high grew without limit at small angles (about 6° for Italy), for every country south of the middle of the frame. Below 20°, which a country only passes through, the height now shrinks evenly to 0, and it is never more than four times `raise`. Stills and all angles from 20° on are as before. Two tests fail without the fix. The criteria have no row for it, as they ask for the height *at the end* of the way down.
- MP4.5b: `Gaps` is "—" for both cases, as every variant they name is built. `README.md` of the module and `element-library.md` were brought up to date too.

## Review

### Round 1 (2026-12-14, MP4.fix)

Nothing blocking, seven nits, all fixed. Tests for 1 to 6 and for the advice about names failed before the fixes, except the new check of flat maps (6), which guards what holds already.

| Finding | Fixed |
|---|---|
| N1 What is in view was judged on the flat map: close to Switzerland at 45°, Luxembourg is seen, but `place` took it for hidden, so it vanished at once and its name jumped 356 px | `isOnScreen` and `unwantedLinks` look at the seen boxes. Flat stories are the same |
| N2 Evenly raised neighbours stood unequally when the anchor of one lies out of view (36 against 25 px at 45°, 52 against 12 at 20°) | `heightFor` counts a point out of view as nearer to the middle, the further out it lies, without a jump while the camera moves. Far out, it is as high as a country in the middle. **Limit:** below about 30°, countries whose anchors are both in view, one in the middle and one at the lower edge, still differ where they meet, as each is measured at its own place |
| N3 At half the highest value, a height by value was the 36 px of an even one, so mixed meanings passed | A height by value keeps 0.05 px away from 36, so a height alone tells what it means |
| N4 A tilted map with opacity 0 was worked out for every picture | It draws nothing |
| N5 The sides of raised countries were new shapes in every picture, as their key was the height | The key is the number of the level |
| N6 Only the frame of a flat map was tested, not its drawing | The markup of `uc-map-001` and `uc-map-011` at five moments is compared with a stored hash. The state before MP4 gives the same two hashes |
| N7 The advice about names counted on the flat map; `voice.md` didn't name the new moves | `nameAdvice` uses the seen boxes; `voice.md` says that items don't wait while a map tips or a country rises |

**Frame rate** of `map-raise-value` after N4 and N5, measured as in MP4.4d, median of 7 runs, old and new one after the other: five countries rise 114 (before 111), into Germany 72 (72), way back 53 (55), flat again 65 (64). So neither change is felt here, where the map never has opacity 0. The way back is the slowest move of all demos; MP4.4d had measured 64 for it on the same computer.

## For the product owner's test

Play these in `/lab?script=`, with "Play all" and step by step; the criteria are in [acceptance/maps.md](../../use-cases/acceptance/maps.md):

| Demo | What to look at |
|---|---|
| `uc-map-009` | The map tips back, names stay upright, the camera goes to Germany and back |
| `map-tilt` | Germany straightens on its way to the corner and lies down again; offices on the tilted map; into Switzerland while the map tips a little more; into the cantons and back; flat again |
| `uc-map-010` | Germany, France and Spain rise one after the other, with their numbers |
| `map-raise-value` | Height by revenue on the coloured map, with the legend; into raised Germany and back; everything lies down as the map gets flat |
| `map-tilt-zoom` | Into France and the map tips back, in one movement; back to the flat map |
| `uc-map-011`, `uc-map-003`, `uc-map-004`, `uc-map-006`, `uc-map-007` | Look as before |

Decided as recommended. Each is a small change if you want it otherwise, except the way to draw.

**The product owner's answers, 2026-12-14** (they replace what this file says above and below): heights are 18 px by default and a setting of the map (`raiseHeight`); height by value is taken out, with `heights` on a legend; `map-raise-value` became `map-top-markets`, where five countries are equally high and the colour tells the top three from the next two.

| Where | Chosen | Other ways |
|---|---|---|
| Cases 009 and 010, 32 criteria | As written here | Your changes; then the cases become `Defined (PM, …)` |
| Way to draw (the open question of the master plan) | Projected by the engine: sharp, a little more work per frame | CSS: less work, blurred close up |
| Angle | 45°, up to 55° | 35°, calmer; 55°, more depth, names closer together |
| Tilt and zoom in `uc-map-009` | Two sentences, two moves | One movement (`tilt` on `zoom`), as in `map-tilt-zoom` |
| Time of the tilt | 1.6 s | `seconds` on the step |
| `back` after `tilt` | Doesn't undo it, as the camera didn't move; `tilt` with `to: 0` does | `back` undoes it too |
| A `zoom` into Oceania on a tilted world | Lies flat there, as the view is wider than the map | Stays tilted, with empty space around the map |
| `uc-map-010`: what the height says | Nothing: all equally high, the number says it | Height by revenue, as in `map-raise-value`. More to compare, but a large country looks like more than it is |
| Heights | 36 px for all; up to 72 px by value | Lower, a flatter look; higher, small islands become pillars |
| Raised countries | At most five at once | Three |
| Sides | The country's own colour, 45% darker (30% on a light stage) | Grey for all |
| Shadow | Hard edge, to the lower right, weak | None; a soft one costs frame rate |
| Edge of the tilted map | Fades over up to 18% at the far side, 10% at the slanted ones; lit countries don't fade. In the first third of the tilt it is still nearly straight, for 0.3 s; the fade could start earlier | 6%, as on a flat map, where it looks cut off |
| Names | Same size near and far | Smaller in the far north |
| Small countries behind raised ones | They are hidden: in `map-raise-value`, France and Germany cover Belgium and most of Switzerland and Denmark | Raise fewer; tilt less (35°); lower heights |
| By value, when countries step back | They lie down, as their numbers go | They stay up |
| A raised country that leaves or opens into its parts | Lies down on the way, as it straightens | It lies down first, then leaves |
| Names wider than their country (United Kingdom, Italy) | Cross its edge; dark with a light rim on a light stage | `"nameSize"` smaller, or two-letter codes |
| A country without data | May rise evenly, never by value | Never rises |
| The whole map fades out | Its raised countries keep their height while it fades | They go down first |
| Shadow of raised countries | One for all, equally dark, also under a country that fades | One per country, which fades with it; darker where two overlap |
| Tilted world map | Allowed, with advice against it: the far north gets flat and the map looks like a strip | Refused |
| `explain` with a country on a tilted map | Refused, with two ways out | The country stays in its place and is explained there |
| Close up | A raised country keeps its height on screen | It grows with the zoom, like a real block |
