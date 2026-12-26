# P0: decisions, ADR and criteria

Docs only. Nothing is built.

## Steps

- **DN0.1** Put the six decisions of the [master plan](./master-plan.md#decisions-to-confirm-in-p0) to the product owner and record the answers there.
- **DN0.2** `docs/technical-architecture/adr-022-notes-on-animated-drafts.md`, listed in `architecture-decisions.md`: the *kind* of a version (storyboard or animated) is apart from its *mode* (how it was made); the kind comes from `input.format` (`key-frames` or `v3`); an update of a draft answers in spec v3 changes; what an update may change in the moves.
- **DN0.3** `docs/product-modules/story/storyboard-review.md`: take "notes on an animated draft" out of scope's list; add the story and criteria below. `storyboard-studio.md`: note that the draft rules change with this plan.

## Criteria

| Id | Criterion |
|---|---|
| AC-DN-1 | A draft opens in *Review* with its frames, its notes panel and its real moves |
| AC-DN-2 | I write notes and approvals on a draft's frames, scenes, parts and building blocks, and they are kept with the version |
| AC-DN-3 | A frame of a draft shows all the words spoken on it, also when it is revealed in steps |
| AC-DN-4 | *Update* on a draft gives a new version that is animated |
| AC-DN-5 | A frame without a note looks and moves as before |
| AC-DN-6 | A note that asks only for another move is carried out, or listed as not applied with a reason |
| AC-DN-7 | Storyboards of key frames behave as before; their requests to the model are byte-identical |

## Done when

The answers are recorded, the ADR is written and the criteria are in the spec.
