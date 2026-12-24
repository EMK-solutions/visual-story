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

#### US-SN-101: Hear my storyboard with a generated voice — `Done`

- [ ] AC-1: *Generate voice* makes the voice of all scenes that have words, also above 360 words in total.
- [ ] AC-2: After a change of words only the scenes that changed are offered to be made again.
- [ ] AC-3: Review plays a storyboard and an animated draft with the voice and captions; pictures follow the words.
- [ ] AC-4: A scene without a voice plays silently for its estimated time.
- [ ] AC-5: Moving or deleting a scene keeps every voice with its scene.
- [ ] AC-6: All variants use the same voice.

#### US-SN-102: Use my own recordings for a script — `InProgress`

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

## Generated voice

In *Script*, the link *Voice* under the scene list opens the *Voice* panel in place of the scene. *Done*, a click on a scene or *Add scene* closes it. An empty storyboard has no list, so no link. All variants use the same voice.

| Part of the panel | What it does |
|---|---|
| *Read by* | One of three voices: Sulafat, Charon or Achird. It starts with the reader of the newest generated recording, else Sulafat |
| *Generate voice* (or *Generate voice for 2 scenes*) | Makes the scenes that need it. With nothing to make, the panel says *Every scene has its voice.* |
| *Make all again* | Makes every generated scene again, after a question |
| Estimate | Such as *2 scenes · about 38 s of speech · at most $0.03* |
| Scene rows | Play one scene, see how its voice stands and how long it is. *Play all* plays every scene that has a voice, in script order |

### Which scenes are made

| Scene | Made by the main button |
|---|---|
| *No voice yet* | Yes |
| *Voice out of date*: its words changed. A comma, a capital letter, the title or the place in the script does not count | Yes |
| Read by another voice than the one chosen | Yes, so the story has one speaker. Choosing another reader makes all generated scenes again |
| *Generated voice* by the chosen reader | No, only with *Make all again* |
| Uses my own recording | Never. The generated voice does not replace it |
| No words | No |

### The run

- The run lives in the app on this computer, not in the page. It goes on when the page is closed, and the page finds it again. If the app restarts, the scenes that were ready are kept.
- Three scenes are made at a time. Each one is saved as soon as it is ready, so a scene never plays half new.
- *Stop* starts no new scene. The scenes under way are finished.
- A scene that fails keeps the voice it had and is named with the reason.
- **Google's limit.** The run waits about a minute and repeats the request by itself. After three waits in a row without success it ends.
- **Long scenes.** A scene above 360 words (or 4,000 characters) is read in pieces, cut between speech segments where possible. The scene plays them in order.
- **Price and privacy.** The estimate is an upper bound. The panel says: *The words go to Google. With a free key it costs nothing, and Google may use the words to improve its products.*

## My recordings

The *Voice* panel also takes the author's own voice, from the microphone or from files. One batch of sounds is handled at a time: until its question is answered, *Record*, *Add files*, *Find the words*, *Choose scenes* and *Delete* are off.

### Record

*Record* opens a page in place of the panel.

1. **Choose the scenes**: *From* and *to*. It starts with the first scene that does not use my voice and ends with the last one. *Record* in the menu of a scene starts with that scene only. Scenes without words are not offered. Above 15 minutes the page says *A recording ends at 15 minutes. Choose fewer scenes.*
2. **Read**: the words stand below in large type, a line per speech segment. The bar with *Stop*, the time and the level stays in sight. Other sounds of the page are paused.
3. **Listen first**: nothing leaves the page before *Use this recording*. *Record again* and *Throw away* drop the recording at once. An almost silent recording cannot be used.

*Back*, a click on a scene or another step stops the microphone and keeps the recording. The link then says *Voice · recording not saved*, and the page opens with it the next time.

### Add files

*Add files* takes up to 20 sound or video files at once: MP4, MOV, M4V, WebM, MKV, M4A, MP3, WAV, OGG, Opus, AAC and FLAC, up to 15 minutes each. The browser takes the sound out of the file. A file that cannot be read says why, and the others go on. Where saving or finding the words failed, *Try again* goes on from there.

### Which scenes this voices

