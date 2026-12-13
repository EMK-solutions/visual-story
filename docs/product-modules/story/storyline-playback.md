# Feature: Storyline playback

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

The web player shows a story the way an audience gets it: one continuous animation, with the key snapshots marked as the "slides" of the storyline. A story opens paused on its first picture. The **Play all** switch, off by default, sets how far Play goes.

- **Play all on** runs every beat to the end, interim snapshots included, at the speech timing.
- **Play all off** is step mode, the limited PowerPoint-like mode: **Play** takes one step.

In both, **→** (PageDown) plays the move into the next key snapshot and holds there. **←** (PageUp) goes back: from a held stop to the stop before it, and from partway through a move to the stop it left.

Space does the same as the Play button: it plays (one step, or everything) or pauses. **Restart** goes back to the first picture; with Play all on it also starts playing. Play at the end of the story does the same.

A story with a voice opens, and restarts, before its first word instead ([Playing with a voice](#playing-with-a-voice)).

## Stories with a map

The outlines of a [map](./maps.md) are a file of their own, loaded when a story shows the map. Until they are there the stage says "Loading the map…": it never shows a picture without its map. The player waits with it: its buttons, the time slider and the keys work from then on, and the story editor's player, which starts by itself, starts its clock. A jump on the strip before that keeps its time, so the first picture is the one asked for. When loading fails, the stage says so and has a *Try again* button.

A story without a map loads nothing and is drawn at once.

## Storyline strip

Under the stage, `StorylineStrip` draws:

- one segment per scene, labelled with `Scene.title`;
- a **dot per key snapshot stop**, which you can click to jump there (paused);
- a tick per interim snapshot, which you can also click to jump there (paused);
- the playhead.

The line below the strip reads "Key snapshot *n* of *N*: *title*". [Captions](#captions) are off by default, because the visuals come first, and on when the story has a voice; a checkbox turns them on and off.

## Outline

`storylineOutline(project)` returns the scenes, each beat with its snapshot kind, the time it is held, whether it is a join, and whether it is a stop. It also returns the ordered list of stops. `nextStop`, `previousStop` and `stopTime` drive step mode. A join (a scene that starts on the picture the last scene ended on) is not a second stop. A return to an earlier key snapshot is a stop again.

## Estimated speech timing

Without a voice, the words give the time. When a speech segment has no `durationSeconds`, `estimateSpeechSeconds(text)` gives its hold: 150 words a minute, at least 1.5 s. An explicit duration always wins, which is how a short interim hold or a silent beat is set. Real voice timing is an optional layer, `Project.voice` (next section), and leaves the speech segments unchanged ([ADR-005](../../technical-architecture/adr-005-voice-drives-the-story.md)).

## Timing from a voice

With `Project.voice` the same segments get other times; their number, kind and order stay the same. `resolveTimeline` does this, so playing, seeking and the strip all agree.

- Each beat that the voice lists starts where the voice says, with the move into its picture. It lasts until the next listed beat starts, the last one until the sound ends.
- Everything between two listed holds (moves, their `via` legs, stills on the way) keeps its proportions. It is shortened, never lengthened, when it would take more than 90% of the beat. So a move always ends before the next one starts, and a pause holds the picture.
- The hold takes the rest. Typed text and counting numbers take their share of it, as without a voice.

**Step mode.** With a voice the line is spoken while the picture moves, so a step that stopped at the start of the hold would cut the sentence. A step therefore rests where the time of its line ends: one step, one line. That is 0.05 s before the next move starts, or in the middle of a hold shorter than 0.1 s; the last stop is the very end of the sound. The outline then gives two more times per beat: `enterSeconds`, when its move starts, and `restSeconds`, where the step rests (`stopTime` uses it).

`withoutVoice(project)` gives the story on estimated time. The checks for silences and crossings (`silences`, `motionIssues`) look at the story as written, so they run on that.

## Playing with a voice

When the project has a voice, the controls get a switch with two timings:

- **My voice** plays on the times of the voice, with the recording when the viewer has one. Without it (the demos) the switch says *Voice (no sound)*.
- **Estimated** plays the same story on [estimated time](#estimated-speech-timing), silently.

Switching pauses, and shows the same picture in the other timing.

**The sound is the clock.** While there is a recording, the story reads its time from the audio element (`useMediaPlayhead`, the same interface as `usePlayhead`), so pictures and voice cannot drift apart. The element's own events count too: a pause from a media key pauses the story. Any media element can be the clock, so a video can be one later.

**Sound** turns the recording off and on. It only mutes: timing, captions and steps stay the same, also while playing. The choice holds for every story until the page is reloaded.

**Steps and jumps.** A step plays one line and stops at its end, exactly. A jump on the strip goes to the end of the line too, where its picture is complete. With *Play all* on it goes to the start of the line, so that *Play* gives the whole sentence.

## Captions

`captionAt(project, t)` gives the caption at a time: the words that show, and the one being said. It is always the story's own line, never the transcript, so "um", repeated words and misheard words do not show.

- A line of more than 12 words shows in parts (`captionParts`), broken where a reader would pause: after a full stop or a comma, or before a word like "and" or "while". A caption never holds words of two lines.
- **With a voice**, a part shows from its first word until the next part or line is spoken. It stays during a pause and a picture without words, with no word marked. Nothing shows before the first line. A line that was not heard has no caption.
- **On estimated time**, the parts share the hold by their number of words, and no word is marked, because nothing is spoken.

The player shows them in a band between the stage and the strip (`Captions`). The band is two rows high, also when it is empty, so nothing below it moves. The word being said gets another background and nothing else, so the text never wraps anew while the mark moves.

## Code

| Kind | Path |
|------|------|
| Engine | `packages/story-core/src/outline.ts`, `speech.ts`, `timeline.ts`, `voice/retime.ts`, `voice/project-voice.ts`, `voice/captions.ts` |
| Player | `apps/story/src/components/Player.tsx`, `StoryViewer.tsx`, `Captions.tsx`, `StorylineStrip.tsx`, `ViewerControls.tsx`, `TimingSwitch.tsx`, `SoundSwitch.tsx`, `use-sound-choice.ts`, `viewer-time.ts`, `use-playhead.ts`, `use-media-playhead.ts`, `use-story-clock.ts`, `Stage.tsx`, `use-map-outlines.ts` |
| Tests | `packages/story-core/src/__tests__/outline.test.ts`, `voice-timeline.test.ts`, `voice-outline.test.ts`, `voice-project.test.ts`, `voice-captions.test.ts`, `apps/story/src/components/__tests__/map-loading.test.ts`, `captions.test.ts`, `story-viewer-captions.test.ts`, `story-viewer-voice.test.ts`, `viewer-time.test.ts`, `use-media-playhead.test.ts` |
