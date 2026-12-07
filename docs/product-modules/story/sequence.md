# Feature: Sequence recipe

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

A sequence recipe describes a row or a column of slots, how they appear, and an optional zoom. `compileSequence` turns that description into an ordinary story. The player and the export already know how to play it.

The recipe is the form a later agent would fill when someone asks to grow a process or stack a list. The agent itself is not part of this feature. The path from a sentence to a picture is recorded in [Story authoring](../../technical-architecture/story-authoring.md).

```mermaid
flowchart TD
  intent["User intent"]
  agent["AI agent"]
  recipe["Sequence recipe"]
  compile["compileSequence"]
  project["Story project"]
  play["Player and export sample stateAt"]

  intent --> agent
  agent -->|"Grow a row or a column, then zoom"| recipe
  recipe --> compile
  compile --> project
  agent -->|"Each object has its own boxes"| project
  project --> play
```

## What a recipe produces

One project, one scene, the desktop frame.

- One element per slot, plus an anchor when the recipe has one. The slot id is the element id for the whole story. Content stays on the element.
- One still per reveal. `one-by-one` shows the first slot, then the first two, and so on. `together` shows every slot on a single still. Each of those stills carries the flex layout and the measured boxes.
- Hidden slots have a box on the earlier stills. `fade` uses the cell the slot will occupy. `offstage` shifts that cell by `entranceOffset` along the row or the column. Slots that are further ahead share the next arrival's parked box, so they do not spread across the row before they appear. A `together` entrance gives each slot its own parked box.
- An anchor is the opening still: the heading is visible, and the slots are parked. It stays on every later still.
- Focus stills follow the full reveal, one per slot. The chosen slot takes the focus box. `dim` lowers the other slots. `hold` leaves them. Focus stills omit layout, and `parentSnapshotId` points at the full row or column. The spoken line is `focusLine`, or the arrival line when that is omitted.
- When that focus box has a different aspect from the row or column item, an icon-and-label slot becomes three elements: a plate, a square icon, and a label. Each moves on its own. The plate and the label lay out again in the new box. The icon stays a circle. A zoom that keeps the aspect moves the slot as one picture. The rule is in [Story frame layout](../../technical-architecture/story-frame-layout.md).
- A speech hold and a key beat for every still. The move between reveal stills uses the recipe's duration and curve. The move into a focus still uses the focus duration, curve, and path.

An empty slot list is rejected. One slot is one still and no transition. Five slots and three slots compile the same way. Inserting a slot means compiling the list again.

The overview still of a `together` recipe speaks the first slot's line. Each focus still then speaks that slot's own line.

## Demos

The story player at `http://localhost:3001` includes two compiled stories.

| Demo | Recipe |
|------|--------|
| Row growth | Four steps join a centered row from the right. Earlier steps shift to make room. |
| Column zoom | A heading stays. Three lines stack from the top, then each line zooms while the others dim. |

## Out of scope

- The agent that reads a sentence and fills the recipe.
- An editor control that edits the recipe.
- Open-into-detail, with a copy left in a rail.
- A camera, connectors, and content that changes on one element across stills.
- Replacing the hand-authored Points, Slide on, and Four cards fixtures.
