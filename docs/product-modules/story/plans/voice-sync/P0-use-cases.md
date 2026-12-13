# VS0 — Scenarios, use cases, data sets

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

VS0 fixes what "the story follows a voice" means before any code: the three product scenarios in the roadmap, three use cases with criteria, and transcripts as test data. Steps VS0.1 to VS0.3 change documentation, and one pattern in the use-case checker. VS0.5 adds data files, their loader entries, one test and one word in the checker's configuration.

Follow: root `AGENTS.md` (documentation, status values), `packages/story-core/AGENTS.md`, the [use-case catalogue README](../../use-cases/README.md) (fields, stages, criteria, data sets). Models to copy in form: [ADR-004](../../../../technical-architecture/adr-004-story-maps.md), [maps.md](../../maps.md), [use-cases/maps.md](../../use-cases/maps.md), [acceptance/maps.md](../../use-cases/acceptance/maps.md).

The scenarios (S1 to S3), the service comparison and the design decisions are in the [master plan](./master-plan.md). Other documents link to it or restate it in short; they never contradict it. Nothing is built yet, so every document says what *will* happen and uses status `ToDo`.

## Spoken texts

Two short stories are the basis of the data sets and the test recordings. The product manager confirms the wording in VS0.4.

### Local AI Media Library (UC-VOICE-001, 002; about 45 s with pauses)

| Line | Text | Picture |
|---|---|---|
| 1 | Can local AI power your photo and video library? | A big photo icon, then a big video icon beside it, one by one |
| 2 | Can your PC do what Google Photos and Apple Photos do, while keeping your data fully private? | The two icons move apart, and a question mark about twice as big arrives between them |
| 3 | Find a photo or video by describing it in plain language. | A big search icon, with the label "Search" below it |
| 4 | Detect faces automatically, and recognize family and friends in both photos and videos. | A big face icon, "Recognize". The search icon gets smaller and moves into a row at the top |
| 5 | Find similar images. | A big images icon, "Find similar". The face icon joins the row |
| 6 | Analyze images and extract the data, for example from an invoice. | A big invoice icon, "Extract data". The images icon joins the row |
| 7 | Transcribe speech to text, and then search it. | A big sound icon, "Transcribe". The invoice icon joins the row |
| 8 | And even more. | A "…" icon, "And more". The sound icon joins the row |
| 9 | That's the challenge I took on a few months ago, as a proof of concept. | All six icons move into a ring around the title "Local AI / Media Library", in two rows. Their labels disappear |
| 10 | It wasn't as easy as I thought, | The six icons fade back a little |
| 11 | but it worked! | A big green check mark pops in above the title, and the icons are at full strength again |
| – | (no words, about 2 s) | Lines run from the title to the six icons, one after another: every part is connected and works |
| 12 | Let's start with face detection and recognition. | The camera zooms into the face icon, and its label "Recognize" comes back |

Written by the product manager, with the wording corrected and some pictures proposed; confirmed on 2026-12-13. Lines 1, 6 and 10 were reworded, and the opening pictures chosen, when the product manager made the first recording. The spoken sentence "It wasn't as easy as I thought, but it worked!" is two lines here, so that the check mark comes with "but it worked!" and not before. Labels stay short, because the icon already shows the subject. The real talk goes on after line 12; this part is enough for the test.

It has what a real talk has: long lines, very short lines ("Find similar images."), a line that rearranges the whole picture, a picture change without words, and a camera zoom. For the change without words, the speaker waits about two seconds before line 12. Without a voice, this picture must take less (about 1.3 s with its rest), or the shared limit of 2.5 s of silence fails.

### Payments first (UC-VOICE-003; about 12 s)

| Line | Text | Picture |
|---|---|---|
| 1 | Payments come first this quarter. | "Payments" |
| 2 | The work covers checkout, refunds and fraud, and a few smaller topics. | Four cards arrive in this one line: Checkout, Refunds, Fraud, Invoices. *Invoices* is never named |
| 3 | Checkout gets the most time, because every customer sees it. | The same picture |

## Steps

### [x] VS0.1 Decisions and feature doc
- Files:
  - `docs/product-modules/story/plans/voice-sync/master-plan.md`, `P0-use-cases.md` (already written by the lead; commit them unchanged)
  - `docs/technical-architecture/adr-005-voice-drives-the-story.md` (create): Context (estimated timing, no sound, the three scenarios); Options considered, as two tables: *where the timing lives* (durations written into the speech segments / a voice layer `Project.voice` / a separate clock in the player only) and *transcription service* (the master plan's table); Decision (the master plan's design table, in prose or table); Consequences (what changes in `story-core` and `apps/story`, what does not, privacy, the `whisper-1` shutdown date as a reason to keep the service behind one interface). Mark what VS1.1 will still confirm: timing precision and price
  - `docs/technical-architecture/architecture-decisions.md` (change): log row ADR-005, status Accepted
  - `docs/product-modules/story/voice.md` (create): feature doc in the form of `maps.md`: header block (Status `ToDo`, Priority `P1-high`, MVP Yes), Overview, the three scenarios in short, what the user does in the lab, Links, Notes (privacy, limits: 5 minutes, one speaker, English). Link only to files that exist at this commit; name later files in backticks
  - `docs/product-modules/story/README.md` (change): a *Voice* row after *Maps*
  - `AGENTS.md` (change): a Feature map row "Story voice (planned)" after the maps row, in the same form
- Tests: none
- Acceptance: the use-case checker passes; every relative link resolves
- Parallel: no

