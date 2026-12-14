# From script to draft animation (TS): master plan

Plan folder: `docs/product-modules/story/plans/script-to-draft/` (this file is `master-plan.md`)
Status: done
Auto-merge: all automatically (each pull request squash-merged into `dev` when CI is green; product manager, 2026-12-14). The points marked ⏸ still stop

## Context

One workflow, from start to end: **the author pastes a speech script, hears it in a generated voice, and gets a draft animation that fits it.** Today a story starts from a *description*, the AI writes the spoken lines itself, and a voice can only be added afterwards.

```
 1 Script          2 Voice                  3 Breakdown              4 Draft
 your text    →    one sound, and a    →    AI: scenes, key     →    plays with voice
                   time per segment         and interim frames       and captions
```

Fine-tuning the draft (showing and changing visual assets, adjusting timing) is **not** in this plan.

## The workflow, and four decisions about it

Making the voice *before* the scenes removes a whole layer of work.

1. **One sound for the whole script, not one per scene.** Scenes don't exist yet when the voice is made, and they don't need to: a sentence that runs across scenes sounds natural by itself. The existing player, word matching and captions work unchanged with one sound. Joining clips, pauses between scenes and matching per clip all drop out. The price: a changed word means making the whole voice again, about 1.4 cents per minute of speech.
2. **The AI sees the real length of every segment.** It can then avoid four new items in a segment of 1.5 seconds, or a picture that stands still for 20 seconds.
3. **The AI answers with segment numbers, never with your words.** "Picture 2 covers segments 3 to 5." Code puts the text in. So the AI *cannot* change, drop or reorder what you wrote.
4. **The breakdown and the pictures come from one AI answer.** Two calls would cost more and could disagree. You still see the breakdown in the *Storyboard* tab: scenes, key frames, interim frames, and the segments of each.

**One alternative considered:** stop after the breakdown so you approve it before pictures are made. I advise against it for now. A breakdown in words is hard to judge, and the draft takes one click to make again. It fits better in the fine-tuning plan.

**Your own recording instead of text** would enter at step 3 with the same input, segments with times. Nothing here excludes it; it is not built.

## Words used

| Word | Meaning |
|---|---|
| **Speech segment** | The smallest piece of the script with its own time: a sentence or a part of one |
| **Key frame** | A whole picture. It covers one or more segments: something is shown during the first, then it may stay while the speech goes on |
| **Interim frame** | A step towards a key frame, for example one more item. It has a segment of its own |
| **Scene** | A titled group of key frames. A sentence may start in one scene and end in the next |

## What the engine can't do yet

A key frame that stays while the speech goes on is refused today: it must have exactly one line per new item, or one line when nothing is new (`lineIssues` in `packages/story-core/src/verbs/spec-check.ts`). Real scripts need this all the time, so TS2 builds it.

**Sentence across scenes:** works without extra engine work. One segment ends scene 1, the next one starts the move into scene 2. While the camera moves between scenes, one segment can be spoken today; TS2 allows several. Two limits stay for later: several segments over a transition *without* a camera move, and step mode, which still stops at the last picture of scene 1, in the middle of the sentence. Playing through is not affected.

## Scope

