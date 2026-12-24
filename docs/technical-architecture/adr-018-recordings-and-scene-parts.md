# ADR-018: Recordings, and scenes that use parts of them

**Date:** 2026-12-24
**Status:** Accepted
**Deciders:** Product Owner

Module doc: [Voice in the studio](../product-modules/story/studio-voice.md). Plan: [studio voice](../product-modules/story/plans/studio-voice/master-plan.md). Builds on [ADR-005](./adr-005-voice-drives-the-story.md); changes *one request for the whole script* of [ADR-006](./adr-006-script-to-draft.md) for the studio.

## Context

The Storyboard studio has only text. A story should get a voice that is generated from the script, recorded in the app, or taken from sound and video files. An author's recording may cover several scenes, and a story may need several recordings. Scenes are moved, deleted and rewritten one by one, and one script has several variants ([ADR-016](./adr-016-story-variants.md)).

The Script lab keeps one sound per story, and its timing engine works with one sound and one transcript.

## Options considered

| Option | For | Against |
|---|---|---|
| A. One sound for the whole story, as in the lab | Nothing new | Moving a scene breaks it; one changed word makes the whole voice again; several recordings must be joined first |
| B. One sound file per scene | Scenes are independent | A recording over several scenes is cut into files, and joining, dividing or trimming a scene makes new files |
| **C. Recordings are kept whole; a scene refers to parts of them** | Covers every source and any mix; scenes move freely; a cut never touches the recording; the same parts fit the video of the speaker | A new document, and code that joins the parts to play |

## Decision

Option C.

1. **A recording is never changed.** It has a 16 kHz mono copy for transcription and preview, its words with times, and the original file.
2. **A scene has parts**: `{ recordingId, fromSeconds, toSeconds }`, in order. A scene can have generated and own parts; one of them is used, the other is kept.
3. **The order of the story is the order of its scenes.** Recordings have an order of their own, which counts only when scenes are made from them.
4. **The voice is a document beside the storyboard** (`voice/voice.json`), with a queue of its own. The stored form of the storyboard and its autosave do not change.
5. **All variants share the voice.** Which parts a version plays follows from the scenes the version was made from.
6. **To play a version, code joins its parts into one sound and one transcript.** `matchVoice` and the media clock work as they do in the lab. The timing is worked out when it plays and is not stored.
7. **The script is never changed silently.** Whether a scene's words fit its voice is worked out each time; the author decides what to do.
8. **The studio generates the voice scene by scene**, through a queue. The trial found no more spread between scenes made alone than within one sound ([report](../product-modules/story/plans/studio-voice/tests/sn0-voice-trial.md)).
9. **Sound is taken out of files in the browser**, with Mediabunny (MPL-2.0). Only the 16 kHz sound goes to the transcription service, never a video. The time between the first picture and the first sound of a video is kept, for the plan that shows the video.

## Consequences

- `story-core` gains joining parts, giving the words of a recording to scenes, and cutting a transcript into scenes. Existing stories, the lab and its files do not change.
- A sentence that runs from one scene into the next is read in two requests by the generated voice. In a recording it stays whole, because neighbouring parts join without a gap.
- A new dependency in `apps/story`, loaded only when a file is chosen.
- A generated voice for many scenes takes as long as the service's limit of requests allows.
- A request for pictures has the measured seconds of the voice at that moment. The version keeps them only as part of that request.

## Out of scope

Showing the video, cutting pauses and retakes, several speakers, other languages, sound in an export.
