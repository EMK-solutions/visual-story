# ADR-006: From a speech script to a draft animation

**Date:** 2026-12-14
**Status:** Accepted
**Deciders:** Product Owner

## Context

Today a story starts from a description, the AI writes the spoken lines, and a voice can only be added afterwards. The next workflow starts from the author's own text: the text is spoken by a generated voice, each **speech segment** (a sentence or a part of one) gets a time, and the AI proposes scenes with key and interim frames that fit it.

[ADR-005](./adr-005-voice-drives-the-story.md) already decided how a voice with word times drives a story. This ADR records what is added. The plan is the [script-to-draft master plan](../product-modules/story/plans/script-to-draft/master-plan.md); the use cases are UC-VOICE-004 to 007, US-TXT-001 and US-TXT-002.

## Options considered

### When the voice is made

| | A. Scenes first, one sound per scene | B. Voice first, one sound for the whole script |
|---|---|---|
| A sentence that runs across two scenes | Is cut, or the sounds must be joined | Sounds natural by itself |
| Player, matching, captions | Need joined clips and matching per clip | Work unchanged |
| The AI knows how long each segment is | No | Yes |
| One changed word | Makes one clip again | Makes the whole sound again, about 1.4 cents per minute |
| Verdict | No | **Chosen** |

### Speech service

| Service | Assessment |
|---|---|
| **Google `gemini-3.8-flash-tts`** | **Chosen.** Uses the existing key and the endpoint of the transcription. No word times, so the sound is transcribed |
| ElevenLabs | **Fallback.** Returns times with the sound, but needs a new key |
| OpenAI | Its speech models shut down on 6 January 2027 |

### How the AI treats the author's words

| | A. The AI returns the text of each picture | B. The AI returns segment numbers |
|---|---|---|
| Changed, lost or moved words | Must be found and repaired | Cannot happen: code puts the text in |
| Verdict | No | **Chosen** |

## Decision

| Topic | Decision |
|---|---|
| Sound | One request and one sound for the whole script, up to about 2 minutes (360 words, 4,000 characters; the longest request of the trial had 363 words). Default voice **Sulafat**, chosen by the product manager |
| Request | `POST …/v1beta/interactions` with `store: false`, `response_format: { type: 'audio', mime_type: 'audio/wav' }` and `generation_config.speech_config: [{ voice }]`. The sound is the content of type `audio` in `steps[].content[]`. It arrives as 24 kHz mono WAV: the service refuses `sample_rate`, so the server converts it to the 16 kHz that the rest of the product uses |
| Time of each word | The sound goes through the existing `transcribeWav`. Starts are corrected from the sound like the ends are: a word that starts inside a pause (0.15 s or longer) starts where the pause ends (rule 1), and a start in the tail of the word before, or before a soft sound that fills part of a pause, moves behind the first pause of its span when at most 0.1 s of loud sound lies before the pause and at least 0.15 s after it (rule 2) |
| Segments | Made by code. A line break always starts a new segment, so the author can decide; otherwise one per sentence, and a sentence of more than 20 words is split at one place: after a comma, `;`, `:` or a dash, else before a clause word ("because", "which"), else before "and" or "or". An opening clause ends at its first comma, and a list stays whole |
| Time of a segment | From `alignWords(segments, words)`, which needs no story. A segment lasts from its first word to the first word of the next one |
| Files | The generated voice uses the place of a recording (`<name>.voice.wav`, `<name>.voice.json`) with a new field `source: generated`; a story has one voice at a time. The lab asks before it replaces an own recording. The script is `<name>.narration.md`, in git like the spec |
| Service boundary | `apps/story/src/lib/server/speak/`: one interface, one adapter, like `transcribe/`. The key stays on the server; the route is dev-only |
| Several segments per frame | A beat keeps its `speechSegmentId` and gets an optional list of further segments, `moreSegmentIds`, during which its picture stays. Existing stories are unchanged. Engine code reads a beat's speech through one shared function |
| When things move | Moves, typing, counting and waiting for words happen within the first segment of a beat. To show something later, the AI uses an interim frame. Captions never hold words of two segments |
| AI input and answer | Input: numbered segments with seconds. Answer: today's JSON draft with segment numbers in place of `say`. Breakdown and pictures come from **one** answer, without a stop for approval |
| Checks | Every number once and in order; the pictures compile as today. Problems go back to the model, up to 3 tries, as in `generateStoryboardSpec` |
| Revisions | Same rule: the model gets and returns segment numbers, so the words stay |

**Checked in TS0.4** (2026-12-14): four scripts in three voices and one text of 2 minutes. Every segment was found. Word starts are off by 0.08 s in the middle case; at one word, after a pause, by up to 0.42 s, which is over the pass mark of 0.25 s. The correction above repairs two of the three cases; the second rule (loud means above speech level minus 18 dB) repairs the third: on the 13 sounds no start is off by more than 0.2 s, 3 starts over 0.25 s become 0, worst case 0.42 to 0.20 s. See the [trial report](../product-modules/story/plans/script-to-draft/tests/ts0-voice-trial.md).

**Two requests (TS1).** The voice is made by `/api/speak` (script saved first, sound saved after) and the words come from `/api/transcribe`, sent by the lab. When the transcription fails the voice is kept and only the second step is repeated, so it is not paid for twice.

**The draft (TS3).** Four details of the decision, as built:

- **Marks in place of words.** The answer of the model runs through today's tidying and checks with a mark per segment (`⟦3⟧`); code puts the author's words in at the end. A line that code made up has no mark and is dropped. A last gate compares the words of the compiled story with the script.
- **Time never refuses a draft.** The model sees the seconds and is told once when a picture is rushed or stands still for long. Without a voice or its times the draft uses estimated times.
- **A revision counts the words of the spec**, not of the script file: segment numbers are never stored, and a word changed by hand in the spec is kept.
- **The route cuts the script itself** and refuses times that do not fit the segments, so the browser can't send other words than it shows.

A draft and a revision of a story with a script are saved under its name at once, because the voice belongs to the name. The version before a revision is kept as a test run. Nothing is saved by itself under the name of a demo (`uc-…`).

## Consequences

- The story engine gains segment splitting, segment times, several segments per beat, and a draft with segment numbers. A beat with one segment plays exactly as before.
- `apps/story` gains a speech route and adapter, and *Use my script* in the Script lab.
- A picture may stay still while the speech goes on, which the spec refused before.
- One sentence can run from one scene into the next. Two limits stay: several segments over a transition without a camera move, and step mode, which stops at the last picture of a scene, also in the middle of a sentence.
- Privacy: the text goes to Google. On the free tier Google may use it to improve its products; the lab says so beside the button.
- The price of the speech service doubles on 1 January 2027. The interface keeps it replaceable.

## Out of scope

Fine-tuning the draft (visual assets, timing, linking words to items), recording as the source of a draft, speaking styles, other languages, video export, the parked deck.
