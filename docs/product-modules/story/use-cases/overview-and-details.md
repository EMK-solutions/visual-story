# Use cases: Overview and details

> **Category:** `DRILL` · [Catalogue](./README.md)

Progressive disclosure: the audience first sees the whole (an overview of a few items), then the speaker takes each item in turn and shows its detail, and finally the story returns to the whole as a summary. The overview and the detail can each take many visual forms; each use case below is one way to move between them. The overview itself is usually built with a [list](./lists-and-bullets.md) or a [structure](./structure-and-hierarchy.md) use case.

## Zoom into an item

### UC-DRILL-001: Overview, then zoom into an item and back

| Field | Value |
|-------|-------|
| Summary | The overview stays where it is; the camera zooms into one item, its detail appears, and the camera returns to the overview |
| Sub-category | Zoom into an item |
| Labels | `progressive`, `camera`, `recap` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `grow`, `zoom` |
| Options | `reveal`, `return` |
| Elements | `icon-label`, `detail`, `text` |
| Demo | `script:claude-q4-priorities`, `script:q-review`, `fixture:quarterlyReviewStory` |

**Audience sees:** Three priorities in a row. The speaker says "let's look at the first one": the camera glides into the first card, its neighbours fade, and once the camera has landed, two detail cards fade in below it. With "back to the big picture" the camera pulls out and the row is whole again. The audience never loses where the detail sits in the whole.

**Author says:** "Three priorities for Q4, then zoom into the first one." · "Show the teams, then the numbers behind sales, then come back."

**Variants:** Zoom into each item in turn, returning between them; zoom without return when the story continues inside the item; detail as a column beside the item instead of below.

**Avoid:** Zooming more than 4× in one move (the engine clamps it); zooming into every item when only one matters.

**Script sketch:** `start` heading → `grow` row → `zoom` into item 1 with `reveal` and `return`.

### UC-DRILL-006: A card opens into its detail in place

| Field | Value |
|-------|-------|
| Summary | A small overview card grows in place into a large detail card while the others step aside, then shrinks back |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `M2` |
| Gaps | A composite card whose parts re-lay when it grows (M2 nesting), or `swap` of a card for its detail (Later) |

## Move on to an item

### UC-DRILL-002: Overview, then move on to one item and its parts

| Field | Value |
|-------|-------|
| Summary | One item of the overview becomes the header of a new picture, the rest leave, and the item's parts come in below it |
| Sub-category | Move on to an item |
| Labels | `progressive`, `nested`, `connector` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `M1` |
| Verbs | `explain`, `focus` |
| Options | `as: header`, `as: rail`, `mainAt: top`, `layout: below` |
| Elements | `icon-label`, `detail`, `connector` |
| Demo | `script:focus-child` |
| Gaps | Going back to the overview to take the next item needs a `back` verb (Later); today one path goes down only |

**Audience sees:** A platform with three pillars linked below it. "Now let's go into payments": the other pillars scatter outward and their lines retract, and Payments slides up to become the header. Its three parts emerge from it, each with a line. The audience knows they are now *inside* Payments, and the picture has room for its detail at normal reading size.

**Author says:** "A platform has three pillars; move on to the payments pillar and explain its parts."

**Variants:** The item becomes a left rail with the details beside it (DRILL-003); `mode: travel` builds the new picture next to the old one.

**Avoid:** Going more than two levels down without a recap; parts that are not about the focused item.

**Script sketch:** `start` platform → `explain` pillars below → `focus` on Payments `as: header` → `explain` its parts below.

### UC-DRILL-003: Overview, then a rail with details beside it

| Field | Value |
|-------|-------|
| Summary | The chosen item moves to a left rail and its detail cards appear to the right |
| Sub-category | Move on to an item |
| Labels | `progressive`, `layout` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `focus`, `grow`, `explain` |
| Options | `as: rail`, `mode: travel` |
| Elements | `icon-label`, `detail` |
| Demo | `script:focus-child`, `fixture:shrinkRailStory` |

**Audience sees:** "Fraud" shrinks into a tall rail on the left edge; to its right, detail cards come in one by one. The rail keeps the topic visible as a label while the detail is read.

**Author says:** "Move on to fraud and show its three checks beside it."

**Variants:** Rail on the right; header instead of rail when the details are wide.

**Avoid:** A rail for an item whose name is long (it does not fit a narrow rail).

**Script sketch:** `focus` on Fraud `as: rail` → `grow` details in the area right of the rail.

## Return and recap

### UC-DRILL-004: Back to the overview as a summary

| Field | Value |
|-------|-------|
| Summary | After the details, the story returns to the original overview and the speaker sums up |
| Sub-category | Return and recap |
| Labels | `recap`, `camera` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `Later` |
| Verbs | `zoom` |
| Options | `return` |
| Elements | `icon-label` |
| Demo | `fixture:verbsDemoStory` |
| Gaps | `back` verb to return to any earlier key frame (Later); today only `zoom` with `return` comes back, and only right after the zoom. A summary mark per item (tick or one-word takeaway) needs `swap` or a state slot |

**Audience sees:** After three detail sections, the view pulls back to the first overview: the same three cards, in the same places. Each card now carries a one-word takeaway under it, added one per sentence, so the summary is visibly built on what was shown.

**Author says:** "End by coming back to the three pillars and summing up each in one word."

**Variants:** The overview returns smaller, with a takeaway statement above it; only the items that matter get a mark.

**Avoid:** A summary that introduces new items.

### UC-DRILL-005: Agenda revisited between sections

| Field | Value |
|-------|-------|
| Summary | The agenda returns between sections with the done items ticked and the next one highlighted |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Verbs | `zoom` |
| Gaps | `back` to an earlier key frame, `emphasize` for the next item, `swap` for the tick (Later) |

### UC-DRILL-007: Step through items in one place

| Field | Value |
|-------|-------|
| Summary | Items take turns in the same spot, like a carousel, with a small strip showing which one is current |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Low` |
| Complexity | `M` |
| Milestone | `Later` |
| Gaps | `swap` verb and a position indicator element |
