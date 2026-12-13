# Use cases: Maps

> **Category:** `MAP` · [Catalogue](./README.md)

Business talks are often about places: where we sell, where we have offices, which country grows fastest. A map makes that visible at once, and it works best when the speaker's words steer it: countries light up as they are named, the focus passes from one to the next, a country opens into its numbers. These cases are planned for the [story maps plan](../plans/story-maps/master-plan.md) and ordered by how often a business presentation needs them (rank 1 first, within each section). IDs say nothing about priority. The five core cases (011, 001, 002, 012, 003) were confirmed by the product manager on 2026-12-13 in step MP0.4 and defined (accepted with their criteria and data sets) on the same day in step MP0.6 of [P0](../plans/story-maps/P0-use-cases.md); the other eight stay `Proposed`. Cases 011, 001 and 002 are supported since MP1; how to write them is in [Maps](../maps.md#how-to-write-a-map). Acceptance criteria and test data live in [`acceptance/maps.md`](./acceptance/maps.md), not here.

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
| Elements | `map`, `region`, `legend`, `text` |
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
| Elements | `map`, `region`, `text` |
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
| Elements | `map`, `region`, `text` |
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
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `MP2` |
| Gaps | Marker kind placed by longitude and latitude, with labels that avoid each other (MP2) |
| Elements | `planned:map`, `planned:marker` |
| Demo | — |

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
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `L` |
| Milestone | `MP2` |
| Gaps | Deep zoom into a country with a steady outline and border width; numbers placed beside the country (MP2) |
| Elements | `planned:map`, `planned:region`, `stat` |
| Demo | — |

**Audience sees:** Western Europe. "Switzerland is one of our smaller markets, but the most profitable": the camera moves in until Switzerland fills about half the view, its neighbours fade, and two numbers count up beside it. "Back to the whole picture": the camera returns.

**Author says:** "Start with Europe, zoom into Switzerland, show revenue and margin, then go back."

**Variants:** A large country (France), which needs little zoom.

**Avoid:** Numbers on top of the country; zooming so close that the country is unrecognisable.

## Regions and detail

### UC-MAP-007: A country opens into its regions

| Field | Value |
|-------|-------|
| Summary | Switzerland's outline splits into cantons, then single cantons light up |
| Sub-category | Regions and detail |
| Labels | `nested`, `progressive` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `MP3` |
| Gaps | Map `ch/cantons` and the step from a country to its regions (MP3) |
| Elements | `planned:map`, `planned:region` |
| Demo | — |

### UC-MAP-004: A country leaves the map and becomes the legend

| Field | Value |
|-------|-------|
| Summary | A lit country shrinks and glides to a corner with its name beside it while the other countries fade, and the data picture builds in the free space |
| Sub-category | Regions and detail |
| Labels | `data`, `layout`, `camera` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `MP3` |
| Gaps | A region that detaches from the map as the same element and moves to a corner as the legend of a data picture (MP3) |
| Elements | `planned:map`, `planned:region` |
| Demo | — |

**Audience sees:** Western Europe with France lit. "Let's look at France in detail": the other countries fade, France shrinks and glides to the top-right corner with its name beside it, and the data picture builds in the free space.

**Author says:** "From the Europe map, take France to the top-right corner as the legend and show its three key figures."

**Variants:** Other corners; back onto the map at the end.

**Avoid:** Starting the data before France has landed.

### UC-MAP-005: Same picture, next country

| Field | Value |
|-------|-------|
| Summary | The legend changes from France to Germany and the same figures count to the new values; the layout stays |
| Sub-category | Regions and detail |
| Labels | `data`, `recap` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `MP3` |
| Gaps | Needs UC-MAP-004; swapping the legend country while the figures re-count (MP3) |
| Elements | `planned:map`, `planned:region` |
| Demo | — |

### UC-MAP-006: From continent to country

| Field | Value |
|-------|-------|
| Summary | The world's continents show, Europe lights up, the camera moves in and Western Europe's countries appear |
| Sub-category | Regions and detail |
| Labels | `camera`, `nested`, `progressive` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `MP3` |
| Gaps | Map `world` with continents and the camera step from a continent to its countries (MP3) |
| Elements | `planned:map`, `planned:region` |
| Demo | — |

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
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Low` |
| Complexity | `L` |
| Milestone | `MP4` |
| Gaps | Tilted map view (2.5D, still SVG) with upright labels (MP4) |
| Elements | `planned:map` |
| Demo | — |

### UC-MAP-010: Countries rise out of the map

| Field | Value |
|-------|-------|
| Summary | On the tilted map the named countries lift up, each with its number |
| Sub-category | Angled view |
| Labels | `data`, `progressive` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Low` |
| Complexity | `L` |
| Milestone | `MP4` |
| Gaps | Needs UC-MAP-009; raised regions with a number each (MP4) |
| Elements | `planned:map`, `planned:region` |
| Demo | — |

## Photos

### UC-MAP-008: A photo inside the country

| Field | Value |
|-------|-------|
| Summary | A landscape fades in within the country's outline and drifts slowly while the speaker introduces the country |
| Sub-category | Photos |
| Labels | `layout` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Low` |
| Complexity | `M` |
| Milestone | `MP5` |
| Gaps | An image clipped to a region's outline; optional extra of the maps plan (MP5) |
| Elements | `planned:map`, `planned:region` |
| Demo | — |
