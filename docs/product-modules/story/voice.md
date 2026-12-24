# Feature: Voice

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

Today the timing of a story is a guess: each line lasts as long as its words take at 150 words per minute, and there is no sound. With a voice, the story follows a real speaker. The user records the story's lines in the Script lab. A cloud transcription service gives a time for every word. The pictures, the captions and single items within a sentence then follow those times.

Voice is a layer on the story. Adding, replacing or removing it never changes snapshots, scenes or lines. A different voice on the same story changes only the timing.

Built so far (VS1): recording in the lab, transcription, and the words with their times (steps 1 to 3 [below](#what-the-user-does-in-the-lab)). Also (VS2): the story plays with the recording in the lab, with captions (step 4). And (VS3): items that one line names [arrive on their words](#how-items-follow-their-words). And (TS2): a picture can stay [while the speech goes on](./script-to-draft.md). The player shows six demos without sound, in the group *Voice*. The test round with real recordings, for VS2 and VS3 together, is still to come.

## The three scenarios

| # | Scenario | Voice comes from |
|---|---|---|
| **S1** | Bring your video, typically a talking head. The product animates around it | Sound extracted from the video |
| **S2** | Bring your audio with its script | Uploaded file |
| **S3** | Bring your text (the main focus). The voice is generated while the content is tuned; at the end the user keeps it or records the same script, and the scenes stay | Text to speech, then optionally the user's recording |

The first plan builds the part they share, and the second half of S3: *record the same script, keep the scenes*. After it: a few more use cases if the tests show a need, then text to speech, then S2 and S1.

## What the user does in the lab

1. Opens a saved story in the Script lab, unfolds *4 · Voice* and sees the story's lines, numbered, to read from. An unsaved story, or one that does not compile, has no recorder: the panel says why.
2. Presses *Record*, reads the lines, presses *Stop* (or closes the section: the recording is kept), and listens in the player. The result is a **take**: it lives in the browser only, so a bad take never replaces a good recording. *Record again* or *Discard* leave the saved recording untouched.
3. Presses *Transcribe*. The take is saved beside the story, with the lines that were read, and sent to Google; if the transcription fails, the recording stays saved and *Transcribe* can be pressed again. The words appear under the player: a click on a word plays from there, and its tooltip shows its times. *Delete* removes the recording and its words, after asking.
4. Plays the story on the *Play* tab. Once the recording has its words, the story plays with *My voice*: pictures start as the speaker starts each line, and captions show the spoken sentence. *Estimated* plays it as before, and *Sound* turns the recording off ([how the player does it](./storyline-playback.md#playing-with-a-voice)). One sound plays at a time: the player of the panel and the story pause each other, and *Record* pauses both. When the story's words have changed since the recording, it plays on estimated time. The *Storyboard* tab and everything that is saved stay without the voice.
5. Changes the story later. The *Play* tab then names the changed lines and plays on estimated time. *Match again* takes the lines of now as the ones that were read and matches the same words with them, so the voice plays again; the recording and its words stay as they are. That suits a small correction. Recording again replaces the voice and keeps the scenes. Another comma or a new picture without words is no change.

   Lines that were not heard, or only in part, are listed above the stage while the voice plays: a line left out while reading, or a changed one after *Match again*. When a picture stays for more speech segments, each segment is a numbered line of its own, in the panel and in this list. The list says where the picture of a missing line shows; for a missing further segment it does not, as that picture is on screen anyway.

Opening another story or leaving the page throws away an unsaved take. *Draft animation* opens a story too, so it waits until the take is transcribed or discarded. Saving the story under another name copies the story and, if it has one, its script (`<name>.narration.md`): the recording stays with the old name, and the new story has none.

## What `<name>.voice.json` holds, and who speaks

Beside `<name>.voice.wav` (in the shared voice folder, not in git) the file holds `lines` (what was read), later also `service` (the transcription service) and `transcript` (the words). Two optional fields say **who speaks**: `source: 'generated'` and `voice` (the name of the voice, such as `Sulafat`). Both are missing for the author's own recording, as in every file written before the generated voice: such a file stays "own recording". They are written with the sound, before the words exist, because *Make voice* asks about them before it replaces an own recording; `/api/transcribe` and *Match again* keep them, and a new recording of the author's removes them. `GET /api/voice` answers them as `origin` (`{}` for an own recording).

`/api/speak` makes a generated voice from the script (`<name>.narration.md`, saved first, in git like a spec) and saves its sound; the words come from `/api/transcribe`. A story with an own recording answers 409 `own-recording` and is changed only when the author agreed.

## A generated voice

*1 · Start*, *Use my script* (scenario S3): the author types or pastes a script, chooses one of three voices and presses *Make voice*. The script is saved as `<name>.narration.md`, the sound as `<name>.voice.wav` with `source: 'generated'`. The words come from a second request, so a failed transcription leaves the voice saved and only *Find the times* is repeated. Google sometimes says the last sentence twice: when the times are found, a generated voice that goes on after the script's last word is cut in the pause after it. Nothing is cut when an earlier line was not found in the sound, or holds the words of the last one and was not heard completely. An own recording is never changed, and when in doubt nothing is cut. A story that already has an own recording is asked about: the recording is deleted only after a yes. The text and the voice go to Google, as a recording does; with a free key Google may use them to improve its products. The `Play` tab and *4 · Voice* call such a voice "Generated voice", and *Record my voice* replaces it. *Draft animation* makes a story for that voice. A story with a script keeps both: *Revise with notes* leaves the words as they are and saves the new version under the same name, so the voice still fits. A demo (`uc-…`) is the exception: its revision keeps the words, but has no name. See [script to draft](./script-to-draft.md#what-the-user-does-in-the-lab).

## How the beats get their times

`matchVoice` (`packages/story-core/src/voice/match.ts`) matches the spoken words to the lines and gives each beat the moment its move starts. How the timeline uses it: [Timing from a voice](./storyline-playback.md#timing-from-a-voice).

- **A line that was heard** starts 0.2 s before its first word, so the picture is already moving when the word comes. The first spoken line starts exactly on its word: nothing moves before the speaker starts.
- **A picture without words** shows in the pause: it starts when the line before it ends. When there is no pause, it starts early enough for its move and takes that time from the end of the line before, at most half of it. The lines around it stay on their words.
- **A still on the way** (an interim snapshot without words, as some verbs create) is not a picture of its own. It belongs to the move into the next picture.
- **A line that was not heard** gets a time between its neighbours, like a picture without words, and is reported. When something else was said in its place, it starts with those words, because it is probably the line in other words.
- **A picture that stays for more speech segments** gets one time per segment. Its first segment starts like any line. A further one starts exactly on its first word, without a lead, because nothing moves: every move is over before the first segment ends.
- **A segment that was not heard** gets a place in the gap. When it is the first one of its picture, the picture comes in that gap and is complete before the next segment that was heard. When it is a further one, the picture simply stays, without a caption. The report has one line per segment; `continues` marks a further one.
- **Words outside the story** ("um", a sentence added) change nothing: the picture holds.

## How items follow their words

"The work covers checkout, refunds and fraud": three cards, and each one comes as the speaker names it. This happens when **one line names two or more new items of the same kind** (cards, icons, texts). In every other line the whole picture arrives with the line. So an item that is alone in its line does not wait for its word.

- **On its word.** An item starts 0.2 s before its word and is complete 0.4 s after the word starts. The items come in the order in which they are said, not in the order of the story.
- **What counts as the name.** The title of a card or the words of a text; for an icon its id, or the name of its picture. Singular or plural makes no difference, nor does a number written as a digit or as a word. The whole name with its small words goes first ("On time" is not "this time"), then the name without them. A name of two or three capital letters, such as IT or US, needs a word in capitals. When the whole name is not in the line, one longer word of it is enough, if no other item has that word too.
- **Not named.** An item of the same kind that the line does not name comes with the next named one. After the last named one, it comes so that it is complete when the line ends.
- **A title.** A new text that the line does not name, and that arrives before the named texts, does not wait: it comes with the line.
- **An icon and its label** with the same name come together.
- **Not heard.** A name that the recording does not have counts as not named. When only one name is left, everything arrives with the line.
- **Little time.** When the next line follows at once, the last items arrive faster, in 0.25 s at least, so that the picture is complete before it changes again. An item never comes before the old picture has left, also when its word is said earlier; names that are said until then follow each other 0.1 s apart.
- **An empty stage.** When nothing else would show, the first named item comes with the line and does not wait.
- **Lines between items** draw when both their ends are there.
- **Several speech segments.** When the picture stays for more segments, only the first one counts: an item that a later segment names first counts as not named, and every item and line is there before the second segment starts.

Items do not wait while the camera moves, on a map (also not while it tips back or a country rises), and in a picture where a text types or a number counts. A picture that opens the story has no move into it, so its items are there from the start.

The times are in `packages/story-core/src/voice/pacing.ts`, the rule is in `cues.ts`, the names are in `item-names.ts`. What the timeline does with them: [Timing from a voice](./storyline-playback.md#timing-from-a-voice).

## Use cases

| ID | Case | Planned phase |
|---|---|---|
| UC-VOICE-001 | Pictures follow the voice | VS2 |
| UC-VOICE-002 | Captions follow the voice | VS2 |
| UC-VOICE-003 | Items appear as they are named | VS3 |
| UC-VOICE-005 | The speech goes on while the picture stays | TS2 |
| UC-VOICE-006 | A picture grows in steps, with rests in between | TS2 |
| UC-VOICE-007 | One sentence runs from one scene into the next | TS2 |

## In the studio

The Storyboard studio gets a voice of its own kind, with several recordings per story: [voice in the studio](./studio-voice.md).

## Links

- Decisions, options and the service comparison: [ADR-005](../../technical-architecture/adr-005-voice-drives-the-story.md)
- Plan and phases: [voice master plan](./plans/voice-sync/master-plan.md), phase files [VS0](./plans/voice-sync/P0-use-cases.md) and [VS1](./plans/voice-sync/P1-record-and-transcribe.md) (files, routes, messages)
- Milestones VS0 to VS3: [roadmap](./roadmap.md#voice)
- [Use cases](./use-cases/voice.md) and their [acceptance criteria](./use-cases/acceptance/voice.md)

## Notes

- **Privacy.** On Gemini's free tier Google may use the content to improve its products; on the paid tier it does not. Google is asked not to keep the request (`store: false`). The GitHub repository is public, so recordings are git-ignored and never committed. They are kept in `apps/story/scripts/` of the main checkout, and the app uses them from there in every worktree: a recording made, replaced or deleted in one copy of the app is so in all. The key stays on the server, and the route is dev-only like the other lab routes.
- **Limits of the first plan** (the Script lab; the studio [differs](./studio-voice.md)). One recording per story, up to 5 minutes, one speaker, English, reading the story's lines.
- **Starts of words.** Since TS1 the server also corrects the start of a word from the sound, not only its end: a start inside a pause moves to where the pause ends. Saved transcripts are not computed again. See [ADR-006](../../technical-architecture/adr-006-script-to-draft.md).
- **Service confirmed.** Word starts were off by 0.03 s in the middle case in the [trial](./plans/voice-sync/tests/vs1-1-word-times.md), at about $0.0032 per minute.
