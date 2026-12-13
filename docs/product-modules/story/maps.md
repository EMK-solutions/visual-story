# Feature: Maps

> **Module:** Story playback
> **Status:** `ToDo`
> **Priority:** `P2-medium`
> **MVP:** No

## Overview

A story can show a map: countries lit in turn, one country in focus, regions coloured by value with a legend, markers for offices, a zoom into a country, and a country that leaves the map and becomes the legend of a data picture. Later, the map tilts and countries rise out of it.

Maps are drawn as SVG from boundary data, not from finished pictures. The first map is Western Europe. The aim is to show the capability, not to cover the world.

## Links

- Decisions, options and data licences: [ADR-004](../../technical-architecture/adr-004-story-maps.md)
- Plan and phases: [story maps master plan](./plans/story-maps/master-plan.md)
- Milestones MP0 to MP5: [roadmap](./roadmap.md#maps)
- Use cases: `use-cases/maps.md` (written in MP0.3; the core cases confirmed in MP0.4 and defined in MP0.6)

## Notes

- Borders are as Natural Earth draws them, including disputed areas, except Crimea, which is drawn as part of Ukraine (product owner, 2026-12-13). Variants may come later.
- A country's name is centred at the height of the country's centre of area, halfway between its borders there. The United Kingdom's is set by hand, in its widest part.
- The size of a name follows its country: 28, 22 or 18 px on a 1920 frame, the largest at which the words are at most about 1.25 times as wide as the land. 18 is the smallest that still reads, so the names of the Netherlands, Denmark and Portugal go over their borders a little. A name of several words may take two lines ("United / Kingdom"). A figure gets smaller along with its name.
- Luxembourg is smaller than any readable name, so its name (18 px) and figure stand right under it and leave the country visible. The build config sets this per country (`labelSide: 'below'`). Later (MP2): when the camera zooms close to a small country, its name sits on the country as usual.
- `names: 'code'` on an inline map, or on one of its regions, shows two letters instead: FR, DE, CH, and UK for the United Kingdom (its ISO code, used in scripts, is GB). A `name` of your own wins.
- Source credit is shown on the map where a data source requires it.

## Countries of `western-europe`

Confirmed by the product manager on 2026-12-13 (step MP0.4 of [P0](./plans/story-maps/P0-use-cases.md)). These 13 countries can be highlighted and acted on: Portugal, Spain, France, Ireland, United Kingdom, Belgium, Netherlands, Luxembourg, Germany, Switzerland, Austria, Italy, Denmark. Other neighbours are drawn as plain land that can't be highlighted, so the map has no cut edges.

Each country is drawn with its main part only, so that far-away parts don't stretch its box:

| Drawn | Not drawn |
|---|---|
| Corsica; the Balearics; Shetland, Orkney and the Hebrides; Northern Ireland; Sardinia, Sicily and Pantelleria; Bornholm | Overseas parts of France and the Netherlands; the Canaries, Ceuta and Melilla; the Azores and Madeira; Lampedusa |

Islands under about 30 km² are left out everywhere. The Isle of Man, Jersey, Andorra, San Marino and Liechtenstein are land of their own, not part of a neighbour. Source and rebuild: [`packages/story-maps/SOURCES.md`](../../../packages/story-maps/SOURCES.md).

## Colours

A map takes every colour from the story's [theme](./vocabulary-and-theme.md#tone-roles-and-theme):

| What | Colour |
|---|---|
| Lit country, steps of a scale | `primary`, or the tone of the region or the scale |
| Borders, the edge around a name, the lines of "no data" | The stage's `background`, so a border looks like a cut |
| Quiet land, "no data" | A grey for a dark or a light stage, in the tint of `neutral` |
| Names, figures, legend | The ink of the stage: light on dark, dark on light |
| Name and figure on a strong country, light stage | White, when white reads better there than the dark ink and both fit on the land (`labelRoom`). Names that reach over the border, or stand below their country, stay dark |

On a light stage, a name turns white or dark along with its country's `highlight`, so nothing jumps when a country lights up or steps back (`regionInk`).

On both stages the darkest step is the strongest. The steps go from lightness 0.86 to 0.54 on a dark stage and from 0.79 to 0.54 on a light one, where paler steps would be lost between the stage and the quiet land. A grey `primary` and `neutral` with a grey `background` give a map in greys only.

Examples for `/lab?script=`: `map-light`, `map-light-focus`, `map-greyscale`.

## How many names at once

For authors, and for the AI guide once AI may author maps (it may not yet).

- **Three names or fewer** on one picture is best. **Five is the most** people take in. A two-letter name counts half, so ten of those are the most.
- Only names at full strength count. A country may be lit without a name, and the names of countries that have stepped back don't count. So a map with 13 coloured countries and two names is fine.
- With more to say: name only the countries you are talking about, use two-letter names, let the others step back (`others: 'dim'`), or split it into two pictures.

This is advice, not an error. `nameAdvice` in `story-core` finds the pictures over the limit and says what to do; `compile-script` prints it. The numbers are `NAME_LIMITS` in `packages/story-core/src/name-advice.ts`.

## Core use cases

The five core cases were confirmed on 2026-12-13, in this order of priority: UC-MAP-011, UC-MAP-001, UC-MAP-002, UC-MAP-012, UC-MAP-003. The wording of UC-MAP-003 changed to "Switzerland is one of our smaller markets, but the most profitable". The other eight cases stay `Proposed`.

On the same day (step MP0.6) the product manager accepted the five cases as `Defined`, with their acceptance criteria, the common criteria, the data sets `market-entry`, `sales-by-country` and `offices`, and the details of ADR-004. UC-MAP-012 gained the accepted variant "the camera zooms towards Belgium, where two offices are close together". UC-MAP-011 has a stepped colour scale of three to five steps as its base; the smooth scale is a variant.
