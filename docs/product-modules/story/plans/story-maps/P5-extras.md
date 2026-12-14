# P5 — Optional extras (MP5)

Master plan: [master-plan.md](./master-plan.md) · Status: built on 2026-12-14, without approval stops; the product owner's own test is open

## Context

Two small additions, independent of each other:

- a photo fills the outline of a country and drifts slowly (UC-MAP-008)
- Germany opens into its 16 states, as Switzerland does into its cantons (a variant of UC-MAP-007)

The phase is optional, so it stays small: **no new verb, no new element kind, no new value in the state, no package, no download.**

Read first:

- [ADR-004](../../../../technical-architecture/adr-004-story-maps.md), [maps](../../maps.md), [use cases](../../use-cases/maps.md) 007 and 008, [criteria](../../use-cases/acceptance/maps.md), [common criteria](../../use-cases/acceptance/common.md)
- [P3](./P3-regions-and-legend.md): "Cantons", "The build", the verb `open`. [P4](./P4-angled-view.md): "Drawing a tilted map", its deviations, and the meaning of **Byte-identical**, **Look** and **Frame rate** under "Steps", which are used here too
- root `AGENTS.md`, `packages/story-core/AGENTS.md`, `packages/story-maps/SOURCES.md`

What exists, and this phase builds on:

| Fact | Where |
|---|---|
| The story engine has **no pictures at all** today: no element kind, no asset except stroked icons (`Project.assets.icons`), no image file in the repository, and neither app has a `public` folder | checked 2026-12-14 |
| A lit region shows its own colour as strongly as its `highlight` says (0 to 1). `zoom`, `back`, `highlight`, `decompose`, `swap`, `tilt`, `raise` and `recompose` already keep `highlight`, opacity and box right in every order of steps | `verbs/map-look.ts`, `map-chains.test.ts` |
| A region is painted in three components: `RegionFace` (flat, and off its map), `TiltedRegionOnMap` (on a tilted map, and the top of a raised country), `TiltedRegionFace` (on its way off a tilted map). All get their paint from `regionPaint` | `apps/story/src/components/`, `maps/paint.ts` |
| The player waits for the outlines before it starts | `use-map-outlines.ts`; also used by `apps/web` (`use-story-playback.ts`) |
| The file with the states of Germany is downloaded and approved. Its 16 features have the keys `DE-BW` … `DE-TH` | `packages/story-maps/sources/ne_10m_admin_1_states_provinces.geojson` |
| `types.ts` has 728 lines, `verbs/script.ts` 723; the limit is 800 | |

Decisions by the product owner, kept: at most five names at full strength as advice; every story works on a dark and a light stage; existing stories stay identical; the AI's prompt and schema stay unchanged; no download or package without a yes.

## Design

Paths without a package are in `packages/story-core/src/`. "px" is a pixel of the 1920 × 1080 frame.

### The photo is the paint of a region

A region gets one new field, `photo`. Where such a region is lit, it shows the photo instead of its colour, **as strongly as its `highlight`**:

| `highlight` | The region shows |
|---|---|
| 0 | quiet land, as the rest of the map |
| 0 → 1 | the photo fades in over the quiet land |
| 0.35 (stepped back) | a faint photo |
| 1 | the photo |

So there is nothing new in the state. The photo comes with the step that lights the country and goes with it, whatever the verb is. This is why the phase needs no verb.

Chosen over an `image` element (a second thing to keep on the country in every zoom, tilt and corner) and over an own value for the photo's strength (it would have to be carried through every verb; only a story that shows one country first blue and then as a photo would need it).

```ts
// types.ts, content of a `region`
/** File name of a picture that fills it when it is highlighted, instead of its colour: one in the player's folder `photos`. */
photo?: string;

// verbs/map-elements.ts, InlineMapRegion
/** A picture that fills the country when it is lit, such as `alps.jpg`. Not together with `value`. */
photo?: string;

// maps/paint.ts, RegionPaint
photo?: string;

// maps/photo.ts (create)
/** Letters, digits and "-", and one of the two endings: no folders, no addresses. */
export const PHOTO_FILE: RegExp;   // ^[a-z0-9][a-z0-9-]*\.(jpg|webp)$
export const PHOTO = {
  /** Black over the photo, so that white words read on it. */
  veil: 0.2,
  /** The picture is this much larger than the region on every side, as a share of the region's box. */
  room: 0.08,
  /** Half the way the picture goes, as the same share. Less than `room`. */
  drift: 0.06,
  /** Seconds for one round. */
  round: 40,
} as const;
/** Where the picture of a region lies at a time of the story. In the units of `box`. */
export function photoBox(box: Box, timeSeconds: number): Box;
```

Script form:

```json
{ "code": "CH", "photo": "alps.jpg" }
```

Rules, checked in `validate.ts` (the pattern) and `validate-maps.ts`:

- A `photo` with another form is refused: `must be the name of a file in the photos folder, such as "alps.jpg"`.
- `photo` and `value` don't go together, also not `value: null`: the photo would hide the colour that the legend explains. Reason in the message.
- On a map coloured by value, a region with a photo still needs a `tone`, by today's rule for regions without a value.

### The drift

The picture goes round slowly on a small ellipse: `x = −room + drift · cos(2π·t/40)`, `y = −room + drift · sin(2π·t/40)`, as shares of the box, added to its place.