When the words are known, the panel asks *Which scenes this voices*. Nothing changes before *Use for 2 scenes*.

| Case | What happens |
|---|---|
| Files, or *Choose scenes* in the menu of a recording | Compared with all scenes |
| Several scenes were chosen to record | Compared with these only. One that was not heard is named |
| One scene was chosen to record | It gets the whole recording, whatever was said |
| The scene has a generated voice | It is ticked. *The generated voice is kept* |
| The scene has my voice already | *Replaces my voice*. Not ticked, unless the scene was chosen to be recorded |
| Words that fit no scene | Counted, and listed on a click |
| Nothing fits | A single recording can be given to a scene as a whole |
| *Not now* | The recording stays in the list as *Not used*. *Choose scenes* asks again, at no cost |

The list shows every own recording with the scenes that play it. *Delete* first says which scenes lose it.

### Generated or my voice

A scene keeps both kinds and uses one. Its menu in the panel has:

| Entry | What it does |
|---|---|
| *Record*, *Record again* | Opens the page to record with this scene |
| *Use the generated voice*, *Use my voice* | Switches to the other voice, when the scene has both |
| *Remove my voice* | The scene goes back to its generated voice, or has none. The recording stays in the list |

A generated voice that was made from other words is then *Voice out of date*, and can be made again.

### Words that differ

*4 words differ* in a scene row opens the script beside what was said. Struck through is only in the script, underlined only in the recording.

- *Use the recorded words* writes them into the scene. It is the only place where a recording changes the script. Words that are the same, their marks and the line breaks stay. Above 20,000 characters it is off.
- *Record again* opens the page to record with this scene.
- Or leave it: the scene plays the recording.

### When the page is closed

| At that moment | Then |
|---|---|
| The microphone is on, a recording is not used yet, a sound is being read or saved, or its original file is not kept yet | The browser asks first. *All storyboards* and another variant ask too |
| The words of a saved recording are being found, and no original file waits | The app finishes. The recording is in the list the next time |
| An original file could not be kept | Nothing is asked: the sound is safe. The row says *Only the sound is kept.* |

## In Review

*With voice* stands first under *Play as* when the version has a voice. Without a voice it is not shown, and Review works as before.

| With voice | Behavior |
|---|---|
| Opening a version | On *With voice*, paused, until the author chooses another way to play |
| A click on a frame, the arrows, the slider let go | Rests on the frame, silent |
| *Play* | From the first word of the frame shown to the end of the scenes covered. Paused inside a line, it goes on from there |
| *Pause* | On a still picture it stops there. In a move it rests on the frame that was coming |
| *Play all* off | *Play* says the words of one frame, the next press those of the next |
| Captions | The words that are said. A line without a voice shows its words for its time |
| The sound cannot be loaded or played | A line below the controls says so, and it plays without sound. *Try again* reads the voice again, then asks for the sound |
| Another voice while the author types or the story plays | Review keeps the one it has until the focus has left the text field or the note with its buttons, and the story rests: paused, or stopped by itself. Then it opens the same frame, paused. Another version opens at once |
| A scene without a voice | Plays silently, for as long as it takes without a voice. A line below the controls names it |

An animated draft plays in the player with the same voice. Its timing switch says *With voice*. A version plays the voice its scenes have now, also an older version. More in [Storyboard review](./storyboard-review.md#1-open-and-watch).

## How it is kept

Beside the storyboard, in `apps/story/storyboards/<id>/voice/`:

| File | Holds |
|---|---|
| `voice.json` | The recordings, and for each scene its generated and own parts and which of them is used |
| `r1.wav` | The sound of a recording, 16 kHz mono |
| `r1.words.json` | Its words with their times, once it is transcribed. They are paid for only once |
| `r1.original.mov` | The file it came from, unchanged. For the microphone: what the browser recorded, in better quality than the WAV |

- **A file above 4 GB** is not kept: only its sound is used.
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
- **Licence.** [Mediabunny](https://mediabunny.dev) reads the files in the browser. It is under MPL-2.0 and used unchanged from npm, so nothing of VisualStory has to be published. A changed copy of its files would have to be.
- **Not covered**: showing the video of the speaker, cutting pauses and retakes.
