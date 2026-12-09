# ADR-002: Story engine beside the deck

**Date:** 2026-12-06
**Status:** Accepted
**Deciders:** Product Owner

## Context

The repository began as a slide-editor prototype. A presentation owns slides. A slide owns a tree of items, and each item carries its own animation. A scene, in [ADR-001](./adr-001-scenes-widget-state-layers.md), is a behavior slice of one slide's widgets. Speech is a timestamp map onto slides. The web player flies clones with motion.dev. Video export flattens the tree and renders it with Remotion.

The narrative product needs a different root. A story owns elements and snapshots. A scene is an ordered run of beats. A beat points at a snapshot and a speech segment. A transition moves the same elements from one snapshot to the next, including across a scene boundary. Playback is one function of time, and video export seeks that picture.

The words overlap. The roots do not. Extending `Presentation`, `Slide`, `Scene`, and `WidgetStateLayer` would keep animation on the element, speech as timestamps, and two runtimes that neither one is the story exporter.

## Options considered

### Extend the deck types

Keep the slide as the content root and add snapshots beside widget state layers.

The deck model welds animation to each item, and a flex or grid cell owns the element's place. A cell cannot say where that element is at 40% of a move, and a card cannot grow past its cell while it remains in the grid. The flight overlay clones the element and plays forward. It has no coordinate for a seek. A later interactive phase would then be built on types that were shaped for click-to-expand widgets.

### Start the story model beside the deck

Leave the deck runnable. Put the new project in `packages/story-core` and the preview in `apps/story`. The story package does not import the deck's slide, scene, or widget-layer types.

Workspace tooling stays: pnpm, Turborepo, TypeScript, Tailwind, ESLint. Generic UI primitives stay with the deck. The ElevenLabs HTTP client can later be a swappable speech adapter. The deck keeps Remotion and motion.dev.

## Decision

Start the story content model beside the deck.

- A project has a schema version, a frame, one story, and speech. The frame for the first stories is 16:9 at 1920×1080.
- The story owns the elements and the snapshots. A scene is an ordered list of beats. A beat points at one snapshot and one speech segment.
- Scenes store references. The same snapshot can join two scenes, and playback holds it once. A later beat can return to it under a different sentence.
- `stateAt` is the picture at a time. The preview and the Hyperframes export both sample it. Hyperframes seeks the page and encodes frames at the design size. The project document does not import Hyperframes types.
- A grid or flex description is measured once into boxes. Playback interpolates those boxes.
- Local fixtures. The story engine has no database, auth, or billing requirement.

The product description is in [Story model](../product-modules/story/model.md). How a measured still moves is in [Story frame layout](./story-frame-layout.md). How a later agent fills a sequence recipe, or writes each object's boxes, is in [Story authoring](./story-authoring.md).

## Consequences

- The deck docs, including ADR-001, still describe the deck. They are not the spec of the story engine.
- `packages/story-core` is plain TypeScript. `apps/story` is the preview and the Hyperframes render.
- The story list was added to the slide editor, and the previous deck editor moved to `/slide-editor-old`. That is a host for the story package. The engine still does not import the deck model. The original plan had parked `apps/web` with no new screens.
- `measureLayout` solves a grid or flex still into boxes before playback. A separate reading layout, which would reflow a held still for a static review, is not built. A still is not yet switched between preset-locked and freeform.
- Icons and labels move by a transform from the resting box. A plate or a note that must stay readable uses `fit: 'reflow'` and lays out in the current box. The original plan avoided tweening layout properties because frame capture snaps them to whole pixels.
- A card is several elements, so the plate, the icon, the label, and the note each keep their own size.
- **Nested elements (2026-12, roadmap M2a).** An element may name a `parentId`. An attached child's state is stored as fractions of its parent's box, not in world coordinates, so a verb that moves only the parent moves the whole composite, and a parent can be resized without touching its children. A detached child (`detached: true`) stores a world box. The timeline resolves every state to world boxes (`nesting.ts`) before connectors and renderers read them, so consumers never see relative boxes. No schema bump: the fields are optional and top-level states keep their meaning. Verbs place only top-level elements; the builder lays out children. See [element library](../product-modules/story/element-library.md#nesting-composites-that-move-as-one-and-decompose).
- A sequence recipe compiles a row or a column, and an optional zoom, into an ordinary project. The recipe is not stored on the project. An agent that needs a different path writes the project's boxes directly. That split is recorded in [Story authoring](./story-authoring.md).
