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
- Use cases: `use-cases/maps.md` (written in MP0.3; the core cases confirmed in MP0.4)

## Notes

- Borders are as Natural Earth draws them, including disputed areas. Variants may come later.
- Source credit is shown on the map where a data source requires it.

## Countries of `western-europe`

Confirmed by the product manager on 2026-12-13 (step MP0.4 of [P0](./plans/story-maps/P0-use-cases.md)). These 13 countries can be highlighted and acted on: Portugal, Spain, France, Ireland, United Kingdom, Belgium, Netherlands, Luxembourg, Germany, Switzerland, Austria, Italy, Denmark. Other neighbours are drawn as plain land that can't be highlighted, so the map has no cut edges.

## Core use cases

The five core cases were confirmed on 2026-12-13, in this order of priority: UC-MAP-011, UC-MAP-001, UC-MAP-002, UC-MAP-012, UC-MAP-003. The wording of UC-MAP-003 changed to "Switzerland is one of our smaller markets, but the most profitable". The other eight cases stay `Proposed`.

## Countries of `western-europe`

Confirmed by the product manager on 2026-12-13 (step MP0.4 of [P0](./plans/story-maps/P0-use-cases.md)). These 13 countries can be highlighted and acted on: Portugal, Spain, France, Ireland, United Kingdom, Belgium, Netherlands, Luxembourg, Germany, Switzerland, Austria, Italy, Denmark. Other neighbours are drawn as plain land that can't be highlighted, so the map has no cut edges.

## Core use cases

The five core cases were confirmed on 2026-12-13, in this order of priority: UC-MAP-011, UC-MAP-001, UC-MAP-002, UC-MAP-012, UC-MAP-003. The wording of UC-MAP-003 changed to "Switzerland is one of our smaller markets, but the most profitable". The other eight cases stay `Proposed`.
