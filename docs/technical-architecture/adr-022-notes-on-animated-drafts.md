# ADR-022: Notes and updates on animated drafts

**Status:** Accepted
**Date:** 2026-12-25

## Context

The studio makes a story in two ways: key frames first ([ADR-010](./adr-010-key-frames-first.md)), or an animated draft in one model call. Notes and *Update* were built for key frames only. An author of a draft has the same need: to say what should change, and to get that changed without losing the rest.

A draft has key frames: its key snapshots. What kept notes away was that the code asks how a version was made (`mode !== 'animated'`) where it means what the version holds.

## Decision

1. The **kind** of a version, storyboard or animated, is apart from its **mode**, how it was made. The kind comes from `input.format`: `key-frames` is a storyboard, `v3` is animated. An update and a copy have the kind of their source.
2. Notes, approvals and *Update* work on both kinds, on one Review page. No new kind of note: a note about a move is written on the frame the move leads to.
3. An updated draft **stays animated**. The model answers in spec v3 with its changes only ([ADR-013](./adr-013-updates-answer-with-changes.md)), `transitions` among them. Code merges them by id and makes no rough motion of its own.
4. The move into a frame that no note reaches may change only when the frame before it changed.
5. An approved frame is fixed, and the move into it with it, with the exception of point 4.
6. A draft plays in *Review* with its own moves.
7. Single scenes of a draft can be made again ([ADR-014](./adr-014-key-frames-scene-by-scene.md)). The run makes pictures and moves, and the result is an animated draft. Kept scenes keep their pictures and moves. The move into a kept frame that follows another frame now is new: from the model, else a plain one from code.

## Alternatives

- **Turn a draft into key frames at its first update.** It reuses the update as it is, but loses the motion the author asked for.
- **A second review page for drafts.** Two pages for the same work would drift apart.
- **A note kind of its own for moves.** The frame already says which move is meant.

## Consequences

- The comparison of two versions has to see moves, else a note on motion counts as not carried out.
- A draft answer may have no tone on an element, which then takes its colour from its place in the list. An update must keep the colours of the frames it may not change, so the project keeps the old position of each such element (`Element.colorSlot`).
- A reveal splits a frame into steps. The Review page shows one frame with the words of all its steps.
- Requests to the model for storyboards stay as they are.
- What *Create* makes depends on the version shown: key frames on a storyboard, animated scenes on a draft. The other kind is offered for the whole story only.
- A draft and a storyboard are never mixed in one version. The pictures of a draft are not kept as key frames of a storyboard.

The plan: [draft-notes](../product-modules/story/plans/draft-notes/master-plan.md).
