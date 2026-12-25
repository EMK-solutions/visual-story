# Feature: Motion verbs

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

Motion verbs are the vocabulary an authoring agent uses to write a story without coordinates. A verb is one thing the audience **sees happen while one sentence is spoken**: a list grows, an item is explained by its parts, a diagram reshapes, the camera zooms into a part, the story moves on to one child, or the camera travels to new canvas. The agent names elements, shapes and directions. The engine computes every box and camera window, following the camera rules in [competitive analysis §8](../../product-summary/competitive-analysis.md#8-canvas-and-continuity-tools): 16:9, no rotation, and at most 4× zoom per move (8× into a country of a map).

The agent writes a **story script**. `compileScript` turns it into an ordinary project that passes `validateProject`, and the player plays that project the same way as a hand-written one. The script is authoring input and is not stored on the project. The schema does not change.

A script may carry an **authoring trace** that playback ignores: `intent` (the user's request) at the top, and `why` on any step (why that verb was chosen). Both are optional strings, so variants of one intent can be compared and reviewed.

## The vocabulary

A step names its target. Any element a step does not name **holds** its box. That is the continuity rule: nothing cuts unless a verb says so. The exception is `place`, which describes the whole picture: an element it does not list leaves, unless `others` says `keep` or `dim`.

| Target kind | Meaning | Verbs |
|---|---|---|
| Group (a list of element ids) | Arranged together as one shape: `row`, `column`, `grid`, or `cycle` | `grow`, `reshape`, the `enter` group of `travel`, the `reveal` group of `zoom`, the `children` of `explain` |
| One element | The focus of the step | `zoom` (`into`), `focus` (`on`), `explain` (`main`), the `around` hub of a `reshape` cycle |
| The view | Where the audience looks: the camera, not elements | `travel`, `zoom`, `focus` with `mode: travel` |

| Verb | The user would say | What the audience sees | Beats |
|---|---|---|---|
| `start` | "Open on our goal" | The first elements, laid out in the frame. `typing` (also on `travel`): a text is typed in, letter by letter, while the line is spoken | 1 |
| `grow` | "List three risks, one at a time" | Members join a row, column or grid. Earlier members slide over so the shape stays centred. Only the last beat is a key snapshot unless `keys: 'each'`. `clear: true` starts on a clear view: the rest fades and the view returns to frame scale (a list that opens a scene) | 1 per member |
| `reshape` | "Show that these form a loop around the goal" | The same elements travel, on arcs, into a new shape. The hub stays put. `area` re-forms them in one part of the view (`top` frees the bottom for what comes next) | 1 |
| `explain` | "Show what the platform is made of" | Children appear next to a main item, by default emerging from it with a line from it to each one: on a ring `around` it, in a column `right`/`left`, a row `below`/`above`, split to both `sides` or both `ends`, or in `columns` under it (`split` children in the first column). `mainAt` first moves the main item to the centre or an edge of the view (main in the left column, children on the right, and so on). The ring is an ellipse that fits the view; entering children shrink a little rather than the camera zooming out. Only the last beat is a key snapshot unless `keys: 'each'`. `settleFirst`: when `mainAt` moves the main item, it moves there alone first, in a short silent interim snapshot | 1 per child, or 1 with `together` |
| `focus` | "Now let's go into payments" | One element becomes the **header** (top band), **rail** (left column) or **center** of a fresh picture; everything else leaves (scatters outward by default) and lines retract first. `mode: travel` does it in a new view next to this one | 1 |
| `zoom` | "Zoom into the chart, show the numbers, then come back" | The camera zooms into one element. Nothing is re-laid. Neighbours fade, detail fades in below it once the camera lands, and an optional return goes back to the picture the audience left. Formerly `drill`, which scripts may still use. `fill` makes room for a whole picture instead: the element fills that share of the view (see [Camera moves between pictures](#camera-moves-between-pictures)) | 1, or 2 with `return` |
| `back` | "And back to the whole picture" | The camera returns to the picture before the latest `zoom` or `travel`, with other steps in between; two nested zooms take two. The same still shows again, without a `line` for 1.5 s in silence (or `rest` seconds); with `copy` it is a silent still that looks the same, for a `place` that changes something in it | 1, or 0 with `copy` |
| `boxes` | "Frontend holds the web and mobile apps; next to it, the backend" | A row of titled boxes (groups) side by side in the free space. New boxes enter; one box (`fill`) gains its children one per beat. A box's `room` sets its size: `shown` (title plus the children shown so far, so it grows, and a box with none reads as a text box) or `all` (room kept for every child: a container). The row shares one scale, so it shrinks to make room rather than the camera pulling back. `header` moves the snapshot's title to the top first. A box that enters with children first shows alone in a short silent interim snapshot | 1 per child, else 1 |
| `regroup` | "Together, they make one library" | Many cards at once keep one part (the icon, unless `keep` names another); their frames and labels fade and the kept parts gather into a shape (`arrange`, a ring by default) in the free space, with an optional `hub` entering its centre (a hub with an icon shows the icon above its label, with no card). Other elements stay; `drop` sends some away | 1 |
| `decompose` | "Let's open the EU launch" | The kept parts of a card or group (its icon and title, say) fly out and grow into the header, rail or centre, keeping their arrangement; the rest of the card and everything else leaves | 1 |
| `count` | "We reached 2.4 million users" | A big number counts from the value it shows to the new one; nothing moves | 1 |
| `connect` | "Both apps call the API" | Lines draw on between elements already on screen; nothing moves. A connector named here waits for this beat instead of drawing as soon as both ends show | 1 |
| `highlight` | "We started in France, then Germany" | Countries of a map light up in their own colour, together; nothing moves. `on` names regions (or markers) of one map, or the map for all its regions. Earlier ones stay lit, or step back with `others: 'dim'`. Details: [`highlight` on a map](#highlight-on-a-map) | 1 |
| `mark` | "We have five offices" | Markers drop onto their map one after the other, each with its name; nothing else moves. `markers` names them in the order they appear, or the map for all its markers. Details: [`mark` on a map](#mark-on-a-map) | 1 |
| `swap` | "Germany is larger, but less profitable" | Another country takes the place of the one [in the corner](#the-next-country), and the numbers count to its values | 1 |
| `open` | "Let's look at it canton by canton" | A country of a map [opens into the map of its parts](#open-a-region), while the camera goes closer | 1 |
| `tilt` | "Let's take a closer look" | The map [tips back](#tilt-a-map), as if it lay on a table; names stay upright | 1 |
| `recompose` | "Back to all three" | The parts fly back into their card, and the picture where the card last stood returns | 1 |
| `place` | "Sales on the left, support and billing on the right" | A whole picture at once: a title region and a body region (`center`, `row`, `column`, `columns`, `grid`, `sidebar`, `ring`). Every box is computed once; the motion comes from comparing the picture with what is on screen. Listed elements that are on screen move (and may change look), new ones enter, the rest leave, stay (`keep`) or dim (`dim`). The camera never moves. `stay` keeps single elements while the others leave. Details: [`place`: the whole picture](#place-the-whole-picture) | 1 per new body item (a child inside a box counts), else 1 |
| `travel` | "Now let's talk about the team" | The camera pans to empty canvas next to the view, and new elements rise or fade in there. `keep` widens the view to hold elements that must stay visible; `drop` lists elements left behind that leave with an exit. `carry` takes elements along at their place on the frame, without widening the view | 1 |

<a id="a-picture-that-stays"></a>**A picture that stays while the speech goes on.** A line break in a spoken line (`line`, each of `lines`, `opening`, and the line of `start` and of a `return`) starts a further speech segment. The verb shows what it shows during the first segment; while the others are said, nothing moves. Only ambient motion goes on: the flowing dashes of a connector and the slow drift of a photo in a country. A line with breaks is still one line, so the number of lines a verb asks for stays the same. Blank rows count for nothing. Every segment has its own time on the voice.

```json
{ "verb": "place", "picture": { "body": { "layout": "center", "items": ["checkout"] } }, "lines": ["The new checkout had the biggest effect.\nBefore, one in three customers left without paying.\nNow it is one in five."] }
```

**Fade first.** `zoom`, `focus`, `decompose` and `regroup` take `fadeFirst: true`: the elements that will leave fade out where they stand, as a silent interim snapshot (0.6 s fade, 0.4 s hold), and only then does the main move start. The audience sees what stays, alone, before it moves. A spec's `via: zoom into` uses `fill` instead, which fades the others inside the move, and `place` has its own fade still (below); scripts leave it off unless they ask (`verbs/fade-first.ts`).

**`regroup` sizes.** The ring is a flatter ellipse in a wide free space, with less room around each bare icon than around a card. A hub with an icon is sized so its icon is 1.3 times an icon on the ring. `scale` grows the icons and the hub; the ring and hub then shrink together until they fit the free space.

<a id="camera-moves-between-pictures"></a>**Camera moves between pictures.** A storyboard spec combines a camera move with a `place` after it. A script-writing model does not get these fields (`agentScriptSchema`).

- `zoom` with `fill: 0.5`: the element fills half the width or height of the view; the view never gets wider, and at most 4× closer. With `fadeFirst` the others fade in the first 40% of the same move, not in a still of their own.
- `carry` (`zoom`, `travel`; `verbs/carry.ts`): these elements keep their place on the frame. Their boxes are mapped from window to window, with the hidden card around an icon that stands alone, and the move uses the ease `glide` (size and position on one curve, like the camera). A `zoom` lands its element beside what it carries, not under it.
- `zoom` and `travel` without `line` are silent and hold 0 s; the next step speaks.
- `back` (`verbs/back.ts`) also restores the room, the shape and the missing children of every box. An element that only one of the two pictures has gets a hidden state in the other, where it stands, so it fades in place. Earlier stills only ever gain hidden states. A number that counted after the `zoom` or `travel` shows its earlier value again there, and keeps it on that still whatever comes next.
- `place` with `lines: []` is silent, for a picture that brings nothing new; it rests for `rest` seconds (1.5). When a picture brings nothing but two or more new lines, with a spoken `line` or without, they draw one after another, in the order of the items; beside any other change, new lines draw together at the end of the move.
- `place` with `pace: 'quick'` follows a silent camera move: a 0.3 s fade where one is needed, then one 1.1 s beat in which the picture rearranges and the first new item comes in. With a camera move of 1.1 s the first word comes after at most about 2.5 s. `opening` is a line spoken before the body items come, over the title and `main`: after a `travel` to empty space it keeps the audience from looking at nothing.
- `place` with `pace: 'steady'` follows another picture in the same view; every in-place key snapshot of a storyboard spec after the first uses it. The stills before the first word have no hold, and the first word comes within 2.5 s. When nothing on screen stays, there is no settle still: the new picture comes in during one 1.5 s move while the old one fades, never both readable, with about 0.2 s of nothing between them. Elements that would pass through each other (two boxes that swap sides) do not: as few as needed fade where they are and appear at their new places, the others move. Without `pace` the timings are the older, slower ones.
- `place` with `titleSize: 'new'` sizes the title as a new one, not as large as the zoom made it. A box that shows as its `title` or `icon` may stand next to its own children. `asList` names listed texts that are drawn at the size of a line in a list, although other pictures show them large. `asText` names listed cards in the form `title` that are as large as a text of their own.

Demo: *Camera moves* in the story player (`cameraMovesStory`).

<a id="highlight-on-a-map"></a>**`highlight` on a map.** The map, its regions and the camera stay as they are. Only how strongly a region shows its colour, how faint the map is, and which labels show change, in one move of 1 s. All regions a step names start together, each with its label. An authoring model does not get this step (`agentScriptSchema`).

| `others` | Regions lit before | Their labels | Map |
|---|---|---|---|
| `keep` (default) | full strength, also those that had stepped back | stay, at full opacity | normal (`dim` 0) |
| `dim` | step back (`highlight` 0.35); quiet regions stay quiet | names at half opacity, figures hidden until a step asks for them again | dimmed (`dim` 0.55) |

| `label` | What appears with the named regions |
|---|---|
| `name` (default) | the name |
| `figure` | name and figure; every named region needs a `figure` |
| `none` | nothing; labels that show already stay |

`legend` names a legend of this map, which fades in with the step in a corner of the view: `legendAt` is `bottom-left` (default), `bottom-right`, `top-left` or `top-right`. It stays for the steps after. `values` sets numbers that are on screen (`{ "revenue": 412 }`): they count to their new values while the countries light up, and the move then takes 1.6 s. To colour a map by value, give the regions a `value` ([map](./vocabulary-and-theme.md)) and light the whole map: `{ "verb": "highlight", "on": ["europe"], "label": "none", "legend": "legend", "line": "This is our revenue by country." }`.

**Markers in `highlight`:** `on` may name markers that show already, alone or with regions. Naming the map still means its regions. Regions and the map follow the first table, also when the step names only markers.

| | Size | Opacity of the dot and its name | Figure |
|---|---|---|---|
| Named | 1.6 times, around the city | 1 | appears with `label: 'figure'` |
| Others, `keep` | as they are | 1 | stays |
| Others, `dim` | normal | 0.5 | hidden until a step asks for it again |

With markers on the map the default ease is `glide`, so a growing dot stays exactly on its city.

**How many names at once:** three or fewer is best, five the most; a two-letter name (`names: 'code'` on the map or a region) counts half, the name of a marker counts in full, and names that have stepped back don't count. Use `label: 'none'` for countries you light but don't talk about. More is advice, not an error: [How many names at once](./maps.md#how-many-names-at-once).

Every other verb keeps the look of the map, and `back` and `return` go on from the picture they show. A map that was taken out of the picture and that a later `place` brings back starts quiet, without names or figures. The step refuses an id that is not a region, a marker or a map, a marker that does not show yet, regions of two maps, a map that is not on screen or has no regions, a legend of another map or one that shows already, and an unknown field. Colours: `regionPaint`, `regionFill` and `scaleColors` in `packages/story-core/src/maps/`.

<a id="mark-on-a-map"></a>**`mark` on a map.** Markers fall 40 px onto their place and their labels fade in with them. The map and the camera stay as they are. An authoring model does not get this step.

```json
{ "verb": "mark", "markers": ["europe"], "line": "We have five offices." }
```

- `markers`: markers of one map in the order they appear, or the map for all its markers in their own order. A later `mark` adds to what shows.
- `label`: `name` (default), `figure` (name and figure; every named marker needs one) or `none`.
- `together: true` brings them in at once, in 0.8 s. Otherwise the move takes 0.5 s and 0.3 s per marker, at most 2.4 s. `seconds` and `ease` (`settle`) can be set.
- It refuses an id that is neither a marker nor a map, markers of two maps, a map that is not on screen or has no markers, a marker that shows already, and a missing figure.

Every other verb keeps the markers as they are, also how faint they are; `back` brings back the size and strength they had. A marker and its labels can't leave their map: a verb that would move them says so.

<a id="zoom-into-a-region"></a>**`zoom` into a country of a map.** The camera goes close to a country in its place on a map that shows. An authoring model does not get `others`, `label`, `fill`, `revealAt` and `carry`. In a script, `drill` takes the same fields.

```json
{ "verb": "zoom", "into": "europe-ch", "line": "Let's look at Switzerland." }
```

| `others` | The country | The map and its other countries | Markers of other countries, and other elements |
|---|---|---|---|
| `clear` (default in one half of the view) | full strength, with its label | as clear as on the whole map, all quiet, their names hidden | gone |
| `dim` (default in the whole view) | the same | stepped back (`dim` 0.7), their names hidden | gone |
| `faint` | the same | fainter (`dim` 0.8) | gone |
| `fade` | the same | nearly gone (`dim` 0.92) | gone |
| `keep` | as it was | as they were | as they were: only the camera moves |

- [Which level when](./maps.md#how-much-of-the-map-stays-in-a-zoom). The other countries of the story always look like the land around them.
- <a id="zoom-raises-the-country"></a>**The country rises** (`raise: "even"`, the default): a flat map tips back by 40° in the same move, and a tilted one keeps its tilt. The map lies flat again when the close view ends: with `back`, with `open`, and when `place` with `mapAt` shows the whole map. It stays tipped back when a step asked for the tilt (`tilt`).
  - Flat instead: `"raise": "none"`, or `"tilt": 0`. With a tilt under 20° or with `keep` nothing rises either.
  - Where the map can't be tipped back (it is part of a group, or the view is wider than the map), the zoom lands on a flat one.
- `fill`: the share of the view the country fills, in its width or its height. Omitted: 0.5. The map is drawn at most 8 times as wide as the frame, and a move comes at most 8× closer, so Luxembourg fills only about a quarter. The view may also get wider, so a story can go from Switzerland to France.
- The view stays inside the map, so a country at its edge (Portugal) may stand off centre. Not with `carry`, where the country lands beside what is carried.
- `label`: `name` (default), `figure` or `none`. A label that shows already stays. Not with `keep`.
- The move takes 1.8 s (`seconds`) on the curve `glide`, also back with `return`. `back` takes as long as the zoom did. Markers keep their size and stay on their city.
- Except with `keep`, the land, the other countries, the other markers and all their names go in the first 40% of the way, and the name of the country comes in the last 40%. On the way back the name goes in the first 40%, and the markers come back with the land.
- [Which country a marker belongs to](./maps.md#places-as-markers): the smallest one whose box holds it, or its own `country`. So Brussels and Zurich go when the camera goes into France, whose box holds them both.
- `back` and `return` show the earlier picture exactly. After a `highlight` or another zoom, the rest of the map is no longer faint.
- `reveal`: one to three numbers (`stat`) beside the country, in a column on its `right` (default) or `left` (`revealAt`). See below.
- Refused: `fadeFirst` (use `others`), `arrange`, `size` and the entrance fields; the map or a part of it in `carry`. A country that has left its map (`focus`, `decompose`) is zoomed like every other element.

**Numbers beside the country.** They come in the last 40% of the way and count up from 0 while the line is spoken, up to 60% of it. Without a `line` they show their value at once:

```json
{ "verb": "zoom", "into": "europe-ch", "reveal": ["revenue", "margin"], "line": "One of our smaller markets, but the most profitable." }
```

- The country and the column stand together in the middle of the view, 96 px apart, so the country itself is off centre. The country is as large as without numbers.
- Every number is as wide as the widest, and its type follows its box (`sizedBy: 'box'`, set by the verb). Beside a wide country the numbers get smaller; under half their size the verb refuses and asks for a smaller `fill`.
- Their colours: a `tone` on the number, as on every element ([example](./maps.md#how-much-of-the-map-stays-in-a-zoom)).
- `back`, `return` and a zoom into another country take them away. A later zoom may show the same number again; it comes up beside its new country.
- Refused: an element that is not a `stat`, is part of another element or shows already; one that showed in an earlier picture other than beside a country, as it would look different there; `carry`; `others: "keep"`.
- The demo is `uc-map-003` in the [script lab](#script-lab).

<a id="a-country-in-a-corner"></a>**`decompose` a country into a corner.** A country of a map travels to a corner of the frame and is the legend of the picture that follows. An authoring model does not get `into: "corner"` and `at`.

```json
{ "verb": "decompose", "from": "europe", "keep": ["europe-fr"], "into": "corner", "line": "Let's look at it in detail." }
{ "verb": "place", "picture": { "body": { "layout": "row", "items": ["revenue", "margin", "growth"] } }, "stay": ["europe-fr"], "counting": true, "lines": ["…", "…", "…"] }
```

- `at`: `top-left` (default), `top-right`, `bottom-right` or `bottom-left`. `keep` names exactly one country, on its map or in another corner.
- The country keeps its proportions and is as large as fits 260 × 200 px. Its name stands beside it, 40 px high ([`nameSize`](./maps.md#larger-or-smaller-names) changes that), also when it did not show before. Its figure does not show there.
- One movement of 1.6 s on the curve `glide`. The map and everything else fade in the first 45% of it.
- The camera shows the whole frame afterwards, also after a zoom. So `place` (with the country in `stay`) and `grow` have all the room, and keep clear of the country and its name in all four corners.
- After a zoom with `others: "fade"` the country is nearly alone already: the calmest start.
- `recompose` with the map brings back the picture that the country left, with its camera, also after other pictures in between. What stood beside the country goes in the first 45%, and the map comes in the last 55%.
- That picture is the one right before the corner, also after a `back`, after a zoom with `return`, and with `fadeFirst`. Every map comes back whole: a country that another took the place of in the corner is in its place again, which takes a silent still of 0.1 s before. So it is with `back`, `open` and `place`.
- When another map shows by then, such as the world after a `back`, `recompose` cross-fades the two maps.
- `place` close to a country has no room for a picture. Send the country to a corner first, or go `back`.

<a id="the-next-country"></a>**`swap`: the next country in the corner.** "Germany is larger, but less profitable." Another country takes the place of the one in the corner, and the numbers count to its values. Nothing else changes, so the eye can compare. An authoring model does not get this verb.

```json
{ "verb": "swap", "out": "europe-fr", "in": "europe-de", "values": { "revenue": 412, "margin": 18.2, "growth": 4.1 }, "line": "Germany is larger, but less profitable." }
```

- `out`: the country in the corner. `in`: a country that is not on screen, of the same map or another. `values`: new values of numbers on screen, as in `count`; a number that is left out keeps its value.
- It takes 2 s (`seconds`). One outline turns into the other within the first 0.7 s, in place; then the new name comes. The numbers count all the way. If the first country's own map is on screen, the country goes back to its place there instead.
- The new country has its own proportions and its name beside it, as if it had come there with `decompose`.
- The same way back with a second `swap`. `recompose` brings back the map as the first country left it, and the one in the corner travels to its place.
- For countries in a corner only; other elements are refused.

<a id="open-a-region"></a>**`open`: a country opens into its regions.** The map of the parts lies on the country from the start, and the camera comes closer until it fills the view. The country itself seems to split. An authoring model does not get this verb.

```json
{ "verb": "zoom", "into": "europe-ch", "others": "fade", "line": "Let's look at Switzerland." }
{ "verb": "open", "region": "europe-ch", "into": "cantons", "line": "We count our customers canton by canton." }
```

- `region`: a region in its place on a map on screen. `into`: a map element of the story that is not on screen; its map must lie on that region ([which maps do](./maps.md#built-in-maps)). Maps can be nested: one that was opened can be opened again in one of its regions.
- Afterwards the new map fills the view. Its regions are quiet, without names, and its markers wait, until `highlight` and `mark` ask for them. The map below stays around it, nearly gone (`dim` 0.92), but its names and markers are gone, and so is everything else on screen.
- It takes 1.8 s (`seconds`) on the curve `glide`. The country keeps its colour until its parts cover it (30 to 70% of the way), so it is never see-through.
- Where two maps have different projections, as the world and Western Europe, coasts don't lie on each other exactly. Then one map changes into the other while both are small and quiet, and the outer one goes. For a moment the inner map then stands alone on the stage, smaller than the view, so its sides fade wider there than on other maps. It takes 2.4 s.
- `back` closes the map again and shows the picture before. The regions of the inner map get quiet first.
- On the opened map `highlight` (also with a legend, which stands in a corner of the view), `mark`, `zoom` and `decompose` into a corner work as on every map. `place` and `grow` don't fit, as the view is narrow: send a region to a corner first, then the camera shows the whole frame again.
- `open` comes at most 8× closer. From the whole of Western Europe to the cantons is more, so `zoom` into Switzerland comes first.
- Refused, each with what to do instead: a region that is far away, has left its map or has no map of its parts; an `into` on screen already, or one that stood elsewhere in an earlier picture.

<a id="tilt-a-map"></a>**`tilt`: the map tips back.** The north goes away from the viewer and the south comes closer, so the map looks like a plane on a table. Names, markers and numbers stay upright and as large as they were. An authoring model does not get this verb.

```json
{ "verb": "tilt", "map": "europe", "line": "Let's take a closer look." }
{ "verb": "zoom", "into": "europe-de", "line": "Germany comes first." }
```

- Demos: `uc-map-009` (tip back, go to Germany and back), `map-tilt` (with a corner, offices and cantons), `map-tilt-zoom` (in one movement).
- `to`: 0 to 55 degrees. Omitted: 45. `0` lays the map flat again. It takes 1.6 s (`seconds`) on the curve `glide`, and nothing else changes: not the camera and no colour.
- In one movement with the camera: `{ "verb": "zoom", "into": "europe-ch", "tilt": 50, "line": "…" }`. `back` and `return` show the earlier picture with its own tilt.
- The tilt stays through `highlight`, `mark`, `zoom`, `open` and `swap`. `recompose` brings back the tilt of the picture that returns. One picture has one tilt, so maps that lie on each other tip together.
- `tilt` is no camera move, so `back` does not undo it.
- A region that leaves for a corner straightens on its way, and tips back when it returns. Titles, numbers and legends are not on the map and never tip.
- Only a map that fills the view is tipped back: at least 90% of its width, with the middle of the view on the map. A map that a step makes smaller, as `place` may do, lies flat there. So does a map in a view wider than itself, such as after a `zoom` into Oceania on the world. A map brought in anew is flat too.
- Refused, each with what to do instead: an element that is no map, is not on screen or is part of a group; a map that does not fill the view; the tilt it has already; `tilt` on a `zoom` into anything but a region in its place.

<a id="raised-countries"></a>**Countries rise out of a tilted map:** `raise` on `highlight`.

```json
{ "verb": "tilt", "map": "europe", "line": "Where did the money come from?" }
{ "verb": "highlight", "on": ["europe-de"], "label": "figure", "raise": "even", "line": "Germany brought in 412 million euros." }
```

| `raise` | The named countries |
|---|---|
| omitted | stay as high as they are |
| `even` | rise, all equally high: 18 px, or the `raiseHeight` of the map. The height says nothing about a number: show the figure for that |
| `none` | go down |

- Demos: `uc-map-010` (one by one), `map-top-markets` (the top three and the next two, in two colours).
- All raised countries of a map are equally high: `raiseHeight` (6 to 72 px) on the map sets another height for all of them. [What a height means](./maps.md#what-a-height-means).
- The map must be tipped back by at least 20°. At most five countries stand raised at once. `on` names countries only, not the map and no markers, and no other map may lie over them.
- A height is measured on the frame, so it stays the same when the camera comes closer. Names, figures and offices stand on top of their country.
- A country stays raised through `highlight` (also with `others: "dim"`), `mark` and a `zoom` into it. A `zoom` raises its country by itself ([how](#zoom-raises-the-country)). It goes down when it gets quiet, such as in a `zoom` into another country, when it opens into its parts, when the map is laid flatter than 20°, and on its way to a corner. `back`, `return` and `recompose` raise it again.

**`zoom` or `focus`?** `zoom` moves the *camera*: a peek at a part, usually followed by a return. `focus` moves the *elements*: the child takes the header or rail, the rest leaves, and the story continues about that child (its parts come in with `explain` or `grow` in the free space below or beside it). `focus` keeps the camera's scale, so the next cards read at the usual size.

### Entrances and exits

Every verb that brings elements in takes `enterFrom` and `enterStyle`; `focus` and `travel` (`drop`) take `exitTo` and `exitStyle` for elements that leave.

| Origin (`enterFrom` / `exitTo`) | Enter | Exit |
|---|---|---|
| `place` (default) | on its own cell | from its own cell |
| `left` `right` `top` `bottom` | slides in from past that edge of the view, keeping its row or column | slides out past that edge |
| `center` | grows out of the middle of the view | shrinks into the middle |
| an element id on screen | emerges from that element (default for `explain` children) | collapses into that element |

| Style | Enter (`enterStyle`) | Exit (`exitStyle`) |
|---|---|---|
| `fade` | appears | disappears |
| `rise` | comes up from below (default for `grow`, `travel`) | — |
| `pop` | grows from smaller (default for `explain`) | — |
| `slide` | moves in from its origin (default with a side) | moves out to its target (default with a side) |
| `shrink` | — | gets smaller |
| `scatter` | — | pushed away from the focus (default for `focus`) |

`entrance: rise | fade` is the older name of `enterStyle` and still works. `grow` also takes `from: <id>` as shorthand for `enterFrom`.

### Timing inside a move

A move has one clock, but each element can use only part of it: `Transition.timing` maps an element id to a `{ start, end }` window (fractions of the move). Verbs fill it so things happen in a readable order:

- a line whose end leaves **retracts** in `0–0.35` instead of fading; a new line **draws** in `0.6–1`, after its ends land;
- `explain` with `together` staggers the children and draws each line after its child;
- `focus` sends the others away in `0–0.45` and lands the focused element in `0.15–1`;
- `explain` with `mainAt` moves the main item in `0–0.45` before the children come out.

Lines run between the **edges** of the two boxes, on the line through their centres.

**What each verb writes.** Every beat holds a key snapshot.

- `zoom` also writes an interim *landing* still, crossed with `via`, so the detail appears after the camera has landed. Its snapshot is a sub-frame (`parentSnapshotId`) of the still it zooms from. Its `return` reuses that earlier snapshot rather than copying it.
- Entering elements get an entry box on the previous still (see [Entrances and exits](#entrances-and-exits)); leaving elements get an exit box on the new one, at opacity 0.
- A connector is drawn automatically once both of its ends are on screen, and it draws on from its start. When an end leaves, it retracts. `explain` adds its own connectors (`<main>--<child>`) unless `connect: false`.

**When a verb refuses.** It throws with the scene and step that caused it, for example `scenes.0.steps.1 (reshape): Unknown element "nobody"`, so an agent can fix that step. A verb refuses:

- an unknown id;
- `grow`/`travel`/`explain` on an element already on screen (`reshape` moves those);
- `zoom`, `focus`, or an `explain` main item that is not on screen; an element origin (`enterFrom: <id>`) that is not on screen;
- `explain` with a country in its place on a map that is tipped back, where it would stand upright;
- `explain` without one line per child (or `together` with one `line`);
- `reshape` on an element that has never been placed. An element a zoom faded counts as placed: `reshape` moves it and fades it back in;
- a move that would zoom more than 4×. A zoom clamps its own zoom to 4×, or to 8× into [a country of a map](#zoom-into-a-region).

## `place`: the whole picture

`place` does not name one thing to move. It describes the **picture** the audience should see (a title and a body) and works out the motion by comparing it with the current still. `compileStoryboardSpec` (`verbs/from-spec.ts`) compiles the [storyboard spec v2](./plans/key-snapshot-layouts/vocabulary.md) to it: one `place` step per key snapshot, so the spec's layouts, `title`, `widths`, `others` and `size` are the fields of this step in plain words ([spec guide](./storyboard-spec-guide.md)). It is not part of what a script-writing model may use (`agentScriptSchema` refuses it); a hand-written script may. The first step of a story may be a `place`: then the script has no `start`.

```json
{ "verb": "place",
  "picture": {
    "title": { "items": ["hero"] },
    "body": { "layout": "columns", "columns": [["sales"], ["support", "billing"]], "widths": [30, 70] },
    "as": { "sales": "icon" } },
  "others": "leave", "reveal": "one-by-one",
  "lines": ["Sales.", "Support.", "And billing."] }
```

Demo: `apps/story/scripts/place-layouts.script.json` (lab: `/lab?script=place-layouts`).

**Regions.** All numbers are for the 1920×1080 frame and scale with the camera window (`unit = camera.width / designWidth`). The side margin is 5% of the width. With a title, the title band runs from 7% to 23% of the height and the body from 27% to 93%; without one the body runs from 7% to 93%. Items in a title or in a track are 40 apart; items stacked in a column get a gap between 24 and 64. A text is never set below 20 px and an icon never below 48 px; a dimmed element has opacity 0.4, and a card, a number, a list or a box with a fill 0.55, as its words fade over the faded fill.

**A map in one half.** `"mapAt": "left"` or `"right"` moves the map on screen into that half and lays the picture out in the other one, in one movement ([Map and numbers side by side](./maps.md#map-and-numbers-side-by-side)). From then on `zoom`, `tilt`, `raise` and `open` move the map inside its half, and the camera stands still; `zoom` and `highlight` then take `values` (numbers count on) and `replace` (one element in the place of another). The whole frame must be in view, and the map is not listed in the picture. In a later `place`, the map in `stay` keeps its half. `start` takes `mapAt` too, not together with `area`.

**Layouts** (the body). Each region is its own grid or flex layout, measured once.

| Layout | Fields it reads | What it does |
|---|---|---|
| `center` | `items` (exactly one) | One item in the middle of the body |
| `row` | `items`, `widths` | One row, equal or `widths` percent tracks |
| `column` | `items`, `heights` | A stack; the block is centred, `heights` makes percent tracks |
| `columns` | `columns` (1 to 4), `widths` | Each column a stack, all starting at the same top; the tallest is centred |
| `grid` | `items` or `rows`, `gridColumns`, `at` | Equal cells; by item count by default (1, 2, 3, then 2 columns for 4, 3 for 5 to 6, 4 for 7 or more); `at` names cells (`top-left` and so on: only corners means 2×2, anything else 3×3), where a single item stands at the edges its cell names. `rows` of different lengths, without `widths` or `gridColumns`, each share out the whole width: a short row is centred, and its items have a scale of their own, so two items above four are larger |
| `sidebar` | `main`, `items` | `main` large in a left track of 25%, the items as a column in the right one; lines only with `connect: true` |
| `ring` | `main`, `items` | `main` is the hub, the items on a ring around it with a line each (`connect: false` leaves them out) |

Every layout also reads `size` or `scale` (the largest item scale, default 1) and `inside`. All items of a region share one scale, so peers are equal, except across tracks of unequal `widths`/`heights`: each track then gets its own (tracks within 1 point of each other count as equal, so 33, 33, 34 are thirds). `main` always has its own. A title keeps its box exactly from picture to picture: an item already on screen starts from its current size, a new one from its natural size times `title.scale`, and all shrink together only as far as the band needs.

**Size.** Without `size`, nothing grows over its natural size. With it, the items take a share of the largest scale that fits, within limits. The room always decides when it is tight, and `size` and `scale` do not go together.

| `size` | Share of the largest that fits | Smallest | Largest |
|---|---|---|---|
| `small` | 0.5 | 0.7 | 0.9 |
| `normal` | 0.92 | 1 | 1.5 |
| `large` | 1 | 1 | 1.75 |
| `hero` | 0.85 | 1 | 2 |

**Words alone.** With a `size` other than `small`, a body of plain words (no card, icon, caption, mark or heading; beside a `main` only when that is an icon alone) grows with the room. The lines of a `column`, `columns` or `sidebar` are drawn 1.5 times as large: up to 75, 88 and 100 px of type for `normal`, `large` and `hero`. Under a title, `hero` words are at most 1.4 times as large as it, and the title grows first. In a `row` or a `sequence` across whose equal columns would keep the longest word below 1.25 times its natural size, each word gets a column of its own width, with the same room around it. The limit of the title still holds.

**One larger.** `bigger` (an id of the body, or of the title in `title`) draws one element about 1.5 times as large as its peers, with all it holds. Its track gets that much more room; with too little, it is 1.35 or 1.2 times, so the others can still be read. It may go with `size` or `scale`.

With a `size`, the `main` of a `sidebar` is always `large`; `mainScale` still wins. The title does not read `size`, but with one it reads at least as large as the labels below it (`hero` aside, which is meant to stand out, see also "Words alone"): a title that is new in its band and has no `scale` grows to 1.1 times their type, as far as about a fifth of the view's height allows; one that stays in the band keeps its box, and the labels grow no larger than it.

**Last row.** A `grid` filled in order (no `at`, `rows` or `widths`) centres a last row that is not full, in cells of the same width.

**A ring** is an ellipse as wide and as high as the body area allows, with at least 64 px between the hub and each item. The hub is 1.3 times the items' scale (less in a crowded ring; with a `size` 1.7 or 1.5 times, while the items keep at least their natural size), and its icon is never smaller than theirs. The first item stands at the top; when a ring turned by half a step has room for clearly larger items, it is turned (four items in the corners).

**Corner.** A `grid` with `at` and exactly one item puts it against the edges of the body that its cell names (`top-left`: the top and the left edge; `top`: the top edge, centred). With more items each is centred in its cell.

**On screen** means visible and inside the current view. A listed element that is still on the canvas but outside the view counts as new: it vanishes there in a silent still, enters at its place and needs its own line.

**Others.** An element that is on screen and in view but not listed is "another". `leave` (default): it exits (fade in place unless the step sets `exitTo` or `exitStyle`). `keep`: it stays put at full opacity. `dim`: it stays put, faint (opacity 0.4, with a fill 0.55), and so do its lines. With `keep` and `dim`, each region uses the largest free band beside the elements that stay (a `plate`, `lane` or `shape` is a backdrop and takes no room); if there is none, the step is refused. A dimmed element that a later picture lists comes back to opacity 1. Elements outside the camera window are never touched. Lines drawn by the engine (`ring`, a connected `sidebar`) retract in the next picture that does not want them, unless both their ends stay or both stand outside the view; a later `explain` can draw them again.

**Beats and stills.** A **unit** is a new body item, or a child in `inside` that is not showing yet. With `reveal: 'together'`, or when nothing is new, the step has one beat and one line. One by one, the number of lines says what a beat brings in (`verbs/reveal-beats.ts`): one per body item, a box with all its new children; one per unit; or one per child, a new box entering with its first. Ways with the same count are the same beats. With a new `main`, one line more than that is accepted too: the first is about `main`, which enters in a beat of its own. Any other count is refused, naming the first two. Every box is computed once for the complete picture and each still shows a subset, so nothing already shown moves during the reveal. In order:

1. A **fade** still (interim, silent, 0.6 s) when a kept element goes from whole to a part: its other parts fade in place and the kept part detaches.
2. A **settle** still (interim, silent, 1.2 s, or 0.6 s when nothing moves) when there are units and something leaves, moves, resizes or changes look, or when a listed element stands outside the view: leaving elements go first, kept ones take their final places, a new title and a new `main` enter (a `main` with its own line waits for it).
3. The **beats**, 1 s each (1.8 s when one brings in several units). Only the last beat is a key snapshot unless `keys` says otherwise. Without a settle, the first beat carries the title and `main`, which enter in its first half.

With no units (only kept elements), one 1.6 s still does it all. Entrances are `rise` in place by default; the items of a `ring` and of a connected `sidebar` pop out of `main`. `typing` types the new body texts in their beat, texts that appear inside a box included, never the title.

**Forms (`as`).** An element on screen keeps its look; a new one enters `whole`. Element content never changes during a story, so a form only shows more or less of one composite.

| `as` | Means | Works for |
|---|---|---|
| `whole` | the full element | anything; a part that was kept re-attaches and its card grows out of it |
| `icon` | only the icon part | a card with an icon: the other parts fade first, the icon detaches and moves to its cell |
| `title` | only the title part | a card or group with a title part; a group's title text then reads as a text box |
| `box` | a group with room for the children shown so far | a group; with no children shown it reads as a titled box |
| `container` | a group with room for all its children | a group; its children wait hidden in their place until their beat |

`icon` ↔ `title` directly is refused; go through `whole`. A different icon backdrop, `icon-label` ↔ `icon-top`, or a plain text turning into a box would need a content change and is not possible.

**Containers.** `picture.leaving` maps a listed group to children that show in it and leave in this picture: they fade, and the group closes the gap. A group that shrinks to its title can list them too; it then comes back without them. `picture.room: 'picture'` gives the containers of a picture room only for the children that show by its end, instead of for all they ever show: a container then changes size on the way to a later picture, and the children that stay move with it. `picture.shapes` maps a group or card to its natural `width`, `height`, and (a group) `layout` or (a card) `variant`, its icon beside or over the label, from this picture on. `picture.titleSize: 'new'` sizes the title as if it were new in its band. With either, children that would pass over each other on the way fade in a still of their own and appear at their new places. `inside` maps a group (or a `list`) to the children that appear in this picture. A group with `inside` children has room for all of them from its first still, so its size never changes while it fills; each child appears in its beat. A new box whose `inside` children are not showing yet enters with its children waiting; with `reveal: 'together'` they enter with it. A child not named in any `inside` shows with its box. A filled container is too tall for the title band, so do not use it as a title item.

**Lint.** Every still `place` makes (except the fade still) is checked with `pictureIssues` (`lint.ts`): two elements that share more than 5% of the smaller box, or a box more than 5% outside the camera window, are refused with a message such as `"place": "Sales" and "Manager" overlap by 34%`. Strokes, `plate`, `lane` and `shape` (backdrops), an element and its own parts, and a box covering the whole window are exempt. Only listed elements and those that stay are checked, and an element that stays may reach out of the view. Other verbs are not checked here; `compile-script` prints the warnings of `crowdedSnapshots`, the same check over every key snapshot of the project, and still exits 0.

**What `place` refuses** (each message starts with `"place"` and `compileScript` adds the scene and step):

- the picture has neither `title` nor `body`; an id is unknown, listed twice, a line (stroke) or part of another listed element (the items of a box go in `inside`);
- the body names a field its layout does not read, lacks or adds a `main`, has no items, mixes `items` and `rows`, has other than one item in `center` or one item in `ring`, `widths`/`heights` that do not match the tracks, do not sum to 100 (± 1) or have a value under 10, or `at` with an unlisted item, two items in one cell, too many items or `gridColumns`/`rows`;
- the picture does not fit: the final scale would be below the smallest readable one. The message names the item, its percentage, and the layout's advice (a grid, columns, fewer items, icons only, a shorter text). Fixed-type kinds (`stat`, `chip`, `detail`, `copy`, `chapter`, `lane`, a raw `icon-label`, a body text) cannot shrink;
- `keep` or `dim` leave no room beside the elements that stay (`no room beside "logo"; list it in the picture, or let the others leave`);
- `bigger` names an element that is not in that region, or leaves the others too small to read;
- the line count does not match the beats;
- a bad form: `icon` or `title` on an element without that part, `icon` ↔ `title`, `box` or `container` on something that is not a group, `inside` on something that is not a group or list, an `inside` child of another parent, a group's title, or already on screen;
- two elements overlap, or a listed one is cut off (see Lint);
- a story that neither has `start` nor opens with `place`: `start: the story opens with "start", or with a "place" step first`.

## Layout rules

The script chooses only discrete options: the shape (`row`, `column`, `grid`, `cycle`), an `area` of the view, a `to` direction, a hub, a `keep` list and an optional `size`. Fixed rules in `verbs/arrange.ts` and `verbs/common.ts` turn them into boxes.

- **Cards never shrink.** Card kinds (`icon-label`, `detail`, `copy`, `plate`, `chapter`, `lane`) render text at fixed font sizes, so they are never laid out smaller than their base size (`detail` is 960×460, `icon-label` 440×140). When a group does not fit, the camera widens instead (`fitCamera`, still within the 4× zoom rule). Icons and shapes may shrink to fit.
- **A `grow` with no `area`** uses the largest free band beside what is already on screen (below, right, above, then left; `verbs/free-space.ts`), so a new group does not overlap a heading.
- **A zoom window** is 3× the element's width, enlarged until the revealed detail fits below the element.
- **`explain` bands** run from the main item to the view's edge (gap 6% of the view), centred on the main item across; a band is never thinner than one child, so a main item near the edge widens the camera instead of squeezing.
- **`focus` roles:** header = 60% × 16% of the view, 7% from the top, centred; rail = 24% wide, 5% from the left, full height inside an 8% margin; centre = the element's base size. Icons and shapes stay square. Cards never get smaller than their base size.

## Example

[`quarterly-review.script.json`](../../../packages/story-core/src/fixtures/projects/quarterly-review.script.json) is the script an agent would write for *"Quarterly review: our goal, the three teams that feed it, and the numbers behind sales"*:

`start` (goal) → `travel` right with three teams, keeping the goal → `reshape` into a cycle around the goal → `drill` (now `zoom`) into Sales, revealing Jul/Aug/Sep, then `return`.

Two lab scripts show the newer verbs (`http://localhost:3001/lab?script=<id>`):

- [`focus-child`](../../../apps/story/scripts/focus-child.script.json): platform → three pillars emerge below it with lines (`explain`, `mainAt: top`) → `focus` on Payments as the header (the rest scatter, lines retract) → its parts `explain`ed below → `focus` on Fraud as a rail in a new view → detail cards beside it.
- [`explain-layouts`](../../../apps/story/scripts/explain-layouts.script.json): `explain` around, main-left/children-right with `together`, and `sides` with inputs sliding in from the frame's left edge.

It compiles into:

- 5 beats and 4 key snapshots;
- a landing interim;
- 5 step-mode stops (the return is a stop again);
- about 19 s of estimated speech.

## Builder API

Code can call the verbs directly:

```ts
let draft = openScene(startStory({ id, title, elements }), 'Elements persist');
draft = start(draft, { show: ['idea'], line: 'It starts with one idea.' });
draft = travel(draft, { to: 'right', keep: ['idea'], line: '…' });
draft = grow(draft, { group: ['people', 'chart', 'goal'], lines: ['…', '…', '…'], area: 'right' });
draft = reshape(draft, { group: ['people', 'chart', 'goal'], into: 'cycle', around: 'idea', line: '…' });
draft = zoom(draft, { into: 'chart', reveal: ['bar-1', 'bar-2'], line: '…', return: { line: '…' } });
draft = explain(draft, { main: 'idea', children: ['a', 'b', 'c'], layout: 'below', together: true, line: '…' });
draft = focus(draft, { on: 'b', as: 'header', line: '…' });
const project = finishStory(draft); // validated
```

Drafts are immutable. `commitStill` and `returnTo` are the low-level steps a new verb builds on.

## Vocabulary roadmap

See the [roadmap](./roadmap.md) for milestones. The [use-case catalogue](./use-cases/README.md) records which presentation situations each planned verb unlocks (its `Gaps` fields).

| When | Verbs and options |
|---|---|
| M1 (`Done`) | `explain`, `focus`, `zoom` (`drill` kept as an alias), `enterFrom`/`enterStyle`, `exitTo`/`exitStyle`, timing windows, `travel.drop`, line retract and edge anchoring |
| M2 | `decompose` / `recompose` (`Done`, M2b: a card's icon or title leaves the card and becomes a header, then returns; needs [nested elements](./element-library.md)); every verb accepts nested ids (`Done`, M2b); `count` (`Done`, M2c: tween a stat's value) |
| Later | `clear` (remove a set with an exit), `emphasize` (dim others / highlight), `swap` for other elements than [countries in a corner](#the-next-country) (replace in the same box), `connect` (explicit line draw as a beat), `compare` (two columns), `timeline` (items along a path); `reshape` with `mainAt` placement; elbow connectors |

## Not in this feature

- A different curve per object (windows give per-element timing; the curve is shared).
- Content that changes on the same element.
- An editor that edits a script visually. The [Script lab](#script-lab) edits the JSON.

`compileSequence` stays as it is. `grow` is the verb form of the same idea, applied to a story in progress.

## Script lab

A dev-only page at `http://localhost:3001/lab` for trying the vocabulary from a prompt:

The side panel holds the steps as collapsible sections (*1 · Start* has a choice, *Describe it* (the brief) or *Use my script* (a script read by a generated voice, with its speech segments, and *Draft animation*, which makes the whole story from it; see [script to draft](./script-to-draft.md#what-the-user-does-in-the-lab))): *Test runs*, *1 · Start*, *2 · Outline*, *Quick script from one line*, *3 · Script* (the file picker, the JSON and *Save*, folded by default), and *4 · Voice* (record the story's lines and transcribe them, see [voice.md](./voice.md)). When the story changed since the recording, the *Play* tab says so and offers *Match again*.

- **Describe:** type the story in plain words (the brief) and press *Draft outline*. `POST /api/outline-agent` sends the [outline authoring guide](./outline-authoring-guide.md) and the brief to the same local model, constrained to `outlineDraftJsonSchema()`. `generateOutline` checks the JSON draft (shape, syntax characters in labels, a main item with items, unique labels, focus on an earlier item, known icons) and sends the issues back, up to 3 attempts. The draft fills the outline editor as text (`formatOutline`).
- **Test runs (test log):** every *Draft outline* starts a run. The script is then generated automatically from a successful draft. The run records:
  - the brief;
  - the outline attempt (text or issues, attempts, seconds, model, `guideVersion`, a short hash of the guide used);
  - every script attempt (`auto` or `manual`, the outline it used and whether it was edited after drafting, ok, `fallback`, issues, the script);
  - the storyboard approvals and notes;
  - a rating (*Good* / *OK* / *Bad*) and free-text *Feedback*. The rating saves on click. *Feedback* saves 600 ms after the last keystroke, at once when the box loses focus, and through a beacon if the page is closed or reloaded first.

  Runs are saved as `apps/story/test-runs/<set>/<run id>.json` (git-ignored) through `GET/POST /api/test-runs`. localStorage only remembers the current set's name. *New test set* starts a new folder; earlier sets stay on disk. Clicking a run reloads its brief, outline, latest script and review. *Generate script* while a run is active adds a `manual` attempt to it. An agent analyses a set by reading its folder, grouping by `guideVersion` to compare guide changes.
- **Outline:** write or paste an [outline](./authoring-experience.md#step-2-the-outline) (or press *Use example*). It is parsed on every edit (`parseOutline`), and its issues are listed with line numbers. *Generate script* sends it to the agent, which must keep one scene per section and one beat per `say` line (`outlineShapeIssues`). The request also carries a **baseline script** built from the outline in code (`outlineToScript`): the first line of each section opens it (`start`, `travel` to new space, or `focus`), and the rest go to `explain` or `grow`. Lines left over become a zoom into a child and back, or a `reshape`. The model improves the baseline. If none of its scripts plays after 3 attempts, the lab gets the baseline instead (`fallback` in the response, shown in the status line), so an outline always yields a playable script.
- **Generate:** type an intent (or send the outline); `POST /api/story-agent` sends the [authoring guide](./script-authoring-guide.md) and the request to the model picked in the lab (see *Model providers* below). The reply is held to `agentScriptJsonSchema()` as far as the provider allows. `generateScript` compiles the reply and sends the issues back, up to 3 attempts.
- **Model providers:** Anthropic, OpenAI, Google (Gemini) and Ollama, one adapter each in `apps/story/src/lib/server/models/`, all returning story-core's `ChatFn`.
  - **Keys.** Keys go in `apps/story/.env.local` (template: `apps/story/.env.example`) and can be added one at a time; restart the app after adding one. A provider without a key shows as *no key* in the picker and is never called. Keys stay on the server.
  - **Default.** `STORY_MODEL_PROVIDER` / `STORY_MODEL` if set, otherwise the first provider with a key (OpenAI with GPT-6.2 Sol, Anthropic, Google). Only large and middle models are offered; a request that names a small one (GPT-6 Luna, Haiku, Gemini Flash) is refused. The local models of Ollama are on only with `STORY_MODEL_PROVIDER=ollama`.
  - **Schema.** Each adapter turns the JSON Schema into the subset its provider takes:
    - Anthropic: structured outputs with closed objects and no length or number limits.
    - OpenAI: strict mode, with optional fields sent as nullable and the nulls dropped from the reply.
    - Gemini: the keywords listed for `responseJsonSchema`.
    - Ollama: `format`, as before.

    A schema with a record, such as the script's `count.values`, cannot go into a strict mode, so Anthropic and OpenAI then ask for JSON in words. story-core's checker validates every reply either way.
  - **Errors.** Errors map to one `ModelError`: no key, rate limit, refused, unreachable, bad reply.
  - **Lab picker.** The *Test runs* panel has a provider and model picker: catalog models plus the live ids the provider lists. The picked model is stored on the new run and used for all its agent calls.
  - **Logging.** Each attempt logs provider, model, seconds, token usage and a cost estimate from `models/catalog.ts` (prices carry their source and date).
  - **Rerun on…** drafts the active run's brief again with the picked model, as a new run in the same set (`rerunOf`). A run drafted from a script (`narration`) sends the same script and seconds.
  - **`GET /api/models`** lists providers, key status and models, never keys.
- **Storyboard** (default tab): every section's key frames as full-size stills, one under another. The storyboard scrolls on its own, apart from the side panel.
  - When a picture of the story [stays for more speech segments](#a-picture-that-stays), every frame lists its segments, numbered as in *4 · Voice*, in place of its line.
  - Each **key frame** has its line and its own *Approve*, a note (*What should change in this frame?*; Enter sends it) and *Needs changes*.
  - *Approve the rest* approves a section's unreviewed frames and leaves the ones sent back alone.
  - A frame whose section was edited after its review shows *Changed since review*.
  - Each entry is stored as `{ section, frame, line, verdict, note, hash }` under `frames` in `<name>.review.json` and in the active test run. Every change request then carries what an agent needs to act on it (`changeRequests` in `review.ts`). Older section-level verdicts are still read, and a section's old note is shown in its header. *Print view* opens `/lab/storyboard?script=<name>`, a read-only board laid out for A4 landscape (browser Print → Save as PDF).
- **Play:** the JSON recompiles as you type; issues list their step, and a playable script plays in the same viewer as the player (one step at a time, or Play all).
- **Files:** one name per story in `apps/story/scripts/`: `<name>.script.json`, `<name>.outline.md`, `<name>.spec.md`, `<name>.narration.md` (the author's script) and `<name>.review.json` (the approvals, kept out of the script). `/api/scripts?kind=script|outline|spec|narration|review` loads and saves them. Both API routes return 404 outside development.
- **Claude Code as the agent:** `/story-agent <intent>` or `/story-agent apps/story/scripts/<name>.outline.md` follows the same guide, writes the script there and compiles it with `pnpm --silent --filter @visual-flow/story-core compile-script <file> [--outline <outline>]`.

The guide is one source of truth for both agents, so the same intent can be compared across models.

## Code

| Kind | Path |
|------|------|
| Verbs, builder, script | `packages/story-core/src/verbs/` (`arrange`, `builder`, `common` (entrances, exits, stagger), `children` (composite layout), `cards` (inline cards), `free-space`, `start`, `grow`, `reshape`, `zoom`, `travel`, `explain`, `focus`, `decompose` (and `recompose`), `count`, `connect`, `swap`, `tilt-map`, `highlight` (with `map-look`, `map-layout`, `map-elements`), `script`, `generate`, `back`, `carry`, `place` with `place-types`, `place-size`, `place-layouts`, `place-regions`, `place-plan`, `place-forms`) and `packages/story-core/src/lint.ts` (`pictureIssues`, `crowdedSnapshots`, `offFrameConnectors`); `packages/story-core/src/motion-lint.ts` (`motionIssues`: crossings and empty views while the picture moves, except items that pop out of their hub; `silences`: over 2.5 s without a spoken word; report only, run by `run-briefs measure` and the contact sheet's `&steps=1`) |
| Authoring guide (agent instructions) | `docs/product-modules/story/script-authoring-guide.md` |
| Outline authoring guide (agent instructions) | `docs/product-modules/story/outline-authoring-guide.md` |
| Script lab | `apps/story/src/app/lab/`, `apps/story/src/components/lab/`, `apps/story/src/app/api/` (`scripts`, `story-agent`, `outline-agent`, `test-runs`), `apps/story/src/lib/server/`, `apps/story/scripts/` |
| Compile command | `packages/story-core/scripts/compile-script.ts`: prints `OK` and, as warnings (exit code 0), the lines of `offFrameConnectors` and `crowdedSnapshots` |
| Outline | `packages/story-core/src/authoring-outline.ts` (`parseOutline`, `formatOutline`, `outlineToPrompt`), `verbs/generate-outline.ts` (`generateOutline`), `fixtures/outlines.ts` (`Q4_PLATFORM_OUTLINE`) |
| Demos | `packages/story-core/src/fixtures/verb-demos.ts`, `fixtures/projects/quarterly-review.script.json`, `fixtures/projects/platform-pillars.script.json`, `apps/story/scripts/focus-child.script.json`, `explain-layouts.script.json`, `q4-platform.outline.md` + `q4-platform.script.json`, `place-layouts.script.json` (the `place` verb: every layout, forms, `keep` and `dim`, containers) |
| Tests | `packages/story-core/src/__tests__/verbs.test.ts`, `verbs-arrange.test.ts`, `verbs-script.test.ts`, `verbs-generate.test.ts`, `authoring-outline.test.ts`, `verbs-explain.test.ts`, `verbs-focus.test.ts`, `verbs-enter-exit.test.ts`, `timeline-stagger.test.ts`, `place-layouts.test.ts`, `place.test.ts`, `place-reveal.test.ts`, `place-forms.test.ts`, `place-boxes.test.ts`, `picture-lint.test.ts`, `place-demo.test.ts`, `verbs-carry.test.ts`, `verbs-back.test.ts` |
| Player | `http://localhost:3001`, Combined patterns: **Quarterly review (script)**; Patterns and Maps: one demo per verb |
