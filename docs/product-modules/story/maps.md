# Feature: Maps

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P2-medium`
> **MVP:** No

## Overview

A story can show a map: countries lit in turn, one country in focus, regions coloured by value with a legend, markers for offices, a zoom into a country, a country that leaves the map and becomes the legend of a data picture, a map that tips back so that countries can rise out of it, and a photo that fills a country.

The map use cases and the map verbs play in the player's section *Maps* (`apps/story/src/components/map-demos.ts`, `verb-demos.ts`).

**Built:**

| Phase | What a story can show |
|---|---|
| MP1 | Western Europe; countries that light up, step back or take a colour by value; names, figures and a legend; dark and light backgrounds |
| MP2 | Places as markers; a zoom into a country, with up to three numbers beside it |
| MP3 | Three maps, one on the other: the world, Western Europe, the cantons of Switzerland. [A region that opens into its parts](#a-country-opens-into-its-regions), [a country as the legend](#a-country-as-the-legend) and the next country in its place |
| MP4 | The angled view: [a map that tips back](#a-map-that-tips-back) with upright names, and countries that [rise out of it](#what-a-height-means) with their numbers |
| MP5 | [A photo inside a country](#a-photo-inside-a-country); Germany opens into its 16 states |

Maps are drawn as SVG from boundary data, not from finished pictures. The aim is to show the capability, not to cover the world.

## Links

- Decisions, options and data licences: [ADR-004](../../technical-architecture/adr-004-story-maps.md)
- Plan and phases: [story maps master plan](./plans/story-maps/master-plan.md)
- Milestones MP0 to MP5: [roadmap](./roadmap.md#maps)
- Use cases: [use-cases/maps.md](./use-cases/maps.md) and their [acceptance criteria](./use-cases/acceptance/maps.md)
- Demos: `/lab?script=uc-map-001`, `uc-map-002`, `uc-map-011`, `uc-map-012`, `uc-map-003`, `uc-map-007`, `uc-map-004`, `uc-map-005`, `uc-map-006`, `uc-map-014`, `uc-map-015`, `uc-map-016`; more ways to use them: `map-corner`, `map-flag-zoom`, `map-half-moves`, `map-cantons-value`, `map-world-to-canton`
- Tilted map: `/lab?script=uc-map-009`, `map-tilt`, `map-tilt-zoom`; raised countries: `uc-map-010`, `map-top-markets`
- A photo in a country: `/lab?script=uc-map-008`, `map-photo`; the states of Germany: `map-states`

## How to write a map

A map is written inline in a story script. `regions` lists the countries the story acts on, as a code (`"FR"`) or with more fields; all others are part of the quiet backdrop.

The engine makes one element of kind `map-region` for each entry of `regions`, a child of the map, with its name and figure as `text` children. Stories saved before the kind had this name say `region`; they still load and play.

```jsonc
{ "id": "europe", "content": { "kind": "map", "map": "western-europe", "names": "full",
  "regions": [{ "code": "ES", "value": 214 }, { "code": "FR", "value": 368, "figure": "368" }, { "code": "IE", "value": null }, "…"] } }
{ "id": "legend", "content": { "kind": "legend", "mapId": "europe", "title": "Revenue, M EUR" } }
```

| Field | What it does |
|---|---|
| `names` | `full` (default) or `code` for two letters. On the map, or on one region |
| `nameSize` | `small`, `normal` (default) or `large`: the size of names and figures. On the map for all of them, or on one region or marker. [Larger or smaller names](#larger-or-smaller-names) |
| `name`, `figure` | Your own words for a region's name; a figure to show under it. A figure is text of its own: it is not taken from `value` |
| `value` | The number that gives the country its colour. `null` means no data |
| `tone` | The colour of a country without a value. Omitted: `primary` |
| `photo` | A picture that fills the country when it is lit, instead of its colour. Not together with `value`. [A photo inside a country](#a-photo-inside-a-country) |
| `flag` | `true` fills the country with its flag; `"close"` turns its colour into the flag in a zoom or on the way to a corner. [A flag in a country](#a-flag-in-a-country) |
| `raiseHeight` | On the map: how high its [raised countries](#what-a-height-means) stand, 6 to 72 px. Omitted: 18 |
| `scale` | `steps` (3, 4 or 5), your own `breaks`, or a `tone`. See [Colour by value](#colour-by-value) |

Show the map in `start`, where it fills the view. Then use the verb [`highlight`](./motion-verbs.md#highlight-on-a-map): countries light up with their names, `others: 'dim'` lets the rest step back, `label` chooses between no label, the name, or name and figure, and `legend` brings in the legend.

**A country in other verbs:** [`zoom`](./motion-verbs.md#zoom-into-a-region) into one takes the camera close to it, and the rest of the map steps back ([how far](#how-much-of-the-map-stays-in-a-zoom)); with `others: 'keep'` only the camera moves. `focus` takes it off the map together with its name; on its way it lies over the map and under titles.

**Limits today:** [four built-in maps](#built-in-maps), and regions inside a country only for Switzerland and Germany; the author writes the script by hand (an AI author may not write maps yet); the story editor has no map among its demos. Not built: a smooth colour scale, filling from the lowest to the highest value, an outline around the country in focus.

## Places as markers

```jsonc
{ "id": "europe", "content": { "kind": "map", "map": "western-europe", "regions": [],
  "markers": [{ "name": "Zurich", "lon": 8.5417, "lat": 47.3769, "figure": "180 people" }, { "name": "Brussels", "lon": 4.3517, "lat": 50.8503 }, "…"] } }
