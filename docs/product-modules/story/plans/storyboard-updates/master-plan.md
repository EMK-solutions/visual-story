# Storyboard updates that send only what changed (SU): master plan

Plan folder: `docs/product-modules/story/plans/storyboard-updates/` (this file is `master-plan.md`)
Status: done
Auto-merge: automatically (user, 2026-12-22): the one pull request merges at the end, after syncing `origin/dev`, `pnpm check` and green CI

## Context

*Update storyboard* sends the author's notes to the model and gets the **whole** storyboard back, even for one note on one frame. This plan makes updates quicker and cheaper, gives the model the author's earlier wishes, and shows what happens during the wait.

### How it works today

The model gets four messages: the guide (about 40,000 characters), the script, its own last storyboard, and the notes with a list of frames that must stay. It answers with the whole storyboard. Code checks it; on faults, the model writes the whole storyboard again, up to three answers.

### What the stored runs show

Seven real updates (`apps/story/storyboards/`), GPT-6.2 Sol:

| Finding | Numbers |
|---|---|
| Waiting time is writing time | About 87 output tokens per second in each of the two one-answer runs checked: 3,514 tokens in 40 s, 9,759 in 110 s |
| Much of the answer is a copy | Changed entries were 18% to 61% of the storyboard, 45% over all seven |
| Retries repeat it all | 4 of 7 updates needed 2 or 3 answers |
| Input is mostly the guide | 15,500 of input in the smallest run, 11,800 of it from the provider's cache. The storyboard and notes are under 4,000 |
| There is a size limit | One answer may have 16,000 tokens. 13 segments took 9,759, so a whole-storyboard answer should stop fitting somewhere above 20 segments |

## Assessment of the ideas

| Idea | Verdict | Why |
|---|---|---|
| **1. Return only what changed** | **Yes, for every update** | Estimate per answer: 40% to 80% less waiting, about 30% to 40% less cost. Retries shrink too, and large storyboards can still be updated. Cost: one small merge function and new wording; the checks stay |
| **2. Send only part of the storyboard** | **No** | It would save under a cent and almost no time, because input is cheap and hardly affects the wait. The model would lose sight of the other frames, and we would need rules for what to leave out |
| **3. Send earlier notes** | **Yes, always, no option** | Today the model never sees them, so a new note can undo an earlier wish. A note costs a few dozen tokens. A setting would be one more choice with no real benefit; the summary before the update says that they are sent |
| **4. Show progress** | **Yes** | The server knows when each answer is checked, but reports only at the end |

**Alternatives for idea 1**

| Option | For | Against |
|---|---|---|
| A. Keep whole answers | No work | Slow, and limited in size |
| **B. Changed entries, each complete** (chosen) | Same shape as today with the rest left out; simple merge by id | An entry with one small change is still sent whole |
| C. Changed fields only (JSON Patch) | Smallest answers | Paths are easy to get wrong, so more retries; harder to maintain |
| D. Update one scene at a time | Small answers | Elements are shared by scenes, so they would drift apart; a second kind of request |

**Added proposal:** count cached input at its real price. Costs shown for OpenAI are too high today (cached input at full price), and those for Claude too low (cached reads left out).

## Scope

- In scope: the four points above for *Update storyboard*; the progress display also for *Create storyboard* and *Create animated draft*; correct cost of cached input; a small paid trial, which also tests the open criterion AC-SR-003-4 (a note on one card as an example for the scene).
- Out of scope: a shorter guide and fewer retries (roadmap: *Make storyboards cheaper and faster*); the 16,000-token limit for **creating** long storyboards (added to the roadmap); a time and cost estimate before an update (the trial gives its numbers); copying notes that were not applied to the new version (roadmap).

## Design

1. **The answer.** Same fields as a storyboard; everything unchanged is left out:
   ```json
   { "elements": [{ "id": "brief", "…": "complete entry" }],
     "snapshots": [{ "id": "p2", "…": "complete entry" }],
     "remove": { "snapshots": [], "elements": [], "keyVisuals": [] },
     "notApplied": [] }
   ```
