# Feature: From script to draft animation

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

Today a story starts from a *description*: the AI writes the spoken lines itself, and a voice can only be added afterwards. This feature turns it round. The author pastes a speech script, hears it in a generated voice, and gets a draft animation that fits it. Built so far: the script becomes a voice with a time per segment, in the Script lab (TS1). A picture can also stay while the speech goes on (TS2), written by hand with a line break in a script or `+` in a storyboard spec; its three demos play in the player, group *Voice*, without sound, and nobody has judged them with a real voice yet. *Draft animation* makes the whole story from the script with one press (TS3); the product manager accepted the drafts of the test round ([report](./plans/script-to-draft/tests/ts3-drafts.md)).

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
| **Key frame** | A whole picture. It covers one or more segments: something is shown during the first, then it may stay while the speech goes on. In a storyboard spec a `say` row that starts with `+` says so: it goes on with the line before it, and the picture stays |
| **Interim frame** | A step towards a key frame, for example one more item. It has a segment of its own |
| **Scene** | A titled group of key frames. A sentence may start in one scene and end in the next |

## User stories

### US-TXT-001: Hear my script and see the time of each segment — `Done`

| ID | Criterion | Check |
|---|---|---|
| AC-TXT-001-1 | Every word of the script belongs to exactly one segment, in order | auto |
| AC-TXT-001-2 | A line break always starts a new segment; S1 gives exactly its 11 lines | auto |
| AC-TXT-001-3 | "2.4", "e.g." and "Dr." do not end a segment, and a list such as "checkout, refunds and fraud" is not cut | auto |
| AC-TXT-001-4 | Segment times rise and never overlap; together they cover the sound from the first word to its end | auto |
| AC-TXT-001-5 | A segment that was not heard is named in the list | auto |
| AC-TXT-001-6 | An own recording is never replaced without a question | eye |
| AC-TXT-001-7 | A click on a segment plays from there | eye |

### US-TXT-002: Get a draft animation from my script — `Done`

| ID | Criterion | Check | State |
|---|---|---|---|
| AC-TXT-002-1 | The words of the draft, joined in order, are the words of the script, character by character | auto | Tested, all four scripts |
| AC-TXT-002-2 | Every segment is in exactly one frame, in order. An answer with a number missing, twice, unknown or out of order is refused | auto | Tested, all four scripts |
| AC-TXT-002-3 | The draft plays to the end; nothing overlaps or is cut off (AC-COMMON-1 and 2) | auto | Tested with invented answers of a model |
| AC-TXT-002-4 | *Revise with notes* keeps the words, too | auto | Tested, all four scripts |
| AC-TXT-002-5 | Scenes change where the topic changes | eye | No separate answer in the test round |
| AC-TXT-002-6 | Each picture fits what is said while it shows | eye | No separate answer in the test round |
| AC-TXT-002-7 | No picture is rushed, and none stands still so long that it feels stuck | eye | No separate answer in the test round |
| AC-TXT-002-8 | The draft is a good enough start that I would keep working on it | eye | Accepted ([report](./plans/script-to-draft/tests/ts3-drafts.md)) |

