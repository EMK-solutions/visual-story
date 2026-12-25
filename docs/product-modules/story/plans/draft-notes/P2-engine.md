# P2: merge, checks and comparison for drafts

Pure code in `packages/story-core/src/key-frames/`, or a new folder `draft-update/` when a file would pass 400 lines. Key-frames behaviour and request texts do not change (golden tests first).

## Questions to settle by tests at the start

1. What does assembly give for two consecutive frames with no transition: a default move, or a fault?
2. Which stored drafts assemble again today with the full checks? Run all of `apps/story/storyboards/*` through `assembleFreeStory` and list the faults.

## Design

**Merge** (`merge.ts`). `transitions` become a list merged by id and removable (`remove.transitions`), for drafts only (an option of `mergeUpdateAnswer`). After the merge, code drops every transition whose two ends are no longer consecutive frames. A new pair without a transition is handled as question 1 says.

**Colours.** Drafts are assembled without `withElementTones`, so an element without a tone takes its colour from its position. Before the merge, code writes into the base answer the tone each element is drawn with. The base assembled again must then be equal to the stored project; a test holds this on the stored drafts.

**Base side and check.** A draft variant of `baseSide` and `checkKeyFramesValue`: `splitUpdateAnswer` → merge → `withStagings` → `assembleFreeStory` with the full fault scope (`story`), the icon check, and `draftSheet`. No rough timing and no key-frame checks (key visuals, hints, `keeps`).

**Comparison** (`compare.ts`). A new `FrameDifference` of kind `move`: the transition into the frame, without its `id`, and the reveal steps of the frame, differ. Words: "The move into it changed".

**Fixed input** (`update.ts`, decisions 2 and 4). The move into a fixed frame is equal to the base's, unless the frame before it changed. A fault names the frame and quotes the base's transition.

**Request** (`update.ts`). For a draft: a note on a frame may ask for another move into it; the changes answer may hold `transitions` and `remove.transitions`; no lines about hints or key visuals.

## Steps

- **DN2.1** Golden tests of today's key-frames update request, merge and comparison.
- **DN2.2** The two questions above, answered in this file.
- **DN2.3** Tones written into a draft's base answer.
- **DN2.4** Merge of transitions.
- **DN2.5** Base side and check of a draft.
- **DN2.6** `move` difference and the fixed-move rule.
- **DN2.7** Request and retry texts for a draft.
- **DN2.8** A fixture `fixtures/draft-update.ts`: a draft, notes (one on motion only), approvals, a good update answer and faulty ones.

## Done when

With invented answers: a fixed frame cannot change unnoticed, a motion-only change counts, and every stored draft either assembles again unchanged or is listed with its reason. AC-DN-7 holds.
