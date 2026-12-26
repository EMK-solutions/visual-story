# ADR-015: Speaker layouts per picture

**Date:** 2026-12-23
**Status:** Accepted
**Deciders:** Product Owner

Module doc: [Room for a speaker](../product-modules/story/speaker-room.md). Plan: [speaker room](../product-modules/story/plans/speaker-room/master-plan.md).

## Context

Authors want animations that share the picture with a talking head: beside it, above or below it on a phone, or under it. The layout has to change during a story, and the change has to be animated: a speaker beside the content leaves, fills the picture, or shrinks into a corner.

Video is not supported yet. This decision covers the animated part and a placeholder for the speaker. It must not stand in the way of a later step in which elements appear at the speaker's hands.

Today `Project.frame` is both the final picture and the shape of every camera, and all stories made by a model are 16:9. Laying out the 12 reference stories again for narrower frames gave faults in every one, so a picture has to be made for its layout.

## Options considered

| Option | For | Against |
|---|---|---|
| **A. Leave an empty grid column** | Nothing new in the engine | Nothing cuts off the world at the edge when the camera moves; free pictures ignore it; no vertical stories |
| **B. One layout per project**: the animation in its own frame, placed in an output | Simple: `Project.frame` stays the camera's shape | The layout cannot change during a story |
| **C. The speaker as an ordinary element** | Moves like any element | The speaker lives in the world, so a camera move takes it along; content is not laid out around it and not cut off at it |
| **D. A layout per picture** | Changes are ordinary moves between pictures; the content is laid out for the room it has | Every reader of the frame has to ask for the picture's own room |

## Decision

Option D.

1. **`Project.frame` is the output**, 1920 × 1080 or 1080 × 1920. For existing projects its meaning is the same.
2. **`Snapshot.staging`** says how a picture shares the output with the speaker: `content` (omitted: this one), `speaker`, `beside`, `stacked`, `over`. From it come the **viewport**, where the animation shows and is cut off, and the **slot**, where the speaker is.
3. **A camera has the shape of its picture's viewport.** Without a camera a picture shows the viewport's size at scale 1.
4. **A change of layout is part of the move between two snapshots.** Viewport, slot, camera and elements share its progress and curve. There is no new kind of transition.
5. **One question for the speaker:** `speakerAt(project, timeSeconds)` gives the slot, its opacity and a list of boxes to keep clear. Checks and the player never derive these themselves.
6. **The player draws an ordered list of layers:** the animation, then the speaker.
7. **The author chooses layouts,** for the story and for a scene. The model is told; code writes them onto the snapshots.

## Later: elements at the speaker's hands

Not built, and no unused fields are added for it. Example: the speaker stands fairly still and opens a palm, and an icon appears above it.

| What it needs | What this decision leaves ready |
|---|---|
| A silhouette to avoid instead of a box | The boxes to keep clear are a list, separate from the slot; only `speakerAt` would change |
| Hand positions over time | `speakerAt` answers for a time; it would also return named points, such as `right-palm` |
| An element that sits on a palm | `Element.anchor` has `"view"` (still on screen while the camera moves); a speaker point becomes a second anchor, placed by the same code |
| Elements in front of the speaker, others behind | The layers are an ordered list; an animation layer can be added above the speaker |
| A speaker who fills the picture, with elements around | A further kind of `staging` |

## Consequences

- Existing projects do not change and need no migration.
- Code that asks what a camera fills reads the picture's viewport, not `project.frame`. Spec v2, the verb scripts and the Script lab have no layouts and stay 16:9.
- A picture made for one layout does not fit another. A scene with a new layout is made again.
- A 16:9 story is not reflowed to 9:16. It is generated for that shape.
