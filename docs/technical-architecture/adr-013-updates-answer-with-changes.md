# ADR-013: Updates answer with changes

**Date:** 2026-12-22
**Status:** Accepted
**Deciders:** Product Owner

Module docs: [Storyboard studio](../product-modules/story/storyboard-studio.md), [Storyboard review](../product-modules/story/storyboard-review.md). Plan: [storyboard updates](../product-modules/story/plans/storyboard-updates/master-plan.md).

## Context

*Update storyboard* sends the author's notes to the model and gets the **whole** storyboard back, even for one note on one frame ([ADR-010](./adr-010-key-frames-first.md), Decision 4). The model gets four messages: the guide (about 40,000 characters), the script, its own last storyboard, and the notes with a list of frames that must stay. On faults it writes the whole storyboard again, up to three answers. It does not see the author's earlier notes, so a new note can undo an earlier wish.

Seven real updates stored in `apps/story/storyboards/`, GPT-6.2 Sol:

| Finding | Numbers |
|---|---|
| Waiting time is writing time | About 87 output tokens per second in each of the two one-answer runs checked: 3,514 tokens in 40 s, 9,759 in 110 s |
| Much of the answer is a copy | Changed entries were 18% to 61% of the storyboard, 45% over all seven |
| Retries repeat it all | 4 of 7 updates needed 2 or 3 answers |
| Input is mostly the guide | 15,500 of input in the smallest run, 11,800 of it from the provider's cache. The storyboard and notes are under 4,000 |
| There is a size limit | One answer may have 16,000 tokens. 13 segments took 9,759, so a whole-storyboard answer should stop fitting somewhere above 20 segments |

## Options considered

| Option | For | Against |
|---|---|---|
| **A. Keep whole answers** | No work | Slow, and limited in size |
| **B. Changed entries, each complete** | Same shape as today with the rest left out; simple merge by id | An entry with one small change is still sent whole |
| **C. Changed fields only** (JSON Patch) | Smallest answers | Paths are easy to get wrong, so more retries; harder to maintain |
| **D. Update one scene at a time** | Small answers | Elements are shared by scenes, so they would drift apart; a second kind of request |

## Decision

Option B, for every update.

1. **The answer** has the same fields as a storyboard; everything unchanged is left out:
   ```json
   { "elements": [{ "id": "brief", "…": "complete entry" }],
     "snapshots": [{ "id": "p2", "…": "complete entry" }],
     "remove": { "snapshots": [], "elements": [], "keyVisuals": [] },
     "notApplied": [] }
   ```
2. **The merge** is pure code. `elements`, `snapshots`, `keyVisuals` and `scenes` are replaced or added by id; `templates`, `icons` and `palette` by key. Snapshots are then put in the order of the beats, which the checks already demand, so the model sends no positions. Faults: an entry without an id, an id twice, removing something unknown, removing and sending the same id.
3. **One way only.** There is no switch between whole and partial. A model that still answers with everything is merged the same way.
4. **All checks stay**, on the merged storyboard. They still matter: a shared element, or a header taken over from an earlier frame, can change a fixed frame that was not sent. The model may therefore send a fixed frame to keep it looking the same.
5. **A retry sends all changes again**, always against the starting version, never against the faulty answer. No state is kept between answers.
6. **The merged storyboard is what is stored**, so versions, *Compare*, *Restore* and later updates work as now.
7. **Earlier notes** come from the update records of the versions this one was made from (`basedOn`), so notes of an abandoned branch are not sent. Only notes that were applied or partly applied, whose place still exists and which reach a frame that may change; the newest 20, oldest first. They have no number, so the model cannot report on them. The request says they were already carried out: keep what they asked for, unless a newer note says otherwise. They are always sent; there is no option.

**The whole storyboard is still sent as input.** Sending only a part of it would save under a cent and almost no time, because input is cheap and hardly affects the wait. The model would lose sight of the other frames, and we would need rules for what to leave out.

## Consequences

- Estimate per answer: 40% to 80% less waiting and about 30% to 40% less cost. Retries shrink too, and large storyboards can still be updated. A paid trial checks this (phase P4 of the plan).
- story-core gains `key-frames/merge.ts`; the update request asks for changed entries only, and so does the retry of an update. Creates of a whole storyboard are unchanged.
- The model can forget a changed element or beat. A change that a correction drops is caught only when it leaves a fault or a noted key frame untouched; no check compares two answers. The retry note therefore asks for all changes again, and the trial (P4.2 of the plan) compares the answers of a run for such losses.
- Creating a long storyboard still has to fit one answer of 16,000 tokens. [ADR-014](./adr-014-key-frames-scene-by-scene.md) lets new scenes use this merge, so a storyboard can grow scene by scene.

## Results

Trial of 2026-12-22 (GPT-6.2 Sol): seven updates, all kept, no fixed frame changed. The repeats of four stored updates wrote 38% fewer output tokens per answer, took 28% less time and cost 30% less: a real saving, below the estimate above for time. A storyboard can still need a second answer, and a note on an element in many frames changes most entries. Report: [trial](../product-modules/story/test-plans/storyboard-updates-trial.md).
