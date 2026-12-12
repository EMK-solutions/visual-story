# KL6: Full test round and tuning

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

All layouts are merged (KL5, 88e48fd). This phase measures all briefs with the final guide, fixes what is ordinary and cheap, and leaves a replay set. Open points of the earlier phases: "Open, for KL6" in [P3-via.md](./P3-via.md) and [P4-tier1.md](./P4-tier1.md).

## Steps

### [x] KL6.1 Run the briefs

| Run | Set | Calls |
|---|---|---|
| 18 KL2, 10 KL3, 12 KL4 drafts | `kl6-kl2`, `kl6-kl3`, `kl6-kl4` | 40 |
| kl4-10 twice more | `kl6-10b`, `kl6-10c` | 2 |
| Notes of KL2 (6), KL3 (3), KL4 (4) | same sets | 13 |
| **Total** | | **55**, at most 15 more after fixes |

The 18 KL5 and 12 KS6 drafts of 2026-12-12 (`kl5-r2`, `kl5-r2-ks6`) and the KL5 notes are reused: since then only draft repairs that don't change them were added.

### [x] KL6.2 Judge and report

- Sonnet, with the checklist of the earlier rounds; `tests/kl6-report.md`: first-try validity, matches, notes applied, seconds and tokens, compared with the report of each phase.

### [x] KL6.3 Tune

- Guide, draft hints and small code fixes, picked by how often the case occurs in ordinary briefs and notes. Rare points go to the roadmap (KL7).
- A replay set: the specs of this round as fixtures with the expected layouts, so that a change of the engine shows without a model call.
- Tests: `pnpm check`; stored sets measure the same apart from what the step names.

As built:

- **Zoom into what left** (kl3-04): the message says after which key snapshot the element left and how to have it on screen again (list it in the key snapshot before, go `back` first, or no `via`). It offers no other element (`spec-views.ts`).
- **Silence**: a key snapshot without say lines that only shows what is there again takes 0.6 to 0.8 s, and the picture after it changes in one move (`SILENT_PLACE`, `promptPlace` in `from-spec.ts`). kl4-10: 3.3 → 1.95 s between words; kl3-08 and c02: 2.2 s, as things move there. After a silent `back` with a camera move nothing changes.
- **Lost texts** (kl2-05): a title, heading or caption that is gone while its items stay is told once, never on the last attempt, and not when the note asks to remove something (`lostTextIssues`). One hit in 57 stored revisions, the right one.
- **Lost key snapshots** (kl2-17, `lost-snapshots.ts`): first an issue on every attempt, put back on the last one; changed in KL6.fix1, see there.
- **Labels under icons** (c03 "Connect data", `icon-top-text.ts`, `LabelGhost.tsx`): where the engine keeps room for two lines and the browser needs one, the label starts right under the icon all the same, and the caption follows the lines that are drawn. 241 rows measured in a browser over eight layouts: labels at different heights in 36 before and 0 after, captions in 27 and 0. A label of two lines stands 3 px lower than before at natural size, its caption 6 px. Status chips stay on one line at the bottom of the cards.
- **Up to 12 key snapshots per scene** (8): an overview, four highlights and a way back from each are 9 (kl4-10).
- **Guide and prompt**: places in notes (kl4-03, kl2-17, kl3-07, kl3-10), the one on top of a tree first (kl5-04), nothing the brief does not name, a sentence instead of a name. 26,896 of 26,900 characters.
- **Words alone grow with the room** (`isTextAlone`, `textColumns` in `place-tracks.ts`, `ALONE_GROWTH` in `place-size.ts`): see "Words alone" in [motion-verbs.md](../../motion-verbs.md). `hero` grows in these lists too, or `large` would be larger.
- **A row of four or five with icons** and no look or `widths`: `icon-top`. What they look like in a later list changed in KL6.fix1, see there.
- **The icon of a title**: an `icon-top` whose icon the title writes again keeps it over a list of words.
- **Cycle**: labels of cards without icons in the middle.
- **Replay set**: 70 specs in `packages/story-core/src/__tests__/replay-specs/`, checked by `replay.test.ts`. Seven are put right by hand, see `index.ts` there.

For the roadmap (KL7.1), no code:

