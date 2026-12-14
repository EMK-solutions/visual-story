# Feature: From script to draft animation

> **Module:** Story playback
> **Status:** `ToDo`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

Today a story starts from a *description*: the AI writes the spoken lines itself, and a voice can only be added afterwards. This feature turns it round. The author pastes a speech script, hears it in a generated voice, and gets a draft animation that fits it. Nothing is built yet: this page says what will happen.

The words of the script are never changed. The AI chooses scenes and pictures; code puts the author's text in.

Plan and decisions: [master plan](./plans/script-to-draft/master-plan.md). Phases: TS0 (cases, test scripts, voice trial), TS1 (voice from a script), TS2 (pictures that stay while the speech goes on), TS3 (the AI makes the draft).

## The workflow

```
 1 Script          2 Voice                  3 Breakdown              4 Draft
 your text    →    one sound, and a    →    AI: scenes, key     →    plays with voice
                   time per segment         and interim frames       and captions
```

1. **Script.** The author pastes a text into the Script lab. A line break always starts a new segment.
2. **Voice.** A generated voice reads the whole script as one sound. Each segment gets a time.
3. **Breakdown.** The AI sees the segments with their seconds and answers with segment numbers, never with the author's words: "picture 2 covers segments 3 to 5".
4. **Draft.** The pictures are made from the same answer. The story plays with the voice and captions, and the *Storyboard* tab shows scenes, key frames, interim frames and their segments.

## Words used

| Word | Meaning |
|---|---|
| **Speech segment** | The smallest piece of the script with its own time: a sentence or a part of one |
| **Key frame** | A whole picture. It covers one or more segments: something is shown during the first, then it may stay while the speech goes on |
| **Interim frame** | A step towards a key frame, for example one more item. It has a segment of its own |
| **Scene** | A titled group of key frames. A sentence may start in one scene and end in the next |

## User stories

### US-TXT-001: Hear my script and see the time of each segment — `ToDo`

| ID | Criterion | Check |
|---|---|---|
| AC-TXT-001-1 | Every word of the script belongs to exactly one segment, in order | auto |
| AC-TXT-001-2 | A line break always starts a new segment; S1 gives exactly its 11 lines | auto |
| AC-TXT-001-3 | "2.4", "e.g." and "Dr." do not end a segment, and a list such as "checkout, refunds and fraud" is not cut | auto |
| AC-TXT-001-4 | Segment times rise and never overlap; together they cover the sound from the first word to its end | auto |
| AC-TXT-001-5 | A segment that was not heard is named in the list | auto |
| AC-TXT-001-6 | An own recording is never replaced without a question | eye |
| AC-TXT-001-7 | A click on a segment plays from there | eye |

### US-TXT-002: Get a draft animation from my script — `ToDo`

| ID | Criterion | Check |
|---|---|---|
| AC-TXT-002-1 | The words of the draft, joined in order, are the words of the script, character by character | auto |
| AC-TXT-002-2 | Every segment is in exactly one frame, in order. An answer with a number missing, twice, unknown or out of order is refused | auto |
| AC-TXT-002-3 | The draft plays to the end; nothing overlaps or is cut off (AC-COMMON-1 and 2) | auto |
| AC-TXT-002-4 | *Revise with notes* keeps the words, too | auto |
| AC-TXT-002-5 | Scenes change where the topic changes | eye |
| AC-TXT-002-6 | Each picture fits what is said while it shows | eye |
| AC-TXT-002-7 | No picture is rushed, and none stands still so long that it feels stuck | eye |
| AC-TXT-002-8 | The draft is a good enough start that I would keep working on it | eye |

The four voice cases of this feature, with their criteria, are in [use-cases/voice.md](./use-cases/voice.md#uc-voice-004-a-generated-voice-reads-the-story) and [acceptance/voice.md](./use-cases/acceptance/voice.md).

## Use cases

| ID | Case | Planned phase |
|---|---|---|
| UC-VOICE-004 | A generated voice reads the story | TS1 |
| UC-VOICE-005 | The speech goes on while the picture stays | TS2 |
| UC-VOICE-006 | A picture grows in steps, with rests in between | TS2 |
| UC-VOICE-007 | One sentence runs from one scene into the next | TS2 |

## Left for the fine-tuning plan

Not planned here, kept in the [roadmap](./roadmap.md#from-script-to-draft):

- seeing and changing the visual assets, and adjusting timing;
- script and pictures side by side, with the visual prototypes to choose from;
- saying per segment what should be shown, and linking words to new or existing items;
- step mode that plays a sentence to its end across scenes; transitions without a camera move that span several segments.

## Links

- Plan and phases: [master plan](./plans/script-to-draft/master-plan.md), phase file [TS0](./plans/script-to-draft/P0-cases-and-trial.md)
- Milestones TS0 to TS3: [roadmap](./roadmap.md#from-script-to-draft)
- The voice layer this builds on: [voice](./voice.md)
- [Use cases](./use-cases/voice.md) and their [acceptance criteria](./use-cases/acceptance/voice.md)

## Notes

- **Privacy.** The script goes to Google to make the voice, and the sound goes to Google to get word times. On the free tier Google may use the content to improve its products. The repository is public: no key, sound file or transcript is committed.
- **Limits of the first plan.** English, up to about 2 minutes (300 words), one generated voice, one voice per story.
