# Feature: Room for a speaker

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P1-high`
> **MVP:** No

## Overview

A story can share its picture with a talking head. Video itself is not supported yet: the player shows a placeholder where the speaker will be, and the animation is made for the room that is left.

Decision: [ADR-015](../../technical-architecture/adr-015-speaker-layouts.md). Plan: [speaker room](./plans/speaker-room/master-plan.md). It prepares scenario S1, *Bring your video*, of the [roadmap](./roadmap.md#main-scenarios).

## Layouts

A story has one shape, 16:9 or 9:16. Each picture has a layout.

| Layout | Shape | The animation has | The speaker has |
|---|---|---|---|
| Content only | both | the whole picture | nothing |
| Speaker only | both | nothing | the whole picture |
| Beside | 16:9 | 60% of the width (or 70%) | the rest, left or right |
| Stacked | 9:16 | 50% of the height (or 60%) | the rest, below or above |
| Over | both | the whole picture | a bottom corner, which the content keeps clear |

60 / 40 is a starting point to test, not an established standard.

## Changes of layout

The layout can change from one picture to the next, and the change is animated together with the content:

- the speaker slides out over its edge and the content takes the whole picture, or the other way round;
- the speaker grows over the content until it fills the picture;
- a speaker at the side shrinks into a bottom corner while the content widens.

A speaker is never stretched, only cropped. The content is laid out again for its new room, so it is not a scaled copy.

A change takes 1.2 s or more in the test projects. The engine lengthens a shorter one to 0.8 s; a cut stays a cut.

## Test projects

Stories written by hand that show the layouts and their changes. In the player: *Patterns*, group **With a speaker**. Their answers, words and compiled projects are in `apps/story/frame-areas/speaker/`; `scripts/frame-areas.ts` compiles them.

| Project | In the player | Shows |
|---|---|---|
| `speaker-split-content` | Speaker beside, then content only | Speaker left with a number → the content takes the whole picture → speaker left again |
| `speaker-split-corner` | Speaker moves into a corner | Speaker left → the speaker shrinks into the bottom left corner while a plan fills the picture → speaker left again |
| `speaker-open-close` | Opens and closes with the speaker | The speaker alone → speaker right with a number → content only → the speaker fades in over the last picture |
| `speaker-over-camera` | Speaker in a corner, camera moves | The speaker stays in the bottom left corner while the camera goes through the picture under them |
| `speaker-vertical` | Vertical, with a speaker | 9:16: the speaker below the content → content only → the speaker below again → the speaker in the bottom right corner |

## User stories

#### US-SR-101: See a story with room for a speaker — `Done`

As an author I play a story whose animation leaves room for a speaker, so that I can judge it before I have the video.

- [x] AC-1: In each layout the placeholder and the animation are where the table says, in 16:9 and 9:16.
- [x] AC-2: The animation never shows outside its room, also while the camera moves.
- [x] AC-3: Stories made before look and play as they did.

#### US-SR-102: Change the layout during a story — `Done`

- [x] AC-1: Every change between two layouts of one shape plays without a jump, a gap or a stretched speaker, forwards and backwards.
- [x] AC-2: It works in auto-play and in step mode.
- [x] AC-3: Five test projects in the player show the changes.

#### US-SR-103: Choose shape and layout in the studio — `Done`

- [x] AC-1: *Brief* has the shape and the usual layout of the story. A new storyboard is 16:9, content only.
- [x] AC-2: A scene can have another layout, set in *Script*.
- [x] AC-3: A scene with a new layout is offered to be made again; the other scenes are kept.
- [x] AC-4: After a change of shape, *Create* says that all scenes have to be made again.

#### US-SR-104: Get pictures made for their layout — `Done`

Tried with a model: all eight storyboards and both animated drafts came out without faults ([trial](./test-plans/speaker-room-trial.md)).

- [x] AC-1: The model is told the layout of each scene and its size, and gets advice for it.
- [x] AC-2: Checks measure each picture in its own room and are sent back to the model.
- [x] AC-3: Content does not lie under a speaker in a corner while a picture rests. Backdrops may.
- [x] AC-4: The instructions for a 16:9 story without a speaker are unchanged.

**Under a speaker in a corner** every picture at rest is checked; in a move, things may pass there. A backdrop, a floor, a wall or a ground line may run on under the speaker, and so may a thing or a word in a large drawing that another picture shows free and about as large, as in a tour with the camera. Other words, panels, figures and other things may not: the model gets a fault that says where there is room.

## Not covered

- Uploading or playing video, transparent video, video export.
- Elements that follow the speaker's hands ([prepared in ADR-015](../../technical-architecture/adr-015-speaker-layouts.md#later-elements-at-the-speakers-hands)).
- Fitting a finished 16:9 story to 9:16. It is generated for that shape.
- Room for the buttons of vertical video apps (roughly the top 14% and bottom 35% of the picture). Left as it is after the trial (the product owner, 2026-12-23). To add it later: the numbers in the guide's section for tall pictures (`apps/story/mixed/v3/layouts/vertical.md`), and a check beside `keepClearFaults` if the model has to be held to it. A speaker in a corner would have to stand higher, which code decides, not the model.
- Layouts in the Script lab and in storyboard specs (spec v2).