- A funnel that narrows
- A band across the whole frame (kl2-12)
- A smaller size for one item (kl3-06)
- The middle of `sides` bigger (kl5-11)

### [x] KL6.fix1 Review findings — Opus

- **Lost key snapshots are asked about, never refused** (`lost-snapshots.ts`): a word list cannot tell what "Go straight to the numbers" asks for. The model is told once, never on the last attempt, what is gone and that it may stay out if a note asks for it; the same answer again stands. Nothing is put back by code. The person always reads it: `removed` in the answer of `revise-agent`, in the run file, in the lab status and in the output of `run-briefs` ("Removed: 2.2 upgrades (New press, Sensors, Safety gates)"), worked out from the two specs, not by the model. Lost items and lost texts (title, heading, caption) are asked about in the same open way. 62 ordinary notes and feedbacks with a right answer: none refused, none changed (`lost-snapshots.test.ts`).
- **General feedback is about every scene**: with it a key snapshot or a whole scene without notes may change or go, approved ones never. Scenes are then paired by title (`revisedScenes`), so approvals are found when an earlier scene is gone.
- **`bigger` among words alone** (`textColumns`): columns of their own width there too, the larger word counted at its larger width. Row of four plans: Pro 98 → 136 px, the others 98 → 91; before 83 and 55. 630 rows and sequences of 2 to 6 words: the larger one always grows, the others keep 80% or more. One stored picture changes (kl3-09).
- **A look nobody wrote belongs to the layout** (`step-cards.ts`): an icon over its label by default (a row of 4 or 5, steps across, a tree of 5 or 6) stands beside its label, without a card, in a list, and in cells (columns, compare, sides, grid, ring, cycle) where the type is 10% larger by it. A written look holds. Where such a row stays on screen unlisted (`others: keep` or `dim`) and all that comes in is new, it does the same in place, so there is room. 144 stories, a row or steps of 4 or 5, then each other layout, then back: 46 refused before and 0 now, crossings in 35 and 19. Labels in lists and columns are as large as on cards, or 50 px. No stored still changes.
- **Gone with it**: the advice "or use look icon-label in 1.1" and the tidy of drafts (`withStepCards`, `withListCards`). A spec keeps its looks.
- **Words under or beside an icon line up by where the icon is drawn** (`shareUnderIcon`), not by the card's content, which has one variant for the whole story. This also puts a label in the middle that stood at the left under its icon when the element became a title later (kl3-01 "Triage", kl3-02 "Monitoring").
- **A `hero` list of words under a title** is at most 1.4 times the title, which grows first (`HERO_LEAD`): 99 px stood under 57 px.
- **After a silent picture**, or a silent camera move, elements that would pass through each other fade and come in at their new places, as in any other picture (`swappingElements`). 448 stories with a silent picture before another layout: crossings in 223 before, 57 now, 0.2 s longer. The move stays quick: the full one would take 1 s longer, after a silence. One stored story changes (kl3-10, three crossings gone).
- **The replay test** holds for every key snapshot the smallest type size, the looks of the items and the number of dim elements (`__snapshots__/replay.test.ts.snap`).

### [x] KL6.fix2 Second review round — Opus

- **An icon over its label by default gives way** (`walkWithCards` in `spec-cast.ts`): where an element of such a row, steps across or a tree becomes a box with items, `box` or `icon-label` later while it stays, all items of that picture are cards (`icon-label`) from the start. A written `icon-top` holds, and so does the refusal then. `icon-top-circle` later stays refused, as before KL6.
- **An approved first picture does not change with it.** A group can't come from an icon-top card, so the approval rule speaks and names the way out: `sidebar` with the item as `main`, or the note in `notApplied`, with `look: icon-label` in the approved one as the reason.
- **Labels of more than 23 letters** keep the cards (`haveIconsOnTop`).
- **Approved key snapshots may move** (`revisedScenes`, `asksToMove`): scenes are paired by a title only one has, then equal titles by what is in them, then by place. With feedback, or a note that asks for another order or place in the story, an approval holds when the same key snapshot (name, picture, say lines) stands in any scene; its review mark goes with it. Without either the order is protected as before (changed in KL6.fix4, see there). A note about items ("Put Build before Plan") does not count.
- **"Remove this part"** takes out the right one of two scenes with one title, without a question about its other key snapshots.
- **Lost sentences are matched one to one** (`stillSaid`): the words of a new sentence count once, so "Max costs thirty a month." no longer stands in for "Pro costs ten a month.", while one sentence may still join two.
- **Against 13a52b9**, 79,979 of 589,680 generated pairs (a row, steps or tree of 2 to 6 with icons, then every layout and look): of 15,721 accepted there 15,569 are accepted now. None of the 152 others is new in this step; 150 of them are solved in KL6.fix3.

