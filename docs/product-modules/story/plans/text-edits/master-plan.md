# Edit texts by hand in Review (TE): master plan

Plan folder: `docs/product-modules/story/plans/text-edits/`
Status: `Done`, 2026-12-27; not tried by the product owner yet
Decision record: [ADR-024](../../../../technical-architecture/adr-024-text-edits-by-hand.md)

## Goal

The author selects a text on a still frame and changes its words, size, style, alignment, colour, width and place. No model run, no cost, and nothing else on the frame moves.

## Decisions of the product owner (2026-12-27)

| Question | Decision |
|---|---|
| Saving | Saved by itself into the version being edited, with undo of past steps |
| Reach | Every frame that shows the text and every copy of a template, with a warning icon and a short message |
| Extras in this version | Width and place of the box, help when words do not fit, colour from the theme |

## Steps

| Step | What | Status |
|---|---|---|
| 1 | Engine: steps over a project (`packages/story-core/src/text-edits/`) | `Done` |
| 2 | Drawing: weight, slant, alignment, size of a body, colour; italic font files | `Done` |
| 3 | Storage beside notes and approvals; what a run reads; carrying to new versions | `Done` |
| 4 | The Review page: typing on the picture, tools, handles, warnings, history | `Done` |
| 5 | Trial in the browser on copies of stored stories: header, template card, body, 9:16, *Enlarge*, keyboard only, animated draft, update after edits with a prepared answer | `Done` |
| 6 | First feedback of the product owner: a change for all copies or for one (*Applies to*); copies found in older stories; no tools on the picture while the *Text* tab is open | `Done` |
| 7 | Second feedback: the label of a number could not be opened on the picture, and a click in the *Text* tab selected the card | `Done` |
| 8 | A number and its label as two texts: selected, sized and styled apart, moved and widened together | `Done` |

What the trial found and what was changed: words that are cut off made every later update fail (now they stay a step, ADR-024 point 5); in stories stored before elements named their template the words of a copy did not reach the answer; in *Enlarge* the tools lay under the note (now one pop-up holds both).

## Later

- Underline and line spacing.
- Bullet lists.
- Copy the look of one text to another.
- One size for all titles.
- Bold on single words: the engine has no rich text yet.
- An edit for one frame only.
- Words inside drawings the model made: they stay with notes.
