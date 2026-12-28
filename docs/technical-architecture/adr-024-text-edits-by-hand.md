# ADR-024: Text edits laid over a version

**Status:** Accepted
**Date:** 2026-12-27

## Context

In *Review* the author could change a word or a font size only with a note and a paid model run. Small changes of texts should be made by hand, on the picture, and saved at once.

A version is made of files that are never changed: the answer of the model, the project made from it, the prompt. In the database a row of `story_versions` cannot be updated. Notes and approvals are kept beside the versions, in the document.

## Decision

1. A version stays as the run made it. The author's text edits are a **list of steps** beside it, in the document: `textEdits: [{ versionId, steps }]`. A step names the element, the frame it was made on, and one change (`words`, `size`, `weight`, `italic`, `align`, `tone`, `lines`, `box`). What a change replaces is written down with it (`from`), where the change depends on it.
2. The steps are laid over the **stored project** when the version is read (`withTextSteps`). The answer is not assembled again: a newer engine could move frames that the author approved.
3. *Undo* takes the last step away. As the steps are stored, it also works after the page was reloaded.
4. A step that no longer fits, such as new words for a text that has other words now, is skipped and named in the history.
5. The words of a step are also written into the **answer**, so that a run starts from the author's words. Words that would be a fault there stay a step only (`withAuthorWords`): words that fit only with the author's smaller letters would else be a fault in every answer made from that version, also in frames the model may not change.
6. A version made from an edited one (update, scenes, new look, copy) gets the steps that still fit it (`carriedTextSteps`). Words that its answer has already stay behind.
7. A step changes the text in every frame that shows it. Size, style, colour and place also change every copy made from the same template; words do so only when the template itself holds them. The page says so before the first change.
   A step can be for **one copy alone** (`isOwn`). The copy keeps its template link. A later change of all copies leaves out those that have a step of their own for the same property (size, weight, slant, alignment, colour, lines, place), as an override of an instance does in design tools. The answer of the model does not know of it: a template there allows a copy other words, slot values, and a look and a tone of the whole copy, but no size or place of one text inside it.
8. The look is written to a field of its own, `ElementLook.text`, that a model may not write. A number has two texts in one box: `text` is its number, `label` its label (`part: 'label'` in a change). The engine keeps them as one element (it counts up and moves as one), but the page selects and edits them as two texts. A size step names its text and is stored as a share of the size the box gives (`scale`); the box stays. A size step without a `part`, from before each text had a size, scales the box both ways. The fields `look.weight` and `align` have no effect on some text kinds today, and giving them one would change stored stories.
9. A frame the author approved can be edited by hand and stays approved. An approval holds back the model, not the author.

## Alternatives

- **Rewrite the files of the version.** Undo needs the original, and the database refuses it.
- **A new version for each edit.** Tens of versions for one round of polishing, and at most 200 are kept.
- **Change the answer only and assemble it again.** Any change of the engine since then would show in frames that nobody edited, and a place or a size has no simple field in an answer.

## Consequences

- No database migration. A page that was open before this change does not send the field, and the stored steps then stay.
- Two pages that edit the same version: the last save wins, as with notes.
- Whoever reads a version on the server chooses: `readStoredVersion` gives the original and the steps, `readVersion` gives what a run works with.
- *Update* checks fixed frames on the version with the author's words, so an edit is not taken for a change of the model.
- A version has at most 500 steps. Older steps on the same text are joined when the limit is reached.
- Stories stored before elements named their template (December 2026) get the names from their answer when they are read (`withTemplateLinks`).

The plan: [text-edits](../product-modules/story/plans/text-edits/master-plan.md).
