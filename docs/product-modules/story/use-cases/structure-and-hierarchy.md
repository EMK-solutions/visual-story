# Use cases: Structure and hierarchy

> **Category:** `STRUCT` · [Catalogue](./README.md)

What something is made of: a product and its modules, a team and its roles, a strategy and its pillars. The audience sees the main item first and the parts arrive around it, so the structure is understood as a whole and not as a list.

## A main item and its parts

### UC-STRUCT-001: A main item and its parts

| Field | Value |
|-------|-------|
| Summary | The main item is shown first; its parts emerge from it one by one, each linked back to it |
| Sub-category | A main item and its parts |
| Labels | `nested`, `connector`, `layout`, `progressive` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `start`, `explain` |
| Options | `layout: below`, `layout: right`, `mainAt: left`, `together` |
| Elements | `icon-label`, `detail`, `connector` |
| Demo | `script:explain-layouts`, `script:focus-child` |

**Audience sees:** "Our platform" sits alone. As the speaker names each part, a card pops out of the platform and settles below it, a line drawing from the platform to the card after it lands. With `mainAt: left` the platform first slides to the left edge and the parts form a column on the right.

**Author says:** "Show what the platform is made of: payments, identity and reporting."

**Variants:** Parts below (row), right (column), on both sides, all at once (`together`) for a quick structure.

**Avoid:** More than five parts on one main item; parts that are not on the same level.

**Script sketch:** `start` main item → `explain` children, `layout: below`, one line per child.

### UC-STRUCT-002: Hub and spoke

| Field | Value |
|-------|-------|
| Summary | A central item with its satellites on a ring around it |
| Sub-category | A main item and its parts |
| Labels | `layout`, `connector` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `explain`, `reshape` |
| Options | `layout: around`, `into: cycle`, `around` |
| Elements | `icon`, `icon-label`, `connector` |
| Demo | `script:explain-layouts`, `fixture:quarterlyReviewStory` |

**Audience sees:** The customer in the middle; the teams that serve them appear around it on a ring, each linked to the centre. Or a row of teams that were already shown re-forms into a ring around the goal, on arcs, to show they all serve it.

**Author says:** "Put the customer in the middle and show the four teams around them." · "Show that these three teams all feed the goal."

**Variants:** `explain` around for new satellites; `reshape` into a cycle for elements already on screen.

**Avoid:** More than eight satellites; satellites with long labels on a small ring.

**Script sketch:** `start` hub → `explain` satellites `layout: around`.

### UC-STRUCT-007: Peek inside one part

| Field | Value |
|-------|-------|
| Summary | The camera zooms into one part of a structure to show what is inside, then returns |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `zoom` |
| Elements | `icon-label`, `detail` |
| Demo | `fixture:verbsDemoStory` |

## Layers and trees

### UC-STRUCT-003: Layers stacked bottom-up

| Field | Value |
|-------|-------|
| Summary | A stack (infrastructure, platform, apps) built from the bottom layer up |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `Later` |
| Verbs | `grow` |
| Elements | `shape`, `icon-label` |
| Gaps | `grow` adds members at the end of the column; building upward needs a prepend option |

### UC-STRUCT-004: Tree or org chart

| Field | Value |
|-------|-------|
| Summary | A root, its children in a row below, then one child's own children, with elbow lines |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `Later` |
| Demo | `script:uc-struct-004` |
| Verbs | `explain`, `focus` |
| Elements | `card`, `connector` |
| Gaps | Elbow lines exist (M2c); a multi-level tree in one picture needs a tree layout (today the second level comes after `focus`) |

## Containers and composites

### UC-STRUCT-005: A titled container holding groups

| Field | Value |
|-------|-------|
| Summary | Boxes with a title ("Frontend", "Backend") that hold their cards and move as one |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M2` |
| Labels | `nested`, `layout` |
| Verbs | `start`, `grow`, `connect`, `reshape` |
| Elements | `group`, `text`, `icon-label`, `connector` |
| Demo | `script:uc-struct-005` |

Flow of the demo: Frontend and Backend open as empty titled boxes of one size; their parts appear one per sentence (Frontend first); a `connect` beat draws the lines between them; `reshape` with `area: top` lifts both boxes to free the bottom; Operations appears empty there, then its two parts appear side by side (`layout: row`).

### UC-STRUCT-006: A card's icon becomes the header

| Field | Value |
|-------|-------|
| Summary | Moving into one card, its icon and title fly out and grow into the header while the rest of the card goes away |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M2` |
| Labels | `nested`, `icon` |
| Verbs | `decompose`, `recompose`, `grow` |
| Elements | `card` |
| Demo | `script:uc-struct-006` |