```

- **Size:** a marker is a dot of 16 px on a 1920 frame, in the whole map and close to a city. With `markerSize: "value"` its area follows each marker's `value`, from 14 to 48 px.
- **Showing them:** markers wait hidden. The verb [`mark`](./motion-verbs.md#mark-on-a-map) lets them drop in, and `highlight` stresses some of them.
- **Labels** stand beside their dot: name 22 px, figure 28 px ([`nameSize`](#larger-or-smaller-names) changes it). The engine picks the side: right if nothing is there, else left, above or below. It keeps labels off other markers, their labels and the edge of the map, and where it can also off the names of regions. So of two close cities such as Brussels and Antwerp, one has its name on the left and one on the right.
- **Its country:** a [zoom into a country](./motion-verbs.md#zoom-into-a-region) keeps the markers of that country only. Without a word about it, a marker belongs to the smallest country whose box holds it: right for the five offices, but near a border it can be wrong. `"country": "CH"` on the marker says it for sure, also for a country the map has no region for (`CZ`). A code whose country can't be at that place is refused, and so is `UK`, whose code is `GB`.
- **Your own side:** `labelAt` (`right`, `left`, `above`, `below`) on a marker. The other labels make room for it.
- The sides are chosen once, for a map that fills the frame and with every label shown. A label keeps its side in every picture and every zoom. On a much smaller map labels can overlap; `compile-script` warns about it.

## Colour by value

- **Four steps** by default, from light to dark: the darkest is the highest. You may ask for three or five. With only three different values there are three steps; fewer than three is an error.
- **The limits** lie in the natural gaps of the data and are rounded, so similar countries share a colour and every step is used. For the demo: 60, 150 and 300. You may give your own `breaks`.
- **The range** runs from the lowest to the highest value in the data (6 to 412 in the demo). The legend shows both ends and the limits, with as many decimals as they need (13.4 · 17.5 · 25.0 · 27.5). Your own `decimals` may not make a limit read as another number, and a limit may have six decimals at most: give 0.333 in `breaks`, not a third.
- **No data** (`null`) is grey with stripes and has its own line in the legend, so it never looks like zero. On a map coloured by value, every country you list needs a `value`, `null` or a `tone` of its own; otherwise it would look like the highest step, so it is an error.

## Notes

- Borders are as Natural Earth draws them, including disputed areas, except Crimea, which is drawn as part of Ukraine (product owner, 2026-12-13). Variants may come later.
- A country's name is centred at the height of the country's centre of area, halfway between its borders there. The United Kingdom's is set by hand, in its widest part.
- The size of a name follows its country: 28, 22 or 18 px on a 1920 frame, the largest at which the words are at most about 1.25 times as wide as the land. 18 is the smallest that still reads, so the names of the Netherlands, Denmark and Portugal go over their borders a little. A name of several words may take two lines ("United / Kingdom"). A figure gets smaller along with its name.
- Luxembourg is smaller than any readable name, so its name (18 px) and figure stand right under it and leave the country visible. So do those of Basel-Stadt and the two Appenzells among the cantons, and that of Bremen among the states of Germany. The build config sets this per country (`labelSide: 'below'`). When the camera is so close that the name fits (from about 7 times), it sits on the country.
- `names: 'code'` on an inline map, or on one of its regions, shows two letters instead: FR, DE, CH, and UK for the United Kingdom (its ISO code, used in scripts, is GB). A `name` of your own wins.
- Source credit is shown on the map where a data source requires it.

## Built-in maps

| Map | Regions | Outlines, KB | Lies on |
|---|---|---|---|
| `world` | Six continents: `AF` Africa, `AS` Asia, `EU` Europe, `NA` North America, `OC` Oceania, `SA` South America | 150 | — |
| `western-europe` | [13 countries](#countries-of-western-europe) | 198, close up 401 | Europe of `world`, nearly: the two have different projections |
| `europe` | 39 countries: those of `western-europe`, and the north, east and south-east of Europe | 195, close up 395 | Europe of `world`, nearly |
| `ch/cantons` | The 26 cantons of Switzerland, by their two letters (`ZH`, `BE`), with English names | 47, close up 69 | Switzerland of `western-europe`, exactly |
| `de/laender` | The 16 states of Germany, by the two letters of their ISO code (`BY`, `NW`), with English names | 60, close up 145 | Germany of `western-europe`, exactly |

A region's code belongs to its map: `BE` is Belgium on one, Bern on another and Berlin on a third. `ch/cantons` and `de/laender` show no land around their country.

**`western-europe` or `europe`?** Take `western-europe` for a story about the west: its countries are larger, and the cantons and states open from it, not from `europe`. Take `europe` when the story goes to the north or the east. On `europe`, Russia, Turkey, Kosovo, Andorra, Monaco, San Marino, Liechtenstein and the Vatican are plain land: they can't be highlighted.

On `world`, Europe ends at the Urals and the river Ural. Cyprus belongs to Europe; Turkey, Georgia, Armenia and Azerbaijan belong to Asia (product owner, 2026-12-13). Antarctica is not drawn. [Every rule](../../../packages/story-maps/SOURCES.md#continents).

A map that lies on another one is its region in detail: [`open`](./motion-verbs.md#open-a-region) goes from one to the other, and `back` returns. Demos: `uc-map-006` (from the world into Europe, then France and Germany), `map-world-to-canton` (from the world to Zurich and all the way back), `uc-map-007` (Switzerland and its three cantons with the most customers) and `map-cantons-value` (the cantons coloured by customers, and both ways back), `map-states` (Germany and its states, coloured by revenue).

## Countries of `western-europe`

Confirmed by the product manager on 2026-12-13 (step MP0.4 of [P0](./plans/story-maps/P0-use-cases.md)). These 13 countries can be highlighted and acted on: Portugal, Spain, France, Ireland, United Kingdom, Belgium, Netherlands, Luxembourg, Germany, Switzerland, Austria, Italy, Denmark. Other neighbours are drawn as plain land that can't be highlighted, so the map has no cut edges.

Each country is drawn with its main part only, so that far-away parts don't stretch its box:

| Drawn | Not drawn |
|---|---|
| Corsica; the Balearics; Shetland, Orkney and the Hebrides; Northern Ireland; Sardinia, Sicily and Pantelleria; Bornholm | Overseas parts of France and the Netherlands; the Canaries, Ceuta and Melilla; the Azores and Madeira; Lampedusa |

Islands under about 30 km² are left out everywhere. The Isle of Man, Jersey, Andorra, San Marino and Liechtenstein are land of their own, not part of a neighbour. Source and rebuild: [`packages/story-maps/SOURCES.md`](../../../packages/story-maps/SOURCES.md).

## Colours

A map takes every colour from the story's [theme](./vocabulary-and-theme.md#tone-roles-and-theme). The stage is dark unless `theme.background` sets another colour; a light one gives the map its light look:

| What | Colour |
|---|---|
| Lit country, steps of a scale | `primary`, or the tone of the region or the scale |
| Borders, the edge around a name, the lines of "no data" | The stage's `background`, so a border looks like a cut |
| Quiet land, "no data" | A grey for a dark or a light stage, in the tint of `neutral` |
| Names, figures, legend | The ink of the stage: light on dark, dark on light |
| Name and figure on a strong country, light stage | White, when white reads better there than the dark ink and both fit on the land (`labelRoom`, and `close` when the camera is close). Names that reach over the border, or stand below their country, stay dark |
| Name of a marker on a strong country, light stage | The same, when all its letters lie on that country, such as "Zurich" close to Switzerland. Elsewhere dark |

On a light stage, a name turns white or dark along with its country's `highlight`, so nothing jumps when a country lights up or steps back (`regionInk`).

On both stages the darkest step is the strongest. The steps go from lightness 0.86 to 0.54 on a dark stage and from 0.79 to 0.54 on a light one, where paler steps would be lost between the stage and the quiet land. A grey `primary` and `neutral` with a grey `background` give a map in greys only.

Examples for `/lab?script=`: `map-light`, `map-light-focus`, `map-greyscale`.

## Seen from far away

Checked on 2026-12-13 in pictures of the three demos, also made smaller and paler to stand in for distance and a bright room; not yet with a real projector.

- Names (28 px), figures (36) and the legend (24 to 28) can be read from about six times the height of the screen. The numbers of the legend are the smallest and the first to go. Names of 22 and 18 px need a closer seat.
- In a bright room with a weak projector the quiet land almost disappears behind a country in focus on the dark stage. The lit countries and their names stay clear. A light background may be the better choice there.

## How much of the map stays in a zoom

`others` on the [zoom into a country](./motion-verbs.md#zoom-into-a-region):

| `others` | When | The rest of the map |
|---|---|---|
| `clear` (default beside numbers, in [one half](#map-and-numbers-side-by-side)) | The country is one of several, and its neighbours show where it is | As clear as on the whole map |
| `dim` (default in the whole view) | The country stays in the centre and is explained further | Stepped back, but its neighbours can be seen |
| `faint` | The same, when the neighbours should draw less attention | Fainter |
| `fade` | The country then travels to the top-left corner and becomes a legend ([how](#a-country-as-the-legend)) | Nearly gone |
| `keep` | Only the camera moves, as towards two close offices | As it was |

To show numbers of the country beside it, name them in the zoom's [`reveal`](./motion-verbs.md#zoom-into-a-region). Each takes the next colour of the player, or the one its [`tone`](./vocabulary-and-theme.md) names; the theme's `palette` says which colour that is:

```json
{ "id": "margin", "tone": "positive", "content": { "kind": "stat", "value": 27.5, "label": "Margin" } }
"theme": { "palette": { "positive": "#be123c" } }
```

## Larger or smaller names

`nameSize` on the map changes all names, on one country or marker only that one, which wins over the map:

```jsonc
{ "kind": "map", "map": "western-europe", "regions": [], "nameSize": "large", "markers": ["…"] }   // make all names larger
{ "name": "Zurich", "lon": 8.5417, "lat": 47.3769, "figure": "180 people", "nameSize": "large" }   // make one name larger
```

| `nameSize` | Marker: name, figure | Country: name |
|---|---|---|
| `small` | 18, 24 px | one step down: 28 → 22, 22 → 18; 18 stays, as smaller type does not read. [Close up](#names-when-the-camera-is-close) 28 px, or 0.7 times the size that fits |
| `normal` | 22, 28 px | the size that fits its land: 28, 22 or 18 px. Close up 40 px, or less where the country is narrow |
| `large` | 28, 36 px | one step up: 18 → 22, 22 → 28, 28 → 36. Close up 52 px, or 1.3 times the size that fits |

- A country's figure keeps its ratio to the name (36 to 28). Dots keep their size.
- A name of several words takes two lines when it does not fit its land on one at the new size. Luxembourg's name stays below the country until the camera is close.
- Labels of markers keep their size close up, like the dots.
- The labels of markers find their sides for the new size. What then still covers something is reported by `compile-script`, like any overlap: use a smaller size, a two-letter name or another side (`labelAt`). Only letters count, not the air above and below them.
- On a light background a larger name may no longer fit its country, and then it is dark instead of white.
- **Feedback from users:** the values are words, so that a person or a model can act on "the names are too small" or "make Zurich larger" without pixels. When AI may write or revise maps (it may not yet), such feedback maps to this setting: about all names, on the map; about one, on that country or marker.

## Names when the camera is close

When the camera goes [into a country](./motion-verbs.md#zoom-into-a-region), names don't grow with the land, which would make them huge. They get the size that suits the land as large as it is drawn, in pixels of a 1920 frame:

- Names of other countries, and all names in a zoom with `others: "keep"`, go by the distance alone: from twice as close as a view of the whole map, a name that fits its land has 40 px. One that does not fit has 28, 22 or 18 px, chosen as in the whole map. Switzerland goes from 22 to 40 px. A figure gets larger along with the name.
- `nameSize` counts here too: 28 px with `small`, 52 px with `large`, for the whole map or for one country.
- The name of the country a zoom goes into is as large as fits on the land, up to 40 px, however near the camera comes: Luxembourg 23, United Kingdom 25 on two lines, Italy and Portugal 32, the others 40. Every letter then lies on the country. In Portugal a step in the border cuts the line of the name, so there it stands 18 px higher than in the whole map. The map index holds what is needed for this (`close`).
- It keeps that size and place as long as the camera stays there, also when a later step highlights another country or makes the rest of the map normal again.
- Luxembourg's name moves from below the country onto it.
- When a marker of that country, or its label, stands where the name would be, the name goes to the nearest free place on the land: "Spain" stands under "Madrid". It gets smaller only if it fits nowhere at its size. Markers that still wait count too, so the name does not move when they appear. Checked with the capitals of all 13 countries: only Spain and the Netherlands need it; with `nameSize: "large"` also Ireland and Switzerland. If nothing is free, the name stays and `compile-script` reports the overlap, as in Luxembourg when its capital has a figure too.
- The name comes in the last 40% of the way, when the country is large enough for it. Before, it would lie over the names of the offices there. On the way back it goes first.
- On a light background a name that fits its country at the end is white there.

## A map that tips back

The verb [`tilt`](./motion-verbs.md#tilt-a-map) lays a map back, up to 55°; names, figures, markers, titles and legends stay upright and as large as before.

```jsonc
{ "verb": "highlight", "on": ["europe-de", "europe-fr", "europe-es"], "line": "Our three largest markets are Germany, France and Spain." }
{ "verb": "tilt", "map": "europe", "line": "Let's take a closer look." }
{ "verb": "zoom", "into": "europe-de", "line": "Germany comes first." }
{ "verb": "back", "line": "And that is the whole picture." }
```

Tip a map once in a story, as a change of view, and not to decorate numbers. Near countries look larger than far ones, so don't compare sizes there. For a movement round the map, mountains or satellite pictures it is the wrong tool: those need [real 3D](../../technical-architecture/adr-004-story-maps.md#when-real-3d-is-a-clear-advantage).

How it is drawn:

- **Sharp at every zoom.** The player works out the outlines for every picture and draws them as lines of 1.5 px on the frame. A browser's own perspective would blur them close up ([ADR-004](../../technical-architecture/adr-004-story-maps.md)).
- **No jump.** At the start of the tilt the map has the colours, borders and order of the flat one. For that, a story with a tilt is drawn from its first picture on like one that zooms into a map.
- **The far side and the slanted sides fade out**, the more the map is tilted, so it doesn't look cut off. Countries of the story never fade at the edge.
- **Ink on a light stage.** A country looks lower on a tilted map, and the name of an office covers more of the land behind it. Where a name no longer lies on its country, it turns dark during the tilt.
- **A country that leaves** the map straightens on its way, as it stands upright in a corner, and lies down again when it comes back.
- **Lines** (`connect`) end at the edge of the country as it is seen, as on a flat map.
- **Offices close to each other** get closer: two markers that just stand apart on the flat map may touch on the tilted one, as Brussels and Antwerp do at 45°. The check of the pictures says so; leave one out, or zoom in.
- **Don't tilt the world.** It is allowed and looks weak: the map becomes a strip with much empty stage above it, and its far north gets flat. Tilt Western Europe or a map of cantons, or go from the flat world into a continent first.
- **`explain` is refused** for a country in its place on a tilted map, as it would stand upright there. Lay the map flat, or send the country to a corner first.

<a id="how-raised-countries-are-drawn"></a>**How raised countries are drawn** (`tilt/raised-paths.ts`, `RaisedRegions`). They lie over all flat countries, from low to high and not from back to front: neighbours reach around each other, and seen from above the higher point is always the nearer one.

1. One shadow for all, to the lower right, with a hard edge. Where two overlap it isn't darker.
2. Level by level, the sides of every country that reaches the level, then the tops that end there. Only the sides that face the viewer are drawn. Heights within 3 px are one level; more than one shows only while some countries rise and others stand.

The sides have the country's own colour with 45% black (30% on a light stage), so a pale country has pale sides. A country with a photo has the photo on its sides too, 60% darker. The top keeps the colour of the legend exactly. A raised country that leaves the map loses its sides while it straightens up. A raised country can hide a small one behind it; leave the small one out of that step, or tilt less.

<a id="what-a-height-means"></a>**What a height means.** On a tilted map countries can [rise](./motion-verbs.md#raised-countries), at most five at once. All raised countries of a map are equally high, so a height says only "this one".

- **How high:** 18 px. `"raiseHeight"` on the map sets another height for all its countries, from 6 to 72 px.
- **Differences between countries** are for colours and figures, not for heights. A height by value was tried and taken out: it looked awkward, and a large country looks like more than it is. Columns that grow out of a country are an idea for later.
- A raised country covers what lies just north of it: 18 px hide about 13 px at 45°. The higher, the more: with 72 px, Germany and France hide Belgium and most of Switzerland.

One by one, each with its figure (`uc-map-010`):

```jsonc
{ "verb": "highlight", "on": ["europe-de"], "label": "figure", "raise": "even", "line": "Germany brought in 412 million euros." }
{ "verb": "highlight", "on": ["europe-fr"], "label": "figure", "raise": "even", "line": "France 368." }
```

**The top countries in two groups** (`map-top-markets`): all rise equally, and the colour tells the top three from the next two. Give the second group a `tone`, and a colour for it in the theme, paler than the first:

```jsonc
"theme": { "palette": { "accent": "#5b7db1" } }
// regions of the map: Germany, France and Spain in "primary", which needs no words
{ "code": "IT", "figure": "187", "tone": "accent" }
```

## A country opens into its regions

"We count our customers canton by canton." The country splits in place into the map of its parts: [`open`](./motion-verbs.md#open-a-region). The same verb goes from a continent of the world to its countries.

```jsonc
{ "id": "cantons", "content": { "kind": "map", "map": "ch/cantons", "regions": ["ZH", "BE", "VD"] } }
// the steps
{ "verb": "zoom", "into": "europe-ch", "others": "fade", "line": "Let's look at Switzerland." }
{ "verb": "open", "region": "europe-ch", "into": "cantons", "line": "We count our customers canton by canton." }
{ "verb": "highlight", "on": ["cantons-zh"], "line": "Most of them are in Zurich." }
```

- Show the outer map in `start`; the inner one waits off screen until `open`.
- The inner map starts quiet and without names. Light up three to five regions, or colour all of them by value with a legend in a free corner.
- `back` closes it again.
- A country as large as Germany opens straight from the whole map, without a `zoom` first. A few small islands, such as Borkum, are only on the map of its states, and appear while it opens.
- On the map of the states of Germany, all 16 names stand clear of each other, also with short figures such as "31 M". Longer ones can still touch.
- For names in another language, give them: `{ "code": "BY", "name": "Bayern" }`.
- From the world into Europe, the world is gone a little after the middle of the flight, and Europe's map then grows alone for a moment. The two maps have different projections, so their coasts lie further apart the closer the camera comes. If the world stayed longer, they would show double.

## A photo inside a country

"Let me take you to Switzerland: mountains, lakes." While the country lights up, a landscape appears inside its borders and drifts there slowly.

```jsonc
{ "id": "europe", "content": { "kind": "map", "map": "western-europe", "regions": [{ "code": "CH", "photo": "alps.jpg" }, "FR", "DE"] } }
// the step
{ "verb": "zoom", "into": "europe-ch", "others": "fade", "line": "Let me take you to Switzerland." }
```

- **The photo takes the place of the country's colour.** It shows as strongly as the country is lit, so it needs no step of its own: `highlight`, `zoom`, `decompose` into a corner, `swap`, `tilt` and `raise` work as without it. A quiet country shows none.
- **The file** lies in `apps/story/public/photos/`. A script gives only its name: small letters, digits and "-", ending in `.jpg` or `.webp`. An address is refused, so a story never asks another server for a picture.
- **Size:** about 1600 px wide, at most 400 KB. It is cut to the country's proportions, never stretched, so what matters belongs in its middle.
- **Licence:** the repository is public, so a committed photo is published. Only your own pictures or ones without conditions (CC0, public domain), each with a row in [`SOURCES.md`](../../../apps/story/scripts/photos/SOURCES.md).
- **Not with a `value`:** the photo would hide the colour that stands for it.
- **A missing file** stops nothing: the country shows its colour. So does a file that doesn't come within 8 seconds. A file you add later shows after a reload of the page.
- The drift follows the time of the story, so it stands still when the story stops, also between two steps. The photo is 20% darker than the file. A name on it stands on a plate ([A flag in a country](#a-flag-in-a-country)).
- On a tilted map the photo stays upright, like a view through a window. The sides of a raised country show the photo too, darker, so they always match it (`uc-map-008`).
- Best for one to three countries, and not for tiny ones such as Luxembourg.

## A country as the legend

"France is one of our largest markets. Let's look at it in detail." The country leaves the map, travels to a corner of the frame with its name, and the numbers about it take the middle: [`decompose` with `into: "corner"`](./motion-verbs.md#a-country-in-a-corner).

```json
{ "verb": "decompose", "from": "europe", "keep": ["europe-fr"], "into": "corner", "line": "Let's look at it in detail." }
{ "verb": "place", "picture": { "body": { "layout": "row", "items": ["revenue", "margin", "growth"] } }, "stay": ["europe-fr"], "counting": true, "lines": ["…", "…", "…"] }
{ "verb": "swap", "out": "europe-fr", "in": "europe-de", "values": { "revenue": 412, "margin": 18.2, "growth": 4.1 }, "line": "Germany is larger, but less profitable." }
```


- The map leaves completely, so the numbers stand on a clean stage. `recompose` brings it back as it was.
- The name has 40 px, 28 with `nameSize: "small"` and 52 with `"large"`.
- Give each number a `tone` of its own, and not `primary`, the blue of the country. The demos keep the colours that revenue and margin have beside a country on its map, and add a third one:

  ```json
  "theme": { "palette": { "accent": "#7c3aed", "positive": "#0f766e", "warning": "#b45309" } }
  ```

  Revenue is `accent` (purple), margin `positive` (green) and growth `warning` (brown-orange); each has a contrast of at least 4.8 on its card. **Don't leave the `tone` out:** then the player gives out six colours by the place of the element in the story, one of them is the same blue, and it changes when a country is added before it. In `map-corner` the growth of Luxembourg would be blue beside the blue country.
- With `"sizedBy": "box"` the type follows the card, and the same `width` (660 for "19.6 %") makes the cards equally wide.
- On a light background the name turns from white to dark as it leaves the land.
- Demos: `uc-map-004` (France and three numbers), `map-corner` (Switzerland after a zoom and back onto the map, then Luxembourg), `uc-map-005` (France, Germany, France).
- The next country: [`swap`](./motion-verbs.md#the-next-country) puts Germany in the place of France while the same numbers count to its values. Up to about four countries in a row; for more, a comparison side by side is better.
- A small country is drawn much larger there than on the map (Luxembourg about 13 times), so the story loads the fine outlines.
- The corner is the top-left one, as one reads the country first and then its name. `at` names another.
- Don't put a title into the same corner: `place` and `grow` would keep clear of it, but the country names the picture already.

## A flag in a country

`flag` on a country fills its outline with its flag, instead of its colour:

| `flag` | When the flag shows | Demo |
|---|---|---|
| `true` | From the first picture on, also while the country is quiet | `uc-map-004`, `uc-map-005` |
| `"close"` | On the whole map the country has its colour. While the camera goes into it, or while it goes to a corner, the colour turns into the flag, and back again on the way back | `map-flag-zoom`, `map-corner` |

```jsonc
"regions": [{ "code": "FR", "flag": true }, { "code": "DE", "flag": "close" }]
```

- **For one or a few countries on a map.** With more, the map is overloaded; take `"close"` then, so that only the country you talk about has its flag.
- **Bands share out the country** as they share out the flag, so they are stretched to its outline. The Swiss cross keeps its shape: it stands in the middle from west to east, as large as the land around it allows, so all of it shows at every size.
- **A clear line in the ink of the stage** (white on a dark stage, dark on a light one) goes around every country with a flag. It keeps the flags of two neighbours apart, such as France and Germany, and white parts visible on a light stage and black ones on a dark stage. It has the same width at every size of the map.
- **There are flags for** Austria, Belgium, Bulgaria, Czechia, Denmark, Estonia, Finland, France, Germany, Hungary, Iceland, Ireland, Italy, Latvia, Lithuania, Luxembourg, the Netherlands, Norway, Poland, Romania, Spain, Sweden, Switzerland, Ukraine and the United Kingdom, drawn by our own code (`maps/flags.ts`). Spain has the civil flag, without the coat of arms. The other countries have none yet, such as Portugal, whose flag is not the same without its coat of arms; asking for one is an error.
- Best for flags with bands and a compact country. The crosses of Denmark and the United Kingdom get broken up by their islands.
- On a tilted map the flag lies on the land, and the sides of a raised country show it darker.
- Not together with a `photo`. Not `true` together with a `value`, as the flag would hide the colour that stands for it; `"close"` goes with a value.

**A name on a flag or a photo** stands on a small plate in the colour of the stage, so it reads on white, black and everything between. On the way to a corner, where the name comes to stand beside the country, the plate fades. A picture needs no name when the speaker says it: `"label": "none"` on `highlight` and `zoom` (`uc-map-008`).

## Map and numbers side by side

`"mapAt": "left"` or `"right"` puts the map into one half of the frame, and the other half is free for numbers, a list or a chart:

```jsonc
{ "verb": "place", "mapAt": "left", "picture": { "body": { "layout": "column", "items": ["revenue", "margin", "growth"] } }, "reveal": "together", "lines": ["368 million euros, …"] }
// the next country: it lights up while the same numbers count to its values
{ "verb": "highlight", "on": ["europe-de"], "others": "dim", "values": { "revenue": 412, "margin": 18.2, "growth": 4.1 }, "line": "Germany is larger, but less profitable." }
```

- **The map keeps its size when its countries fit in the half.** Western Europe does: it only moves aside, and what lies beyond the countries (the far east of the picture) fades out at the middle. A wider map, such as the world, gets smaller.
- `mapAt` works on `place` and on `start`. The map keeps its half in the steps after; list it in `stay` in the next `place`.
- `highlight` works as on the whole map: names, `others: "dim"`, colour by value.
- **The map moves inside its half:** `zoom` into a country and from one country to the next, `tilt`, `highlight` with `raise`, `open` and `back`. The camera stands still, so what is in the other half stays where it is; the map grows and moves behind the line in the middle, where it fades out softly.
- **The neighbours stay as clear as on the whole map** in a `zoom`, and the country rises out of the map ([how](./motion-verbs.md#zoom-raises-the-country)). `others` (`dim`, `faint`, `fade`) makes the neighbours fainter.
- **The numbers go along in the same step.** `values` on `zoom` counts the numbers to those of the country. `replace` puts one element in the place of another: `{ "card-fr": "card-pl" }` shows the card of Poland where the card of France was. Both work on `highlight` too.
- The whole map again: `place` with the same `mapAt`, or `back`.
- **Not in a half:** `reveal` on `zoom`, as it puts numbers beside the country, where there is no room. Show them in the other half.

```jsonc
// Europe stands on the right; the map goes to Poland, and its card takes the place of the last one
{ "verb": "zoom", "into": "europe-pl", "fill": 0.34, "replace": { "card-fr": "card-pl" }, "line": "In the east, Poland grows four times as fast." }
```

- **With a speaker in the picture** a map may change its layout like anything else (`staging` of a picture): it keeps its place on the map, and a tilted map keeps its perspective while its part of the picture gets narrower.
- Demos: `uc-map-014` (a map coloured by revenue, and the five largest markets), `uc-map-015` (three figures, country by country), `uc-map-016` (a card per country, while the map goes to the west, east and north), `map-half-moves` (zoom, tilt, raise and the cantons, all in the left half).

## How many names at once

For authors, and for the AI guide once AI may author maps (it may not yet).

- **Three names or fewer** on one picture is best. **Five is the most** people take in. A two-letter name of a country counts half, so ten of those are the most.
- **Markers count with the countries, in full:** five offices with their names are fine, six are not, and neither are five countries and one office. Ten labelled markers is the hard limit of the use case.
- Only names at full strength count. A country may be lit without a name, and the names of countries and markers that have stepped back don't count. So a map with 13 coloured countries and two names is fine.
- With more to say: name only the countries you are talking about, use two-letter names, let the others step back (`others: 'dim'`), or split it into two pictures.

This is advice, not an error. `nameAdvice` in `story-core` finds the pictures over the limit and says what to do; `compile-script` prints it. The numbers are `NAME_LIMITS` in `packages/story-core/src/name-advice.ts`.

## Core use cases

The five core cases were confirmed on 2026-12-13, in this order of priority: UC-MAP-011, UC-MAP-001, UC-MAP-002, UC-MAP-012, UC-MAP-003. The wording of UC-MAP-003 changed to "Switzerland is one of our smaller markets, but the most profitable". The other eight cases stayed `Proposed` on that day.

On the same day (step MP0.6) the product manager accepted the five cases as `Defined`, with their acceptance criteria, the common criteria, the data sets `market-entry`, `sales-by-country` and `offices`, and the details of ADR-004. UC-MAP-012 gained the accepted variant "the camera zooms towards Belgium, where two offices are close together". UC-MAP-011 has a stepped colour scale of three to five steps as its base; the smooth scale is a variant.

On 2026-12-13 (step MP3.1) the product owner accepted the four cases of MP3: UC-MAP-007, UC-MAP-004, UC-MAP-005 and UC-MAP-006. They are `Supported` since 2026-12-14; the product owner's own test of them is open. UC-MAP-013 stays `Proposed`; UC-MAP-008: see below.

After the product owner's test on 2026-12-14, UC-MAP-014, UC-MAP-015 and UC-MAP-016 (map and numbers side by side) were added. Their wording and criteria are from the AI; the acceptance is open.

On 2026-12-14 (MP4) the AI defined UC-MAP-009 and UC-MAP-010, as the product owner asked for no stops. Both are `Supported`; the product owner's own test, and with it the acceptance of their criteria, is open. The same holds for UC-MAP-008 (MP5), and for the six criteria of UC-MAP-007 about Germany.
