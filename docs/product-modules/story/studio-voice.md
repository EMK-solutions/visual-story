# Feature: Voice in the studio

> **Module:** Story authoring
> **Status:** `Done`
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

- [x] AC-1: *Generate voice* makes the voice of all scenes that have words, also above 360 words in total.
- [x] AC-2: After a change of words only the scenes that changed are offered to be made again.
- [x] AC-3: Review plays a storyboard and an animated draft with the voice and captions; pictures follow the words.
- [x] AC-4: A scene without a voice plays silently for its estimated time.
- [x] AC-5: Moving or deleting a scene keeps every voice with its scene.
- [x] AC-6: All variants use the same voice.

#### US-SN-102: Use my own recordings for a script — `Done`

- [x] AC-1: I can record in the app, and add several sound and video files at once.
- [x] AC-2: A recording that covers several scenes gives each scene its part.
- [x] AC-3: I see which scenes a recording will voice before that is kept. No voice is replaced without a question.
- [x] AC-4: A scene whose words differ from its recording says so. I can take the recorded words, record again or leave it.
- [x] AC-5: A scene can use its generated voice while others use mine, and I can switch back.

#### US-SN-103: Make the script from recordings — `Done`

- [x] AC-1: Recordings in an order give a transcript with sentences I can play.
- [x] AC-2: I can start a scene at any sentence, join scenes, and correct titles and words.
- [x] AC-3: Nothing in the storyboard changes before *Make scenes*. Existing scenes stay.
- [x] AC-4: Every sentence of the recordings is in exactly one scene, in order.

#### US-SN-104: Let the AI propose the scenes — `Done`

- [x] AC-1: The proposal has a title and a start for every scene, and never changes a word.
- [x] AC-2: I can change the proposal before scenes are made.
- [x] AC-3: It also works for a pasted script without a recording.

#### US-SN-105: Pictures made for the real timing — `Done`

- [x] AC-1: With a voice, a request to the drawing model has the real seconds of each segment.
- [x] AC-2: Without a voice, requests are unchanged.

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

### A voice that is out of date

*Voice out of date* in the panel opens the scene's text beside the words the voice was made from, with what differs marked. Besides making the voice again, there are two ways to settle it, both free:

| Button | What it does |
|---|---|
| *Keep this voice* | The voice counts as fitting the scene's words as they are now. The text does not change. Another change of the words makes it out of date again; going back to the words of the voice makes it fit |
| *Go back to the voice's text* | Replaces the scene's text with the words the voice was made from. The pieces of a long scene become paragraphs |

### A sound that cannot be used

A generated sound that is mostly silent, or far longer than its words take to read (more than 0.9 s a word plus 15 s), is asked for once more, and counts against the credits both times. If the second one is no better, the scene fails and keeps the voice it had. The same repeat follows any answer without a usable sound, also one above 5 minutes. The *Script lab* has no check for silence.

### The run

- The run lives in the app on this computer, not in the page. It goes on when the page is closed, and the page finds it again. If the app restarts, the scenes that were ready are kept.
- Three scenes are made at a time. Each one is saved as soon as it is ready, so a scene never plays half new.
- *Stop* starts no new scene. The scenes under way are finished.
- A scene that fails keeps the voice it had and is named with the reason.
- **Google's limit.** The run waits about a minute and repeats the request by itself. After three waits in a row without success it ends.
- **Long scenes.** A scene above 360 words (or 4,000 characters) is read in pieces, cut between speech segments where possible. The scene plays them in order.
- **Price and privacy.** The estimate is an upper bound. The panel says: *The words go to Google. With a free key it costs nothing, and Google may use the words to improve its products.*

## The voice on the scene

In *Script*, a bar above *What is said* shows the voice of the open scene.

| Part of the bar | What it does |
|---|---|
| *Play* | Plays what the scene plays. A voice that does not say the words shows its length here |
| How the voice stands | As in the panel. *Voice out of date* and *4 words differ* open the comparison in place |
| Where it comes from | For an own recording, each part: its file and the stretch of it, and which other scenes use the same file |
| *Delete voice* | Deletes a generated voice, after a question. A recording that another scene has parts of stays for that scene |
| *Remove from scene* | Takes an own voice off the scene. The recording stays under *My recordings* |
| *Add voice*, *All voice options* | Opens the *Voice* panel |

