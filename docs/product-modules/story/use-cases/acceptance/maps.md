# Acceptance criteria: Maps

> **Category:** `MAP` · [Catalogue](../README.md) · use cases in [`maps.md`](../maps.md) · shared criteria in [`common.md`](./common.md)

One section per core case, in priority order. Each row is answered yes or no. *auto* rows are tested without a browser, on what `story-core` computes: the picture at a moment (`stateAt`), the map index (`packages/story-core/src/maps/`: region ids, names, boxes, label anchors) and the colour scale. Everything that needs eyes is *eye*.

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
