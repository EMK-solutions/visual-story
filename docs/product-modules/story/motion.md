# Feature: Story motion curves

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

A transition blends each slot from one still to the next. The blend is not always a straight constant-speed slide. The curve is chosen for the kind of move, and both the preview and the export use that same curve.

## Curves

| Curve | When it is used | How it feels |
|-------|-----------------|--------------|
| `settle` | The slot is already on screen and moves or resizes into the next still. This is the default when a transition omits a curve. | Slow to leave, slow to land. |
| `arrive` | A slot enters, or a new line parks into place. | Comes in at speed and decelerates. |
| `depart` | A slot should accelerate off the picture. Rare in narration. | Slow to start, then leaves quickly. |
| `linear` | A meter, a locked group, a loop, or a blend shorter than about 0.3s. | Constant speed. |

On `settle` and `arrive`, when the slot also changes size, the size eases slightly later than the position so the slot travels and then settles. Opacity follows the same curve as the position.

`path` is `straight` unless the move is a long relocation. `arc` bends that travel and meets the authored box at both ends. A zoom in place stays straight.

## Demo stories

| Story | Entrance | Later moves |
|-------|----------|-------------|
| Four cards | `arrive` | Zooms are `settle`, straight |
| Two scenes | `arrive` | Zoom and return are `settle`, straight |
| Slide on | `arrive` | The slide across is `settle` on an `arc` |
| Shrink rail | `arrive` | The shrink into the rail is `settle`, straight |
| Chapters | Each new card is `arrive` | Parking an icon in the rail is `settle` |
| Points | Every new line is `arrive` | — |
| Gather | `arrive` | The gather is `settle` on an `arc`. The grow is `settle`, straight |

## Out of scope

- Overshoot and bounce.
- A second animation clock in the browser. Export seeks the same function.