## My recordings

The *Voice* panel also takes the author's own voice, from the microphone or from files. One batch of sounds is handled at a time: until its question is answered, *Record*, *Add files*, *Find the words*, *Choose scenes* and *Delete* are off.

### Record

*Record* opens a page in place of the panel.

1. **Choose the scenes**: *From* and *to*. It starts with the first scene that does not use my voice and ends with the last one. *Record* in the menu of a scene starts with that scene only. Scenes without words are not offered. Scenes can be moved meanwhile: before the recording the range has all scenes between its two ends, and from its start on the scenes stay the ones that were chosen. Above 15 minutes the page says *A recording ends at 15 minutes. Choose fewer scenes.*
2. **Read**: the words stand below in large type, a line per speech segment. The bar with *Stop*, the time and the level stays in sight. Other sounds of the page are paused.
3. **Listen first**: nothing leaves the page before *Use this recording*. *Record again* keeps the recording beside the new one, two at most, and none is dropped without a press: with two, *Record again* is off and the page says *Throw one of the two recordings away to record again.* *Back to the earlier recording* and *Back to the new recording* change between them. *Use this recording* drops the other one of the same scenes; one of other scenes still waits, *Throw away* drops only the one that is shown. When the new one is almost silent, or ended by itself, the earlier one is shown first and a sentence says why. After *Cancel* or without a microphone the earlier one is there as before. An almost silent recording cannot be used.

When a recording cannot be prepared, the file of the browser is kept. *Try again* prepares it once more; while two recordings wait it is off, and the page says *Throw one of the two recordings away to try again.* *Save the file* puts it on the computer, and *Add files* can read it from there. The file stays on the page, but no longer counts as unsaved. *Throw the file away* drops it; another recording does not. Until the file is saved or thrown away nothing else can be recorded, and the page says so. When the microphone is disconnected or the browser stops the recording with an error, what was recorded so far is kept.

*Back*, a click on a scene or another step stops the microphone and keeps the recording. The link then says *Voice · recording not saved*, and the page opens with it the next time. While a sound is not saved, the studio asks *Leave anyway?* before the storyboard or the variant is left, and before a variant is made or archived.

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
| The same words stand in several scenes | Each reading goes to the next of these scenes without a voice, in one file or in several. When all have one, the first gets the new take |
| An added word such as "um" | Does not divide a reading between two scenes with similar sentences |
| Words that fit no scene | Counted, and listed on a click |
| Nothing fits | A single recording can be given to a scene as a whole |
| *Not now* | The recording stays in the list as *Not used*. *Choose scenes* asks again, at no cost |

The list shows every own recording with the scenes that play it. *Delete* first says which scenes lose it, and stops the sound when it plays a part of this recording.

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

## Script from recordings

The author speaks first, and the words become the script. The page *Scenes from recordings* opens in place of the scene:

| Way in | Where |
|---|---|
| *Start from recordings* | On the page of an empty storyboard |
| *Make scenes from recordings* | Under *My recordings* in the *Voice* panel. New scenes come after the ones that are there |

*Back* goes to where the author came from.

### The recordings

