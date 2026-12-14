# Acceptance criteria: Maps

> **Category:** `MAP` · [Catalogue](../README.md) · use cases in [`maps.md`](../maps.md) · shared criteria in [`common.md`](./common.md)

One section per case that is written out: the five core cases in priority order, then the four of MP3, accepted by the product manager on 2026-12-13, then the two of MP4 (009, 010) and the one of MP5 (008), which the AI defined on 2026-12-14 and the product owner accepts in the test at the end. Each row is answered yes or no. *auto* rows are tested without a browser, on what `story-core` computes: the picture at a moment (`stateAt`), the map index (`packages/story-core/src/maps/`: region ids, names, boxes, label anchors) and the colour scale. Everything that needs eyes is *eye*.

Rows that start with "Variant" are tested with small test scripts built inside the test. They need no extra demo.

## Terms used in the criteria

The values are the planned numbers for `highlight` and `dim` (both 0 to 1, see [ADR-004](../../../../technical-architecture/adr-004-story-maps.md#details-accepted-with-the-criteria)). The product manager accepted them with the criteria on 2026-12-13 (step MP0.6); MP1 may change a number only by changing it here first.

| Term | Meaning in the criteria |
|---|---|
| Line | One spoken sentence: from the start of the move into its picture until the sentence ends. "After the line" is the still at its end |
| Starts | The first moment at which an element's `opacity` (or a country's `highlight`) is above 0 |
| Lit | The country shows its own colour: `highlight` is 1, tolerance 0.01 |
| Quiet | The country looks like the rest of the map: `highlight` is 0, tolerance 0.01 |
| Full strength | `highlight` is at least 0.99 and `opacity` is 1 |
| Stepped back | One of the story's countries that is not in focus: `highlight` between 0.2 and 0.5. Its colour moves towards that of the dimmed map, so it never looks brighter than the land around it |
| Backdrop dimmed | `dim` of the map between 0.5 and 0.85 (0 = normal, 1 = invisible): clearly weaker, still recognisable |
| Step | A value's place on the stepped colour scale of UC-MAP-011, computed in `story-core`; a higher step is meant to be darker |
| Share of the view | The larger of box width / frame width and box height / frame height, from the element's box and the camera. "About half" means 0.45 to 0.55 |
| Size on screen | Box size times camera scale. "The same" means within 2% |
| Label on its country | The middle of the label lies inside the country's box, both from `stateAt` (the stricter check against the outline is a test of MP1.1). Exception: a name set to sit below its country stands directly under it, centred |
| Data order | The order of the rows in the data set |
| On screen | Place and size in pixels of the 1920 × 1080 frame, from the element's box and the camera |
| In the corner | Country and name are both wholly inside the frame and at least 40 px from its edges; both lie in the half of the frame on the corner's side and in the quarter of its height at the corner (for `top-right`: the right half, the upper quarter). The country's box is at most 260 px wide and 200 px high |
| Lands | The end of the move in which a country goes to a corner or a map fills the view |
| Outer map, inner map | Where a region opens: the map the region is on, and the map of its parts |
| Tilt | The `tilt` of the map from `stateAt`, in degrees; 0 is flat. A country that is leaving its map has its own |
| On its place | On a tilted map: the box comes from `seenFrame`, the picture as it is seen. Its distance on screen from the projected label anchor of its country, or from its projected city, is the same as on the flat picture (`stateAt`) of that moment |
| Raised, height on screen | `raise` from `stateAt` is above 0. The height is the distance on screen between the country's label anchor on the map and on its top, from `tiltPlane` |
| The picture, its place | The box of the photo in its country from `photoBox`, for the country's box and the time of the story |

The terms from "On screen" to "Outer map, inner map" came with the cases of MP3 and are accepted together with their criteria. "Tilt", "On its place" and "Raised" came with those of MP4, the last one with that of MP5; they are open like them.

### UC-MAP-011

Use case: [Regions coloured by value, with a legend](../maps.md#uc-map-011-regions-coloured-by-value-with-a-legend) · Data: `sales-by-country`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-011-1 | After the line "revenue by country", all 13 countries are lit: the 12 with data in the colour of their value, Ireland in the "no data" colour. No country shows a figure yet | auto |
| AC-MAP-011-2 | For any two countries with data, the one with the higher revenue never has the lower step | auto |
| AC-MAP-011-3 | The colours of the steps get darker from each step to the next | auto |
| AC-MAP-011-4 | Ireland (no data) has no step, not even the lowest, and the "no data" colour differs from the colour of every step | auto |
| AC-MAP-011-5 | The legend has an entry named "No data" for that colour | auto |
| AC-MAP-011-6 | The legend's end labels equal the lowest and highest revenue in the data (6 and 412), skipping the missing value | auto |
| AC-MAP-011-7 | The demo's scale has three to five steps | auto |
| AC-MAP-011-8 | After the line "the strongest are Germany and France", exactly Germany and France show name and figure (412 and 368, as in the data); no other country shows a figure | auto |
| AC-MAP-011-9 | The map and the camera are identical in every still | auto |
| AC-MAP-011-10 | Neighbouring colour steps can be told apart on the projector | eye |
| AC-MAP-011-11 | The same steps can still be told apart when the picture is shown in greyscale | eye |
| AC-MAP-011-12 | The legend and the two labels are readable from the back of a room, and the labels do not hide a neighbouring country | eye |
| AC-MAP-011-13 | Each step of the demo's scale is used by at least one country | auto |

### UC-MAP-001

Use case: [Countries light up one by one](../maps.md#uc-map-001-countries-light-up-one-by-one) · Data: `market-entry`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-001-1 | After line n of "France", "Germany", "Spain", exactly n countries are lit and all others are quiet | auto |
| AC-MAP-001-2 | Countries light up in the order of their entry year in the data (France, Germany, Spain) | auto |
| AC-MAP-001-3 | A country that is lit stays lit (`highlight` 1) in every later still | auto |
| AC-MAP-001-4 | The map and the camera are identical in every still and never move during the demo | auto |
| AC-MAP-001-5 | Each lit country shows its name, and a quiet country shows none; the name starts within 0.3 s of the country lighting up | auto |
| AC-MAP-001-6 | In every still, each name label is on its country. Exception: a country whose name is set to sit below it (`labelSide` in the map index) has its label directly under it, centred | auto |
| AC-MAP-001-7 | At most five countries are lit and named in any still | auto |
| AC-MAP-001-8 | Variant: Germany, Austria and Switzerland, as one market, start lighting up at the same moment (start times within 0.05 s) and are lit after that line together with France, four in all | auto |
| AC-MAP-001-9 | A lit country is told apart from a quiet one at once, without reading the label | eye |
| AC-MAP-001-10 | Labels are readable and borders look even all over the map | eye |

### UC-MAP-002

Use case: [One country in focus, the others step back](../maps.md#uc-map-002-one-country-in-focus-the-others-step-back) · Data: `market-entry`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-002-1 | In each focus still (Germany, then Spain), exactly one country is at full strength: the focused one | auto |
| AC-MAP-002-2 | In each focus still, the other two of the three countries are stepped back (France and Spain, then France and Germany) | auto |
| AC-MAP-002-3 | In each focus still, the backdrop is dimmed | auto |
| AC-MAP-002-4 | The focused country's opacity is 1 at every moment: the dimmed backdrop does not lower it | auto |
| AC-MAP-002-5 | While the focus passes from Germany to Spain, Germany's `highlight` only falls, Spain's only rises, and the two are equal at one moment in between (they cross over) | auto |
| AC-MAP-002-6 | During that move, the backdrop's `dim` never falls below its value in the stills, and the two countries are never both at full strength: no flash of the full map | auto |
| AC-MAP-002-7 | The map, the camera and every country's box are identical in all stills | auto |
| AC-MAP-002-8 | Variant: the focused country's label shows its entry year from the data (2022 for Germany, 2026 for Spain) and no other label shows a number | auto |
| AC-MAP-002-9 | Dimmed countries are still recognisable as Western Europe: a viewer can tell the shape of the map | eye |
| AC-MAP-002-10 | The focus passing from one country to the next looks like one movement | eye |

### UC-MAP-012

Use case: [Offices or sites appear as markers](../maps.md#uc-map-012-offices-or-sites-appear-as-markers) · Data: `offices`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-012-1 | The demo has exactly five markers, one per office in the data | auto |
| AC-MAP-012-2 | During the one line "We have five offices", each marker starts after the one before it, in data order (Zurich, Frankfurt am Main, Madrid, Brussels, Antwerp) | auto |
| AC-MAP-012-3 | At the end of that line, all five markers are visible (`opacity` 1) | auto |
| AC-MAP-012-4 | Each marker's position, converted from its longitude and latitude, is inside its country's box in the map index | auto |
| AC-MAP-012-5 | Each marker has a label with its city name, and no label overlaps another label or a marker in any still (Brussels and Antwerp included) | auto |
| AC-MAP-012-6 | At most ten markers carry a label | auto |
| AC-MAP-012-7 | After the line "Zurich is the largest", Zurich's marker is 1.3 to 2 times its size on screen in the still before, and its label shows 180 | auto |
| AC-MAP-012-8 | Variant, marker size by headcount: a larger headcount is never a smaller marker | auto |
| AC-MAP-012-9 | Variant, the camera zooms towards Belgium: at every moment of the zoom, each marker is within 1 px on screen of its city's position on the map | auto |
| AC-MAP-012-10 | Variant, the camera zooms towards Belgium: at every moment of the zoom, each marker has the same size on screen as in the still where the zoom starts | auto |
| AC-MAP-012-11 | It is clear which label belongs to which marker, also for the two close cities | eye |
| AC-MAP-012-12 | Each marker sits on its own country's land, not in the sea or on a neighbour | eye |

### UC-MAP-003

Use case: [Zoom from the map into a country and show its numbers](../maps.md#uc-map-003-zoom-from-the-map-into-a-country-and-show-its-numbers) · Data: `sales-by-country`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-003-1 | In the zoom still, Switzerland's share of the view is 0.45 to 0.55 | auto |
| AC-MAP-003-2 | In the zoom still, the rest of the map is as faint as the zoom's `others` says: the map's `dim` is 0.7 when it is omitted and at least 0.9 with `fade`. Every other country drawn as its own element has the colour of the land around it, and Switzerland is at full strength | auto |
| AC-MAP-003-3 | Switzerland stays fully inside the frame at every moment of the zoom in | auto |
| AC-MAP-003-4 | The two numbers end at Switzerland's revenue (41) and margin (27.5%) from the data | auto |
| AC-MAP-003-5 | Each number only rises while it counts up, and reaches its final value before its line ends | auto |
| AC-MAP-003-6 | In the zoom still, the numbers do not overlap Switzerland's box | auto |
| AC-MAP-003-7 | After "Back to the whole picture", the camera and every element's box, `highlight`, `dim` and `opacity` equal the first still | auto |
| AC-MAP-003-8 | Variant: France ends at the same share of the view (0.45 to 0.55) with a smaller camera scale than Switzerland | auto |
| AC-MAP-003-9 | Borders look equally thick before, during and after the zoom | eye |
| AC-MAP-003-10 | At the deepest zoom the outline is smooth and Switzerland is still recognisable | eye |
| AC-MAP-003-11 | No jump or flicker is visible when the level of outline detail changes during the zoom | eye |
| AC-MAP-003-12 | The numbers are readable from the back of a room and sit clearly beside the country | eye |

### UC-MAP-007

Use case: [A country opens into its regions](../maps.md#uc-map-007-a-country-opens-into-its-regions) · Data: `customers-by-canton`, `sales-by-state`

The rows of the variant Germany (15 to 20) were added by the AI on 2026-12-14, the day they were built: open until the product owner's test.

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-007-1 | After the line "canton by canton", all 26 cantons are visible (`opacity` 1), all are quiet, and none shows a name or a figure | auto |
| AC-MAP-007-2 | In that still, the box around the outlines of all 26 cantons and the box around Switzerland's outline on the map of Europe, both as drawn, are the same on screen, each side within 3 px. *Changed on 2026-12-14: it said "boxes" without saying which. The index has Switzerland's box from the coarse outline, rounded, which alone is 3.07 px off; nobody sees that box* | auto |
| AC-MAP-007-3 | At every moment of the opening, the middle of the box around the cantons is within 3 px on screen of the middle of Switzerland's box | auto |
| AC-MAP-007-4 | At every moment of the opening, Switzerland is at full strength or every canton has `opacity` 1: the land is never see-through and never flashes | auto |
| AC-MAP-007-5 | In that still, Switzerland's share of the view is 0.8 to 0.95, and all of it is inside the frame | auto |
| AC-MAP-007-6 | After line n of "Zurich", "Bern", "Vaud", exactly n cantons are lit, in the order of their customers in the data, and all others are quiet | auto |
| AC-MAP-007-7 | Each lit canton shows its name on the canton, and a quiet canton shows none | auto |
| AC-MAP-007-8 | Variant, back to the country: the camera and every element's box, `highlight`, `dim` and `opacity` equal the still before the opening | auto |
| AC-MAP-007-9 | Variant, coloured by customers: of any two cantons, the one with more customers never has the lower step | auto |
| AC-MAP-007-10 | Variant, coloured by customers: Appenzell Innerrhoden (0 customers) has the lowest step, not the "no data" colour; the legend has no entry "No data", and its end labels are 0 and 1,240 | auto |
| AC-MAP-007-11 | Variant, coloured by customers: the legend overlaps no canton's box | auto |
| AC-MAP-007-12 | The opening looks as if the country itself splits: its outline does not jump, shift or show double, and no gap shows between two cantons or between a canton and the neighbouring countries | eye |
| AC-MAP-007-13 | Borders between cantons are even and clearly seen, also around the smallest cantons | eye |
| AC-MAP-007-14 | The three names are readable from the back of a room, and it is clear which canton each belongs to | eye |
| AC-MAP-007-15 | Variant, Germany: opened straight from the whole map, all 16 states are visible and quiet, and Germany's share of the view is 0.8 to 0.95 | auto |
| AC-MAP-007-16 | Variant, Germany: at every moment of the opening, Germany is at full strength or every state has `opacity` 1 | auto |
| AC-MAP-007-17 | Variant, Germany: the name of every state is on its state, that of Bremen under it; no two of the 16 names cover each other when each stands in its place | auto |
| AC-MAP-007-18 | Variant, Germany coloured by revenue: the state with more revenue never has the lower step; Mecklenburg-Western Pomerania (0) has the lowest step and Saarland (no number) the "no data" colour; the revenues add up to Germany's 412 | auto |
| AC-MAP-007-19 | Variant, Germany: its outline doesn't jump or show double when it opens; only small islands appear off the coast | eye |
| AC-MAP-007-20 | Variant, Germany: Berlin, Hamburg and Bremen are found at once when they light up, and it is clear whose name is whose | eye |

### UC-MAP-004

Use case: [A country leaves the map and becomes the legend](../maps.md#uc-map-004-a-country-leaves-the-map-and-becomes-the-legend) · Data: `sales-by-country`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-004-1 | France is the same element on the map and in the corner, and is at full strength at every moment of the move | auto |
| AC-MAP-004-2 | At every moment of the move, France's width over its height is the same as on the map, within 1%: it is never stretched | auto |
| AC-MAP-004-3 | After the line "in detail", France is in the corner `top-left` | auto |
| AC-MAP-004-4 | In the corner, the name stands beside France: the two boxes do not overlap, and are at most 40 px apart | auto |
| AC-MAP-004-5 | The map and all other countries have `opacity` 0 by the middle of the move, and stay so as long as France is in the corner | auto |
| AC-MAP-004-6 | No number starts before France lands | auto |
| AC-MAP-004-7 | The three numbers end at France's revenue (368), margin (19.6%) and growth (3.2%) from the data, each before its line ends | auto |
| AC-MAP-004-8 | In every still with numbers, no number overlaps France, its name or another number, and all are inside the frame | auto |
| AC-MAP-004-9 | From the landing on, France and its name do not move while the numbers build | auto |
| AC-MAP-004-10 | Variant, each of the three other corners: France is in that corner, and the numbers overlap neither France nor its name | auto |
| AC-MAP-004-11 | Variant, after a zoom into Switzerland: it stays wholly inside the frame at every moment of the move and is in the corner at its end | auto |
| AC-MAP-004-12 | Variant, Luxembourg: it is in the corner, larger than on the map, and the story loads the fine outlines | auto |
| AC-MAP-004-13 | Variant, back onto the map: the camera and every visible element's box, `highlight`, `dim` and `opacity` equal the still with France lit | auto |
| AC-MAP-004-14 | The way to the corner looks like one movement, without a stop, a jump or a flash | eye |
| AC-MAP-004-15 | The name is readable at every moment of the move, on a dark and on a light stage, and its colour does not jump | eye |
| AC-MAP-004-16 | In the corner, France is recognised at once and its outline is smooth; so is Luxembourg's | eye |
| AC-MAP-004-17 | A viewer who sees only the last picture can say which country the numbers are about | eye |
| AC-MAP-004-18 | With a flag, every still and every move is as without it, and France has its flag | auto |
| AC-MAP-004-19 | The flag is recognised at once from the first picture on, and its white and black parts don't get lost in the stage | eye |
| AC-MAP-004-20 | The name on the flag is readable on every part of it, also on white, on a dark and on a light stage | eye |
| AC-MAP-004-21 | Variants corner and zoom with `"flag": "close"`: the colour turns into the flag softly, in one movement with the camera or the country | eye |

### UC-MAP-005

Use case: [Same picture, next country](../maps.md#uc-map-005-same-picture-next-country) · Data: `sales-by-country`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-005-1 | After the line about Germany, Germany is in the corner `top-left` at full strength with its name beside it, and France and its name have `opacity` 0 | auto |
| AC-MAP-005-2 | After that line, the numbers show Germany's revenue (412), margin (18.2%) and growth (4.1%) from the data | auto |
| AC-MAP-005-3 | The boxes of the three numbers are the same at every moment, from the first still with three numbers to the last still | auto |
| AC-MAP-005-4 | Each number goes straight from the old to the new value, in one direction, and reaches it before the line ends (revenue and growth only rise, margin only falls) | auto |
| AC-MAP-005-5 | At every moment of the change, the `opacity` of the two countries adds up to at least 0.9: the corner is never empty | auto |
| AC-MAP-005-6 | At no moment of the change do both names have an `opacity` above 0.2: no two names on top of each other | auto |
| AC-MAP-005-7 | Germany's width over its height is the same as on the map, within 1%: it does not take the shape of France | auto |
| AC-MAP-005-8 | After the line "And France once more", every visible element's box, `highlight`, `opacity` and number equal the still before Germany | auto |
| AC-MAP-005-9 | Variant, back onto the map after Germany: Germany and France are in their places on the map, and the map and the camera equal the still before France left | auto |
| AC-MAP-005-10 | The change of country is noticed at once, although nothing else moves | eye |
| AC-MAP-005-11 | The change of the two outlines looks clean, with no ghost of the old country | eye |

### UC-MAP-006

Use case: [From continent to country](../maps.md#uc-map-006-from-continent-to-country) · Data: `market-entry`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-006-1 | The first still shows exactly six continents (Africa, Asia, Europe, North America, Oceania, South America), all quiet and without names. Antarctica is not shown | auto |
| AC-MAP-006-2 | After the line "Most of our business is in Europe", Europe is lit and shows its name on the continent; the other five are quiet | auto |
| AC-MAP-006-3 | After the line "these 13 countries", the map of Western Europe fills the view, each side within 1 px, and the world map has `opacity` 0 | auto |
| AC-MAP-006-4 | In that still, all 13 countries are visible and quiet, and neither a country nor a continent shows a name | auto |
| AC-MAP-006-5 | At every moment of the opening, at least one of the two maps has `opacity` 1: no moment with a faint or empty picture | auto |
| AC-MAP-006-6 | During the opening, the view only gets narrower, and the middle of the country map stays inside the frame | auto |
| AC-MAP-006-7 | While both maps show (`opacity` above 0.05), the 13 capitals lie on almost the same place on both maps: on screen at most 12 px apart on average and 25 px at most | auto |
| AC-MAP-006-8 | After the next two lines, France and then Germany are lit, each with its name, and the other countries are quiet | auto |
| AC-MAP-006-9 | Variant, back to the world: the camera and every element's box, `highlight`, `dim` and `opacity` equal the still with Europe lit | auto |
| AC-MAP-006-10 | Variant, on into Switzerland: after a `zoom`, its share of the view is 0.45 to 0.55, as in UC-MAP-003 | auto |
| AC-MAP-006-11 | The flight into Europe looks like one movement, without a jump, a flash or a stop | eye |
| AC-MAP-006-12 | No coast shows double so that a viewer would notice while the maps change over | eye |
| AC-MAP-006-13 | The continents are recognised at once, and the map does not look cut off or stretched | eye |
| AC-MAP-006-14 | Names and borders are readable on a dark and on a light stage | eye |

### UC-MAP-009

Use case: [The map tips back](../maps.md#uc-map-009-the-map-tips-back) · Data: `sales-by-country`, `offices`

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

### UC-MAP-010

Use case: [Countries rise out of the map](../maps.md#uc-map-010-countries-rise-out-of-the-map) · Data: `sales-by-country`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-010-1 | After each of the three lines, exactly the countries named so far are raised; before the first one, none is | auto |
| AC-MAP-010-2 | All raised countries are equally high on screen, within 1 px | auto |
| AC-MAP-010-3 | Each raised country shows its name and its revenue from the data (412, 368, 214), and no other country shows a figure | auto |
| AC-MAP-010-4 | Name and figure stand on the top of the raised country: on their place at its height, within 1 px, at every moment in which they show | auto |
| AC-MAP-010-5 | While a country rises its height only grows, and the countries raised before don't move | auto |
| AC-MAP-010-6 | Camera and tilt are the same in all three stills | auto |
| AC-MAP-010-7 | The height is 18 px by default, or what the map says (`raiseHeight`), for every raised country | auto |
| AC-MAP-010-8 | Variant, top markets: the five countries with the highest revenue in the data are raised, all equally high; the top three share one colour, the other two another one; each shows its revenue | auto |
| AC-MAP-010-9 | Variant: a height by value, a height of the map below 6 or above 72 px, and a sixth raised country are refused, with a reason | auto |
| AC-MAP-010-10 | Variant, laid flat, or sent to a corner: the height is 0 at the end | auto |
| AC-MAP-010-11 | Variant, into raised Germany: its height on screen stays the same within 2%, and the others go down | auto |
| AC-MAP-010-12 | A raised country looks solid and belongs to the map: sides in a darker shade of its colour, a shadow on the map, no stripes or gaps | eye |
| AC-MAP-010-13 | Where raised countries touch or stand behind each other, the nearer one covers the farther one, also while they rise | eye |
| AC-MAP-010-14 | The figure is the first thing one reads, so equal heights are not taken for equal numbers | eye |
| AC-MAP-010-15 | Colours of tops are the same as on the flat map; names and figures are readable on a dark and on a light stage | eye |

### UC-MAP-008

Use case: [A photo inside the country](../maps.md#uc-map-008-a-photo-inside-the-country) · Data: —

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-008-1 | Until the line "It lies right in the middle", Switzerland is quiet, so no photo shows. After it, Switzerland is lit and raised (18 px) on the map tipped back by 45°, and its paint is the photo of the script; all other countries are quiet | auto |
| AC-MAP-008-2 | While Switzerland rises, the strength of the photo (`highlight`) only grows, from 0 to 1; while the camera moves in, it stays 1 | auto |
| AC-MAP-008-3 | After the line "Let me take you to Switzerland", Switzerland's share of the view is 0.45 to 0.55, and no name shows at any moment of the story | auto |
| AC-MAP-008-4 | At every moment of the story, the picture covers the whole box of the country | auto |
| AC-MAP-008-5 | In the still after the zoom, the picture moves 3 to 12 px on screen in every second, and nothing else moves | auto |
| AC-MAP-008-6 | The same time gives the same place of the picture, in any order of asking, and the place from one sixtieth of a second to the next differs by less than 0.5 px on screen | auto |
| AC-MAP-008-7 | After "back to all our markets", the picture equals the one before the camera moved in | auto |
| AC-MAP-008-8 | Variants corner, next country, tilted, raised, opened into the cantons: every still and every move is the same as in the same story without the photo | auto |
| AC-MAP-008-9 | Variant: an address, a folder, another ending, and a photo together with a value are refused, with a reason | auto |
| AC-MAP-008-10 | Variant with the name: after the zoom, it is on the country (there it gets its plate); beside the country in a corner it is dark on a light stage | auto |
| AC-MAP-008-11 | The landscape is recognised at once, is sharp and not stretched, and ends exactly at the border, without a coloured rim | eye |
| AC-MAP-008-12 | Variant with the name: it is readable on the photo on a dark and on a light stage, also where the photo is brightest | eye |
| AC-MAP-008-13 | The drift is calm, without a jerk, a jump or a stop, and doesn't draw attention from the speaker | eye |
| AC-MAP-008-14 | Tilted and raised: the landscape stays upright and fills the outline, without an empty strip, and the sides look like a part of it, without the colour of the country | eye |

### UC-MAP-014

Use case: [Map on one side, a ranking on the other](../maps.md#uc-map-014-map-on-one-side-a-ranking-on-the-other) · Data: `sales-by-country`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-014-1 | After the line "Here are the five largest", all 13 countries are wholly in the left half and the list is wholly in the right half | auto |
| AC-MAP-014-2 | The list shows the five largest markets of the data, in order, with their revenue | auto |
| AC-MAP-014-3 | The map has the same size in every still, and moves in one direction only | auto |
| AC-MAP-014-4 | The countries keep their colours while the map moves: `highlight` is 1 for all with data at every moment of the move | auto |
| AC-MAP-014-5 | After the line "The top three", Germany, France and Spain are at full strength with their names, all others step back, and the list hasn't moved | auto |
| AC-MAP-014-6 | Both halves look balanced, and the map has no hard edge at the middle | eye |
| AC-MAP-014-7 | A viewer sees at once that the list belongs to the map | eye |

### UC-MAP-015

Use case: [Map and key figures, country by country](../maps.md#uc-map-015-map-and-key-figures-country-by-country) · Data: `sales-by-country`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-015-1 | In every still from the line "368 million euros" on, all 13 countries are wholly in the left half and the three figures wholly in the right half | auto |
| AC-MAP-015-2 | After each line about a country, the figures are its revenue, margin and growth from the data, and only that country is at full strength, with its name | auto |
| AC-MAP-015-3 | From the still with France's figures on, the map and the three figures keep their boxes at every moment | auto |
| AC-MAP-015-4 | Each figure goes straight from the old to the new value, in one direction | auto |
| AC-MAP-015-5 | The figures start counting together with the country lighting up, so it is clear that they belong to it | eye |
| AC-MAP-015-6 | On the map, the eye finds the next country at once, also Switzerland | eye |

### UC-MAP-016

Use case: [Map beside the card of each country](../maps.md#uc-map-016-map-beside-the-card-of-each-country) · Data: `sales-in-europe`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-016-1 | After each line about a country, it is wholly in the right half, within 60 px of its middle from left to right and at least 1.4 times as wide as at the start, and its card is wholly in the left half | auto |
| AC-MAP-016-2 | After each line about a country, only its card shows, with its revenue, margin and growth from the data, and only that country is at full strength and raised, with its neighbours as clear as on the whole map | auto |
| AC-MAP-016-3 | While the map moves, the card changes in one place and the camera stands still | auto |
| AC-MAP-016-4 | After the last line, all of Europe is back in its half at its first size, with the three countries lit | auto |
| AC-MAP-016-5 | It is clear at every stop which part of Europe the map shows | eye |
| AC-MAP-016-6 | The map seems to lie behind a window: it fades at the middle, and nothing of it reaches the card | eye |
