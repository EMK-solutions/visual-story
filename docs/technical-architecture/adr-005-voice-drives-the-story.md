# ADR-005: A voice with word times drives the story

**Date:** 2026-12-13
**Status:** Accepted
**Deciders:** Product Owner

## Context

Story timing is a guess today. Each line lasts as long as its words take at 150 words per minute (`packages/story-core/src/speech.ts`), and there is no sound.

The product will support three main scenarios. They share one part: *a voice with a time for every word drives the story*. This ADR records the decisions for that part. The plan is the [voice master plan](../product-modules/story/plans/voice-sync/master-plan.md).

| # | Scenario | Voice comes from |
|---|---|---|
| **S1** | Bring your video, typically a talking head. The product animates around it | Sound extracted from the video |
| **S2** | Bring your audio with its script | Uploaded file |
| **S3** | Bring your text (the main focus). The voice is generated while the content is tuned; at the end the user keeps it or records the same script, and the scenes stay | Text to speech, then optionally the user's recording |

The first plan builds the second half of S3: *record the same script, keep the scenes*. The use cases are UC-VOICE-001 to 003.

## Options considered

### Where the timing lives

| | A. Durations in the speech segments | B. A voice layer, `Project.voice` | C. A separate clock in the player only |
|---|---|---|---|
| How | Each segment gets a measured length | Optional: start time per beat, length, words with times, cues per element | The player follows the sound; the story is unchanged |
| Outline, captions and export see it | Yes | Yes, through the timeline | No |
| Another voice on the same story | Rewrites the segments | Replaces the layer; scenes and lines stay | Not stored |
| A segment or transition used by several beats | Cannot hold one time per use | Time is per beat, so it can | Not applicable |
| Existing stories | Changed | Play as before (optional field) | Unchanged |
| Verdict | No | **Chosen** | No |

### Transcription service

Official docs, read 2026-12-13.

| Service | Time of each word | Assessment |
|---|---|---|
| **Google `gemini-transcribe-1`** | Yes | **Chosen.** Plain API key, accepts WAV. About $0.0032 per minute |
| OpenAI `whisper-1` | Yes | Works with the existing key, but **shuts down on 26 February 2027**. Used once as a comparison, not built in |
| OpenAI `gpt-transcribe` | Not documented | OpenAI's successor, $0.0045 per minute. Without word times it can't drive animation |
| ElevenLabs `scribe_v3` | Yes | **Fallback** if Google's timings aren't good enough. About $0.20 per hour; a new key is needed. Also a candidate for text to speech |

## Decision

Option B, with Google `gemini-transcribe-1` behind one interface.