### [x] KL6.fix3 Cards where a default icon row leaves too little room — Opus

- **Tried, not a second rule for looks** (`rowCards` in `row-cards.ts`): when a key snapshot has too little room ("does not fit", "no room", an overlap) and an earlier row, sequence or tree with icons on top by default is on screen in it, the story is compiled with `look: icon-label` written in that earlier one. One trial for each, three at most per check. Pictures that fit stay as they are.
- **A draft** gets the look written without a word when the story then compiles.
- **A revision** is told: "or write look: icon-label in 1.1". Not when 1.1 is approved, or in a scene without notes: the same reply would be refused for it.
- Of the 152 refusals of KL6.fix2, 2 are left: a tree of 5 or 6 that stays dim beside a `compare`.

### [x] KL6.fix4 A note may move a key snapshot in any words — Opus

- **The structure decides, not the words** (`moved-snapshots.ts`): each key snapshot is matched over the whole story. When those of a scene without notes are all there and unchanged, nothing new came in and the title holds, they may stand anywhere; only places differ, and that is never refused. Two whole scenes in one may get a new title. A scene that a move leaves empty goes away.
- **The words say whether it was asked for** (`asksToMove`). Where they don't clearly, the model is asked once, never on the last attempt ("These key snapshots changed places: 3.1 "facts" is now 2.1. …"), and the same answer again stands. The person reads it: `moved` beside `removed` in the answer of `revise-agent`, the run file, the lab status and the output of `run-briefs` ("Moved: 3.1 facts is now 2.1"). A clear note covers its own scene and those it names; any other move is asked about too.
- **General feedback** accepts an order at once, as before. The move is listed unless the feedback clearly asks for it.
- **An approved key snapshot** may move when its picture and say lines stay the same; when the move changes its picture, it is refused as before.
- 88 ordinary wordings, each with and without approvals, none refused; 41 are clear, the others are asked about once. 299 stored specs: none lists a move when nothing moved, and of 31 with two scenes swapped and 10 with two key snapshots of a scene swapped none is refused.
- **An approved key snapshot after a row that became cards** because of a later one gets the same way out as the row (`sidebar` with `main`).
- Still refused: a note that puts the items of its key snapshot into a picture of a scene without notes, as that picture changes.

### [x] KL7.1 Roadmap entries

[Layouts, later](../../roadmap.md#layouts-later), in the same pull request.

## Deviations from the master plan

1. The KL5 and KS6 drafts are not run again, see KL6.1 (lead, auto-accept).
2. KL6.3 grew from wording to code: larger words, `icon-top` rows, level labels, lost key snapshots (lead, auto-accept).

## Review

Opus, not verify-only as planned, since the tuning changes pictures and code.

| Round | Blocking | Outcome |
|---|---|---|
| 1 | Ordinary notes refused by the rule for lost key snapshots; `bigger` makes a word smaller; icon-top as the default of a row gives refusals and small labels in the next layout | fixed in KL6.fix1 |
| 2 | A default icon row can't be followed by one of its items with points or in another look; feedback that moves an approved key snapshot is refused; a lost sentence hides behind a near twin | fixed in KL6.fix2; rows that stay unlisted beside a large item in KL6.fix3 |
| 3 | A note that moves a key snapshot to another scene is refused in half of the ordinary wordings | fixed in KL6.fix4 |
| 1, nits | `hero` words far larger than the title, cards through each other after a silent picture, a replay test that misses sizes, looks and dim elements | fixed in KL6.fix1; two others on the KL6 list in [P4-tier1.md](./P4-tier1.md) |
