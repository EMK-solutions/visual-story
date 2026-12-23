# Camera and path strokes

> **Status:** `Done`

The camera is the window the viewer looks through. Element boxes stay in design coordinates. Closing or sliding that window does not resize a card. A zoom that should grow a card still changes the card's box, which is what Column zoom does.

`stateAt` returns the camera with the boxes. Omitted on a still means the whole 1920×1080 frame. A move interpolates the window with the same curve as the transition. The stage and the Hyperframes root apply that window as one scale and a translation, so an icon stays round.

One move zooms at most 4× (`MAX_ZOOM_PER_MOVE`). Only a zoom into [a country of a map](./motion-verbs.md#zoom-into-a-region) may come up to 8× closer (`MAX_MAP_ZOOM`), as a small country needs more.

## The camera in a smaller viewport

A picture can [share the frame with a speaker](./speaker-room.md). Its camera then fills only the **viewport**, the part the animation has, and has the shape of that part. Without a camera the picture shows the viewport's size at scale 1. A picture that the speaker fills takes the view of the picture before it, or after it at the opening.

When a move changes the size of the viewport, the camera's place and width follow the curve of the move as always, and its height follows the shape of the viewport at that moment, so nothing is stretched. Boxes change size and place together, also on `settle` and `arrive`, so a title of the full width does not reach over the moving edge. An element that is still on the view keeps its size in pixels. `stateAt` returns the viewport beside the camera. The player does not draw viewports yet.

## Paths and lanes

A drawn route is separate from the arc a relocation can take.

- A **connector** runs between the edges of two elements, on the line through their centres, on every sample, so it follows cards that move. When the boxes overlap, it falls back to the centres. `arrow: 'end'` finishes the stroke with a head. `flow: 'forward'` sends dashes from the source toward the target. The dash phase is the playhead modulo 1.2 seconds. Seeking backward seeks the dashes backward.
- `draw`, from 0 to 1, is how much of a connector or a path is painted. Omitted means fully drawn. The dashes travel only along the drawn part. Motion verbs draw a new line after its ends land, and **retract** a line (draw back to 0) when one of its ends leaves, instead of fading it ([timing windows](./motion.md#timing-windows)).
- A **path** is a fixed polyline, for a route that is the picture.
- A **lane** is a labeled band with `fit: 'reflow'`. It does not stroke.

The preview paints the strokes inside the camera transform. The sampled `draw` is what a later export will use. The seek page applies the camera and does not yet paint strokes.

Playback of the demos is the left list at `http://localhost:3001`: Camera, Paths, Growth, and Stories. The layout rule is in [Story frame layout](../../technical-architecture/story-frame-layout.md).
