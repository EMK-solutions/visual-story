# Story frame layout

A still that reads as a grid, a row, or a stack is authored as that layout. Preparation measures it into absolute boxes. Playback moves those boxes and does not reflow.

Use this for presets, and for any content whose picture is a grid or a similar arrangement. A still whose pieces are placed by hand omits the layout and keeps only its boxes.

## The still and the boxes

`Snapshot.layout` is optional. It is a grid or a flex container:

- Tracks are pixels or `{ fr }`. Gap and padding are pixels.
- A child names its element, or nests another grid or flex.
- Grid children use a 1-based column and row, and may span.
- `justify` and `align` place a child that has an explicit size. A child that omits its size stretches to the cell.
- Flex direction is `row` or `column`. `justify` runs along that direction. `align` is the cross axis.

`measureLayout` walks that tree inside the frame (1920×1080 unless the layout names a box) and returns one box per element: x, y, width, height, opacity 1. The fixture writes those boxes into `Snapshot.states`. Opacity that the layout does not express — a dimmed slot, a hidden note — is applied after measurement.

Playback, the editor, and export read `states` only. A transition interpolates each element from one box to the next. The grid is not measured again, so a card can leave its cell and the other cells stay where they were.

## Painting the box

Interpolating boxes does not decide how the HTML inside a box is drawn. `Element.fit` does.

- `scale` keeps the markup at the resting size and moves it with translate and scale. The inside is a picture of that rest. An icon that must stay a circle uses this.
- `reflow` writes the current box on every sample. The HTML lays out in that box, at the editor and in a Hyperframes seek. Use it when the same component has to read clearly at more than one size. A card that shrinks from a full frame into the content column is this case: the smaller card is the component again, not a scaled screenshot of the larger one.

A move can also pass through a snapshot that is not a beat. `Transition.via` lists those waypoints, each with its own duration. Playback crosses them and does not hold them, so a layout that exists only to connect two beats stays out of the beat list. When that layout should stay visible in the story line without becoming a key frame, give its beat `kind: 'interim'`.

## One piece, one box

The icon, the label, and the card are separate elements. Each has the size it should have on that still. The card may change aspect. The icon stays square, so its scale stays uniform and it stays a circle. The label has its own width and height. It is not a scaled-down copy of the card.

A group may move as one picture only when its aspect ratio stays the same. Scaling a wide card into a taller frame stretches the icon into an oval and stretches the type. When the ratio changes, which is the usual case for a zoom, each child has its own transition inside the group. The plate takes the new card shape and lays out again. The icon keeps a square box. The label takes its own box and lays out again, so the type size changes with that box.

Text wrapping is not measured. A label's box is an explicit size.

## The window, beside the boxes

A camera is the rectangle of the design surface that fills the frame. It is optional on a still. Omitted means the whole frame, 1920×1080. `stateAt` still returns each element in design coordinates. It also returns the camera. During a move, that rectangle is interpolated with the same curve as the transition.

The stage, and the Hyperframes composition root, map the window onto the frame with one scale: frame width divided by camera width, then a translation. An icon's own box does not change, so closing the window does not stretch it. A zoom that grows a card still changes that card's box. The two pictures stay distinct. Elements that are not in the shot stay where they are, and the frame clips them.

## A stroke along a route

`Transition.path: 'arc'` is the small bulge on a relocation. A drawn route is `ElementState.draw`, from 0 to 1 along the stroke. Omitted means fully drawn. Playback interpolates `draw` the way it interpolates opacity.

- A connector names `fromId` and `toId`. Each sample the stroke runs from one box's center to the other's, so it follows cards that move. `arrow: 'end'` puts a head on the stroke once it is drawn. The connector's own box is unused.
- `flow: 'forward'` runs dashes from the source toward the target. The phase is the playhead modulo 1.2 seconds, so seeking backward moves the dashes backward. There is no second clock. `draw` still limits how much of the line exists, and the dashes travel only on that part. Omitted flow means the stroke sits still.
- A path is a polyline in design coordinates, fixed for the story, for a route that is the picture rather than a link between two cards.
- A lane is a labeled band. It is a box with `fit: 'reflow'`. It does not stroke. A swimlane is a stack of bands plus the nodes inside them.

The stage paints connectors and paths in design space, inside the camera transform, so a pan carries the route with the board.

## A slot that stays filled

One element cannot sit in the rail and in the large content at the same time. When the open card should also remain visible in its slot, the still carries a second copy: the same plate, icon, and label, with their own ids.

- While the real card occupies the slot, the copy is fully transparent.
- While the real card is the large content, the copy sits in the slot at full opacity. Its paper carries `selection: 1`, which the stage draws as a ring. The icon and the label stay solid.

The slot never reads as empty. The ring marks the open card. A fade would make that card look disabled, and it would drop below the click threshold. The other mini-cards stay at full opacity. The copy is also a trigger, so the open card can be chosen again.

Topic details reaches that picture in two moves. The interim still places every real card in the rail column and parks the note off the right side, so the right side of the frame is empty. Playback does not hold it. On the way to Cost, only Cost's card leaves that column. Time and Risk keep the boxes they already have. Cost's copy fades in at the slot Cost left, and the note comes in. Cost, Time, and Risk then use the same arrangement. The selected copy is the only thing that changes opacity. The travel of the real card is unchanged.

## The open card leaves the column

Shrink rail swap uses the same grid, and leaves the open card out of the rail. The other two cards sit in a column flex with `justify: center`, so the pair is centered, and each card has an explicit size. Because the two slots are measured the same way on every still, a card that is not selected and not the one being replaced keeps its box.

The selected mini-card's box on the next still is the large card. The card that was open takes the box the selected card left. Playback interpolates those boxes. A static choice records the resulting still in `MenuChoice.targets`, keyed by the still being left, so the same rule holds after the story has paused.

## Chapters

Chapters uses the same grid. One row holds a rail column and the paper, so they share a top and a bottom. The first mini-card's icon starts at the paper's top and does not sit above it. The column is a flex stack with `justify: space-between`, and each mini-card has an explicit height. Three cards or four use that same column: the first stays on the paper's top, the last stays inside the paper's bottom, and a card that is already parked keeps its slot when the next chapter opens.

Playback still moves the open icon from the paper into its slot. The paper on that still is the open chapter, with the icon beside the note. The closing still puts every icon in the column and fills the paper with a summary note that has no icon.

Static mode, on the summary still, moves a copy of the icon. The chosen mini-card stays in the column. Its badge travels into the paper, and the badge that was open travels back to its slot and fades. The note slides at the same time. Those chapter stills are not beats, so Play never visits them. Summary keeps every icon in the column and no icon in the paper.

## What stays hand-placed

The gather, and the other stories whose positions are a path rather than a grid, keep authored boxes and no `layout`. The opening chapters card, before the rail exists, is also authored: it fills the frame, then draws into the grid.

A sequence recipe measures each reveal still with this same flex layout, then patches opacity and offstage boxes onto `states`. How that recipe sits under a later agent is in [Story authoring](./story-authoring.md).