- **It depends only on the time of the story,** not on when the photo appeared and not on a clock. So `stateAt` is untouched, the same time always gives the same picture, and a seek, `back` or a voice needs no code.
- **A round, not a way to and fro:** it has no turning point, so it never seems to stop or to jerk. Close to a country this is about 5 to 9 px a second.
- The picture is never moved by more than its extra room, so no edge can show.
- When the story stands still (a stop in "step by step", a pause, a still in the storyboard), the photo stands still too. The player has no second clock, and gets none here.
- A recorded voice changes when things happen, not how fast the photo drifts. No cue, no change in `voice/`.

### Drawing

```ts
// apps/story/src/components/PhotoFill.tsx (create)
/** The time of the story for the photos below it: a context, as `CustomIconsProvider` is one. */
export function PhotoTimeProvider(props: { seconds: number; children: ReactNode }): ReactNode;
/** A picture inside an outline, over its quiet fill and under its borders. */
export function PhotoFill(props: { path: string; box: Box; photo: string; opacity: number }): ReactNode;

// apps/story/src/components/photos.ts (create)
export const photoAddress = (photo: string): string;              // `/photos/${photo}`
export function projectPhotos(project: Project): readonly string[]; // each once
/** The photo of a region, once it is loaded. Undefined without one, and for a file that is missing. */
export function readyPhoto(paint: RegionPaint): string | undefined;
export function requestPhotos(photos: readonly string[], onChange: () => void): void;
export function arePhotosLoading(photos: readonly string[]): boolean;
```

`PhotoFill` draws: a `<clipPath>` with the outline (`clipRule="evenodd"`), and in it `<image>` in `photoBox(box, seconds)` with `preserveAspectRatio="xMidYMid slice"`, then a black rectangle with `PHOTO.veil` over the same box. `slice` fills the box without stretching, so the size of the picture needs no description anywhere. The id comes from `useId`, as in `MapHatch`.

In the three components, with `const photo = readyPhoto(paint)`:

| Part | With a photo |
|---|---|
| Fill of the land | `colors.land` instead of `paint.color` in `regionFill`, so the photo fades in over quiet land without a flash of blue, and the edge has no blue rim |
| Photo | `PhotoFill` right after the fill, `opacity` = `highlight` × share (share 1 where there is none) |
| Borders | After the photo. Where fill and border are one path (`RegionFace` without `share`), the border is drawn once more on its own |
| Sides of a raised country | Unchanged: `paint.color`, the tone of the region |

Where the photo lies (`box`):

- Flat: the region's box in map units.
- Tilted: the smallest upright box around the four corners of the region's box as seen on the plane, at the height of the country, cut at the near edge. Pure function `boxOnFrame(units: Box, place: DrawnMap, plane: TiltPlane, height: number): Box` in `tilt/tilted-path.ts`; `isInView` there uses the same corners. **So the photo stays upright and is never squeezed, while its outline lies down:** the country is a window onto the landscape, as names stay upright too. At tilt 0 it is the flat box, so nothing jumps.

### Names on a photo

Tried for this plan on a dark and a light stage, with the picture below and with plain white as the worst photo: white letters of 40 px with today's soft dark edge and 20% black over the photo read well on all of them.

- **Dark stage:** nothing to do. Names are white with a dark edge today.
- **Light stage:** `regionInk` counts a region with a photo as a strong colour, so a name on its land is white. White names have no edge there today, and on snow they would be lost. New optional field `shade?: number` of `RegionInk`: how strong a **dark** edge around white words is, `white²`, only for a region with a photo. `Stage` gives `SlotFace` the dark edge (`DEFAULT_PALETTE.ink`, strength `shade`) where `shade` is larger than `edge`, else the light one as today. `markerInk` gets it for free.
- A name beside its country in a corner is dark on a light stage, as today.

### Where a picture comes from

**A file in `apps/story/public/photos/`,** named in the script. Next serves it at `/photos/<name>`. The author puts a file there and writes its name; no code changes.

**The picture of the demo is our own.** The repository has no image, and a photo from the internet would need a download. So `alps.jpg` (mountains with snow, a lake, firs) is **painted by a small page of ours** with a fixed random seed: no third party, no licence, no credit. The page is committed beside a note on sources: `apps/story/scripts/photos/alps.html` and `SOURCES.md`.

A finished draft of both lies in the scratchpad of the planning session, 1600 × 1000, 151 KB: `C:\Users\evgen\AppData\Local\Temp\claude\s\563656361684\scratchpad\p5\alps.html` and `alps.jpg`. Take them as they are and tidy the page (a comment at the top, readable names). If they are gone, paint such a picture anew: sky with light from the right, two rows of snowy peaks, green hills, a lake that mirrors them, dark firs in both lower corners.

**Licence rule for other photos,** in `SOURCES.md` and `maps.md`: the repository is public, so a committed photo is published. Only a picture of one's own, or one whose licence allows that (CC0 or the like), may go in, with source and licence in `SOURCES.md`. A photo that needs a credit needs a `text` in the story; there is no field for it.

**Size rule:** about 1600 px wide, at most 400 KB. A country fills at most 1500 px of the frame. A test checks the size and the note for every committed file.

**Security:** a script can only name a file. No address, no folder, no `..`, no `data:`, no SVG (which can hold scripts). So a story can't make a viewer's browser ask another server, and no server code reads a path from a script.

### Loading, and a missing file

