# Use cases: Maps

> **Category:** `MAP` · [Catalogue](./README.md)

Business talks are often about places: where we sell, where we have offices, which country grows fastest. A map makes that visible at once, and it works best when the speaker's words steer it: countries light up as they are named, the focus passes from one to the next, a country opens into its numbers. These cases are planned for the [story maps plan](../plans/story-maps/master-plan.md) and ordered by how often a business presentation needs them (rank 1 first, within each section). IDs say nothing about priority. The five core cases (011, 001, 002, 012, 003) were confirmed by the product manager on 2026-12-13 in step MP0.4 and defined (accepted with their criteria and data sets) on the same day in step MP0.6 of [P0](../plans/story-maps/P0-use-cases.md); the four of MP3 (007, 004, 005, 006) were defined on 2026-12-13 in step MP3.1, the two of MP4 (009, 010) and the one of MP5 (008) were defined by the AI on 2026-12-14 in steps MP4.1 and MP5.1 and stay so until the product owner accepts them in the test at the end, as they asked for no stops, and 013 stays `Proposed`. Cases 011, 001 and 002 are supported since MP1, 012 and 003 since MP2, and 007, 004, 005 and 006 since MP3 (the product owner's own test of these four is open); how to write them is in [Maps](../maps.md#how-to-write-a-map). Acceptance criteria and test data live in [`acceptance/maps.md`](./acceptance/maps.md), not here.

## Highlight and colour

### UC-MAP-011: Regions coloured by value, with a legend

| Field | Value |
|-------|-------|
| Summary | Western Europe's countries fill with one of three to five colour steps, light to dark, by a value such as revenue, a small stepped legend appears, and the two strongest get their names and figures |
| Sub-category | Highlight and colour |
| Labels | `data`, `progressive`, `layout` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `MP1` |
| Gaps | Variants not built: a smooth scale; filled from lowest to highest |
| Verbs | `start`, `highlight` |
| Elements | `map`, `map-region`, `legend`, `text` |
| Demo | `script:uc-map-011` |

**Audience sees:** A quiet map of Western Europe. "This is our revenue by country": the countries fill with one of three to five colour steps, from light to dark, and a small stepped legend appears. "The strongest are Germany and France": those two get their names and figures.

**Author says:** "Colour the countries by revenue, then point out the two strongest."

**Variants:** A smooth scale instead of steps; filled from lowest to highest.

**Avoid:** Red against green; more than five steps; a country without data that looks like zero.

### UC-MAP-001: Countries light up one by one

| Field | Value |
|-------|-------|
| Summary | On a quiet map of Western Europe, countries fill with colour and show their name as the speaker names them, and the earlier ones stay lit |
| Sub-category | Highlight and colour |
| Labels | `progressive` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `MP1` |
| Gaps | — |
| Verbs | `start`, `highlight` |
| Elements | `map`, `map-region`, `text` |
| Demo | `script:uc-map-001` |

**Audience sees:** A quiet map of Western Europe. "We started in France", France fills with colour and its name appears. "Then Germany", "and this year Spain": each joins and the earlier ones stay lit.

**Author says:** "Show Western Europe and light up France, Germany and Spain as I name them."

**Variants:** Several at once as one market (Germany, Austria, Switzerland).

**Avoid:** Naming every country on the map; more than five countries lit and named at once, and three or fewer is better ([How many names at once](../maps.md#how-many-names-at-once)).

### UC-MAP-002: One country in focus, the others step back

| Field | Value |
|-------|-------|
| Summary | The map stays; the named country stays bright while the other countries and the backdrop dim, and the focus passes to the next country without a flash of the full map |
| Sub-category | Highlight and colour |
| Labels | `progressive`, `recap` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `MP1` |
| Gaps | Variant not built: an outline around the focused country |
| Verbs | `start`, `highlight` |
| Elements | `map`, `map-region`, `text` |
| Demo | `script:uc-map-002` |

**Audience sees:** Three lit countries. "Let's talk about Germany": Germany stays bright, the other countries and the backdrop dim. "Now Spain": the focus passes over without a flash of the full map.

**Author says:** "Keep the map, but put the focus on Germany, then on Spain."

**Variants:** The focused country also gets an outline or a label with one number.

**Avoid:** Dimming so far that the map is no longer recognisable.

## Markers and zoom

### UC-MAP-012: Offices or sites appear as markers

| Field | Value |
|-------|-------|
| Summary | Markers drop onto the map one after the other, each with its city, and one grows to show its headcount |
| Sub-category | Markers and zoom |
| Labels | `progressive`, `data` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `MP2` |
| Verbs | `start`, `mark`, `highlight` |
| Elements | `map`, `marker`, `text` |
| Demo | `script:uc-map-012` |

**Audience sees:** The map. "We have five offices": markers drop in one after the other, each with its city. "Zurich is the largest": its marker grows and shows the headcount.

**Author says:** "Show our five offices on the map one by one, then stress Zurich."

**Variants:** Marker size by headcount; all at once; the camera zooms towards Belgium, where two offices are close together.

**Avoid:** More than about five labelled markers.

### UC-MAP-003: Zoom from the map into a country and show its numbers

| Field | Value |
|-------|-------|
| Summary | The camera moves from Western Europe into one country until it fills about half the view, the neighbours fade, and its numbers count up beside it |
| Sub-category | Markers and zoom |
| Labels | `camera`, `data`, `recap` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `MP2` |
| Verbs | `start`, `zoom`, `back` |
| Elements | `map`, `map-region`, `stat`, `text` |
| Demo | `script:uc-map-003` |

**Audience sees:** Western Europe. "Switzerland is one of our smaller markets, but the most profitable": the camera moves in until Switzerland fills about half the view, its neighbours fade, and two numbers count up beside it. "Back to the whole picture": the camera returns.

**Author says:** "Start with Europe, zoom into Switzerland, show revenue and margin, then go back."

**Variants:** A large country (France), which needs little zoom.

**Avoid:** Numbers on top of the country; zooming so close that the country is unrecognisable.

## Regions and detail

### UC-MAP-007: A country opens into its regions

| Field | Value |
|-------|-------|
| Summary | Switzerland, close up, splits into its 26 cantons in place, then the cantons with the most customers light up one by one |
| Sub-category | Regions and detail |
| Labels | `nested`, `progressive`, `camera`, `data` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `MP3` |
| Gaps | — |
| Verbs | `start`, `zoom`, `open`, `highlight` |
| Elements | `map`, `map-region`, `text` |
| Demo | `script:uc-map-007` |

**Audience sees:** Western Europe. "Let's look at Switzerland": the camera moves in, the other countries fade. "We count our customers canton by canton": the camera comes a little closer, borders appear inside Switzerland, and its blue gives way to 26 quiet cantons. The outline stays where it is. "Most of them are in Zurich", "then Bern", "and Vaud": each of the three lights up with its name, and the earlier ones stay lit.

**Author says:** "Zoom into Switzerland, open it into its cantons, and light up the three with the most customers."

**Variants:** All cantons coloured by their number of customers, with a small legend in the free corner; back to the country and to Europe at the end; Germany and its 16 states, opened straight from the whole map (`script:map-states`).

**Avoid:** Names on all 26 cantons: three to five are enough ([How many names at once](../maps.md#how-many-names-at-once)); opening a country while it is still small on the map; a canton with no customers that looks like a canton without data.

**Script sketch:** `start` the map → `zoom` into Switzerland, `others: fade` → `open` into the cantons → `highlight` Zurich, Bern, Vaud, one line each.

### UC-MAP-004: A country leaves the map and becomes the legend

| Field | Value |
|-------|-------|
| Summary | A lit country shrinks and glides to a corner with its name beside it while the map fades, and the data picture builds in the free space |
| Sub-category | Regions and detail |
| Labels | `data`, `layout`, `camera` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `MP3` |
| Gaps | — |
| Verbs | `start`, `highlight`, `decompose`, `place` |
| Elements | `map`, `map-region`, `stat`, `text` |
| Demo | `script:uc-map-004` |

**Audience sees:** Western Europe. France has the colours of its flag from the first picture on, the other countries are grey. "France is one of our largest markets": its name appears on it, on a small plate that keeps it readable. "Let's look at it in detail": the map and the other countries fade, France shrinks and glides to the top-left corner, and its name comes to stand beside it. Then the space below is free for the data. "We made 368 million euros there", "with a margin of 19.6 per cent", "and we grew by 3.2 per cent": three large numbers appear one by one and count up. France stays in its corner and says what the numbers are about.

**Author says:** "From the Europe map, take France to a corner as the legend and show its three key figures."

**Variants:** France in its colour on the map, which turns into the flag on the way to the corner (`script:map-corner` with Switzerland) or in a zoom (`script:map-flag-zoom`); another corner; the camera is close to the country before it leaves; back onto the map at the end; a very small country (Luxembourg), which grows instead of shrinking.

**Avoid:** Starting the data before the country has landed; flags in more than a few countries of one map; a second legend for the same country; a title in the same corner.

**Script sketch:** `start` the map → `highlight` France → `decompose` the map, keep France, `into: corner` → `place` three numbers, France stays → (variant) `recompose`.

### UC-MAP-005: Same picture, next country

| Field | Value |
|-------|-------|
| Summary | The country in the corner changes from France to Germany and the same figures count to the new values; the layout stays |
| Sub-category | Regions and detail |
| Labels | `data`, `recap`, `layout` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `MP3` |
| Gaps | — |
| Verbs | `start`, `highlight`, `decompose`, `place`, `swap` |
| Elements | `map`, `map-region`, `stat`, `text` |
| Demo | `script:uc-map-005` |

**Audience sees:** France in the top-left corner with its flag, its three figures below. "Germany is larger, but less profitable": Germany takes the place of France with its own flag, its name takes the place of the other name, and the figures count from the French values to the German ones. Nothing else moves, so the eye can compare. "And France once more": the same way back.

**Author says:** "Keep the picture and show the same three figures for Germany, then go back to France."

**Variants:** A third country; back onto the map, with the last country returning to its place.

**Avoid:** Figures that change places or units between two countries; more than about four countries in a row, where a comparison side by side is better.

**Script sketch:** after UC-MAP-004: `swap` France for Germany with the new `values` → `swap` back.

### UC-MAP-006: From continent to country

| Field | Value |
|-------|-------|
| Summary | The world's continents show, Europe lights up, the camera moves in and Western Europe's countries appear |
| Sub-category | Regions and detail |
| Labels | `camera`, `nested`, `progressive` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `MP3` |
| Gaps | — |
| Verbs | `start`, `highlight`, `open` |
| Elements | `map`, `map-region`, `text` |
| Demo | `script:uc-map-006` |

**Audience sees:** A quiet map of the world with six continents. "We sell on three continents": nothing moves yet. "Most of our business is in Europe": Europe lights up with its name. "And there, in these 13 countries": the camera flies into Europe in one movement, the colour and the name go, the borders of the countries appear on the way, and Western Europe fills the view. "We started in France", "then Germany": the countries light up as in UC-MAP-001.

**Author says:** "Start with the world, go into Europe, and then show the countries we entered first."

**Variants:** All continents coloured by a value; from the country map on into one country; back to the world at the end.

**Avoid:** Names on all continents and countries at the same time; staying on the world map when only one continent matters.

**Script sketch:** `start` the world → `highlight` Europe → `open` Europe into Western Europe → `highlight` France, Germany.

## Map and numbers side by side

### UC-MAP-014: Map on one side, a ranking on the other

| Field | Value |
|-------|-------|
| Summary | The map coloured by value moves to one half of the frame, and the largest markets stand as a list in the other half |
| Sub-category | Map and numbers side by side |
| Labels | `data`, `layout`, `progressive` |
| Proposed | PM, 2026-12-14 |
| Stage | `Defined (AI, 2026-12-14)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `MP5` |
| Gaps | — |
| Verbs | `start`, `highlight`, `place` |
| Elements | `map`, `map-region`, `legend`, `list`, `text` |
| Demo | `script:uc-map-014` |

**Audience sees:** Western Europe. "The stronger the colour, the more a country brings in": all countries get their colour, with a legend. "Here are the five largest": the map moves to the left half, the legend goes, and the right half shows a list with five countries and their revenue, the top three marked in blue. "The top three alone bring in more than half of our revenue": on the map, Germany, France and Spain keep their full colour and get their names; the others step back.

**Author says:** "Colour the map by revenue, then put it on the left and the five largest markets on the right."

**Variants:** The map on the right; the split from the first picture on; a chart instead of the list.

**Avoid:** More than about six rows; a list in another order than by value; the same numbers on the map and in the list.

**Script sketch:** `start` the map → `highlight` the map with its legend → `place` the list, `mapAt: left` → `highlight` the top three, `others: dim`.

### UC-MAP-015: Map and key figures, country by country

| Field | Value |
|-------|-------|
| Summary | The map stands in one half with one country lit, its three key figures in the other; with the next country the same figures count to new values |
| Sub-category | Map and numbers side by side |
| Labels | `data`, `layout`, `recap` |
| Proposed | PM, 2026-12-14 |
| Stage | `Defined (AI, 2026-12-14)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `MP5` |
| Gaps | — |
| Verbs | `start`, `highlight`, `place` |
| Elements | `map`, `map-region`, `stat`, `text` |
| Demo | `script:uc-map-015` |

**Audience sees:** Western Europe. "We start with France": France lights up. "368 million euros, a margin of 19.6 per cent, and growth of 3.2": the map moves to the left half, and three large figures count up in the right one. "Germany is larger, but less profitable": Germany lights up, France steps back, and the figures count to the German values. "Switzerland is small, and has the best margin of all": the same again. The figures keep their places, so the eye can compare.

**Author says:** "Map on the left, three key figures on the right, and go through France, Germany and Switzerland."

**Variants:** The map on the right; the countries with their flags; two figures instead of three.

**Avoid:** More than about four countries in a row, where a table is better; figures that change their order or unit between two countries; a figure without saying which country it is about.

**Script sketch:** `start` the map → `highlight` France → `place` three figures, `mapAt: left` → `highlight` Germany with `values`, `others: dim` → `highlight` Switzerland with `values`.

### UC-MAP-016: Map beside the card of each country

| Field | Value |
|-------|-------|
| Summary | Europe stands in one half and a card with the data of one country in the other; with the next country the map moves to its part of Europe and the next card takes the place of the last |
| Sub-category | Map and numbers side by side |
| Labels | `data`, `layout`, `camera` |
| Proposed | PM, 2026-12-14 |
| Stage | `Defined (AI, 2026-12-14)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `MP5` |
| Gaps | — |
| Verbs | `start`, `highlight`, `zoom`, `place` |
| Elements | `map`, `map-region`, `list` |
| Demo | `script:uc-map-016` |

**Audience sees:** Europe on the right, a card with the revenue of three countries on the left. "Three markets stand for its west, its east and its north": France, Poland and Finland light up. "In the west, France brings in the most": inside its half the map moves closer to France, whose colour turns into its flag, and the card of France takes the place of the first. "In the east, Poland grows four times as fast": the map glides over to Poland, and the card changes. The same for Finland in the north. At the end all of Europe is back, with the three lit.

**Author says:** "Europe on the right, a card per country on the left. Go from France to Poland to Finland, and move the map to each."

**Variants:** The map on the left; key figures that count on (`values`) instead of cards; the map tipped back, with the country raised; a country that opens into its regions (`map-half-moves`); the continents on `world`.

**Avoid:** Cards of different size or order, as the eye then can't compare; more than about five countries in a row; a zoom so close that the part of Europe is no longer recognised.

**Script sketch:** `start` the map and the first card, `mapAt: right` → `highlight` three countries → `zoom` into each with `replace` → `place` the first card, `mapAt: right`.

## Routes

### UC-MAP-013: A route between places

| Field | Value |
|-------|-------|
| Summary | A curved line is drawn from one place to the next along a supply chain or travel route |
| Sub-category | Routes |
| Labels | `connector`, `progressive` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `Later` |
| Gaps | Curved lines between markers with their own timing; out of scope of the maps plan, recorded for later |
| Elements | `planned:map`, `planned:marker` |
| Demo | — |

## Angled view

### UC-MAP-009: The map tips back

| Field | Value |
|-------|-------|
| Summary | The flat map tilts to an angled view and the camera moves towards a country; names stay upright |
| Sub-category | Angled view |
| Labels | `camera` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (AI, 2026-12-14)` |
| Engine | `Supported` |
| Frequency | `Low` |
| Complexity | `L` |
| Milestone | `MP4` |
| Gaps | — |
| Verbs | `start`, `highlight`, `tilt`, `zoom`, `back` |
| Elements | `map`, `map-region`, `text` |
| Demo | `script:uc-map-009` |

**Audience sees:** A flat map of Western Europe. "Our three largest markets are Germany, France and Spain": the three light up with their names. "Let's take a closer look": the map tips back, as if it lay on a table in front of the viewer. The far north gets narrower, the south comes closer, and the names stay upright and as large as they were. "Germany comes first": in one calm movement the camera goes over the tilted map to Germany, the rest steps back, and Germany stands in the middle with its name. "And that is the whole picture": the camera goes back, and the map is still tilted.

**Author says:** "Show our three largest markets on the map, then tip the map back and go to Germany."

**Variants:** Tip and go in one movement; markers on the tilted map; lay the map flat again; a country leaves the tilted map for a corner and straightens on the way; from the tilted map on into the regions of a country; on a light stage.

**Avoid:** Comparing sizes of countries on a tilted map, as near ones look larger; tipping back and forth more than once in a story; many names in the north, where they come close together; tilting only for effect while the speaker explains numbers.

**Script sketch:** `start` the map → `highlight` Germany, France, Spain → `tilt` → `zoom` into Germany → `back`.

### UC-MAP-010: Countries rise out of the map

| Field | Value |
|-------|-------|
| Summary | On the tilted map the named countries lift up, each with its number |
| Sub-category | Angled view |
| Labels | `data`, `progressive` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (AI, 2026-12-14)` |
| Engine | `Supported` |
| Frequency | `Low` |
| Complexity | `L` |
| Milestone | `MP4` |
| Gaps | — |
| Verbs | `start`, `tilt`, `highlight` |
| Elements | `map`, `map-region`, `text` |
| Demo | `script:uc-map-010` |

**Audience sees:** A map of Western Europe. "Where did the money come from?": the map tips back. "Germany brought in 412 million euros": Germany lights up and rises out of the map like a piece of a puzzle, with sides and a shadow, its name and 412 on top. "France 368": France rises beside it. "And Spain 214": Spain rises. Then the three stand equally high over the grey map, each with its number.

**Author says:** "On the angled map, let Germany, France and Spain rise one after the other, each with its revenue."

**Variants:** The top countries in two groups, equally high, where the colour tells the top three from the next two; another height for the whole map; go into a raised country; lay the map flat, and the countries go down; a raised country leaves for a corner; on a light stage.

**Avoid:** More than five raised countries; a raised country in front of a small one you talk about, as it hides it; heights that differ between countries, as colours and figures show differences better.

**Script sketch:** `start` the map → `tilt` → `highlight` Germany with figure, `raise: even` → `highlight` France → `highlight` Spain.

## Photos

### UC-MAP-008: A photo inside the country

| Field | Value |
|-------|-------|
| Summary | On the tilted map a country rises with a landscape inside its outline, and the camera goes close while the speaker introduces the country |
| Sub-category | Photos |
| Labels | `layout`, `camera` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (AI, 2026-12-14)` |
| Engine | `Supported` |
| Frequency | `Low` |
| Complexity | `M` |
| Milestone | `MP5` |
| Gaps | Not built: a photo for a country that is first shown in its colour |
| Verbs | `start`, `tilt`, `highlight`, `zoom`, `back` |
| Elements | `map`, `map-region`, `text` |
| Demo | `script:uc-map-008` |

**Audience sees:** A quiet map of Western Europe. "One of them is special to us": the map tips back. "It lies right in the middle": Switzerland rises out of the map, and a landscape appears inside its outline, with snowy peaks over green slopes; its sides show the same picture, darker. "Let me take you to Switzerland: mountains, lakes, and one of our most loyal markets": the camera moves in and the neighbours fade. No name is written on it, as the speaker says it. Then nothing moves but the landscape, which drifts very slowly while the speaker goes on. "And back to all our markets": the camera returns to the tilted map with raised Switzerland.

**Author says:** "Tilt the map of Europe, let Switzerland rise with a mountain landscape inside, and go close while I introduce it."

**Variants:** With the name of the country, on a small plate; the country goes to a corner with its photo; the next country takes its place; on a flat map; photos in two countries; on a light stage.

**Avoid:** Photos in more than two or three countries at once; a photo with words, faces or a logo, as the outline cuts them; a photo in a country as small as Luxembourg; a photo in a country that is coloured by value; two neighbouring photos in a zoom with `others: "keep"`, as the second one competes with the first; a photo whose licence you don't know.

**Script sketch:** `start` the map, Switzerland with `"photo"` → `tilt` → `highlight` Switzerland, `raise: even`, `label: none` → `zoom` into Switzerland, `others: fade`, `label: none` → `back`.