2. **The merge** (code, pure). `elements`, `snapshots`, `keyVisuals` and `scenes` are replaced or added by id; `templates`, `icons` and `palette` by key. Snapshots are then put in the order of the beats, which the checks already demand, so the model sends no positions. Faults: an entry without an id, an id twice, removing something unknown, removing and sending the same id.
3. **One way only.** No switch between whole and partial. A model that still answers with everything is merged the same way.
4. **All checks stay**, on the merged storyboard. They still matter: a shared element, or a header taken over from an earlier frame, can change a fixed frame that was not sent. The model may therefore send a fixed frame to keep it looking the same.
5. **A retry sends all changes again**, always against the starting version, never against the faulty answer. No state between answers.
6. **The merged storyboard is what is stored**, so versions, *Compare*, *Restore* and later updates work as now.
7. **Earlier notes** come from the update records of the versions this one was made from (`basedOn`), so notes of an abandoned branch are not sent. Only notes that were applied or partly applied, whose place still exists and which reach a frame that may change; the newest 20, oldest first. They have no number, so the model cannot report on them. Wording: already carried out; keep what they asked for, unless a newer note says otherwise.
8. **Progress** is sent over the same request as lines of JSON: one after each checked answer, then the result. Only when the page asks for it (`stream: true`), so scripts keep today's response. Closing the page does not stop the run; the version is still saved.

What the author sees:

```
✓ Storyboard written                        0:41
⟳ Fixing 3 problems · pass 1 of 2           0:12
Total 0:53
```

In step 4 the current line stands in the top bar, with this list open below it (it can be folded). Step 3 shows the list in place of today's text.

## Execution

- Base: `dev` · Branch: `feat/storyboard-updates`, one for all phases
- Worktree: yes, `../VisualStory-storyboard-updates`, from `origin/dev`. `apps/story/storyboards/` is git-ignored, so it is copied there for checks and the trial
- Check: `pnpm check`
- Commits: **local, one per step**: `type(story): <what> (SU P<n>.<k>)`, body says why
- Pull request: **one, pushed and opened after P4**: `feat(story): storyboard updates that send only what changed (SU)`; body: summary, changes, test plan, the Claude Code footer
- End of each phase: `pnpm check` → review → fixes. No push
- Merge: once, at the end: merge `origin/dev` in, `pnpm check`, green CI, `gh pr merge --squash --delete-branch`, as the auto-merge answer says
- Checkpoints: blocking findings only, plus the paid runs of P4
- Release: to `main` is a separate request

All phases share the branch, the worktree and the pull request, so *Delivery* is not repeated.

## Phases

### P0 — Decisions

- Status: done · Phase file: [P0-decisions.md](./P0-decisions.md)
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions: none

Steps:
- P0.1 This plan in the plan folder. ADR-013 "Updates answer with changes" (design 1 to 7, the alternatives, the numbers above), its line in `architecture-decisions.md`, a pointer in ADR-010 Decision 4. The change of ADR-012 to *Accepted*, uncommitted in the main checkout, goes in too.
- P0.2 `storyboard-studio.md` and `storyboard-review.md`: new criteria for partial answers, earlier notes and progress. Roadmap: this plan in progress; new rows for the 16,000-token limit and for copying notes that were not applied.

### P1 — Only the changes come back

- Status: done · Phase file: [P1-changes-only.md](./P1-changes-only.md)
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P1.1 Engine: `packages/story-core/src/key-frames/merge.ts`, `mergeUpdateAnswer(base, changes)` → merged answer and faults. Tests `key-frames-merge.test.ts`: replace, add, remove, a new frame between two others, maps by key, each fault, a whole answer, an empty one, inputs never changed. Also: the seven stored updates cut down to their changes and merged give the same storyboard (run by hand; the files are not in git).
- P1.2 Request: `ANSWER_LINES`, the *Fixed* lines and `HOW_TO` in `key-frames/update.ts` ask for changed entries only, each complete. Tests in `key-frames-update.test.ts`.
- P1.3 Retry: `chatRoundsFrom` and `answerRounds` (`lib/server/agent-rounds.ts`) take the retry text as an optional argument; the update's text asks for all changes again. Creates keep today's text word for word.
- P1.4 Wiring: `readUpdate` in `lib/server/storyboard-update.ts` merges before the checks; `newUpdateVersionOf` stores the merged answer; the route's `projectAnswer` is the merged one, `answer` stays as the model wrote it. Tests in `storyboard-update.test.ts` and the route's `update.test.ts`: a kept update, a fixed frame changed through a shared element, a retry, an update of an update.

### P2 — Earlier notes go along

- Status: done · Phase file: [P2-earlier-notes.md](./P2-earlier-notes.md)
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P2.1 `earlierNotes(…)` in `lib/storyboard-notes.ts` by design 7. Tests: a chain of three versions, an abandoned branch, a note not applied, a place that is gone, the limit of 20.
- P2.2 `UpdateRequest.earlier` and its section in `keyFramesUpdateRequest`; without earlier notes the request is unchanged. `planUpdate` fills it in.
- P2.3 The summary before an update (`update-summary.ts`, `UpdateSummary.tsx`) says: "2 earlier notes go along, so that what you asked for before is kept."