- *Record* and *Add files* work as [above](#my-recordings), but no scenes are chosen: nothing asks which scenes a sound voices. The page to record says *Say what the story tells, in your own words. You divide it into scenes afterwards.*
- The list shows every own recording in the order in which it is used. ↑ and ↓ change the order.
- Ticked recordings become scenes. A recording that no scene plays is ticked, one that is in the script already is not. One without words cannot be ticked: *Words not known yet* or *No words in it*.

### Scenes and sentences

| Action | How |
|---|---|
| Hear a sentence, a scene or a recording | The play button beside it |
| Start a scene | *Start a scene here* beside a sentence. The first sentence of a recording starts one by itself |
| Join two scenes | *Join with scene 1* above the second one. A scene can go through several recordings |
| Give a title | The field at the top of a scene. It can stay blank |
| Correct words | A click on the sentence. *Enter* or leaving the field keeps the words, *Esc* does not. Going to another window leaves it open. A blank field shows and brings back what was heard |

**How sentences are cut.** By the marks of the transcript first. A sentence of more than 20 words is also cut at a pause of at least half a second, then at a comma and the like. None has more than 40 words. Every word of a recording is in exactly one sentence, in the order it was said.

**What is left out of the script.** Sounds such as "um" and "uh". They stay in the sound. A `#` or `>` at the start of a sentence is left out too, because it would make a line of the script that is not spoken.

**Corrected words.** *Heard: …* stands under a corrected sentence. The sound does not change, so its scene shows *1 word differs* afterwards. The page says so while the words are typed, so nothing moves when the field is left by a press on a button. A word that sounds almost the same does not count.

### The draft

Titles, starts, corrected words and ticks are a draft in this browser. It stays through another step, a reload and a closed browser, and is the same for all variants. It is not on another computer or in another browser. The order of the recordings is kept with the storyboard.

When the browser has no room for it or does not allow it, the bar at the bottom says so: *This browser cannot keep your changes on this page. They are gone when you reload it, close the storyboard or open another variant.* An older draft is removed then, so it never comes back in the place of the new one.

### Make scenes

The bar at the bottom shows how much the scenes are, such as *3 scenes · 190 words · 1:20*. *Nothing in the storyboard changes before this.*

- *Make 3 scenes* adds them after the scenes that are there, each with its title, its words and its part of the recordings as *My voice*. Existing scenes and their voices do not change. The first new scene opens, with *3 scenes were added from your recordings.*
- The recordings that were used lose their tick on the page at once, and their titles, starts and corrected words when the script is saved. The browser keeps the ticks until then too. The rest of the draft stays, and so does what the author does with the same recordings before that save.
- If the script cannot be saved, *Retry* at the top saves it. After a reload without that, the page offers the same scenes again, also from a recording that an older scene uses. A storyboard that is no longer on the server was not saved, so the draft stays. The voice stored for the first try then belongs to no scene and does nothing.
- The voice is saved first. If that fails, no scene is made, the reason stands above the button, and the draft is as before.

| Limit | What the page does |
|---|---|
| 40 scenes in a storyboard, 20,000 characters in a scene, 50 recordings in a scene | The button is off, and a line says which scene to divide or that scenes must be joined |
| 80 sentences in a scene, 200 in a story | A hint only: the scenes can be made, but not their key frames |
| More than one run in *Create* | A hint says how many runs the scenes take at least |

### Let AI propose the scenes

*Propose scenes* stands between the recordings and the scenes once there are two sentences. A model then says where scenes start and what they are called. It has not been tried with a real model yet, only with invented answers, so how good the proposals are is not known.

| Question | Answer |
|---|---|
| What is sent? | The sentences as they stand on the page, corrections included, each with a number; the pauses, and where a recording starts; the goal from *Brief*. No sound |
| To whom? | To the model of the storyboard (*Brief*, *Advanced*). The page names it and what it costs before the press: *About $0.01 to $0.05, not measured yet.* When the estimate fails, it says *The words go to the model chosen in Brief, under Advanced.* A model on this computer costs nothing, and no word leaves it: an Ollama at `localhost`, `127.x.x.x` or `[::1]`. An Ollama on another computer and an Ollama cloud model (its name ends in `-cloud` or `:cloud`) are named like any other model, and their cost is not known |
| What comes back? | Titles and the numbers of the first sentences. Never a word of the script, so none can change |
| How is it checked? | Every scene has a title and starts after the one before, the first one at sentence 1. No scene has more than 80 sentences, and there are no more scenes than the storyboard has room for. An answer with a fault is not used: the model is asked once more, then the page says so and stays as it was. When the second call fails, the message says what the first one cost: *This run cost $0.02.* |

- The answer only fills the page: *7 scenes proposed ($0.02, 14 s). Change what does not fit.* Scenes can be joined, divided and renamed as before, and only *Make scenes* puts them into the script.
- A proposal replaces all scenes and titles of the page. When the author has made some, the page asks first. Corrected words stay.
- While it runs, only playing works on the page. It goes on when another step is open. Closing the storyboard or opening another variant throws the answer away, though it is paid.
- At most 1,000 sentences and 100,000 characters.

### From a pasted script

*Split into scenes* under the box of *Paste or open a script* opens the same page for a text without scene titles: *Scenes from your script*, with no recordings, no play buttons and no times. The author chooses the scenes or presses *Propose scenes*.

- Paragraphs stay as they were written. A corrected sentence shows *Before: …*.
- *Make scenes* adds the scenes after those that are there, without a voice, and empties the box: *7 scenes were added from your script.*
- *Back* leads to the text. The same text keeps its draft, another text starts a new one. The draft stays through another step, not through a reload, and goes when the script with its scenes is saved.
- A script with lines that start with `#` or `>` is refused: *This script has scenes already. Use "Read into scenes".* This also counts for such a line behind a no-break space or a byte order mark.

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

## What the model is told

A request for pictures gives each speech segment its seconds. With a voice they are measured, and the word "about" is left out:

```
without a voice   s1 (about 2.4 s) Every order starts in our warehouse.
with a voice      s1 (3.4 s) Every order starts in our warehouse.
```

The number says how long the segment is spoken, the pause after it included; the last segment of a scene goes to the end of the scene's voice. Silence or words before the first script word of a scene, and the 0.5 s between recordings, belong to no segment, so a picture can stand longer in *Review*. Nothing else in the request changes.

| Run | Voice that is measured |
|---|---|
| Storyboard of all or of ticked scenes, and animated draft | The voice of those scenes |
| Ticked scenes with the others kept | The voice of every scene, the kept ones for the words they were made from |
| Update | The voice of now, for the words of the version that is updated |

A segment keeps the estimate when its scene has no voice, the words of its recording are not known, or it was not heard. So one request can have both kinds of lines. A voice that is out of date or differs is used all the same: it is what plays. Without a storyboard behind it (the script lab and the runners) a request has estimates only.

A version keeps the request word for word, so its seconds can be read there. A new voice alone does not make a scene *Script changed*: the pictures follow it when they play.

## How it is kept

Beside the storyboard, in `apps/story/storyboards/<id>/voice/`:

| File | Holds |
|---|---|
| `voice.json` | The recordings, and for each scene its generated and own parts and which of them is used; the words the author kept a generated voice for |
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
4. When a scene is said twice, the later take counts, unless it has fewer of the words. Takes of different lines of a scene are put together in the order of the lines, whatever the order of the recordings.
5. When several scenes have the very same words, a scene without my voice gets them, else the first of them. Scenes with similar words, as for another country or another number, each keep the recording that fits them best. Scenes that were read one after the other stay together.
6. Words that fit no scene are listed as not used. Nothing is dropped silently.

## Limits

One speaker, English. 15 minutes per recording, 200 recordings per storyboard, 60 minutes to play in one go, 4 GB per original file. The files are on this computer only and not in git.

*Review* matches the whole voice to the script when it opens. For 3,000 words (about 20 minutes, as much as a story can hold) the page stands still for up to half a second, measured in the browser in development.

"Words differ" is a hint: numbers read in one breath can count too high, and a word with one other letter can be missed. A scene without a voice can show its first picture up to a quarter of a second early.

**Not tried yet**: a real microphone in the app, files straight from a phone or camera, free speech, scenes proposed by a real model, and pictures drawn for measured seconds. Tests, sounds fed into the page and a stand-in for the model cover them so far.

## Criteria and tests

Which tests hold which criterion, and what was seen in the browser, is in the [last phase of the plan](./plans/studio-voice/P6-timing-and-close.md).

## Notes

- **Privacy.** The words of a generated voice and the sound of a recording go to Google. With a free key Google may use them to improve its products. A video never leaves the computer; only its sound is sent.
- **Licence.** [Mediabunny](https://mediabunny.dev) reads the files in the browser. It is under MPL-2.0 and used unchanged from npm, so nothing of VisualStory has to be published. A changed copy of its files would have to be.
- **Not covered**: showing the video of the speaker, cutting pauses and retakes.
