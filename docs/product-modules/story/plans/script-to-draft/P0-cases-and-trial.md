# TS0: Cases, test scripts, voice trial

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

TS0 fixes what "a draft animation from a script" means before any code: use cases with criteria, four scripts to test with, and a trial of the speech service. It changes documentation and adds four text files. No product code.

Follow: root `AGENTS.md` (documentation, status values) and the [use-case catalogue README](../../use-cases/README.md) (fields, stages, criteria). Models to copy in form: [use-cases/voice.md](../../use-cases/voice.md), [acceptance/voice.md](../../use-cases/acceptance/voice.md), [voice.md](../../voice.md). Nothing is built yet, so documents say what *will* happen. Words (*speech segment*, *key frame*, *interim frame*, *scene*) and decisions are those of the [master plan](./master-plan.md).

Write plain, short English. Business examples, no jargon.

## Design: criteria

Terms, in addition to those in `acceptance/voice.md`:

| Term | Meaning in the criteria |
|---|---|
| Segment starts, segment ends | The start of its first word and the end of its last word |
| Nothing changes | Every element has the same box and opacity in `stateAt`, and the camera window is the same |

### UC-VOICE-004: A generated voice reads the story

Audience: a story without a recording is heard in a clear, natural voice; pictures, captions and items follow it as they follow a person. Sub-category *Voice drives the picture*, `TS1`, frequency High, complexity M. Data: `voice-clean-read`.

| # | Criterion | Check |
|---|---|---|
| 1 | A voice marked as generated gives the same timeline and captions as a recording with the same words and times | auto |
| 2 | The voice says the script word for word | eye |
| 3 | It sounds natural enough to judge the pace of the story, also where a sentence is cut into two segments | eye |
| 4 | Pictures and voice feel in sync from the first segment to the last | eye |

### UC-VOICE-005: The speech goes on while the picture stays

Audience: a picture with a title and an icon appears with the first sentence. The speaker goes on for two paragraphs, the picture rests, and only then the next one comes. `TS2`, High, M. The icon is never named. Data comes in TS2: until then `Data: —`.

| # | Criterion | Check |
|---|---|---|
| 1 | Everything in the picture is fully visible before its second segment starts, also items that are not named | auto |
| 2 | From then until its last segment ends, nothing changes | auto |
| 3 | The next picture starts 0 to 0.3 s before its own first segment | auto |
| 4 | Step mode stops once for the picture, at the end of its last segment | auto |
| 5 | A caption never holds words of two segments | auto |
| 6 | Criteria 1, 2 and 5 also hold on estimated time, without a voice | auto |
| 7 | Variant: a typed text or a counting number is complete before the second segment starts | auto |
| 8 | Variant: two items named in the first segment still arrive on their words | auto |
| 9 | Variant: an item first named in the third segment does not wait for it | auto |
| 10 | The still picture feels calm, not stuck | eye |

### UC-VOICE-006: A picture grows in steps, with rests in between

Audience: "Three things made the difference." The first card comes with its sentence and stays while the speaker explains it in two more sentences; then the second card comes, and so on. `TS2`, High, S.

| # | Criterion | Check |
|---|---|---|
| 1 | Each new item arrives during the first segment of its own step | auto |
| 2 | During the other segments of a step nothing changes | auto |
| 3 | Items that are on screen do not move when the next one arrives | auto |
| 4 | Step mode stops once, when the whole picture is there | auto |
| 5 | It is clear which item the speaker is talking about | eye |

### UC-VOICE-007: One sentence runs from one scene into the next

Audience: "That's why we looked at the shelves first," ends the first scene; "and to see what we found there," is spoken while the camera moves on; "let's walk through one single order." brings the first picture of the next scene. `TS2`, Medium, M.

| # | Criterion | Check |
|---|---|---|
| 1 | The move into the next scene starts with its first segment, 0 to 0.3 s before its first word, also in the middle of a sentence | auto |
| 2 | Segments spoken during a camera move each have their own time, and all their words are in the captions | auto |
| 3 | Variant: two segments are spoken during one camera move. The move starts with the first, and the new picture comes with the segment after them | auto |
| 4 | The voice does not pause at the scene change | eye |
| 5 | The transition reads as one movement with the sentence | eye |

Known limit, stated in the entry: in step mode the story stops at the last picture of the first scene, in the middle of the sentence.

### US-TXT-001: Hear my script and see the time of each segment

| # | Criterion | Check |
|---|---|---|
| AC-TXT-001-1 | Every word of the script belongs to exactly one segment, in order | auto |
| AC-TXT-001-2 | A line break always starts a new segment; S1 gives exactly its 11 lines | auto |
| AC-TXT-001-3 | "2.4", "e.g." and "Dr." do not end a segment, and a list such as "checkout, refunds and fraud" is not cut | auto |
| AC-TXT-001-4 | Segment times rise and never overlap; together they cover the sound from the first word to its end | auto |
| AC-TXT-001-5 | A segment that was not heard is named in the list | auto |
| AC-TXT-001-6 | An own recording is never replaced without a question | eye |
| AC-TXT-001-7 | A click on a segment plays from there | eye |

### US-TXT-002: Get a draft animation from my script

| # | Criterion | Check |
|---|---|---|
| AC-TXT-002-1 | The words of the draft, joined in order, are the words of the script, character by character | auto |
| AC-TXT-002-2 | Every segment is in exactly one frame, in order. An answer with a number missing, twice, unknown or out of order is refused | auto |
| AC-TXT-002-3 | The draft plays to the end; nothing overlaps or is cut off (AC-COMMON-1 and 2) | auto |
| AC-TXT-002-4 | *Revise with notes* keeps the words, too | auto |
| AC-TXT-002-5 | Scenes change where the topic changes | eye |
| AC-TXT-002-6 | Each picture fits what is said while it shows | eye |
| AC-TXT-002-7 | No picture is rushed, and none stands still so long that it feels stuck | eye |
| AC-TXT-002-8 | The draft is a good enough start that I would keep working on it | eye |

