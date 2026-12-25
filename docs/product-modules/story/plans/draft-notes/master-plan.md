# Notes and updates on animated drafts (DN): master plan

Plan folder: `docs/product-modules/story/plans/draft-notes/`
Status: P0 to P4 done, not merged; P5 is optional
Auto-merge: not decided (ask before the first merge)

## Execution

- Base: `dev` · Branch: `feat/draft-notes` · Worktree of its own, beside the main checkout
- One pull request at the end, one commit per step
- Check: `pnpm check`
- Commits: `feat(story): <what> (DN<n>.<m>)` (or `docs`, `test`, `refactor`)
- Pull request and merge: `.claude/skills/ship-to-dev/SKILL.md` steps 3 to 6; never into `main`
- Paid calls: only the trial of updates in P3, with the product owner's yes and a budget

## Goal

An author writes notes on what was generated and asks for changes, whether the story was made as key frames first or animated straight from the script. An updated animated draft **stays animated** and keeps the model's motion where no note asked for a change.

## Why it does not work now

A draft has key frames, but the code treats "has key frames" as a version type (`mode !== 'animated'`).

| Where | Today |
|---|---|
| `components/create/loaded-board.ts` | A draft gets no board, so no notes panel |
| `lib/server/storyboard-update.ts` (`planUpdate`) | Refuses a draft |
| `key-frames/read.ts` (`shapeFaults`) | An answer with `transitions` cannot be assembled |
| `key-frames/assemble.ts` | Replaces motion with code-made rough motion |
| `key-frames/compare.ts` | Does not compare moves, so a note on motion counts as not carried out |
| `key-frames/merge.ts` | Merges no `transitions` by id |

## Phases

| Phase | Status | Phase file | Result the author sees | Implementer | Review |
|---|---|---|---|---|---|
| P0 | done | `P0-decisions.md` | Decisions, ADR-022, criteria | lead | product owner |
| P1 | done | `P1-notes.md` | Notes and approvals on a draft; *Update* still off | opus | opus |
| P2 | done | `P2-engine.md` | Nothing yet: merge, checks and comparison for drafts | opus | opus |
| P3 | done | `P3-update.md` | *Update* on a draft gives a new animated version | opus | opus |
| P4 | done | `P4-rest.md` | *Create*, *Compare* and *Apply new look* treat drafts alike | opus | opus |
| P5 | done | `P5-scene-runs.md` | Make single scenes of a draft again | opus | opus |

P1 is worth shipping alone only if the author accepts notes that cannot be sent yet. It is useful with P3.

## Decisions

By the product owner, 2026-12-25: all six as recommended. See [ADR-022](../../../../technical-architecture/adr-022-notes-on-animated-drafts.md).

| # | Question | Decision |
|---|---|---|
| 1 | After an update, is a draft still a draft? | Yes. Turning it into key frames would lose its motion |
| 2 | May an update change the move into a frame that has no note? | Only when the frame before it changed. Else the move stays as it was |
| 3 | Can a note be about motion only? | Yes, as a note on the frame the move leads to. No new kind of note |
| 4 | Approving a frame: does it also fix the move into it? | Yes, with the exception of decision 2 |
| 5 | Default way to play a draft in *Review* | As today in the draft's player: its real moves with speech timing |
| 6 | Scene runs on a draft (P5) | Later; asked for on 2026-12-25, after P4, and built |

## Not in this plan

- Pictures of the frames in step 2 *Script*. It shows none for any version today.
- Editing a move by hand.
- Turning a draft into key frames.

## Risks

| Risk | Handling |
|---|---|
| Colours of a draft's elements depend on their position in the list, so adding one can recolour fixed frames | P2 pins the old position on the updated project (`colorSlot`) |
| A reveal splits a frame into steps, and the sheet shows only the last step's words | P1 joins the steps' segments into their frame |
| The animated guide is long and a draft answer is large: updates cost more and take longer than for key frames | An update answers with changes only; measured in P3 before the estimate is shown |
| Models held to the answer schema (Gemini, Ollama) drop `transitions` | P3 adds them to the update schema |
| This reverses "notes on an animated draft: view only" of the Review spec | ADR-022 and the spec change in P0 |

## Progress log

- 2026-12-25 Plan written from a reading of the code. No update was tried on a draft.
- 2026-12-25 P0 done: decisions taken, ADR-022, criteria as US-SR-005 in the Review spec.
- 2026-12-25 P1 done: drafts open on the Review page with notes and approvals; checked with a stored draft in the browser.
- 2026-12-25 P2 done: merge, checks, comparison and request for drafts; tried with invented answers only, no model call.
- 2026-12-25 P1 and P2 checked again: moves are compared within the tolerances of a still, hidden places of a panel's parts count, a note on motion written on a part is not listed as *to check*, a draft that begins with a reveal opens on its whole first frame.
- 2026-12-25 P3 built: *Update* on a draft, tried with invented answers in tests and in the browser. No model call yet.
- 2026-12-25 P3 reviewed: five findings, all fixed. 966 invented changes to 27 stored answers were tried again: none of the 548 that were accepted changes a fixed move.
- 2026-12-25 P3 trial passed: two stored drafts, six of six notes carried out, fixed frames kept, USD 0.11.
- 2026-12-25 P4 done: *Create*, *Compare*, *Apply new look* and new variants work with drafts; checked in the browser on a copy of the trial's warehouse draft. Reviewed: two findings and six smaller ones, all fixed.
- 2026-12-25 P5 done: single scenes of a draft are made again and the others stay; tried with prepared answers and in the browser, reviewed, no model call yet.
