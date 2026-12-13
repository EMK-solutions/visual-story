# Feature: Voice

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

Today the timing of a story is a guess: each line lasts as long as its words take at 150 words per minute, and there is no sound. With a voice, the story follows a real speaker. The user records the story's lines in the Script lab. A cloud transcription service gives a time for every word. The pictures, the captions and single items within a sentence then follow those times.

Voice is a layer on the story. Adding, replacing or removing it never changes snapshots, scenes or lines. A different voice on the same story changes only the timing.

Built so far (VS1.2a): the types of a transcript and of the story's lines (`packages/story-core/src/voice/`), the voice sound format (`apps/story/src/lib/wav.ts`) and the correction of word ends (`apps/story/src/lib/server/transcribe/word-ends.ts`). The rest of this document says what will happen.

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
3. Presses *Transcribe*. The take is saved beside the story and sent to Google; if the transcription fails, the recording stays saved and *Transcribe* can be pressed again. The words appear as plain text under the player (clickable in VS1.5). *Delete* removes the recording and its words, after asking.
4. Plays the story with *My voice*. Pictures start as the speaker starts each line, and captions show the spoken sentence.
5. If the story changes later, the lab says so and offers to match the words again. Recording again replaces the voice and keeps the scenes.

Opening another story or leaving the page throws away an unsaved take. Saving the story under another name makes a copy of the story only: the recording stays with the old name, and the new story has none.

## Use cases

| ID | Case | Planned phase |
|---|---|---|
| UC-VOICE-001 | Pictures follow the voice | VS2 |
| UC-VOICE-002 | Captions follow the voice | VS2 |
| UC-VOICE-003 | Items appear as they are named | VS3 |

## Links

- Decisions, options and the service comparison: [ADR-005](../../technical-architecture/adr-005-voice-drives-the-story.md)
- Plan and phases: [voice master plan](./plans/voice-sync/master-plan.md), [VS0 phase file](./plans/voice-sync/P0-use-cases.md)
- Milestones VS0 to VS3: [roadmap](./roadmap.md#voice)
- [Use cases](./use-cases/voice.md) and their [acceptance criteria](./use-cases/acceptance/voice.md)

## Notes

- **Privacy.** On Gemini's free tier Google may use the content to improve its products; on the paid tier it does not. Google is asked not to keep the request (`store: false`). The GitHub repository is public, so recordings are git-ignored and never committed. The key stays on the server, and the route is dev-only like the other lab routes.
- **Limits of the first plan.** One recording per story, up to 5 minutes, one speaker, English, reading the story's lines.
- **Service confirmed.** Word starts were off by 0.03 s in the middle case in the [trial](./plans/voice-sync/tests/vs1-1-word-times.md), at about $0.0032 per minute.
