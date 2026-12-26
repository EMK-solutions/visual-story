# Feature: Storyline playback

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

The web player shows a story the way an audience gets it: one continuous animation, with the key snapshots marked as the "slides" of the storyline. A story opens paused on its first picture. The **Play all** switch, on by default, sets how far Play goes.

- **Play all on** runs every beat to the end, interim snapshots included, at the speech timing.
- **Play all off** is step mode, the limited PowerPoint-like mode: **Play** takes one step.

In both, **→** (PageDown) plays the move into the next key snapshot and holds there. **←** (PageUp) goes back: from a held stop to the stop before it, and from partway through a move to the stop it left.

Space does the same as the Play button: it plays (one step, or everything) or pauses. **Restart** goes back to the first picture; with Play all on it also starts playing. Play at the end of the story does the same.

A story with a voice opens, and restarts, before its first word instead ([Playing with a voice](#playing-with-a-voice)).

**Elements anchored to the view.** An element with `anchor: "view"` (a header, nav or footer of a picture with [frame areas](./frame-areas/README.md#5-what-the-engine-does-today), or a corner pin) stands still on screen while the camera moves: in every move, whatever its ease, path or timing window, the timeline places it through the camera of that moment (`stateAt`, `blendSnapshots`), so Play, step mode and the checks all show it at the same place. When its place on screen changes between two pictures, it moves straight on screen, not in the world. The player draws it and its parts above every element of the world (`view-layer.ts`), so the world passes under it.

**A story with a speaker.** The stage is the *output*: the whole picture, 16:9 or 9:16. The animation is drawn in the *viewport*, the part of the output that the [layout of the picture](./speaker-room.md) leaves for it, and nothing of its world shows outside. The *speaker* is drawn above it, as a quiet silhouette until video is supported. Where both are follows from the time alone (`FrameState.viewport`, `speakerAt`), so playing, stepping and scrubbing show the same picture at the same moment, also in the middle of a change of layout. A story without a speaker has the whole output as its viewport.

## The left panel

Every page has the shared left panel (`@emk/app-nav`) with the areas *Watch*, *Make* and *Review*, and a header with the name of the page (`AppFrame` in the root layout). The list of pages is `site-areas.ts`. There is no panel on the judge's stills, the developer checks (`/lab/measure`, `/lab/drift`, `/lab/samples`) and signing in.

The panel starts closed and **floats over the page**: the menu button in the header (or `Ctrl+B`) opens it, and a choice of a page, a click on the page or `Escape` closes it. So the pages keep their width for their own columns (the list of stories, the scenes of the studio, the forms of the Script lab). The app panel holds app navigation only; a page's own content stays in the page.

The menu at the top of the panel offers *Expanded* and *Icons only*, and three options: close on a click, float over the page, and a button at the left edge. Cookies with the prefix `story` keep the choice. While *Float over the page* is on, *Icons only* changes nothing visible: turn floating off for the row of icons. On a phone the panel opens as a sheet.

A panel beside the page takes width from it. The studio's side-by-side layout (`review-wide` in `globals.css`) therefore measures the page's area, not the window, and its parts stack when the area is under 64 rem.

## Stories with a map

The outlines of a [map](./maps.md) are a file of their own, loaded when a story shows the map. Until they are there the stage says "Loading the map…": it never shows a picture without its map. The player waits with it: its buttons, the time slider and the keys work from then on, and the story editor's player, which starts by itself, starts its clock. A jump on the strip before that keeps its time, so the first picture is the one asked for. When loading fails, the stage says so and has a *Try again* button.

A story without a map loads nothing and is drawn at once.

A map has coarse outlines, and fine ones for a close view ([ADR-004](../../technical-architecture/adr-004-story-maps.md#fine-outlines)). A story that goes more than twice as close as a view of the whole map loads the fine ones before its first picture, and only these (148 KB instead of 72), and draws them from beginning to end. So nothing changes or jumps when the camera comes closer.

When the camera goes [close to a country](./maps.md), the stage keeps these the same size on the frame: borders (1.5 px), dots and names. Three more rules hold then (`map-view.ts`):

- **Edges.** A side of the map fades only when it lies inside the view, where the map would look cut off. In a close view no side does, so nothing fades.
- **Places.** In a story that goes close, the map, its countries and its dots get their place by `transform` alone. A browser puts `left` and `top` on whole pixels before the camera enlarges them, which made some borders twice as thick as others at 6×.
- **Less to draw.** A browser paints the whole map anew in every frame of a zoom, and lines cost it most. So a story that goes close has no line along the coasts (it had the colour of the sea), each border once instead of twice, and solid colours mixed with the stage instead of see-through layers (`borders.ts` in `story-maps`). A country of the story that is quiet has exactly the colour of the land around it, also while that fades. This brought a zoom from 40 to 47 frames a second in a production build to 85 to 135 in the first runs, and to 63 to 112 in later runs on the same machine: how fast it is depends on what else the computer does. With the fine outlines a frame takes about a quarter longer: 62 to 125 frames a second in runs that alternated with the coarse ones, which had 61 to 156. Other stories are drawn as before.
- **Type.** A title or number that first shows in a close view has its usual type size, not that of its small box.

On a light background the ink of a name changes along with the camera, from dark beside a small country to white on a large one, also for the name of an office whose letters all lie on that country (`marker-ink.ts`). To see it all, play the lab script `map-zoom`.

## Storyline strip

Under the stage, `StorylineStrip` draws:

- one segment per scene, labelled with `Scene.title`;
- a **dot per key snapshot stop**, which you can click to jump there (paused). With a voice it stands where its line starts;
- a tick per interim snapshot, which you can also click to jump there (paused);
- the playhead.

Right under the marks, at the same width, runs the time slider (`TimeSlider`): a moment on the slider stands under its place on the strip, and the thumb sits under the playhead. Its track reaches half a thumb past each end, so the thumb's centre, not its edge, lines up with the dots. The buttons, the time and the switches are in the row below.

The line below the strip reads "Key snapshot *n* of *N*: *title*". [Captions](#captions) are off by default, because the visuals come first, and on when the story has a voice; a checkbox turns them on and off.

## Outline

`storylineOutline(project)` returns the scenes, each beat with its snapshot kind, the time it is held, whether it is a join, and whether it is a stop. It also returns the ordered list of stops. `nextStop`, `previousStop` and `stopTime` drive step mode. A join (a scene that starts on the picture the last scene ended on) is not a second stop. A return to an earlier key snapshot is a stop again.

## Estimated speech timing

Without a voice, the words give the time. When a speech segment has no `durationSeconds`, `estimateSpeechSeconds(text)` gives its hold: 150 words a minute, at least 1.5 s. An explicit duration always wins, which is how a short interim hold or a silent beat is set. A beat with several segments holds its picture for the sum of them, each with its own minimum of 1.5 s; its moves come before the hold, and typing and counting run over the first segment only, so nothing moves during the others. In step mode such a picture rests at the end of its last segment, as with a voice: 0.05 s before the next move, or at the very end of the story. The next step then moves at once. Every other picture rests at the start of its hold. Real voice timing is an optional layer, `Project.voice` (next section), and leaves the speech segments unchanged ([ADR-005](../../technical-architecture/adr-005-voice-drives-the-story.md)).

## Timing from a voice

With `Project.voice` the same segments get other times; their number, kind and order stay the same. `resolveTimeline` does this, so playing, seeking and the strip all agree.

- Each beat that the voice lists starts where the voice says, with the move into its picture. It lasts until the next listed beat starts, the last one until the sound ends.
- Everything between two listed holds (moves, their `via` legs, stills on the way) keeps its proportions. It is shortened, never lengthened, when it would take more than 90% of the beat. So a move always ends before the next one starts, and a pause holds the picture.
- The hold takes the rest. Typed text and counting numbers take their share of it, as without a voice.
- When the picture stays for more speech segments, the voice also gives the start of each further one (`more`). Everything then moves within the first segment: the 90% and the cues below count up to its end, not to the end of the beat. The hold is still one, and lasts until the next beat.

**Items inside a line.** A beat of the voice can have *cues*: the time in which one new item of its picture arrives. The last move into the picture is then stretched until the last cued item is there, and each of these items gets its own window in it. A new line between elements draws in the 0.3 s after both its ends are there. Everything else moves at the same second and in the same way as without cues, and the hold takes what is left, at least a moment. Cues count only while the camera stands still, and not on a map or when a text types or a number counts in that picture. Where they come from: [voice.md](./voice.md).

**Step mode.** With a voice the line is spoken while the picture moves, so a step that stopped at the start of the hold would cut the sentence. A step therefore rests where the time of its line ends: one step, one line. That is 0.05 s before the next move starts, or in the middle of a hold shorter than 0.1 s; the last stop is the very end of the sound. A picture that stays for several speech segments is one stop too, at the end of the last of them. The outline then gives two more times per beat: `enterSeconds`, when its move starts, and `restSeconds`, where the step rests (`stopTime` uses it). On estimated time only a picture with several segments has `restSeconds`, and no beat has `enterSeconds`.

Two kinds of key snapshot are no stops with a voice, because a step would rest there in the middle of a sentence. The step plays on to the next stop, and the strip shows a tick instead of a dot:

- a camera move without a line (a silent `zoom` or `travel`): it is passed while the next line is spoken;
- a line that a picture without words follows with no pause: that picture takes its time from the end of the line, so the last word is spoken over it. The step rests on that picture.

One limit: when a line was not heard in the recording and its picture is interim, the step before it can end before its own last word. The notice in the lab names such a line.

`withoutVoice(project)` gives the story on estimated time. The checks for silences and crossings (`silences`, `motionIssues`) look at the story as written, so they run on that.

## Layout switch

A story with frame areas whose spec v3 answer is known (the Frame areas stories, section *Static-slide presets*, the gallery's v3 versions in *Play*) is laid out again in the browser with the real text measurer, and a switch under the stage, *Layout: Stored | Measured here*, picks which layout is drawn (measured by default once the font has loaded); switching keeps the key frame. See [Text and fonts, *Layout in the browser*](./text-and-fonts.md#layout-in-the-browser). With local text edits the switch says how many there are; they are drawn only in *Measured here* ([Live text edits](./text-and-fonts.md#live-text-edits)).

## Playing with a voice

When the project has a voice, the controls get a switch with two timings:

- **My voice** plays on the times of the voice, with the recording when the viewer has one. Without it (the demos) the switch says *Voice (no sound)*.
- **Estimated** plays the same story on [estimated time](#estimated-speech-timing), silently.

Switching pauses, and shows the same picture in the other timing. With *Play all* on, *Estimated* shows a picture with several segments at its start, so that *Play* leaves none out.

**The sound is the clock.** While there is a recording, the story reads its time from the audio element (`useMediaPlayhead`, the same interface as `usePlayhead`), so pictures and voice cannot drift apart. The element's own events count too: a pause from a media key pauses the story. Any media element can be the clock, so a video can be one later.

**Sound** turns the recording off and on. It only mutes: timing, captions and steps stay the same, also while playing. The choice holds for every story until the page is reloaded.

**Steps and jumps.** A step plays one line and stops at its end, exactly. A jump on the strip goes to the end of the line too, where its picture is complete. With *Play all* on it goes to the start of the line, so that *Play* gives the whole sentence. On estimated time the same holds for a picture with several speech segments.

When the first picture of a story has several segments, the story still opens at the start of it on estimated time, so that *Play* shows all its captions. The first step does not wait for them: it moves on at once. **←** goes from the end of that picture to its start.

## Controls

The strip, the slider and the row of buttons and switches are one component, `PlayerControls`. Step 4 of the [studio](./storyboard-review.md) uses it too, with frame names, *Play as* (stills or simulated moves) and a choice of the scenes that the strip and the slider cover (`sceneRange`). The player's page always covers the whole story.

## Motion only

The checkbox **Motion only**, in the row of controls, plays the story without the waits for its speech, to look at the animation alone. `motionOnly(project)` returns the project that is played:

- Every move keeps its authored speed. A picture in which nothing moves then stands for 0.4 s (`MOTION_REST_SECONDS`), interim snapshots too, and never longer than it does with its speech.
- A picture stays for the motion inside it. A count runs at its usual speed and ends before the picture leaves; the hold is at most 1.67 s. A typed text keeps its typing speed, so its picture stands for its first speech segment. Further segments are left out, because nothing moves in them. A picture that shows again only rests.
- A story with a voice plays silently on estimated time, where its moves are not stretched to the words. The timing and sound switches are hidden meanwhile, and come back as they were.
- `keyStaySeconds` keeps every key snapshot longer, after its motion and without slowing it; interim snapshots and the player's *Motion only* are not changed. Step 4 of the studio uses it.
- No captions show, and their checkbox is disabled. Their band stays, empty, so the controls keep their place.
- With *Play all* off, a step rests at the start of every picture, as it does on estimated time for a picture with one speech segment. A count or a typed text then shows at once, whole.

The time, the slider and the strip show the short version. Switching pauses, and shows the same picture in the other version. It is off at first. A story opened later starts with the last choice, until the page is reloaded; other viewers that are already open on the page do not change.

## Captions

`captionAt(project, t)` gives the caption at a time: the words that show, and the one being said. It is always the story's own line, never the transcript, so "um", repeated words and misheard words do not show.

- A line of more than 12 words shows in parts (`captionParts`), broken where a reader would pause: after a full stop or a comma, or before a word like "and" or "while". A caption never holds words of two lines, or of two speech segments of one picture.
- **With a voice**, a part shows from its first word until the next part or line is spoken. It stays during a pause and a picture without words, with no word marked. Nothing shows before the first line. A line that was not heard has no caption. Each speech segment of a picture that stays is handled like a line here, with its own words.
- **On estimated time**, the parts of a speech segment share the time of that segment by their number of words. The move before a picture already shows the first part of its first segment. No word is marked, because nothing is spoken.

The player shows them in a band between the stage and the strip (`Captions`). The band is two rows high, also when it is empty, so nothing below it moves. The word being said gets another background and nothing else, so the text never wraps anew while the mark moves.

## Code

| Kind | Path |
|------|------|
| Engine | `packages/story-core/src/outline.ts`, `speech.ts`, `timeline.ts`, `motion-only.ts`, `voice/retime.ts`, `voice/project-voice.ts`, `voice/captions.ts` |
| Player | `apps/story/src/components/Player.tsx`, `StoryViewer.tsx`, `Captions.tsx`, `StorylineStrip.tsx`, `TimeSlider.tsx`, `ViewerControls.tsx`, `TimingSwitch.tsx`, `SoundSwitch.tsx`, `use-sound-choice.ts`, `MotionOnlySwitch.tsx`, `use-motion-only.ts`, `LayoutSwitch.tsx`, `use-layout-choice.ts`, `viewer-time.ts`, `use-playhead.ts`, `use-media-playhead.ts`, `use-story-clock.ts`, `Stage.tsx`, `use-map-outlines.ts`, `map-view.ts`, `marker-ink.ts`; `packages/story-maps/src/borders.ts`, `inside.ts` |
| Tests | `packages/story-core/src/__tests__/outline.test.ts`, `motion-only.test.ts`, `voice-timeline.test.ts`, `voice-several-segments.test.ts`, `voice-outline.test.ts`, `voice-project.test.ts`, `voice-captions.test.ts`, `apps/story/src/components/__tests__/map-loading.test.ts`, `map-view.test.ts`, `map-stage.test.ts`, `captions.test.ts`, `story-viewer-captions.test.ts`, `story-viewer-voice.test.ts`, `story-viewer-motion-only.test.ts`, `viewer-time.test.ts`, `use-media-playhead.test.ts`, `packages/story-maps/src/__tests__/borders.test.ts` |
