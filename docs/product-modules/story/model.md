# Feature: Story model

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

A story is a narrative on a fixed frame. The same elements move from still to still. Playback and video export both ask for the picture at a time.

The deck editor is a separate product in the same repository. A deck is a presentation of slides. Its scene is a behavior slice of one slide's widgets. A story does not extend that model. The story engine has its own project, and it does not import the deck's slide, scene, or widget-layer types.

## The project

A project has a schema version, a frame, one story, and the speech.

| Piece | What it is |
|-------|------------|
| Frame | Aspect ratio and design size. The first stories are 16:9 at 1920×1080. A phone story would be a second fixed frame, 9:16, chosen for that story. It is a different frame, and the desktop story does not reflow into it. |
| Story | The elements, the snapshots, and the ordered scenes. |
| Element | A stable id and its content. The id lasts for the whole story, so a transition can carry that element into the next scene. A card is several elements — plate, icon, label, note — so each piece keeps its own size. |
| Snapshot | One still: a box for each element (`x`, `y`, `width`, `height`, `opacity`). A snapshot has no scene. Several beats may point at it. |
| Scene | A chapter: an ordered list of beats. |
| Beat | The place a still is used. It points at one snapshot and one speech segment. The sentence belongs to the beat. |
| Speech segment | The words and how long the still holds. |
| Transition | The move from one snapshot to the next, including across a scene boundary. It interpolates each shared element. |

Scenes store references. Editing a snapshot changes every beat that points at it.

Two uses of one snapshot:

- **Join.** The last beat of one scene and the first beat of the next point at the same snapshot. Playback holds that picture once. The chapter changes, and the picture does not cut or play again.
- **Return.** A later beat points at that snapshot again. Playback moves into it from the beat before, holds it for the new sentence, and continues.

## Playback and export

`stateAt` returns every element's box at a time. The browser preview and the Hyperframes export both call it. Hyperframes seeks that page and captures frames at the design size. The story project does not import Hyperframes types.

A card moves as a transform and opacity from its resting box, so it can grow past the area it occupied in the previous still. A plate or a note that must stay readable at more than one size uses `fit: 'reflow'` and lays out in the current box. That placement is in [Story frame layout](../../technical-architecture/story-frame-layout.md).

The deck's web player uses motion.dev, and the deck's video path uses Remotion. Those stay with the deck. The story app does not depend on them.

## Layout

A still that reads as a grid or a flex stack is measured once into boxes. Playback interpolates those boxes. The grid is the preparation of the still. It is not on stage during the move, because a cell cannot say where an element is partway through a transition.

A separate reading layout, which would place the same still with CSS grid so a static review could reflow, is not built. A still is also not yet marked preset-locked or freeform. Coordinates on the snapshot are what playback reads. The measurement step is written up in [Story frame layout](../../technical-architecture/story-frame-layout.md).

## Where it lives

| Place | Role |
|-------|------|
| `packages/story-core` | The project types and the pure functions (`resolveTimeline`, `interpolate`, `stateAt`, `compileSequence`). Plain TypeScript. No React, no Hyperframes, no deck types. No database. |
| `apps/story` | The browser preview and the Hyperframes render of a fixture. |
| Slide editor, `/slide-editor` | The story list, beats, and Play / Pause. It calls the story package. |
| `/slide-editor-old` | The previous deck editor. It remains runnable. |

The decision and the boundary with the deck are recorded in [ADR-002](../../technical-architecture/adr-002-story-engine.md).