### P3 — Progress

- Status: done · Phase file: [P3-progress.md](./P3-progress.md)
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P3.1 Server: an `onRound` callback in `chatRoundsFrom`; `stream: true` in `/api/storyboard-agent`. Errors before the model is asked keep their status; later ones come as the last line. Tests: the order of lines, a model error after the first answer, a closed page still keeps the version, no `stream` gives today's response.
- P3.2 Client: `studio-api.ts` reads the lines (checked with Zod); the `asking` state in `use-create-run.ts` holds the finished answers and the start of the current one. Tests: a line split over two chunks, a stream that breaks off.
- P3.3 Display: `RunSteps.tsx`, used by `CreateProgress` (step 3) and `RunStatus` (top bar). Total and per-step clocks with `useElapsed`; a screen reader hears each new step, not each second.
- P3.4 Preview before the commit: checked in the browser with a faked slow run at 1440 × 900 and 1280 × 720, screenshots to the user.

### P4 — Trial and close

- Status: done · Phase file: [P4-trial.md](./P4-trial.md)
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions: none. Answered (user, 2026-12-22): the trial may make paid model calls, at most USD 1.50

Steps:
- P4.1 `cachedInput` price in `models/catalog.ts` (read from the providers' price pages), used by `costOf`; the three adapters count cached input alike. Tests per provider.
- P4.2 Trial on copies: the five stored v1 storyboards with notes are updated again with the same notes, then one update of an update with "add an orange border to the active step" written on one card for the scene (AC-SR-003-4). Compared with the stored runs: output tokens, seconds, answers needed, notes applied, fixed frames kept.
- P4.3 Report in `docs/product-modules/story/test-plans/`; ADR-013, criteria, statuses, roadmap and the Feature map in `AGENTS.md` updated.

**The trial passes** when all six updates are kept with no fixed frame changed, and the five repeats write at least 30% fewer output tokens per answer in total. If it needs more answers than before, or fails, the wording is adjusted once within the budget; after that I stop and ask.

## Verification

- `pnpm check` at the end of each phase.
- In the browser (`/create`, port 3001): write a note, start an update, watch the steps, read the *Update* tab, use *Compare* and *Restore*, then update the update.
- P4 is the end-to-end test with a real model.

## Risks

| Risk | Answer |
|---|---|
| The model forgets a changed element or beat | A change that a correction drops is caught only when it leaves a fault or a noted key frame untouched; no check compares two answers. The retry note therefore asks for all changes again, and the trial (P4.2) compares the answers of a run for such losses |
| A fault gives a position ("elements.5") that the model did not send | P1 names the entry by its id where it can |
| The guide still says "the whole corrected JSON" | The update request comes later and says otherwise; a whole answer still works |
| An earlier note contradicts a new one | The newer one wins, and the request says so |

## Open questions

None that block the whole plan.

## Progress log

<!-- one line per phase event -->
- 2026-12-22: plan approved; merge automatically; paid trial up to USD 1.50. P0 started.
- 2026-12-22: P0 done (73f9c349, 5db812be), checked by the lead. P1 being planned. P4.1 (cached input) built early, it shares no files with P1.
- 2026-12-22: P4.1 done (a4ed36e8). P1.1 (8fdb8e9f) and P1.3 (6089850a) done. P2 and P3 planned; their clarifications confirmed by the lead.
- 2026-12-22: P1 built (8fdb8e9f, 03d7e024, 6089850a, bbf4a5b8), full check green, in review. P2.1 and P3.1 start beside the review.
- 2026-12-22: P1 review: one blocking finding (a correction could drop earlier changes), fixed with the nits (dbb2a906). Its plan finding, no check notices a change lost between two answers, was accepted by the lead: documents corrected, the trial looks for it. P2 built (e3f2f830, ecdd7386, de16ac28), review: one blocking finding (renumbered header texts). P3 built (ef5b937e, 7fda1498 and this commit) and previewed at 1440 × 900 and 1280 × 720 with a fake local model: steps, folding, closed page, lost connection.
- 2026-12-22: P3 review: no blocking findings, nits fixed. The second review rounds of P1 and P2 were clean.
- 2026-12-22: P4.2 trial passed: seven updates kept, 38% fewer output tokens per answer in the repeats, USD 0.4533 of 1.50 ([report](../../test-plans/storyboard-updates-trial.md)). P4.3 done, P4 in review.
- 2026-12-22: P4 done, checked by the lead. One pull request for the whole plan, merged after green CI.