The four voice cases of this feature, with their criteria, are in [use-cases/voice.md](./use-cases/voice.md#uc-voice-004-a-generated-voice-reads-the-story) and [acceptance/voice.md](./use-cases/acceptance/voice.md).

## Use cases

| ID | Case | Planned phase |
|---|---|---|
| UC-VOICE-004 | A generated voice reads the story | TS1 |
| UC-VOICE-005 | The speech goes on while the picture stays | TS2 |
| UC-VOICE-006 | A picture grows in steps, with rests in between | TS2 |
| UC-VOICE-007 | One sentence runs from one scene into the next | TS2 |

UC-VOICE-005 to 007 have a demo each (`uc-voice-005` to `-007`) and a test for every *auto* criterion. Their *eye* criteria are still open.

## What the user does in the lab

1. Opens the Script lab and chooses *Use my script* in *1 · Start* (*Describe it* is the other choice and keeps its brief while the other one is open).
2. Pastes a script, or chooses a saved one from the list (*New script* starts an empty one), or, for an open story with spoken lines, presses *Use the lines of "…"* with an empty box.
3. Chooses a voice and presses *Make voice*. The script is saved as `<name>.narration.md` (the name is its first six words, then `-2`, `-3` when taken), Google reads it, and the words get their times. A story with an own recording is asked about first: *No* sends nothing, *Yes* replaces the recording.
4. Hears the voice in the player and sees the script cut into numbered segments, each with its start and length. A click plays from 0.1 s before its start. A segment that was not heard says "not heard"; a partly heard one says so. A new line break or another comma needs no new voice; other words need one ("The text has changed since the voice was made").

5. Or presses *Draft animation*, at any point after step 2. One press does everything: it makes the voice if the saved one does not fit (one that fits is used as it is, also an own recording), finds the times, asks the chosen model for the pictures, saves the story and opens it on the *Play* tab, paused at the start. The steps show below the button with the seconds they took. The model is the one chosen under *Test runs*; a line below the button names it.
6. Writes notes on pictures in the *Storyboard* tab and presses *Revise with notes*. The words and the voice stay. The new version is saved under the same name at once; the version before is in *Test runs*, where a click shows it again. That also holds for files that were changed by hand or on disk: whatever a revision replaces is first kept as a test run, unless it is the latest version of the story's run and that run was written; when neither can be written, nothing is replaced. While a revision is made, the spec, the script and the notes are locked.
7. Or edits *2 · Storyboard spec* by hand and presses *Show storyboard*. The story stays the one that is open, with its script, and with its voice while the lines still fit. *3 · Script* says "not saved" until the author presses *Save* or *Revise with notes*; notes on such pictures are not written into the saved review. Approvals and notes stay for every scene that is still the same. *Generate* asks before it empties a spec with unsaved edits. A word changed by hand in the spec is kept by a revision; the script in *1 · Start* does not change with it.

**Names and questions.** The story gets the name of the script; a new script, the lines of a story and a demo (`uc-…`) get a new one from the first words. A saved story of that name is replaced only after a question, asked before anything is sent. *No* changes nothing. Opening the story again opens its script and voice too. *Save* under another name copies the story and its script, not its sound, also after an edit by hand, from a test run, or after the revision of a demo. Such a revision keeps the words, but loses the name and is not saved by itself. A run opens with its latest pictures and the spec they were made from.

**A recording that is not saved.** While *4 · Voice* holds one, or makes one, *Draft animation* is disabled with the reason: the draft opens its story, and the recording would be lost. While a draft is made, nothing can be recorded.

**When something fails.**

| What | Then |
|---|---|
| No Google key, limit reached, no connection | The draft goes on with estimated times (150 words a minute) and without a voice; a note says why |
| The times of the words are not found | The sound stays; the draft uses estimated times, with a note |
| The model can't be reached, or none of its 3 answers passes the checks | The reason is shown. Script and voice are saved, an existing story is untouched, the attempt is in *Test runs* |
| A saved name or voice can't be read | The draft stops before anything is sent |
| A file of a story can't be read (another program holds it) | The story is not opened, and the reason is shown: without its script, its words would not be kept |
| *Describe it* or *Rerun on…* gives a draft with issues while a story with a script is open | The story stays on screen; the draft is in *Test runs* |

*Rerun on…* of such a run sends the same script and seconds to the chosen model and shows the result unsaved.

Limits: 360 words (about 2 minutes) and 4,000 characters per voice. Files: `apps/story/src/components/lab/` (`NarrationPanel`, `SegmentList`, `StartPanel`, `use-narration`, `narration-view`, `use-animation-draft` (the flow of *Draft animation*), `animation-draft`, `DraftProgress`, `story-files`, `story-script` (where the script of the story on screen is), `LabStage`), `apps/story/src/app/api/speak/`, `spec-agent/`, `revise-agent/`. In the engine: `narration-draft.ts`, `verbs/generate-narration.ts`, `check-narration.ts`, `segment-marks.ts`, `narration-times.ts`.

## Test sets and the report

The four test scripts are cases of the batch runner (`apps/story/scripts/briefs/narrations.json`). With the dev server running, `pnpm --filter @visual-flow/story run-briefs draft all --cases scripts/briefs/narrations.json --set <set>` drafts all four with `gpt-6.2-sol` ([why](./plans/script-to-draft/tests/ts3-model-choice.md)), always on estimated times; every draft is a paid call. `run-briefs report --set <set>` prints one Markdown table of every run of a set that was drafted from a script, also of those made in the lab: scenes, key and interim frames, the longest still picture, the shortest step, faults and cost. Below it stand the faults and time hints of each draft, and how many drafts speak the words of their script. The latest version that compiled counts; a version that was kept before a revision is no draft and is left out. The report asks no model, needs no server and reads no voice. Code: `verbs/narration-report.ts` in the engine, `apps/story/src/lib/server/narration-runs.ts`, `apps/story/scripts/run-briefs.ts`.

## How a script is cut into segments

A *segment* is a sentence, or a part of a long one. It is the unit that gets a time of its own on the voice. The principle: when in doubt, don't cut. A line break repairs a missing cut; nothing repairs a wrong one. Nothing of the script is lost: the segments, with the white space before each, give the script again, character by character.

1. **A line break always ends a segment.** Blank lines give none; they stay as white space before the next segment.
2. **A full stop, question mark, exclamation mark or ellipsis ends a sentence** when the next word starts with a capital letter or a digit. No cut after "Dr.", "e.g.", "No. 5", a single letter ("J. Smith"), "U.S.", or a number at the start of a sentence ("1. Checkout"). The point inside "2.4" is never an end.
3. **A sentence of up to 20 words stays whole.** A longer one is cut at one place, and its parts again while they are longer than 20 words. A place is at least 3 words from both ends, and the first kind that exists counts, the place nearest to the middle winning: after a comma, semicolon, colon or dash; before a word such as "because", "but", "which"; before "and" or "or".
4. **A list stays whole.** The commas of "a laptop, a badge and a list of passwords" and its "and" are no places to cut. An opening clause ("When a customer opens the app,") ends at its first comma, which is never part of a list.

Examples, with the cuts marked ¦:

| Script | Segments |
|---|---|
| Revenue grew by 18 percent, to 2.4 million euros. Dr. Smith agreed. | Revenue grew by 18 percent, to 2.4 million euros. ¦ Dr. Smith agreed. |
| When a customer opens the app, the map shows the nearest shop, and the list below it shows what is in stock there right now. | When a customer opens the app, the map shows the nearest shop, ¦ and the list below it shows what is in stock there right now. |
| Every month we look at checkout, refunds, fraud, invoices, reports, support tickets, partner contracts, late deliveries, returns and open questions from the team. | (whole: 23 words, but one list) |

Sentences without a capital letter after the point are not cut ("iPhone sales grew. iPads did not."); a line break helps. The code is `splitSegments` in `packages/story-core/src/voice/narration.ts`; `segmentTimes` gives each segment its start from a transcript, and a segment that was not heard a guessed time between its neighbours.

## Scenes the author describes — `Done`

A script may carry the author's scenes beside its words. A line `# Title` starts a scene; lines `> …` under it say what the author expects to see in it. Neither is spoken: the voice, the segments and their times see only the other lines, and words before the first heading belong to the first scene.

```
# October: planned against done
> A Kanban board with three columns: Planned, In progress, Done.
Here is our team's board for the November planning.
```

The model that drafts the animation gets the scenes with the segments each one speaks (`scenePlan`, `sceneRequest` in `packages/story-core/src/voice/scene-notes.ts`) and makes exactly these scenes; how each looks and moves stays its choice. In the lab this works in the script box of *Draft animation*. In mixed mode (`mixed-agent`, `scenes` in the request) an answer with other scenes gets a fault and is asked again; a use case of a gallery group gives its scenes in `words.scenes.md` beside its words (`mixed-run` sends them and names the version `…-scenes`). Later a model may propose the scenes for a script.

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

- **Privacy.** *Draft animation* also sends the script to the chosen model. The script goes to Google to make the voice, and the sound goes to Google to get word times. On the free tier Google may use the content to improve its products. The repository is public: no key, sound file or transcript is committed.
- **Limits of the first plan.** English, up to about 2 minutes (360 words), one generated voice, one voice per story.