## Design: test scripts

Plain text, a line break starts a segment, an empty line starts a paragraph. Files in `apps/story/scripts/`, without a title line. All names and numbers in S2 to S4 are invented.

### S1 `script-media-library.narration.md`

The text in the [master plan](./master-plan.md#test-script-s1-local-ai-media-library), exactly, 11 lines. Tests: the author's own line breaks, very short lines, a list over many lines.

### S2 `script-quarter-review.narration.md` (business update)

Tests: several sentences per line, numbers with a point, pictures that stay while something is explained.

```
The third quarter was our best one yet. Revenue grew by 18 percent, to 2.4 million euros.

Three things made the difference: the new checkout, the partner program and faster support.

The new checkout had the biggest effect. Before, one in three customers left without paying. Now it is one in five. That alone brought in 200,000 euros.

Not everything went well. The mobile app is six weeks late, because two developers left in July. We have replaced them, and the new date is the end of November.

So we have one priority for the last quarter. The mobile app comes first, and everything else waits.
```

### S3 `script-first-weeks.narration.md` (long sentences)

Tests: cutting long sentences, few natural breaks, ideas rather than things.

```
When a new colleague joins a team, the first weeks often decide whether they stay for years or look for another job after a few months. Most companies prepare a laptop, a badge and a list of passwords, but nobody tells the new person who makes decisions, where the important documents are, or whom to ask when something goes wrong.

So they spend their first month guessing, which costs the company far more than the few hours it would take to write these things down.

A good start needs only three things: a person to ask, a plan for the first thirty days, and one small task that can be finished in the first week. The person gives safety, the plan gives direction, and the small task gives the feeling of being useful, which is what most people miss at the beginning.
```

### S4 `script-warehouse.narration.md` (a sentence across two topics)

Tests: lines 4 to 6 are one sentence that leads from the problem to an example; a comparison; a list with places.

```
Every morning, our warehouse in Basel sends out about 900 parcels.
Packing them takes two hours.
Finding the right items takes five.
That's why we looked at the shelves first,
and to see what we found there,
let's walk through one single order.
It has three items: a lamp, a cable and a box of screws.
The lamp is near the door. The cable is at the other end of the hall. And the screws are upstairs.
So one person walks 400 meters for one parcel.
If the three items stood side by side, it would be 40.
That's what we want to change:
items that are often ordered together move to the same shelf.
```

## Steps

### [x] TS0.1 Plan files, use cases, criteria, roadmap
- Files:
  - `plans/script-to-draft/master-plan.md`, `P0-cases-and-trial.md` (written by the lead; commit them unchanged)
  - `use-cases/voice.md` (change): UC-VOICE-004 to 007 with the tracking fields and the paragraphs *Audience sees*, *Author says*, *Avoid*; `Stage: Proposed`, `Proposed: AI, 2026-12-14`, `Engine: NotYet`, `Demo: —`, gaps from the master plan. The intro names the new plan beside the voice plan
  - `use-cases/acceptance/voice.md` (change): the two terms and the sections 004 to 007 from the design above, with whole IDs (`AC-VOICE-005-1`)
  - `script-to-draft.md` (create, in `docs/product-modules/story/`): feature doc in the form of `voice.md`: status `ToDo`, overview, the workflow in four steps, words used, the two user stories with their criteria, what is left for the fine-tuning plan, links
  - `roadmap.md` (change): a table *From script to draft* with TS0 to TS3 in the Voice section, so the checker knows the milestones; *Text to speech* no longer under "later"; the points of the master plan's *Left for the fine-tuning plan* as `ToDo` rows. How milestones are read: `packages/story-core/scripts/use-cases/sources.ts`
  - `use-cases/README.md` (change): milestone values in the field table, then the index with `--write-index`
  - `README.md` of the story module and root `AGENTS.md` Feature map: one row each
- Tests: none
- Acceptance: `pnpm --filter @visual-flow/story-core lint` passes; relative links resolve
- Parallel: no

### [x] TS0.2 Four test scripts
- Files: the four `.narration.md` files above (create), text exactly as in the design
- Tests: none
- Acceptance: S1 has 11 lines; nothing else in `apps/story` changes; `git status` shows no ignored or voice files
- Parallel: no

### [x] TS0.3 The product manager accepts cases, criteria and scripts (gate)
- Files: the four cases to `Defined (PM, <date>)`; the index again

### [x] TS0.4 Voice trial
- Outside the repository, in the lead's scratch folder. Each script as one request to `gemini-3.8-flash-tts` in 3 voices, 16 kHz WAV; then `gemini-transcribe-1` as in `lib/server/transcribe/google.ts`
- Pass mark and what to note: [master plan](./master-plan.md#phases), TS0.4
- The product manager listens and picks the default voice (gate)

### [x] TS0.5 ADR-006 and trial report
- Files: `docs/technical-architecture/adr-006-script-to-draft.md` (create), its row in `architecture-decisions.md`, `tests/ts0-voice-trial.md` (create), prices in the master plan when they differ
- Acceptance: every decision of the master plan's table is in the ADR; the report names voices, times, differences and cost

## Risks and edge cases

- The catalogue checker is strict for `VOICE`: a `Defined` case needs its criteria section.
- The repository is public: no key, no sound file and no transcript of the product manager's voice is committed.

## Deviations from the master plan

- TS0.4: word starts were measured by a program at 260 places, not marked by hand at 20. The worst case missed the pass mark at one word. The product manager was told both before picking the voice; the correction is part of TS1.2.

## Review