- **In scope:** English script of up to about 2 minutes (300 words), one generated voice, time per segment, AI breakdown into scenes with key and interim frames, a draft that plays with voice and captions.
- **Out of scope:** everything under [Left for fine-tuning](#left-for-the-fine-tuning-plan); recording as the source; choosing a speaking style; other languages; video export; the parked deck.

## UX

It uses the Script lab's side panel and its *Storyboard* and *Play* tabs. No new page.

```
1 · Start        ( Describe it )   (•) Use my script
┌──────────────────────────────────────────────┐
│ Payments come first this quarter. Most       │
│ support tickets are about them.              │
│                                              │
│ The work covers checkout, refunds and fraud. │
└──────────────────────────────────────────────┘
 Voice [Sulafat ▾]             [Make voice]
 ▶ ───●────────────────── 0:12
   1  0.0   2.4 s  Payments come first this quarter.
   2  2.6   2.1 s  Most support tickets are about them.
   3  5.2   3.0 s  The work covers checkout, refunds…
 [Draft animation]
   ✓ Voice, 12 s   … Scenes and pictures
```

- *Draft animation* is the only button you need: it makes the voice first when there is none.
- The segments come from code: one per sentence, and sentences of more than 20 words are split at a comma or a joining word. Lists such as "checkout, refunds and fraud" stay whole, because items already arrive on their words. **A line break in your text always starts a new segment**, so you can decide yourself.
- A click on a segment plays from there.
- When the draft is ready, the *Play* tab opens with the voice on. The *Storyboard* tab shows the breakdown, with all segments under their picture.
- The story is saved under the first words of the script, so the voice has a place. Making a voice for a story that has your own recording asks first.

**What you can already change after a draft**, with today's lab: notes on a frame and *Revise with notes*, editing the spec text, or *Draft animation* again. TS3 makes sure none of these can lose the words.

## Use cases and acceptance

| ID | Case | Phase |
|---|---|---|
| UC-VOICE-004 | A generated voice reads the story | TS1 |
| **UC-VOICE-005** | **The speech goes on while the picture stays** | TS2 |
| UC-VOICE-006 | A picture grows in steps, with segments in between where nothing moves | TS2 |
| UC-VOICE-007 | One sentence runs from one scene into the next | TS2 |
| US-TXT-001 | Hear my script and see the time of each segment | TS1 |
| US-TXT-002 | Get a draft animation from my script | TS3 |

Draft criteria for you to check:

| Case | Criterion | Check |
|---|---|---|
| 005 | Everything in the picture is fully visible before its second segment starts, also items that are not named | auto |
| 005 | From then until its last segment ends, nothing changes place, size or opacity | auto |
| 005 | Step mode stops once for the picture, at the end of its last segment | auto |
| 005 | A caption never holds words of two segments | auto |
| 005 | The same holds on estimated time, without a voice | auto |
| 007 | The move into scene 2 starts with its first segment, also in the middle of a sentence, and the sound has no added pause | auto |
| TXT-001 | Every word of the script belongs to exactly one segment, and segment times rise without overlap | auto |
| TXT-001 | The voice says the script word for word | eye |
| TXT-002 | The words of the draft, joined in order, are the script, character by character | auto |
| TXT-002 | Every segment is in exactly one frame, in order | auto |
| TXT-002 | The draft plays to the end with nothing overlapping or cut off (the shared criteria) | auto |
| TXT-002 | Scenes change where the topic changes, and each picture fits what is said | eye |
| TXT-002 | The draft is a good enough start that you would keep working on it | eye |

## Design decisions

Recorded in [ADR-006](../../../../technical-architecture/adr-006-script-to-draft.md), which wins where the two differ.

| Topic | Decision |
|---|---|
| Speech service | **Google `gemini-3.8-flash-tts`** with your existing key: 24 kHz WAV (converted to 16 kHz), about $0.014 per minute (doubles on 1 January 2027), free tier. OpenAI's speech models shut down on 6 January 2027. ElevenLabs is the **fallback** and needs a new key |
| Time of each word | Google's docs mention none for generated speech, so the sound goes through the existing `transcribeWav` (about $0.003 per minute). TS0 checks the quality first |
| Time of each segment | `alignWords(segments, words)`, which exists and needs no story. A segment lasts from its first word to the first word of the next one |
| Files | The voice uses the place of a recording, `<name>.voice.wav` and `.voice.json`, with a new field `source: generated`. So *Play*, *Match again* and *Delete* work as they are, and recording your own voice later simply replaces it. The script is `<name>.narration.md`, in git like the spec |
| Several segments per frame | A beat keeps its `speechSegmentId` and gets an optional list of further segments during which its picture stays. Existing stories are unchanged. About ten engine files read a beat's speech; they get it from one shared function |
| When things move | Moves, typing, counting and waiting for words happen within the first segment of a beat. To show something later, the AI uses an interim frame |
| AI input and answer | Input: numbered segments with seconds. Answer: today's JSON draft, with segment numbers in place of `say` |
| Checks on the answer | Every number once and in order; the pictures compile as today. Problems go back to the model, up to 3 tries, as in `generateStoryboardSpec` |
| Later revisions | Same rule: the model gets and returns segment numbers |

Sources: [Google speech](https://aistudio.google.com/docs/speech-generation), [Google prices](https://aistudio.google.com/docs/pricing) (read second-hand; TS0 confirms them), [OpenAI deprecations](https://developers.openai.com/api/docs/deprecations), [ElevenLabs](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps).

**Reused:** `alignWords`, `matchVoice`, `captionParts` (`packages/story-core/src/voice/`); `transcribeWav`; `use-saved-voice.ts`, `use-lab-voice.ts`, `/api/voice`; `generateStoryboardSpec`, `spec-draft.ts`, `compileStoryboardSpec`; *Test runs* and `run-briefs.ts`.

## Execution

- Base: `dev`
- Branch: `feat/story-script-to-draft` (TS0), then `feat/story-script-to-draft-p<n>` from the updated `dev`, same worktree
- Worktree: yes, `C:\EMK-Dev\VisualStory-script-to-draft`, then `pnpm install`; you copy `apps/story/.env.local` there
- Check: `pnpm check`
- Commits: `feat(story): <what> (TS<n>.<m>)`, one per step
- Pull requests: one per phase into `dev`, as in `.claude/skills/ship-to-dev/SKILL.md` steps 3 to 6
- Merge: squash when CI is green, after bringing in the latest `origin/dev` and checking again
- Checkpoints: blocking findings, blocking questions, and the points marked ⏸
- Release: `dev` to `main` is a separate request
- Docs per phase: `docs/product-modules/story/script-to-draft.md` (new), `voice.md`, `authoring-experience.md`, `roadmap.md`, Feature map in `AGENTS.md`

## Phases

### TS0: Cases, test scripts, voice trial

- Status: done
- Phase file: [P0-cases-and-trial.md](./P0-cases-and-trial.md)
- Delivery: branch `feat/story-script-to-draft`, PR "docs(story): script to draft, use cases and voice trial (TS0)"
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions: none. The trial sends the test scripts to Google with your key; expected cost a few cents at most

Steps:
- TS0.1 Plan files; UC-VOICE-004 to 007, US-TXT-001 and 002 with their criteria; milestones in the roadmap
- TS0.2 **Four test scripts** of 30 to 120 seconds: **S1 your *Local AI Media Library*** ([below](#test-script-s1-local-ai-media-library)), a business update, a story in long sentences, and one with a sentence across two topics
- TS0.3 ⏸ **You accept cases, criteria and scripts**
- TS0.4 Voice trial outside the repository: the scripts in 3 voices, each as one sound, then transcribed; S1 also compared with your recording. **Pass:** every segment found, no words added or left out, word starts off by at most 0.1 s in the middle case and 0.25 s at worst on 20 words marked by hand. Also noted: waiting time, limits for long texts, price. ⏸ You pick the default voice
- TS0.5 ADR-006 and the trial report in `tests/`

### TS1: Voice from a script, with a time per segment

- Status: done
- Phase file: `P1-voice-from-script.md`
- Delivery: branch `feat/story-script-to-draft-p1`, PR "feat(story): hear a script, with a time per segment (TS1)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- TS1.1 Engine: `narration.ts` (`splitSegments`: line breaks, sentence ends, long sentences; keeps "2.4", "e.g.", "Dr." and lists whole) and `segmentTimes` from `alignWords`. Tests on the four scripts
- TS1.2 Server: `lib/server/speak/` (one interface, Google adapter), the sound converted from 24 to 16 kHz, word starts corrected from the sound ([TS0 report](./tests/ts0-voice-trial.md)), the Google key lookup shared with `transcribe/`, dev-only route `/api/speak` with Zod; `source` in the voice record; `narration` as a file kind. Tests with stored answers, no real calls
- TS1.3 Lab: *Use my script* in the Start section, voice choice, *Make voice*, segment list with times, play from a segment; the question before a recording is replaced; a list of saved scripts; a button that takes the lines of the open story. ⏸ **Preview before the commit**

### TS2: Pictures that stay while the speech goes on

- Status: done
- Phase file: `P2-several-segments.md`
- Delivery: branch `feat/story-script-to-draft-p2`, PR "feat(story): several speech segments per picture (TS2)"
- Detail: needed · Review: opus · Implementer: opus (timeline, matching)
- Independent of TS1 except for docs, so it can run in parallel in its own worktree
- Blocking questions: none

Steps:
- TS2.1 Engine: several segments per beat (`types.ts`, `validate.ts`, one shared reader); moves, typing, counting and waiting items within the first one (`timeline.ts`, `voice/cues.ts`); captions never across segments. A beat with one segment plays exactly as today
- TS2.2 Spec and script: continued segments in `say`, also on the line spoken during a camera move (`storyboard-spec.ts`, `spec-check.ts`, `from-spec.ts`, `spec-compare.ts`, `verbs/script.ts`)
- TS2.3 Lab: the storyboard and the voice notices name all segments of a frame
- TS2.4 Data sets `voice-still-picture` and `voice-across-scenes`, demos `uc-voice-005` to `-007`, one test per *auto* criterion

### TS3: The AI makes the draft

- Status: done
- Phase file: `P3-draft.md`
- Delivery: branch `feat/story-script-to-draft-p3`, PR "feat(story): a draft animation from a script (TS3)"
- Detail: needed · Review: opus · Implementer: opus
- Needs TS1 and TS2
- Blocking questions: none

Steps:
- TS3.1 Engine: the JSON draft with segment numbers; `generateSpecFromNarration` with the checks above; your text put in by code. Tests with invented answers: a number missing, twice, out of order, unknown
- TS3.2 Guide: a section *Pictures for a given script* in `storyboard-spec-guide.md`: where a scene starts, when a picture should stay, when to use interim frames, how much fits into a short segment
- TS3.3 Revisions of such a story also work with segment numbers (`revise-spec.ts`), so *Revise with notes* keeps the words
- TS3.4 Route and lab: `/api/spec-agent` accepts segments with times; *Draft animation* with progress; *Play* opens with the voice. ⏸ **Preview before the commit**
- TS3.5 `run-briefs.ts` runs the four scripts as a set and reports per draft: scenes, key and interim frames, longest still picture, shortest step, faults
- TS3.6 ⏸ **Your test round**, about 20 minutes: the four drafts, judged by the *eye* criteria, with S1 also next to the demo and with your own voice. A new script of yours is welcome as a fifth. At most two rounds of changes to the guide. The report in `tests/` lists what you wanted to change by hand: that is the input for the fine-tuning plan

## Test script S1: Local AI Media Library

Your text, one segment per line, 11 segments. It is also the test for `splitSegments`: these lines must come out as exactly these 11 segments.

```
Can local AI power your photo and video library?
Can your PC do what Google Photos and Apple Photos do, while keeping your data fully private?
Find a photo or video by describing it in plain language.
Detect faces automatically, and recognize family and friends in both photos and videos.
Find similar images
Analyze images and extract the data, for example from an invoice.
Transcribe speech to text, and then search it.
And even more.
That's the challenge I took on a few months ago, as a proof of concept.
It wasn't as easy as I thought, but it worked!
Let's start with face detection and recognition.
```

It is the best of the four for judging, because two things to compare with already exist:

| Exists | Used for |
|---|---|
| The hand-made demo `uc-voice-001`, built to your description | A yardstick for the AI draft in TS3.6: what did the AI do differently, and is it worse, equal or better? The AI never gets to see the demo, and it is **not** the expected answer |
| Your recording of this text (`uc-voice-001.voice.wav`, 47.6 s, transcribed; only on your computer, not in git) | TS0.4: pace and pauses of the generated voice next to yours. TS3.6: the same draft played with your voice, to see that only the timing changes |

- The draft is saved under a name of its own, so neither the demo nor your recording is touched.
- The demo has 12 lines, because it splits "It wasn't as easy as I thought, / but it worked!". Here it is one segment, as you wrote it, so it gets **one** picture change: the check mark can't wait for "but it worked!" as it does in the demo. A line break in the script would allow that. If you miss it in the test round, letting the AI suggest such breaks is a point for the fine-tuning plan.

## Left for the fine-tuning plan

Kept in the roadmap so that nothing from our discussion is lost; not planned here:
- seeing and changing the visual assets, and adjusting timing;
- script and pictures side by side, with the visual prototypes to choose from (two columns, document with margin, text beside a stage, scene cards);
- saying per segment what should be shown, and linking words to new or existing items;
- step mode that plays a sentence to its end across scenes; transitions without a camera move that span several segments.

The prototypes moved there because they are about editing. With real drafts from TS3 to look at, they will also be easier to judge.

## Verification

Each phase with code is done when:
1. `pnpm check` passes, with a test named after each *auto* criterion.
2. The flow is tried in the lab (`pnpm dev:story`, `http://localhost:3001/lab`) with a real voice: paste, make voice, draft, play, pause, seek, step.
3. Existing stories, specs and recordings play exactly as before; their timeline, voice and replay tests stay unchanged.

## Risks

| Risk | Handling |
|---|---|
| The drafts are not good enough | The main risk, and the reason for a small plan. Four fixed scripts make guide changes comparable; TS3.6 decides what comes next |
| Word times on generated speech are not good enough | Tested in TS0.4, with a named fallback |
| A long script is too much for one voice request | Tested in TS0.4. If so: cut at paragraphs and join the sounds |
| The text asks for something that can't be drawn (a photo, a chart) | The guide tells the model to use an icon or a number instead; counted in the test round |
| A picture stands still too long | The model sees the seconds; the report shows the longest still picture |
| Text goes to Google, and a free key allows its use for product improvement | Same note beside the button as for transcription |
| Your open VS2 and VS3 test round changes the timing | Doing it before TS2 is merged saves rework; it does not block |

## Open questions

None that block the plan. Choices you may want to change:
1. The generated voice uses the place of a recording, so a story has one voice at a time.
2. No stop between breakdown and draft.
3. The visual prototypes move to the fine-tuning plan.

## Progress log

<!-- one line per phase event: date, phase, status, commits, PR, review result -->
- 2026-12-14 Plan approved by the product manager. TS0 in progress
- 2026-12-14 TS0.1 and TS0.2 done (b5da25e, 525ccaa). TS0.3: cases, criteria and scripts accepted by the product manager
- 2026-12-14 TS0.4 measured, default voice still to be picked. `gemini-3.8-flash-tts`, voices Charon, Sulafat, Achird. All segments found in all 12 sounds. 260 word starts after a silence: middle 0.08 s, worst 0.42 s, 3 over the limit of 0.25 s, all at the same "and" after a pause; moving a start that lies in a silence to its end leaves 1. Findings for TS1: `sample_rate` is refused, the sound comes at 24 kHz and must be converted to 16 kHz; about 10 s waiting for 40 s of speech, 30 s for 122 s; one request of 122 s works
- 2026-12-14 TS0.4 done: default voice Sulafat. TS0.5: ADR-006 and trial report. TS0 in review
- 2026-12-14 TS0 done: PR #51 squash-merged into `dev`. TS1 in progress, planning
- 2026-12-14 TS1 planned in `P1-voice-from-script.md`; steps split into TS1.1, TS1.2a to c, TS1.3a and b. Two additions to the lab wait for the product manager: *Use the lines of the open story* and a list of saved scripts
- 2026-12-14 TS1.1 (8d3966e), TS1.2a (2754ab8), TS1.2b (0ece831) done. The product manager approved both additions to the lab: the list of saved scripts and *Use the lines of the open story*
- 2026-12-14 TS1.2c (895c66e), TS1.3a (6465caa) done. TS1.3b: the product manager accepted the screen. Review of TS1: 4 blocking findings and all nits fixed, second round without blocking findings
- 2026-12-14 TS2 planned and started in its own worktree (`feat/story-script-to-draft-p2`)
- 2026-12-14 TS1 done: PR #52 squash-merged into `dev` (d134056)
- 2026-12-14 TS2.1 to TS2.4 done. Review: no blocking findings, 3 plan findings and 2 nits. Decided by the lead and told to the product manager: without a voice, step mode also rests at the end of the last segment of a picture that stays; flowing dashes and the drift of a photo may go on. TS3 is being planned
- 2026-12-14 TS3 planned in `P3-draft.md`; steps split into TS3.1a and b, TS3.2, TS3.3, TS3.4a to c, TS3.5, TS3.6. Open for the product manager: the model of the four test drafts (blocks TS3.6 only)
- 2026-12-14 TS2 done: PR #53 squash-merged into `dev` (f37872a)
- 2026-12-14 TS3.1a (9adc760) and TS3.1b (9b0d97c) done: segment-number draft, checks, time hints; no real model called yet
- 2026-12-14 TS3.2 (44a5f8e), TS3.3 (89b7dd1, b1755b0), TS3.4a (cf6508d) and TS3.4b (6e09bbd) done
- 2026-12-14 Model of the drafts: the product manager first chose `gpt-6-luna`, then asked for a check and a stronger OpenAI model if needed. Compared on the four scripts: `gpt-6.2-sol` ([report](./tests/ts3-model-choice.md))
- 2026-12-14 TS3.4c done: preview accepted by the product manager with one fix to do, a generated voice that said its last sentence twice (TS3.4d)
- 2026-12-14 TS3.4d (53786d7) and TS3.5 (de3ed35) done. Review of TS3: 3 blocking findings (a hand edit forgot the script, a version kept nowhere, a wrong cut of a voice), 1 plan finding, 5 nits; all fixed in a059aaa, being checked again. TS3.6 waits for it
- 2026-12-14 Second review of the fixes: 3 blocking findings and 3 nits, all fixed in c4b6eb3; draft, note and revision tried with real services. TS3.6, the test round, is open
- 2026-12-14 TS3.6 done: drafts accepted by the product manager after one round ([report](./tests/ts3-drafts.md)). TS3 done with its pull request, and with it the plan. Open: the eye criteria of UC-VOICE-004 to 007
