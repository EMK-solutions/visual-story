# Feature: Story model

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

A story is a narrative on a fixed frame. The same elements move from still to still. Playback and video export both ask for the picture at a time.

The deck editor is a separate product in the same repository. A deck is a presentation of slides. Its scene is a behavior slice of one slide's widgets. A story does not extend that model. The story engine has its own project, and it does not import the deck's slide, scene, or widget-layer types.

## The project

A project is the presentation: a schema version (currently 2), a frame, one story, the speech, and optionally a theme, custom icon assets and a voice.

| Piece | What it is |
|-------|------------|
| Frame | Aspect ratio and design size. The first stories are 16:9 at 1920×1080. A phone story is a second fixed frame, 9:16 at 1080×1920, chosen for that story (being built: [room for a speaker](./speaker-room.md)). It is a different frame, and the desktop story does not reflow into it. The world can be larger than the frame: the camera chooses the window. |
| Story | The storyline: the elements, the snapshots, the ordered scenes and the transitions. |
| Element | A stable id and its content. The id lasts for the whole story, so a transition can carry that element into the next scene. A card is several elements — plate, icon, label, note — so each piece keeps its own size. An optional `tone` picks its colour role. |
| Snapshot | One still: a box for each element (`x`, `y`, `width`, `height`, `opacity`) and an optional camera. Two values are for maps only, both 0 to 1 and tweened like the opacity: `highlight` of a `map-region` (0 like the rest of the map, 1 its own colour) or of a `marker` (0 normal, 1 emphasised, with a larger box) and `dim` of a `map` (0 normal, 1 invisible; its regions keep their opacity). `closeUp` on a `map-region` says that its name keeps the size of a close view, for the stills after a zoom into it whose looks no longer say so. A snapshot belongs to no scene. Several beats, in one scene or several, may point at it. `kind` is `key` (the default) or `interim`. `staging` says how the picture shares the frame with a speaker: the **viewport** is the part where the animation shows and is cut off, the **slot** is the part where the speaker is. Left out, the animation has the whole frame ([room for a speaker](./speaker-room.md)). |
| Scene | A part of the storyline, with an optional `title`. An ordered list of beats. |
| Beat | One use of a snapshot inside one scene. It points at one snapshot and one speech segment (`speechSegmentId`). `moreSegmentIds` may list further segments, in order, that are spoken while the picture stays; it is left out when there are none. Each segment of such a beat needs words, and none is listed twice. A beat belongs to exactly one scene. The sentence belongs to the beat. |
| Speech segment | A piece of the speech with its own time: the words, and how long they take. The still holds as long as all segments of its beat together. `durationSeconds` may be omitted, and is then estimated from the words (see [Storyline playback](./storyline-playback.md)). |
| Transition | The move from one snapshot to the next, including across a scene boundary. It interpolates each shared element. |
| Voice (optional) | The time of a recording: the length of the sound and, per beat, when its move starts and when each word is said. A beat may also have cues: when one new item of its picture arrives, if that is not together with the line (each item at most once). For a beat with further speech segments, `more` gives the start and the words of each of them, in order; the words and cues of the beat itself are those of its first segment. `voice.beats` follows the playing order. A beat with a hold that is not listed belongs to the move into the next listed beat. The voice changes times only, never elements, snapshots, scenes, lines or transitions; without it the story plays on estimated time (see [Timing from a voice](./storyline-playback.md#timing-from-a-voice)). |

### Snapshot vs. beat

The snapshot is **the picture**. The beat is **where the picture is used**. They are separate because a picture is reused, and because the speech can go on while the picture stays: a beat may have several speech segments, and is still one use of the picture, with one hold. Reuse has two forms:

- **Join.** The last beat of one scene and the first beat of the next point at the same snapshot. Playback holds that picture once. The chapter changes, and the picture does not cut or play again. The joined beat has no hold of its own.
- **Return.** A later beat points at that snapshot again, for example the overview after a drill-down. Playback moves into it from the beat before, holds it for the new sentence, and continues.

Scenes store references. Editing a snapshot changes every beat that points at it.

### Key and interim snapshots

- A **key snapshot** is what the author would show the audience as a static slide. Step mode stops on it, and the storyline strip draws it as a dot. A return to a key snapshot is a stop again. A join is one stop.
- An **interim snapshot** helps the author see and shape an in-between step of the animation. It plays in auto-play, the strip draws it as a tick, and it is never a stop.

The kind sits on the snapshot because it describes the picture, not its use. Schema 1 stored it on the beat. `loadProject` migrates a version 1 document by lifting `Beat.kind` onto its snapshot. The snapshot becomes interim only when every beat that used it was interim.

## Playback and export

`stateAt` returns every element's box at a time. The browser preview and the Hyperframes export both call it. Hyperframes seeks that page and captures frames at the design size. The story project does not import Hyperframes types.

A card moves as a transform and opacity from its resting box, so it can grow past the area it occupied in the previous still. When its box changes shape (a tall card that grows square), a card, icon, stat or chip is laid out at the new shape and scaled evenly, so its icon stays round and its words are not stretched; a plate, shape, lane or map stretches with its box. A plate or a note that must stay readable at more than one size uses `fit: 'reflow'` and lays out in the current box. The player stacks elements by kind and size (a drawing behind a shape, a narrow card on a wide plate); an element whose box lies inside a shape, plate, drawing or card of its own nesting level is drawn above it, whatever the kinds, so a backdrop a model writes first never hides what it puts on it (`apps/story/src/components/inside-layer.ts`). That placement is in [Story frame layout](../../technical-architecture/story-frame-layout.md).

The deck's web player uses motion.dev, and the deck's video path uses Remotion. Those stay with the deck. The story app does not depend on them.

## Layout

A still that reads as a grid or a flex stack is measured once into boxes. Playback interpolates those boxes. The grid is the preparation of the still. It is not on stage during the move, because a cell cannot say where an element is partway through a transition.

A separate reading layout, which would place the same still with CSS grid so a static review could reflow, is not built. A still is also not yet marked preset-locked or freeform. Coordinates on the snapshot are what playback reads. The measurement step is written up in [Story frame layout](../../technical-architecture/story-frame-layout.md).

## Where it lives

| Place | Role |
|-------|------|
| `packages/story-core` | The project types and the pure functions (`resolveTimeline`, `interpolate`, `stateAt`, `storylineOutline`, `validateProject`, `compileSequence`). Plain TypeScript. No React, no Hyperframes, no deck types. No database. |
| `apps/story` | The web player (auto-play and step mode) and the parked Hyperframes render of a fixture. |
| Slide editor, `/slide-editor` | The story list, beats, and Play / Pause. It calls the story package. |
| `/slide-editor-old` | The previous deck editor. Parked; it remains runnable. |

The decision and the boundary with the deck are recorded in [ADR-002](../../technical-architecture/adr-002-story-engine.md).
