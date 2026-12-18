# Feature: Beyond slides demo

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

This is the first end-to-end storyline. It's a short presentation about VisualStory itself: what slides can't do, and what one continuous animation can. It uses only shapes, icons, connectors, a path, text and the camera, with no images and no audio. The whole presentation is one JSON document, [`beyond-slides.json`](../../../packages/story-core/src/fixtures/projects/beyond-slides.json), written in the same form an authoring agent will emit. It loads through `parseProject`, so it passes the same validation.

Open `http://localhost:3001`. **Beyond slides** is selected and plays. Switch to **Step** and use → to present it slide by slide.

To see it as data, open `http://localhost:3000/en/data-structures`. That page shows the hierarchy (Project → Story → Scenes → Beats → Snapshots, plus elements, transitions, speech, theme and assets) with counts, then a tab per record type: the storyline (scenes and beats in playback order, with key, interim and join marked), snapshots, elements, transitions, speech (estimated durations marked), and the raw JSON with copy and download.

## Storyline

| Scene | Key snapshots | What happens |
|-------|---------------|--------------|
| 1 · Slides cut | A deck of slides → The page dissolves | A slide with bullets. Two quick interim "clicks" swap the content with hard cuts, and the idea (an amber dot) vanishes and jumps. Then the page dissolves and the idea stays. |
| 2 · Elements persist | The idea connects → Same elements, new shape | The camera travels to a new region. People, chart and goal rise in on arcs, and flowing links draw from the idea. The same elements reshape into a cycle around it. |
| 3 · Zoom for depth | Inside the chart → Same elements, new shape | The scene *joins* on the cycle. The camera dives into the chart node, which opens into a bar chart, then returns to the cycle (a snapshot *return*). |
| 4 · Message → motion | Message in, motion out → The whole journey | Script → agent → config → play, with flowing links. A final zoom-out shows all four regions on one route, labelled. |

There are 8 key snapshot stops, 2 interim snapshots, and about 45 s of estimated speech.

## What makes it "not slides"

- The idea element never cuts. It stays visible through every move after the first page. A test samples it every 0.1 s.
- The world is about 6900 × 3900 design pixels, and the camera travels over it. There is no "next page" rectangle after scene 1.
- Links keep flowing across scene boundaries, and the diagram is reshaped instead of being replaced.
- Detail lives inside its context (zoom in, zoom out) instead of on a later slide.
- It follows the design rules in [competitive analysis §8](../../product-summary/competitive-analysis.md#8-canvas-and-continuity-tools): a camera that keeps 16:9, zooms no more than 4× in one move and never rotates; every key snapshot readable as a still.

## Code

| Kind | Path |
|------|------|
| Project document | `packages/story-core/src/fixtures/projects/beyond-slides.json` |
| Loader | `packages/story-core/src/fixtures/beyond-slides.ts` (`beyondSlidesStory`) |
| Tests | `packages/story-core/src/__tests__/beyond-slides.test.ts` |
| Player entry | `apps/story/src/components/story-sections.ts` (section *Combined patterns*), drawn by `StoryNav.tsx` |
| Data structures page | `apps/web/src/app/[locale]/(app)/data-structures/`, `apps/web/src/components/dev/` |