| Topic | Decision | Serves |
|---|---|---|
| Story format | New optional `Project.voice`: start time per **beat**, length, words with times, cues per element. Optional, so no schema version change and existing stories play as before. Per beat, not per speech segment, because a segment or a transition can be used by several beats | all |
| Any voice source | `Project.voice` is built from *words with times* and does not depend on where they come from. A generated voice or an uploaded file plugs in at the same place. Voice is a layer on the story: adding, replacing or removing it never touches snapshots, scenes or lines | S1, S2, S3 |
| Timeline | `resolveTimeline` (`timeline.ts`) reads `voice` when present: a beat runs from its start to the next beat's start, less a 0.2 s lead (the first spoken line has no lead, so that nothing moves before the speaker starts); the move keeps its length and the hold takes the rest; a move takes at most 90% of its beat, and is shortened when it is longer. With a voice a step in step mode rests at the end of its line, not at the start of the hold, which would cut the sentence. For the same reason two kinds of key snapshot are no stops then: a camera move without a line, which is passed in the middle of the next line, and a line that runs on into a picture without words because the speaker makes no pause; that step rests on the silent picture. Outline, player and captions all read the timeline, so they follow | all |
| Ends of words | The service lets a word last until the next one starts, also across a pause. The `transcribe/` folder corrects the ends from the sound, for any service: a word followed by a silence ends where the silence starts. Starts are corrected too since TS1 (a word that starts inside a pause starts where it ends), see [ADR-006](./adr-006-script-to-draft.md) | all |
| Matching | Our own word matcher in `story-core`: pure code, no model call. Aligns spoken words to the story's lines in order, ignoring case, punctuation, "um" and small word differences. Number words that follow each other are one number ("two point four million"), but not over a full stop, a comma or a pause, nor over the end of a line when both sides have their own number. An unmatched line gets a time between its neighbours and is reported. Larger departures from the script are not tuned for | S3 |
| Beats without words | A beat with an empty line (a silent camera move back, for example) has nothing to match. It plays in the gap before the next spoken line, and takes its time from the end of the beat before it when there is no gap. This holds for key snapshots only: an in-between still that a verb creates belongs to the move into the next line, or half of that move would start during the pause. A line that was not heard is timed by the same rule as a beat without words | all |
| Items inside a sentence | No new kind of motion. When one line names two or more new items of the same kind, the move into the picture is stretched over the sentence, and each of these items gets its own window around its word, using the existing `TransitionSegment.timing`. An item of that kind that is not named arrives with the next named one, or at the end of the line; only a text that arrives before the named ones, a title, comes with the line. Otherwise everything arrives with the line. Only when the camera stands still | all |
| Sound | Recorded in the browser and saved as 16 kHz mono WAV (about 2 MB per minute). Chrome's own recording format has no length and seeks badly | S3 |
| Clock | With a voice, the media element is the clock and the picture follows it, so they can't drift. The hook takes any HTML media element, so a video can be the clock later. Without a voice, `usePlayhead` works as today | S1 |
| Files | Next to the script in `apps/story/scripts/`: `<name>.voice.wav` and `<name>.voice.json` (service, the story's lines themselves to spot a changed story, and the transcript). Both git-ignored. Every worktree of the repository uses the folder of the main checkout, so a recording is there in each copy of the app and is not lost with a worktree (`lib/server/voice-dir.ts`) | S3 |
| Service boundary | `apps/story/src/lib/server/transcribe/`: one interface, one adapter. Requests go through plain `fetch` with `store: false`, not `@google/genai`: the trial proved exactly that request, the library repeats requests by itself and does not export its error class for this endpoint, and Google keeps each request by default (1 day free tier, 55 days paid). It takes sound and a file type, not "a recording", so an uploaded file can use it. The key stays on the server; the route is dev-only like the other lab routes (`devOnly()`) | S1, S2 |

Nothing is built ahead for S1 and S2. These are choices about where the boundaries sit, not extra features.

**Room for cues set by the author.** A *cue* is the time in which one new element of a beat's picture arrives (`VoiceBeat.cues`). Later the author wants to say which part of the animation plays during which words. Nothing of it is built, but three choices keep the way open:

- A cue has a start **and** an end ("during these words"), and the timeline follows it without asking where it comes from. The rule "two or more items of the same kind" is known to the matching only (`voice/cues.ts`), so an author can later cue a single item too.
- There is one cue per element and beat. A cue of the author replaces the matched cue of the same element; the others stay.
- `matchVoice` makes its cues anew for each recording. So the author's choice will not be stored in `Project.voice`. It belongs to the story, as words of a line, and becomes a `VoiceCue` when the voice is matched.

**Confirmed in VS1.1** (2026-12-13, one recording of 47.6 s): word starts of `gemini-transcribe-1` are off by 0.03 s in the middle case and 0.11 s at worst, against a pass mark of 0.1 s and 0.25 s. `whisper-1` reached 0.19 s and 0.54 s. See the [trial report](../product-modules/story/plans/voice-sync/tests/vs1-1-word-times.md).

## Consequences

- `story-core` gains an optional `Project.voice`, a word matcher, cue matching and caption lookup. `resolveTimeline` reads the voice when present. Without it, the result is unchanged.
- `apps/story` gains a recorder in the Script lab, a transcription route and adapter, captions, and a media element as the clock in the player.
- Not changed: snapshots, scenes, lines, the story format version, the parked deck, video export.
- A voice can be added, replaced or removed without touching the story. Another voice changes only the timing.
- Privacy: on Gemini's free tier Google may use the content to improve its products; on the paid tier it does not. The GitHub repository is public, so recordings are git-ignored and never committed.
- The `whisper-1` shutdown date (26 February 2027) is one reason to keep the transcription service behind one interface, so a service can be replaced without changes elsewhere.
- story-core still imports no deck types ([ADR-002](./adr-002-story-engine.md)).

## Out of scope

- text to speech (next step), uploading audio or video, a story from a transcript;
- speakers who leave the script, text typed at speaking pace, key-word flash;
- live transcription, re-recording a single line, a manual timing editor, other languages;
- cloud storage and accounts, the parked deck, video export.
