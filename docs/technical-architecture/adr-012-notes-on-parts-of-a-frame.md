# ADR-012: Notes on parts of a frame

**Date:** 2026-12-22
**Status:** Proposed
**Deciders:** Product Owner

Module docs: [Storyboard review](../product-modules/story/storyboard-review.md), [Storyboard studio](../product-modules/story/storyboard-studio.md). Plan: [storyboard review](../product-modules/story/plans/storyboard-review/master-plan.md).

## Context

The review page shows one large frame, and the author selects a part of it and writes a note on it. Today a note cannot do that:

- **One note per place.** The note id is made from the version, scope and target, so a frame, a scene and the story take one note each.
- **A note cannot name a part.** It has a `scope` and a `target`, which say what may change. "Make this larger" on a card has nowhere to say which card.
- **An ignored note can hide.** The check for a note that was not carried out sees whether the frame changed at all ([ADR-010](./adr-010-key-frames-first.md)). With several notes on a frame, one change covers the others.

Every kept version already stores its layout areas (`Snapshot.areas`) and nested elements (`parentId`).

## Options considered

| Question | Option | For | Against |
|---|---|---|---|
| Where a note was written | **A. A new scope `part`** | One field says it all | Mixes a note's reach with its example: a note written on a card and meant for the whole scene cannot be said |
| | **B. Keep `scope` and `target`, add an optional `on`** | Reach and example are separate; old notes read as they are | Two places to read for one note |
| Where parts come from | **C. Ask the model for them** | The model could name them well | Refused: the stored project has them; a longer answer, and old versions have none |
| | **D. Read them from the stored project** | No new output and no new files; works on old versions | Names for people are made by code |
| An ignored note | **E. A fault, and the answer is sent again** | The model gets another try | False faults, because a note can be carried out by moving a neighbour; each resend is paid |
| | **F. Show *Check* to the author** | No cost; the author decides | An ignored note is not put right by itself |

## Decision

Options B, D and F.

1. **A note has a reach and, optionally, an example.** `scope` and `target` keep their meaning (what may change). `StoryboardNote` gets an optional field `on: { frameId, part?: { kind: 'area' | 'element', id } }`: where the note was written. "Orange border", written on a card and applied to the scene, is `scope: 'scene'` with `on` naming the card.
2. **Several notes per place.** A new note gets a random id. Old notes, their ids and old update records still read. Block notes stay one per block.
3. **Parts come from the stored project**, from `Snapshot.areas` and `parentId`: area, group, element. An element in no area hangs directly under the frame.
4. **The model is told the part, code checks whole frames.** The request adds the part to the note's place, in ids of the model's own answer. What may change stays as in ADR-010: a note on a part frees its whole frame.
5. **An ignored note is shown, not resent.** When the part of a note came back exactly the same and the model did not list the note in `notApplied`, the *Update* tab says **"Check: this part looks the same"** instead of *Applied*. It is no fault.

## Consequences

- story-core gains `key-frames/parts.ts`: the tree of a frame's parts, with a name for people and a box in the view, and `key-frames/part-change.ts`: whether a part came back the same.
- The note schema gains `on`, and the update record an optional *Check* field. Old documents read; a document with new notes cannot be opened by an older checkout, because the schemas are strict.
- A request with no `on` in its notes reads as before.
- Code does not check that only the selected part changed: changing one part often moves its neighbours.
- The same selection can carry direct edits without the model later ([roadmap](../product-modules/story/roadmap.md)).