- `useMapOutlines` also waits for the photos of the project: `loading` as long as one is. Player, stage and slide editor need no change. A photo is loaded with `new Image()` and `decode()`, and the `Image` is kept, so it shows at once after a seek. Only in the browser, in the effect that asks for outlines.
- **A missing or broken photo never stops a story.** It counts as done, and the country lights up in its own colour (its `tone`, else `primary`). *Try again* is for outlines only; a reload asks for the photo again. Reason: in front of an audience a plain country is better than no story.
- The folder belongs to the story player. In the slide editor of `apps/web`, which shows no map stories today, the country would have its colour.

### How the photo works with everything else

| With | What happens |
|---|---|
| `zoom` into the country | It lights up during the flight, so the photo comes while the camera gets closer |
| `back` | The country is as before, so a quiet one loses its photo on the way |
| `highlight`, also `others: "dim"` | The photo comes, stays, or gets faint |
| `open` | The parts come over the photo, as they do over the colour |
| `decompose … corner`, `recompose` | The photo travels inside the outline; the name stands beside it |
| `swap` | One outline fades into the other, each with its own paint: photo or colour |
| `tilt` | Upright picture in the outline that lies down |
| `raise` | Photo on the top, sides in the region's tone |
| Markers | On top of the photo; their names as above |
| Legend, colour by value | Not for the same region |
| Fine or coarse outlines | Decided as today |
| Lint, name advice, voice | Unchanged: they read boxes and states |

Left out on purpose, as the case doesn't need it: a focus point or crop, a photo per step, a photo behind the whole map, video, credits on the picture, upload in the lab, several sizes of a file.

### The states of Germany: the map `de/laender`

As `ch/cantons`. Built while planning with the build code of the repository and the approved file, without writing into the repository. Figures from that:

| | |
|---|---|
| Regions | 16, one shape each; code without `DE-` (`BY`, `NW` …). As on the cantons, `BE` is a code of this map: Berlin |
| Config | `from: 'laender'`, projection centre of `western-europe`, 1920 × 1080, margin 60, `land: 'none'`, `detail: { coarse: 0.8, fine: 0.05 }`, `place: { map: 'western-europe', region: 'DE' }` |
| Size | index 8.7 KB, coarse 60 KB, fine 145 KB. Limits: 12,000, 100,000 and 200,000 bytes |
| `place` | exact; a box of 651.1 × 366.2 at (792.8, 247.5), so 2.9× closer than Europe. **`open` works straight from the whole map**, no zoom first |
| Share of the view | Germany fills 0.885 of the height and 0.37 of the width. Both sides are free for a legend |

**The outline fits that of the countries file.** Of the coarse corners on the border of the country, all are within 0.11 units of `western-europe`; of the fine ones 99.8% within 0.17, the furthest 0.59 (1.7 px when Germany fills the view).

