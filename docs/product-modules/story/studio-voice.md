# Feature: Voice in the studio

> **Module:** Story authoring
> **Status:** `InProgress`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

A storyboard gets a voice: generated from its script, recorded in the app, or taken from sound and video files. The storyboard then plays with that voice, and a script can be made from recordings.

Decision: [ADR-018](../../technical-architecture/adr-018-recordings-and-scene-parts.md). Plan: [studio voice](./plans/studio-voice/master-plan.md). How a voice drives pictures and captions: [voice](./voice.md). It is part of the [storyboard studio](./storyboard-studio.md).

## Words used

| Word | Meaning |
|---|---|
| **Recording** | One sound with its words: generated, from the microphone, or from a file. Never changed after it is made |
| **Part** | A piece of a recording, from one time to another, that a scene uses |
| **Voice of a scene** | Its parts, in order. A scene can have a generated and an own voice; one is used |

## User stories

#### US-SN-101: Hear my storyboard with a generated voice — `ToDo`

- [ ] AC-1: *Generate voice* makes the voice of all scenes that have words, also above 360 words in total.
- [ ] AC-2: After a change of words only the scenes that changed are offered to be made again.
- [ ] AC-3: Review plays a storyboard and an animated draft with the voice and captions; pictures follow the words.
- [ ] AC-4: A scene without a voice plays silently for its estimated time.
- [ ] AC-5: Moving or deleting a scene keeps every voice with its scene.
- [ ] AC-6: All variants use the same voice.

#### US-SN-102: Use my own recordings for a script — `ToDo`

- [ ] AC-1: I can record in the app, and add several sound and video files at once.
- [ ] AC-2: A recording that covers several scenes gives each scene its part.
- [ ] AC-3: I see which scenes a recording will voice before that is kept. No voice is replaced without a question.
- [ ] AC-4: A scene whose words differ from its recording says so. I can take the recorded words, record again or leave it.
- [ ] AC-5: A scene can use its generated voice while others use mine, and I can switch back.

#### US-SN-103: Make the script from recordings — `ToDo`

- [ ] AC-1: Recordings in an order give a transcript with sentences I can play.
- [ ] AC-2: I can start a scene at any sentence, join scenes, and correct titles and words.
- [ ] AC-3: Nothing in the storyboard changes before *Make scenes*. Existing scenes stay.
- [ ] AC-4: Every sentence of the recordings is in exactly one scene, in order.

#### US-SN-104: Let the AI propose the scenes — `ToDo`

- [ ] AC-1: The proposal has a title and a start for every scene, and never changes a word.
- [ ] AC-2: I can change the proposal before scenes are made.
- [ ] AC-3: It also works for a pasted script without a recording.

#### US-SN-105: Pictures made for the real timing — `ToDo`

- [ ] AC-1: With a voice, a request to the drawing model has the real seconds of each segment.
- [ ] AC-2: Without a voice, requests are unchanged.

## How it is kept

Beside the storyboard, in `apps/story/storyboards/<id>/voice/`:

| File | Holds |
|---|---|
| `voice.json` | The recordings, and for each scene its generated and own parts and which of them is used |
| `r1.wav` | The sound of a recording, 16 kHz mono |
| `r1.words.json` | Its words with their times, once it is transcribed. They are paid for only once |
| `r1.original.mov` | The file it came from, unchanged |

- **Deleting a recording** takes its files and its parts out of all scenes.
- **A generated recording that was replaced** is deleted when no scene has parts of it any more. The author's own recordings are never deleted automatically.
- **Deleting a scene** keeps its voice, so bringing the scene back brings the voice back.
- Whether a voice fits the words of its scene is worked out each time, not stored.

## Which words belong to which scene

1. Each recording is compared with the words of all scenes, so recordings can come in any order and cover any scenes.
2. A scene gets a part when enough of its words are heard.
3. The cut between two scenes is in the longest pause between them.
4. When a scene is said twice, the later take counts, unless it has fewer of the words. A take that goes on where the scene stopped is added.
5. Words that fit no scene are listed as not used. Nothing is dropped silently.

## Limits

One speaker, English. 15 minutes per recording, 200 recordings per storyboard, 60 minutes to play in one go, 4 GB per original file. The files are on this computer only and not in git.

"Words differ" is a hint: numbers read in one breath can count too high, and a word with one other letter can be missed. A scene without a voice can show its first picture up to a quarter of a second early.

## Notes

- **Privacy.** The words of a generated voice and the sound of a recording go to Google. With a free key Google may use them to improve its products. A video never leaves the computer; only its sound is sent.
- **Not covered**: showing the video of the speaker, cutting pauses and retakes.
