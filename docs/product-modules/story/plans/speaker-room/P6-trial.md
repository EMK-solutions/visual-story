# P6 — Trial and close

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

The guides for speaker layouts (P4, P5) are untested with a real model. This phase tries them on two scripts, fixes what the trial shows, and closes the plan. The product owner allowed **up to USD 3 for all paid runs of this phase together**, repeats included. Margins for the buttons of vertical apps are decided after the trial.

Read first: [`storyboard-studio.md`](../../storyboard-studio.md) (*Test round*), the *Trial* parts of [`P4-generation.md`](./P4-generation.md), [`P5-over.md`](./P5-over.md).

## Rules for paid runs

- Only `scripts/storyboard-round.ts` with `scripts/briefs/speaker-room-trial.json`. No judge, no paid buttons in the studio.
- Before every `--run`: a new `--dry-run --spent <total of the last summary>`, and read the line "Spent before this round". Stop when the total reaches USD 2.70.
- A run that fails or is refused counts with its reserve. Look for the cause before running it again.

## Steps

### [x] P6.1 Trial and report
- Files: `docs/product-modules/story/test-plans/speaker-room-trial.md` (create)
- What: dry run, then the eight storyboards and two animated drafts. For each: faults left, rounds, cost, time, stills looked at by eye (balance, readability, use of the room, what lies near the speaker, the change of layout)
- Acceptance: at least 7 of 8 storyboards finish without faults in the usual three rounds; nothing lies under the speaker in any key frame; the cost table adds up to the ledger

### [x] P6.2 Fixes from the trial
- What: guide texts and checks, each with a test; repeat only the stories a fix is about, within the cap
- Acceptance: the report says what changed and what the repeat showed. Goldens of plain 16:9 stories unchanged

### [x] P6.3 Close
- What: statuses and acceptance criteria in `speaker-room.md`, the story README, `roadmap.md`, the feature map in the root `AGENTS.md`, ADR-015 accepted; the preview storyboards removed; bring in `origin/dev`, `pnpm check`; the pull request, green CI, squash-merge, branch deleted

## Risks and edge cases

- The model ignores the empty corner: mirror the example by code for the other corner first, before longer texts.
- Stacked looks crowded: make 60% the default (master plan, Risks).

## Fixes of the trial (P6.2)

| Finding | Cause | Fix |
|---|---|---|
| 54 of 66 faults: `keeps` names an element that is not seen on both sides | A title with new words is another element | Code takes it out of the hint, no fault. An id that is no element stays one. Wide stories too |
| "95%" at the left edge of a drawing loses half a digit | The stage cuts an element at its box | Words that reach out a little (a tenth of the drawing at most) are shown when nothing else does |
| The dots of a route are ovals after a change of layout | The stage scales a drawing from its first box, across and down apart; the model did not ask for it | A drawing is laid out in the shape of its box |
| Cards come in over "5 steps" while it still fades | The model's `stagger` named only the cards, which switched off the windows of all else | In a change of layout, what leaves unnamed fades first and the groups share the rest of the move |

The last three hold only for stories with a speaker or in 9:16 (the last one only where the layout changes): the goldens of the stored wide stories are unchanged. The stage has the same two flaws there: some stored drawings have words at their edge, but none has a box of another shape. No guide text changed.

## Deviations from the master plan

- The `keeps` rule also changes ordinary 16:9 storyboards (fewer paid answers). It was the top item left open by the studio's test round 1; decided by the lead, told to the product owner.

## Review

**Round 1** (d6c8903f, 388964e9, 39214054, ee8b5c76): 2 blocking, 4 nits, all fixed in one commit.

- *Review* and *Apply new look* build the sheet again from the stored answer and still named what does not stay: the sheet itself now cuts `keeps`, also for versions stored before.
- In a staggered change of layout the ground of an area came after the cards on it, or was missing for a moment: grounds now have their own windows, before the cards.
- A changed title that stays is kept; what stays in a staggered change of layout gets no late window; the check for labels at an edge measures other parts without padding; a drawing in a panel still ends at its edge.

**Round 2** (06528d8b): 0 blocking, 3 nits, left open then and fixed afterwards on the branch `fix/run-survives-answers`:

- When nothing leaves unnamed in a staggered change of layout, a new ground still fades in over the whole move, so a first card can be ahead of it (`areas/move-timing.ts`, `staggerAfterLeaving`). As before the trial.
- A scene run does not count a changed title that stays (`key-frames/scene-run-merge.ts`, `settledHint`), so a hint that keeps only that title becomes a plain sentence.
- An id that is no element still shows under *Stays* in a version stored with that fault.

**CI:** the timeline and stage goldens failed on GitHub (Node 20) and passed here (Node 24): they compared numbers to the last digit, which the two versions round differently in `Math.pow` and the like. They now compare to eight decimals (`steadyDigest`). The old records passed on the same code just before they were written anew; with noise in the last digit the old ones break and the new ones hold.