**One difference, which is right:** ten small islands (eight of Lower Saxony's, such as Borkum, and two in the Baltic) are on this map and not on that of Europe, where land under 4 square units is left out. They fade in off the coast while Germany opens. They stay: whoever knows the coast would miss them. The test of the outline leaves out pieces under 4 square units of `western-europe`.

**Holes and pieces:** Berlin is a hole in Brandenburg, Bremen has two pieces (Bremen and Bremerhaven). Lakes are not cut out, as on all our maps.

**Names, in English as the cantons:** Baden-Württemberg, Bavaria, Berlin, Brandenburg, Bremen, Hamburg, Hesse, Lower Saxony, Mecklenburg-Western Pomerania, North Rhine-Westphalia, Rhineland-Palatinate, Saarland, Saxony, Saxony-Anhalt, Schleswig-Holstein, Thuringia. `name` in a script gives any other, such as "Bayern".

All names were drawn at once to look at them. Three needed a hand, seven since MP5.fix:

| State | Setting | Why |
|---|---|---|
| Brandenburg | `anchor: [12.6, 52.85]` (first 13.2, 53.0) | The computed place is on Berlin |
| Bremen | `labelSide: 'below'` | The name would hide the whole state |
| Lower Saxony | `anchor: [9.97, 52.36]` (first 9.0, 52.6) | Its name would touch that of Bremen |
| North Rhine-Westphalia, Rhineland-Palatinate, Saxony-Anhalt, Schleswig-Holstein | `anchor`, since MP5.fix | With figures they would cover or touch a neighbour; the first one needs the room for white |

Berlin and Hamburg keep their name on them, a little over the border, as Nidwalden does: under them begins another state, whose name it would seem to be.

Data set `sales-by-state` (`state`, `code`, `revenue` in million euros), invented, in the order and with the names of the config:

| BW | BY | BE | BB | HB | HH | HE | MV | NI | NW | RP | SL | SN | ST | SH | TH |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 71 | 84 | 24 | 6 | 2 | 22 | 38 | 0 | 31 | 92 | 14 | null | 13 | 4 | 8 | 3 |

They add up to 412, Germany in `sales-by-country`. Awkward values, for its `note`: Saarland has no number (`null`), which is not the 0 of Mecklenburg-Western Pomerania; Berlin and Hamburg are tiny and strong; the largest state by area is second. Limits of the colour steps with today's scale: 20, 50, 80.

## Use cases and criteria

### UC-MAP-008: A photo inside the country

Text for MP5.1, to be put in as it is. Fields: `Sub-category` Photos · `Labels` `layout`, `camera` · `Frequency` `Low` · `Complexity` `M` · `Milestone` `MP5` · `Verbs` `start`, `zoom`, `back` · `Elements` `map`, `region`, `text` · `Summary` unchanged · `Demo` — (until MP5.2c).

**Audience sees:** A quiet map of Western Europe. "Let me take you to Switzerland: mountains, lakes, and one of our most loyal markets": the camera moves in, the neighbours fade, and while the country grows, a landscape appears inside its outline, with snowy peaks over a lake. The name stands on it in white. Then nothing moves but the landscape, which drifts very slowly behind the borders while the speaker goes on. "And back to all our markets": the camera returns, and Switzerland is a quiet country again.

**Author says:** "Zoom into Switzerland and show a mountain landscape inside the country while I introduce it."

**Variants:** The country goes to a corner with its photo; the next country takes its place; on a tilted map; raised; photos in two countries; on a light stage.

**Avoid:** Photos in more than two or three countries at once; a photo with words, faces or a logo, as the outline cuts them; a photo in a country as small as Luxembourg; a photo in a country that is coloured by value; a photo whose licence you don't know.

**Script sketch:** `start` the map, Switzerland with `"photo"` → `zoom` into Switzerland, `others: fade` → `back`.

Data: none.

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-008-1 | Until the line "Let me take you to Switzerland", Switzerland is quiet, so no photo shows. After it, Switzerland is lit and its paint is the photo of the script; all other countries are quiet | auto |
| AC-MAP-008-2 | While the camera moves in, the strength of the photo (`highlight`) only grows, from 0 to 1 | auto |
| AC-MAP-008-3 | After that line, Switzerland's share of the view is 0.45 to 0.55, and its name is on the country | auto |
| AC-MAP-008-4 | At every moment of the story, the picture covers the whole box of the country | auto |
| AC-MAP-008-5 | In the still after the zoom, the picture moves 3 to 12 px on screen in every second, and nothing else moves | auto |
| AC-MAP-008-6 | The same time gives the same place of the picture, in any order of asking, and the place from one sixtieth of a second to the next differs by less than 0.5 px on screen | auto |
| AC-MAP-008-7 | After "back to all our markets", the picture equals the first still: Switzerland is quiet | auto |
| AC-MAP-008-8 | Variants corner, next country, tilted, raised, opened into the cantons: every still and every move is the same as in the same story without the photo | auto |
| AC-MAP-008-9 | Variant: an address, a folder, another ending, and a photo together with a value are refused, with a reason | auto |
| AC-MAP-008-10 | Variant, light stage: the name on the photo is white with a dark edge; beside the country in a corner it is dark | auto |
| AC-MAP-008-11 | The landscape is recognised at once, is sharp and not stretched, and ends exactly at the border, without a coloured rim | eye |
| AC-MAP-008-12 | The name is readable on the photo on a dark and on a light stage, also where the photo is brightest | eye |
| AC-MAP-008-13 | The drift is calm, without a jerk, a jump or a stop, and doesn't draw attention from the speaker | eye |
| AC-MAP-008-14 | Variants tilted and raised: the landscape stays upright and fills the outline, without an empty strip | eye |

New row for the table of terms:

| Term | Meaning in the criteria |
|---|---|
| The picture, its place | The box of the photo in its country from `photoBox`, for the country's box and the time of the story |

### Addition to UC-MAP-007: Germany and its states

Into the case, under **Variants:** "Germany and its 16 states, opened straight from the whole map". The rows come in MP5.3b, together with their tests: the case is `Supported`, so the checker asks for a test of every *auto* row. One line above them: added by the AI on the day, open until the product owner's test. Data: also `sales-by-state`.

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-007-15 | Variant, Germany: opened straight from the whole map, all 16 states are visible and quiet, and Germany's share of the view is 0.8 to 0.95 | auto |
| AC-MAP-007-16 | Variant, Germany: at every moment of the opening, Germany is at full strength or every state has `opacity` 1 | auto |
| AC-MAP-007-17 | Variant, Germany: the name of every state is on its state, that of Bremen under it; no two of the 16 names cover each other when each stands in its place | auto |
| AC-MAP-007-18 | Variant, Germany coloured by revenue: the state with more revenue never has the lower step; Mecklenburg-Western Pomerania (0) has the lowest step and Saarland (no number) the "no data" colour; the revenues add up to Germany's 412 | auto |
| AC-MAP-007-19 | Variant, Germany: its outline doesn't jump or show double when it opens; only small islands appear off the coast | eye |
| AC-MAP-007-20 | Variant, Germany: Berlin, Hamburg and Bremen are found at once when they light up, and it is clear whose name is whose | eye |

## Steps

After every step: `pnpm check` is green, no file has over 800 lines, the snapshots of `replay.test.ts` are unchanged. Commit message: `feat(story): <what> (MP5.<step>)`, unless the step says otherwise. Steps MP5.2 and MP5.3 don't need each other; **if the phase must get smaller, either can be left out whole.**

### [x] MP5.1 Case and criteria
- Files: `docs/product-modules/story/use-cases/maps.md` (008; the sentence about the cases in the intro), `use-cases/acceptance/maps.md` (section 008, the new term, the intro), the index by `check-use-cases --write-index`
- `Stage` → `Defined (AI, <date>)`; `Engine` stays `NotYet`; `Gaps` as today. Not yet: the rows AC-MAP-007-15 to -20
- Acceptance: the checker reports 0 errors
- Commit: `docs(story): case for a photo in a country (MP5.1)` · Parallel: no

### [x] MP5.2a Engine: a region with a photo
- Files: `maps/photo.ts` (create, as above), `types.ts`, `validate.ts` (region content), `validate-maps.ts` (`photo` with `value`), `verbs/map-elements.ts` (`InlineMapRegion`, its schema, `regionElements`), `maps/paint.ts` (`RegionPaint.photo`), `maps/label-ink.ts` (`shade`, strong with a photo), `index.ts`
- Tests:
  - `map-photo.test.ts` (create): `photoBox` covers the box at 200 times over two rounds and at time 0; equal after 40 s; the step of one sixtieth of a second; boxes of other sizes and places; `PHOTO.drift` is under `PHOTO.room`
  - the same file: refused are `https://x.org/a.jpg`, `//x.org/a.jpg`, `../a.jpg`, `a/b.jpg`, `/a.jpg`, `a.svg`, `a.png`, `A.jpg`, `.jpg`, `data:image/jpeg,x`, an empty name; in a script and in a project, with the path of the mistake
  - `validate-maps.test.ts`: `photo` with a `value` and with `null`; on a map with a scale without a `tone`
  - `label-ink.test.ts`: light stage with a photo: white and `shade` 1 when lit and on its land, 0 when quiet or beside it, never both edges above 0.3; without a photo no `shade`; dark stage undefined
  - `map-chains.test.ts`: the chains also with `photo` on Switzerland and France: stills, transitions and `stateAt` are the same as without it
- Once, not committed: a throw-away check outside the repository compares 5,000 random chains of 3 to 11 map steps with and without photos. The result goes into Deviations
- Docs: `packages/story-core/AGENTS.md` (`maps/photo.ts`)
- Acceptance: byte-identical; `agentScriptJsonSchema()` is the same text · Parallel: no

### [x] MP5.2b Player: the photo in the outline
- Files in `apps/story/src/components/`: `photos.ts`, `PhotoFill.tsx` (create), `use-map-outlines.ts` (waits for photos), `RegionFace.tsx`, `tilt/TiltedRegionOnMap.tsx` (prop `photoBox`), `tilt/TiltedRegionFace.tsx`, `tilt/use-tilted-paths.ts` (`photoBoxOf(code, height?)`, beside `hatchOf`), `tilt/TiltedMapFace.tsx`, `tilt/RaisedRegions.tsx`, `tilt/tilted-path.ts` (`boxOnFrame`), `Stage.tsx` (`PhotoTimeProvider`, the edge of names); `apps/story/public/photos/alps.jpg`, `apps/story/scripts/photos/alps.html`, `apps/story/scripts/photos/SOURCES.md` (create)
- Tests:
  - `photos.test.ts` (create, with a stand-in for `Image`): each photo is asked for once, however many stages; loading, ready, missing; a missing one doesn't keep the story waiting, and `readyPhoto` is undefined; a project without photos asks for nothing and is ready as before
  - `photo-files.test.ts` (create): every file in `public/photos` has a name that fits `PHOTO_FILE`, at most 400 KB, and an entry in `SOURCES.md`; every photo named in `scripts/*.script.json` is there
  - `map-stage.test.ts`: a quiet country draws no picture; a lit one has fill, picture, border in this order, with the quiet land as its fill; half lit, half as strong; a missing file gives the markup of a country without a photo; a story without photos has the same markup as before
  - `tilted-path.test.ts`: `boxOnFrame` at 0° is the flat box; at 45° it holds all points of the outline; cut at the near edge it has no number that is not finite. `tilted-stage.test.ts`: just above 0° the picture lies where it lies at 0°, within 0.5 px; on a raised country it is on the top, and the sides keep their tone
- Look, with a throw-away script: Switzerland flat at a highlight of 0, 0.25, 0.5 and 1; in a corner; tilted 45°; raised; France at 45° close up; with `alps.jpg` and with a plain white picture as the worst case. If a name can't be read on white on one stage, raise `PHOTO.veil` to 0.3 and say so in Deviations. If a rim shows at the coast, draw the border of a lit photo all around
- Acceptance: no jump at the start of the tilt; no rim; no empty strip · Parallel: no

### [x] MP5.2c Demos `uc-map-008` and `map-photo`
- Files: `apps/story/scripts/uc-map-008.script.json` (the lines of the case; regions as `uc-map-003`, `CH` with `alps.jpg`; `zoom` with `others: "fade"`), `map-photo.script.json` (Switzerland: `zoom`, `back`, `highlight`, `tilt`, `highlight` with `raise: "even"`, `zoom`, `back`, `tilt` to 0, to the corner, `swap` for France in its colour), `packages/story-core/src/__tests__/acceptance/demo-scripts.ts` (the first one; the common criteria run over it)
- Look: every still, the moves at 0.25, 0.5 and 0.75, the stage dark and light; the drift as a film over 10 s; the name on the photo in both
- Frame rate: the zoom, the drift after it, and the moves of `map-photo`. The trial gave the same rate with and without a photo ([below](#the-trial)). Under 55: take a picture of 1200 px width; still under: note the figures and go on
- Acceptance: `crowdedSnapshots` and `motionIssues` are empty for both; frame rate · Parallel: no

### [x] MP5.3a Build: the states of Germany
- Files in `packages/story-maps/`: `scripts/build/parts.ts` (`cantons.ts` renamed: `partShapes(value: unknown, country: string): SourceShape[]`, `country` by `adm0_a3`), `scripts/build/config.ts` (`MapSource` gets `laender`; `DE_LAENDER`, as above), `scripts/build-maps.ts` (reads the file once for both countries), `src/index.ts` (`FILES`), generated files `de/laender`, `SOURCES.md` (names, the three settings by hand, the islands, the fit of the outline); `packages/story-core/src/maps/index.ts` (one import, one entry), `maps/generated/de/laender.index.json`
- Tests: `build-map.test.ts`: the new name; shapes of two countries from one file; a missing state stops the build with its name. `laender.test.ts` (create, as `cantons.test.ts`; what both need moves to a helper in `__tests__`): 16 regions; Munich, Stuttgart, Berlin, Potsdam, Bremen, Bremerhaven, Hamburg, Wiesbaden, Schwerin, Hanover, Düsseldorf, Mainz, Saarbrücken, Dresden, Magdeburg, Kiel, Erfurt lie on their state and on no other; `land` is empty; `place` is exact; the outline without pieces under 4 square units of `western-europe`: 99% of the corners within 0.17 units, all within 1 unit (3 px); Brandenburg's name is not on Berlin
- Acceptance: `build:maps --check`; all other generated files unchanged; every limit holds; byte-identical. When figures are far from those in this plan, stop and report · Parallel: yes, beside MP5.2a and MP5.2b (both touch no file of this step)

### [x] MP5.3b Data set, demo, criteria for Germany
- Files: `packages/story-core/src/fixtures/data-sets/sales-by-state.json` and its entry in `index.ts`; `apps/story/scripts/map-states.script.json`: Europe → `highlight` Germany ("Germany is our largest market.") → `open` into the states → all states by revenue with a `legend` at `bottom-left`, `label: "none"` → North Rhine-Westphalia, Bavaria and Baden-Württemberg with names ("Most of it comes from three states.") → Berlin, Hamburg and Bremen with names, `others: "dim"` ("And the three city states.") → `back`; `use-cases/maps.md` (variant of 007), `use-cases/acceptance/maps.md` (AC-MAP-007-15 to -20)
- Tests: `data-sets.test.ts` (16 rows, names and codes of the map, the sum of 412, one `null`, one 0); `acceptance/maps-regions.test.ts`: one test for each of AC-MAP-007-15 to -18, with its ID in its name, figures from the data set, 60 moments per move
- Look: the opening at 0, 0.3, 0.5, 0.7 and 1 (outline, islands); the coloured states, also in greyscale; the three city states, dark and light. A name that looks wrong gets an `anchor` in the config, with a comment
- Frame rate: the opening and the way back
- Acceptance: both lints are empty for the demo; the checker has 0 errors · Parallel: no

### [x] MP5.4 Tests per criterion, case `Supported`, docs
- Files: `packages/story-core/src/__tests__/acceptance/maps-photo.test.ts` (create): AC-MAP-008-1 to -10, each ID in the name of a test. Row 8 compares five variants with and without the photo, at all stills and 60 moments per move
- *Eye* criteria 008-11 to -14 and 007-19, -20: both stages, "Play all", step by step and by jumping. Answers into [Eye criteria](#eye-criteria). Play `uc-map-003`, `-007`, `-009` and `-010` once more: unchanged
- Docs: `use-cases/maps.md` (008 `Supported`, `Demo`, `Gaps` → variants not built: a photo for a country that is first shown in colour), index; `maps.md` (a photo in a country: an example, folder, size, licence rule, missing file, drift; the states of Germany; it leaves "Not built yet"); `motion-verbs.md` only where it lists the fields of a region; `roadmap.md` (MP5); ADR-004 (the photo as paint of a region; drift from the time of the story; file names only; `de/laender`; `fr/regions` not built); root `AGENTS.md` (feature map); this file. The master plan's status is the lead's
- Acceptance: `pnpm check`; checker with 0 errors
- Commit: `docs(story): photos in countries are supported (MP5.4)` · Parallel: no

## Eye criteria

Looked at by the agent on 2026-12-14, at 1920 × 1080, on the dark and the light stage. **The product owner's own test is open.**

- **Stills:** every key picture of the three demos, reached by jumping; also the first picture after a jump into the middle of a move.
- **Films:** each demo played in the script lab in a headless Chrome with "Play all", on both stages, and the moves once more step by step. Each film was also searched for single pictures that differ from both their neighbours: none.
- **What this can't show:** how calm the drift feels to a person, and a real projector.

| ID | Result | Reason |
|---|---|---|
| AC-MAP-008-11 | Yes | Sky, snowy peaks, forest and lake are there at once. Sharp close up, proportions as in the file, the edge is the border. No picture of either film has the country's blue in it |
| AC-MAP-008-12 | Yes | "Switzerland" stands half on the snow and half on the forest, and reads on both stages. It also reads on a purely white test photo, the worst case, only less well |
| AC-MAP-008-13 | Yes | 5 to 7 px a second, measured every 0.15 s: even, without a step, also from one line to the next |
| AC-MAP-008-14 | Yes | Upright at every angle, also on raised Switzerland and on France at 45°. No empty strip at the border |
| AC-MAP-007-19 | Yes | Single lines at every moment of the opening and the way back. Borkum, Juist and a few more islands fade in |
| AC-MAP-007-20 | Yes | The three stand out from the states around them. "Berlin" and "Hamburg" lie over their city, "Bremen" under its own |

In greyscale, the four steps of the states and the lines of "no data" can be told apart on both stages.

**Earlier maps:** all 23 earlier map demos (`uc-map-003`, `-007`, `-009` and `-010` among them) were drawn by the player before and after MP5, in the middle and at the end of each of their 107 moves, dark and light. The 428 pairs are the same. In one run eleven pictures of `uc-map-004` differed by 1 of 255 in the paint of the cards; their markup is the same, and in four more runs at most one did.

**Pictures a second** (median of five runs, without a limit, 1920 × 1080; the goal is 55):

| Demo | Moves | Standing still, with the drift |
|---|---|---|
| `uc-map-008` | Into Switzerland 92, back 73 | 152 |
| `map-photo` | 72 (the tilt) and more | 209 and more |
| `map-states` | **Germany opens: 54 to 67 in nine measurements. Back: 54 and 57** | no photo |

Germany's opening is at the goal, not above it: two large maps are painted at once (the cantons' opening: 91). Our own code needs under 2 ms of each picture; the rest is the browser's painting.

## The trial

Done while planning, on pages of its own outside the repository: fine outlines, Chrome without a frame limit, 1920 × 1080, a picture of 1600 × 1000, median of 5 runs. Not the real player.

| Frames a second | Colour | Photo |
|---|---|---|
| Zoom into Switzerland, France, Germany (1.8 s) | 116, 120, 112 | 120, 109, 117 |
| Close up, photo drifting | nothing moves | 182, 402, 474 |

So a photo costs nothing that can be measured. The names and islands of Germany were looked at in the same way.

## Risks and edge cases

| Risk | Handling |
|---|---|
| A photo is not decoded yet after a seek, so the country flashes grey | The player waits for `decode()` and keeps the `Image` |
| A very bright photo behind a name | 20% black and a dark edge; looked at with a white picture |
| The outline cuts off what matters in a photo | Said under "Avoid"; no crop setting in this phase |
| The photo travels with the country into a corner and shows little there (260 × 200 px) | Fine for a landscape; looked at in MP5.2c |
| Somebody commits a photo without the right to do so | The note in `SOURCES.md` is tested, its truth is not. Reviewers look at it |
| Two maps of different countries have the same code (`BE`: Belgium, Bern, Berlin) | As today: an id has the name of its map in front |
| MP4 is not merged when this phase starts, or `origin/dev` has moved | Cut the branch from `dev` after MP4; run byte-identical against that state |

## Deviations from the master plan

1. **The second country is Germany** (blocking question 1): option A, as recommended there.
2. **Seven commits instead of three steps.** MP5.2 becomes 5.2a–c, MP5.3 becomes 5.3a–b, and MP5.4 has the tests per criterion and the docs. The scope stays.
3. **No stop at MP5.1 ⏸,** by the product owner's decision of 2026-12-13. The case is `Defined (AI, …)` until it is accepted.
4. **The photo of the demo is a painted landscape, not a photograph.** The repository has none, and a download needs a yes. Any photo works the same way.
5. **UC-MAP-007 gets six criteria** (15 to 20) for the states of Germany. They are additions; the accepted rows stay as they are.
6. **Implementer: opus for MP5.2b** (three ways of drawing, no jump between them), sonnet for the rest.

Found while building:

- MP5.2a: a `photo` with a `value` is checked on every map, also on one without a scale, and only that mistake is then reported.
- MP5.2a: the throw-away check ran 6,000 random chains of 3 to 11 steps (42,000 steps, 9,400 pictures with a photo that shows), each with and without photos on Switzerland and France, on flat, tilted and raised maps. Every still, every move, every refusal and 4 moments of every segment were the same. It also found one thing that is older: when two maps show at once, with four countries raised on the lower and two more on the upper one, the limit of five is found by the check of the whole project and not by `highlight`, so the message names the still and not the step. Left as it is.
- MP5.2b: the demo picture is not the plan's drawing in columns but a small landscape in relief, with light and shadow, reckoned by the same kind of page. It looked like a drawing before, and case 008 speaks of a photo.
- MP5.2b: the tests of the photo in the outline are in a file of their own, `photo-stage.test.ts`, with a stand-in for `Image` in `photo-helpers.ts`; `map-stage.test.ts` is long enough. The sources are in `apps/story/scripts/photos/SOURCES.md`, beside the page that paints `alps.jpg`.
- MP5.2b: a plain white picture was the worst case for a name. It can be read on both stages, so `PHOTO.veil` stays at 0.2. No rim shows along the coast of France, so only the borders are drawn over a photo in a close story, as without one.
- MP5.2c: frames a second, median of 5 runs (Chrome without a frame limit, 1920 × 1080): `uc-map-008` zoom 92, drift 152, back 73; the slowest move of `map-photo` is the tilt with 72, its drift runs at 209 and more. The drift was measured in pictures 0.15 s apart: 5 to 7 px a second, without a step. So the photo stays at 1600 px.
- MP5.3a: every figure of the build is as in this plan: index 8.8 KB, coarse 60 KB, fine 145 KB, `place` exact at (792.8, 247.5), 651.1 × 366.2. The world, Western Europe and the cantons did not change.
- MP5.3a: `generated.test.ts` wants land over most of the height of a region. Bremen is let off, as Oceania is: it is two cities with Lower Saxony between them.
- MP5.3b: frames a second of the opening of Germany straight from the whole map, medians of 4 to 7 runs in nine measurements: 54 to 67; the way back 54 and 57. So it is at the goal of 55 and not well above it (the cantons, which open from close up: 91). Our own code takes under 2 ms of a frame; the rest is the browser painting. Left as it is.
- MP5.3b: no anchor lets the names of North Rhine-Westphalia and Baden-Württemberg lie wholly on their land by the engine's estimate (six and four places were tried). So on a light stage they are dark with a light edge, as the names of some cantons are, and not white as Bavaria.
- MP5.3b: AC-MAP-007-17 measures the words of each line and not the boxes of the names, which are wider. With a hyphen in the name the browser also breaks there ("Mecklenburg-", "Western Pomerania"), which the engine's estimate does not know; on this map it makes no difference to a size.
- **MP5.4: the player's half of AC-MAP-008-10 (a missing file)** is in `photo-stage.test.ts`, as the engine never sees the file. The acceptance test checks the engine's half under the same ID.
- **MP5.4, fault of 5.2a:** a map whose only value is at the country with the photo was refused with "a colour scale needs at least 3 different values". Now the real reason comes first (`PHOTO_WITH_VALUE_ISSUE`, one text for the script and the project).
- **MP5.4: random chains once more,** with the states of Germany, their opening and a photo in Germany: 4,500 chains, 31,439 steps, no fault and no difference with and without the photos.
- **MP5.4: `motion-verbs.md` is unchanged,** as it does not list the fields of a region. They are in `maps.md` and `vocabulary-and-theme.md`.

## Review

### Round 1 (2026-12-14, MP5.fix)

Nothing blocking. One wish of the product owner and seven nits, all fixed. MP5 is done; the product owner's own test is open.

| Finding | Fixed |
|---|---|
| Wish: names on strong colours are white on a light stage. "North Rhine-Westphalia" was dark, as the engine took "Rhine-Westphalia" for one word | The name of a region may break after a hyphen between two letters, as in a browser (`splitName`). Only names of regions: other texts keep their measured widths. One word with a hyphen breaks only to become larger, so "Basel-Landschaft" and all earlier demos are as before. "Baden-Württemberg", "Rhineland-Palatinate" and "Schleswig-Holstein" take two lines, the first and the last in larger type |
| N1 The README had no states, and photos as "to come" | Row *Maps* |
| N2 A photo country on a map coloured by value was told to take a value, which is refused next to a photo | It is told to take a `tone` |
| N3 With figures, also hidden ones, the labels of five pairs of states covered each other | New places for six states (`SOURCES.md`). All 16 names with figures up to "88 M" stand clear; a test holds that |
| N4 A photo that never answers kept the story waiting | Missing after 8 s. If it comes later, it shows |
| N5 When does a file added later show? | After a reload (`maps.md`) |
| N6 The test of the photos that demos name passed without any | It wants at least one |
| N7 Two neighbouring photos in a zoom with `others: "keep"` | Under "Avoid" of UC-MAP-008 |

## For the product owner's test

Play these in `/lab?script=`, with "Play all" and step by step:

| Demo | What to look at |
|---|---|
| `uc-map-008` | The landscape comes while the camera goes to Switzerland, and drifts while the line is spoken |
| `map-photo` | The same photo on the tilted map, on raised Switzerland and in the corner; then France takes its place |
| `map-states` | Germany opens into its states straight from the map of Europe; revenue by state; the three city states; back |
| `uc-map-003`, `uc-map-007`, `uc-map-009`, `uc-map-010` | Look as before |

To try a photo of your own: put a JPEG of about 1600 px width into `apps/story/public/photos/` with a name such as `my-photo.jpg`, and write `"photo": "my-photo.jpg"` at the country in `uc-map-008`. Don't commit it unless you may publish it.

Decided as recommended. Each is a small change if you want it otherwise, except where it says more.

| Where | Chosen | Other ways |
|---|---|---|
| Case 008 and its 14 criteria, six more for 007 | As written here | Your changes; then `Defined (PM, …)` |
| Picture of the demo | A landscape painted by a page of ours: no licence question | A real photo of yours or a free one (CC0); the download needs your yes |
| When the photo shows | Whenever the country is lit | First the colour, then the photo in a step of its own. **More work:** a new value in every verb |
| A country coloured by value | Can't have a photo too, as the photo hides the colour | Photo only after a zoom; the same extra work |
| Drift | One round in 40 s, about 5 to 9 px a second close up | Slower, faster, none; or a slow zoom into the photo |
| Photo at a stop in "step by step" | Stands still, as the story does | It drifts on. **More work:** a clock of its own, against the rule that a picture depends only on the time |
| Photo under a name | 20% darker, white name with a dark edge | Darker, calmer; or only a shadow around the name |
| On the tilted map | The photo stays upright, like a window | It lies down with the map, and looks squeezed |
| Missing file | The country shows its colour, and the story plays | A message, and the story waits |
| Names of the states | English, as the cantons | German, for all or with `"name"` for one |
| Berlin, Hamburg, Bremen | Name on Berlin and Hamburg, under Bremen | All three under; they would stand on Brandenburg and Lower Saxony |
| Names on strong colours, light stage | White, as you decided: "North Rhine-Westphalia" and "Bavaria" on the darkest step. "Baden-Württemberg" is one step paler, and dark reads better there | White on that step too: less contrast |
| Small islands | Appear when Germany opens | Left out, as on the map of Europe |
| France | Not built | `fr/regions` as a step of its own; it needs rules for the overseas regions |
