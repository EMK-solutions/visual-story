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

## Timing windows

One move has one clock and one curve, but an element can use only part of it. `Transition.timing` maps an element id to a `{ start, end }` window, as fractions of the move (of the last leg when the move has `via` stills). Before `start` the element waits on its first box; after `end` it rests on its last box; inside, the move's curve runs over the window. A move played backward reuses the windows on the stored progress, so a line that draws last going forward retracts first going back. Elements without a window use the whole move.

Motion verbs fill the windows for stagger and order (see [Motion verbs](./motion-verbs.md#timing-inside-a-move)). `validateProject` checks `0 ≤ start < end ≤ 1` and that each id is an element.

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

## Frame layout

A still that is naturally a grid or a flex stack carries a `layout` beside its boxes. That layout is the editable still. `measureLayout` reads it once, during preparation, and writes each element's x, y, width, and height into `states`. Playback and export sample those boxes, so a move does not reflow. A still whose pieces are placed by hand omits `layout`.

Use this for presets and for any content that fits a grid or a similar stack. Give each moving piece its own box, so a card can change shape while its icon stays a circle and its label keeps its own size.

The pattern, including when a slot must stay filled while the same card is also the large content, is written up in [Story frame layout](../../technical-architecture/story-frame-layout.md).

Shrink rail's topic still is a 3-column grid. Each card is a column flex that centers its icon and label. Topic details passes through an interim still first: the same three cards as mini-cards in the rail column, and an empty right side. Playback does not hold that still. Cost then opens the way Time and Risk do. Only Cost travels out of the column, because the note is not on screen yet, and a copy of Cost stays in the column at full strength, with a ring on its paper. Time and Risk are already mini-cards, so they stay put. Cost, Time, and Risk then keep all three mini-cards visible the same way.

Shrink rail swap is the same pair of stories with the open card left out of the rail. It does not use the column still. The other two mini-cards occupy two slots, centered as a pair, and a card that is not part of the change stays in its slot. The selected mini-card moves into the slide, and the card that was open moves into the slot it left. Its topic details start on Cost, then Time, then Risk.

## Static menu

A static menu is a board on one still, usually the last beat of a scene. It is not another list of beats, and choosing an entry does not seek backward. The triggers stay where the animation left them. The panels swap.

The menu belongs on the scene (`Scene.menu`). `Story.menu` is only the fallback when that scene does not set its own and one of its beats is the menu still. A scene with no menu has no clickable end state.

The panel swap uses the ease of the transition that arrives on that still, and it changes panel opacity only. Shrink rail arrives with `settle`. Chapters arrives with `arrive`.

## Editor

The slide editor at `/slide-editor` shows Topics, Topic details, Chapters, and Launch review. Play includes the same time slider as the story demo. The previous deck is at `/slide-editor-old`.

Chapters opens the first card across the whole frame. On the way to "Cut it into steps" the card draws in over one second, through an interim still with the same card layout and an empty left column. Playback does not hold that still: the next move starts as the draw-in lands. `Beat.kind: 'interim'` keeps it in the story line without numbering it as a key frame, and choosing it shows that picture. The plate and the note use `fit: 'reflow'`, so the HTML lays out at the current box instead of scaling a picture of the full-bleed card. Hyperframes seeks the same placement. The rail and the paper are one grid row, so the first mini-card lines up with the top of the paper. The same column fits three mini-cards or four. After "Cut it into steps", the result slide opens with its icon in the note and that icon is not in the rail. The closing still, "Summary", parks that icon with the others and slides in a note with no icon. The mini-cards stay in the column. A badge does not travel from the column into the note. Once that still is paused, static choices are Problem, Approach, Result, and Summary. Choosing a mini-card sends a copy of that icon into the paper. The mini-card itself stays in the column. The copy that was open travels back to its slot, and the note slides with them. Those chapter stills are not beats. Summary is the same still Play landed on, with every icon in the column and no icon in the paper. `StoryMenu.motion: 'return'` slides the note that is leaving off to the right and brings the next note in from the right, so the note never crosses the mini-card column. Playback of the story does not use that motion. Launch review is a separate story, not a group with Chapters. Its icons stay in the column, and a choice slides the note in from the right. The icons do not fly. A stored move is sampled forward, or backward when only the opposite direction was stored.

Topics ends on the three large cards. Topic details starts on an interim column of mini-cards, then Cost, Time, and Risk. Playing the Shrink rail group joins them with one move from the large cards into that column, and does not hold the column. Cost then opens: its mini-card travels into the note, a copy stays in the column, and the note comes in. Time and Risk do not move on that step. Each piece has its own size, so the icon stays a circle when the card shape changes. The selected mini-card is a second copy left in the rail at full opacity, with a ring, so the slot stays filled and the current card is marked without looking disabled. The same two story names are used for Shrink rail swap. That pair still ends the first story on the topics and starts the second on Cost, with the open card left out of the rail.

- The left list groups stories that belong together: Shrink rail and Shrink rail swap. Each group holds Topics, then Topic details. Chapters and Launch review are separate stories. Stories sit in under their group. A group opens and closes on its own, and so does each story. `storyListConfig.accordion` is false, so choosing a story leaves the others open. The highlighted beat is the still under the playhead.
- Story, Group, and All choose how far Play continues. Story stops at the end of the current story. Group plays the remaining stories in that group. All plays every group in order. Static-only snapshots are not beats, so they are not part of that run. A menu still that is a beat holds, then playback continues. The triggers are not clickable while time is moving.
- Three rulers share one playhead, top to bottom: Story, then Group, then All. Click a ruler to seek there.
- The stage has a light edge so the margin inside the frame is visible.
- The bottom strip lists sub-frames of the current still. When that still is a static menu, the choices sit in a separate Static group.
- Play advances the same picture the preview samples. Pause freezes it. On the menu still, Pause is what makes the triggers and the Static choices clickable. Play from a paused still continues at that time. Restart returns to the start of the selected scope.
- Choosing a beat or a sub-frame jumps to that still and pauses.

## Out of scope

- Overshoot and bounce.
- A different curve per element inside one move (windows only shift and stretch the shared curve).
- A second animation clock in the browser. Export seeks the same function.