### [x] VS0.2 Roadmap with the three scenarios
- Files:
  - `docs/product-modules/story/roadmap.md` (change):
    - a new section `## Main scenarios` before `## M2 increments`: S1, S2, S3 from the master plan, S3 named as the main focus, and the order of work (voice sync → more use cases if the tests show a need → text to speech → your own audio → your own video)
    - the M6 row: "Voice", now split, linking to the new section below
    - a new section `## Voice` after `## Maps`, in the same form (plan, ADR-005, `voice.md`), with the table rows `VS0` to `VS3`, status `InProgress` for VS0 and `ToDo` for the rest
    - under it a table *Voice, later* without milestone ids: text to speech (next; S3), a generated voice replaced by the user's recording (S3, mostly built by VS2), bring your audio (S2), bring your video with placement modes (S1), a story drafted from a transcript (S1, S2), the speaker leaves the script, text typed at speaking pace, key-word flash (link to *Text effects*), re-recording a single line, other languages
    - the *Voice late* note under *Notes on order*: correct it. Voice sync now comes before M4 and M5, and the format gains an optional `Project.voice`
  - `docs/product-modules/story/authoring-experience.md` (change): link delivery modes D2, D3 and D3.1 to the scenarios (D2 and D3.1 are S3, D3 is S1 and S2); FR-006 note
  - `packages/story-core/scripts/use-cases/sources.ts` (change): `parseMilestones` accepts `VS<n>` too, beside `M<n>`, `MP<n>` and `Later`
- Tests: `packages/story-core/src/__tests__/use-cases-catalogue.test.ts`: `VS2` is read from a roadmap table (extend the test that covers `MP<n>`)
- Acceptance: the checker passes; existing anchors in `roadmap.md` still exist
- Parallel: no

### [x] VS0.3 Use cases, proposed
- Files:
  - `docs/product-modules/story/use-cases/voice.md` (create): category `VOICE`, one intro paragraph, sub-category `Voice drives the picture`, the cases UC-VOICE-001, 002, 003 with all fields of a `Defined` entry and the paragraphs *Audience sees*, *Author says*, *Variants*, *Avoid*. `Proposed`: `AI, 2026-12-13`; Stage `Proposed`; Engine `NotYet`; Frequency `High`; Complexity 001 `L`, 002 `S`, 003 `M`; Milestone 001 and 002 `VS2`, 003 `VS3`; Demo `—`. *Audience sees* uses the [spoken texts](#spoken-texts). UC-VOICE-001 says that another voice on the same story changes only the timing. Content: the master plan's use-case table. No criteria in this file
  - `docs/product-modules/story/use-cases/README.md` (change): category row `VOICE`, a label `voice` ("Timing or text follows a spoken voice"), `VS0`…`VS3` in the Milestone field, regenerated index (`--write-index`)
  - `packages/story-core/src/__tests__/use-cases-catalogue.test.ts` (change only if it fixes the number or list of categories)
- Tests: the existing catalogue tests and the checker
- Acceptance: `pnpm --filter @visual-flow/story-core check-use-cases` and its tests pass
- Parallel: no

### [x] VS0.4 ⏸ The product manager confirms
- The cases, their order and the spoken texts. Then Stage → `Confirmed (PM, <date>)`, changes to the texts in this file and in `use-cases/voice.md`

### [x] VS0.5 Criteria and data sets
- Files:
  - `docs/product-modules/story/use-cases/acceptance/voice.md` (create): one section per case, from the master plan's draft criteria, one check per criterion
  - `packages/story-core/src/fixtures/data-sets/voice-clean-read.json`, `voice-pauses.json`, `voice-quick-list.json` (create) and `index.ts` (change). Columns `word` (text), `start` and `end` (number, unit s), `line` (number: the line of the spoken text, from 1; `null` = said, but not in the story). `voice-clean-read`: about 45 s, with 2 s of silence between lines 11 and 12; "Analyze" is transcribed as "Analyse". `voice-pauses`: 2 s of silence first, a 4 s pause between lines 6 and 7, one "um" (`null`), one repeated word (the first one `null`). `voice-quick-list`: names 0.4 s apart, "refund" for *Refunds*
  - `packages/story-core/scripts/use-cases/acceptance.ts` (change): `VOICE` in `STRICT_CATEGORIES`
- Tests: `packages/story-core/src/__tests__/data-sets.test.ts`: for every voice set, `end` is after `start`, words never overlap, `line` never goes down, every line of the story is there
- Acceptance: checker and tests pass
- Parallel: no

### [x] VS0.6 ⏸ The product manager accepts
- Cases and criteria together → `Defined (PM, <date>)`; index regenerated

## Risks and edge cases

- The checker runs as story-core lint, so a wrong row in `roadmap.md` or the catalogue blocks every pull request. Run it after each step.
- The maps plan works on `roadmap.md`, `AGENTS.md` and the catalogue index at the same time. Add rows; don't reformat existing ones.

## Deviations from the master plan

- The test story is *Local AI Media Library*, written by the product manager (2026-12-13), in place of the existing demo `c03-onboarding-steps`, which has only four short lines.

## Review

Round 1 (opus, 2026-12-13, `origin/dev...fb06a2a`): no blocking findings.

| Finding | Kind | Result |
|---|---|---|
| The VS3 rule for items would delay single icons in the UC-VOICE-001 story | plan | Question for the product manager, blocks VS3 |
| `storyline-playback.md` contradicted ADR-005 | nit | Fixed |
| No criterion for a missing pause before the picture without words; none for what is marked during "um" | nit | Question for the product manager, blocks VS2 |
| The picture without words is tight against the 2.5 s silence limit without a voice | nit | Noted under the spoken text |
| Data-set tests missed wrong line numbers and the 2.5 s silence | nit | Fixed |
| Stale text in `voice.md`, `AGENTS.md` and the master plan | nit | Fixed |
| The player already has a captions switch; D3.1 describes recording by beat | nit | Fixed |
