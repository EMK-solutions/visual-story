# VS0 — Scenarios, use cases, data sets

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

VS0 fixes what "the story follows a voice" means before any code: the three product scenarios in the roadmap, three use cases with criteria, and transcripts as test data. Steps VS0.1 to VS0.3 change documentation, and one pattern in the use-case checker. VS0.5 adds data files, their loader entries, one test and one word in the checker's configuration.

Follow: root `AGENTS.md` (documentation, status values), `packages/story-core/AGENTS.md`, the [use-case catalogue README](../../use-cases/README.md) (fields, stages, criteria, data sets). Models to copy in form: [ADR-004](../../../../technical-architecture/adr-004-story-maps.md), [maps.md](../../maps.md), [use-cases/maps.md](../../use-cases/maps.md), [acceptance/maps.md](../../use-cases/acceptance/maps.md).

The scenarios (S1 to S3), the service comparison and the design decisions are in the [master plan](./master-plan.md). Other documents link to it or restate it in short; they never contradict it. Nothing is built yet, so every document says what *will* happen and uses status `ToDo`.

## Spoken texts

Two short stories are the basis of the data sets and the test recordings. The product manager confirms the wording in VS0.4.

### Getting started (UC-VOICE-001, 002; about 45 s)

| Line | Text | Picture |
|---|---|---|
| 1 | New customers often ask us how long it takes to get started. | The question, as text |
| 2 | The answer is four steps, and about 15 minutes. | "15 min" as a big number |
| 3 | First, sign up with your work email. | Step 1 of 4, from left to right |
| 4 | Then connect your data. | Step 2, with an arrow |
| 5 | Next, invite your team. | Step 3 |
| 6 | And then see your first report. | Step 4 |
| 7 | Let's look at the second step, because that is where people get stuck. | The camera zooms into "Connect your data" |
| 8 | You can upload a spreadsheet, or link the tools you already use. | Two ways beside it |
| 9 | We check the data for you, and tell you if something is missing. | A third card, "Checked for you" |
| – | (no words) | The camera goes back to the four steps |
| 10 | That's all it takes: four steps, 15 minutes, and your first report is ready. | The four steps |

It has what a real talk has: long and short lines, a number, a camera move, and a picture change without words.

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

### [ ] VS0.4 ⏸ The product manager confirms
- The cases, their order and the spoken texts. Then Stage → `Confirmed (PM, <date>)`, changes to the texts in this file and in `use-cases/voice.md`

### [ ] VS0.5 Criteria and data sets
- Files:
  - `docs/product-modules/story/use-cases/acceptance/voice.md` (create): one section per case, from the master plan's draft criteria, one check per criterion
  - `packages/story-core/src/fixtures/data-sets/voice-clean-read.json`, `voice-pauses.json`, `voice-quick-list.json` (create) and `index.ts` (change). Columns `word` (text), `start` and `end` (number, unit s), `line` (number: the line of the spoken text, from 1; `null` = said, but not in the story). `voice-clean-read`: about 45 s at 150 words per minute. `voice-pauses`: 2 s of silence first, a 4 s pause between lines 6 and 7, one "um" (`null`), one repeated word (the first one `null`). `voice-quick-list`: names 0.4 s apart, "refund" for *Refunds*
  - `packages/story-core/scripts/use-cases/acceptance.ts` (change): `VOICE` in `STRICT_CATEGORIES`
- Tests: `packages/story-core/src/__tests__/data-sets.test.ts`: for every voice set, `end` is after `start`, words never overlap, `line` never goes down, every line of the story is there
- Acceptance: checker and tests pass
- Parallel: no

### [ ] VS0.6 ⏸ The product manager accepts
- Cases and criteria together → `Defined (PM, <date>)`; index regenerated

## Risks and edge cases

- The checker runs as story-core lint, so a wrong row in `roadmap.md` or the catalogue blocks every pull request. Run it after each step.
- The maps plan works on `roadmap.md`, `AGENTS.md` and the catalogue index at the same time. Add rows; don't reformat existing ones.

## Deviations from the master plan

- The test story is *Getting started*, about 45 s, in place of the existing demo `c03-onboarding-steps`, which has only four short lines. To be confirmed by the product manager in VS0.4.

## Review
