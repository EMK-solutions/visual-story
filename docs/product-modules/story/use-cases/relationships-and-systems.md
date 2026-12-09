# Use cases: Relationships and systems

> **Category:** `REL` · [Catalogue](./README.md)

How things connect: what feeds what, what depends on what, what causes what. The lines are the message, so they draw as beats of their own, after the things they connect are in place.

## Inputs and outputs

### UC-REL-004: Ecosystem map

| Field | Value |
|-------|-------|
| Summary | Our product in the middle and the partners, channels and customers around it |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `explain` |
| Elements | `icon-label`, `connector` |
| Demo | `script:explain-layouts` |

### UC-REL-005: Inputs, system, outputs

| Field | Value |
|-------|-------|
| Summary | A system in the middle; inputs slide in from the left and connect to it, then outputs come out on the right |
| Sub-category | Inputs and outputs |
| Labels | `connector`, `layout` |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `explain` |
| Options | `layout: sides`, `enterFrom: left` |
| Elements | `icon-label`, `connector` |
| Demo | `script:explain-layouts` |

**Audience sees:** "The pricing engine" in the centre. Its inputs (costs, demand, competitors) slide in from the left edge of the view into a column and link to it; then the outputs (price list, alerts) emerge on its right side.

**Author says:** "Show what goes into the pricing engine and what comes out."

**Variants:** Inputs above and outputs below (`ends`); all inputs at once with `together`.

**Avoid:** More than four on each side; mixing inputs and outputs on one side.

**Script sketch:** `start` system → `explain` children on both sides, `layout: sides`, inputs `enterFrom: left`.

## Links and causes

### UC-REL-001: Connections drawn one by one

| Field | Value |
|-------|-------|
| Summary | Elements are already on screen; the speaker draws each link between two of them as its own beat |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `Later` |
| Elements | `connector` |
| Demo | `fixture:drawLinkStory` |
| Gaps | A `connect` verb; today a connector draws automatically when its second end appears |

### UC-REL-002: Dependencies between work items

| Field | Value |
|-------|-------|
| Summary | Work items with arrows showing what must finish first; a blocked item is highlighted |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Verbs | `grow` |
| Elements | `icon-label`, `connector` |
| Gaps | `connect` and `emphasize` verbs; elbow connectors (M2) |

### UC-REL-003: Cause and effect chain

| Field | Value |
|-------|-------|
| Summary | One cause leads to an effect, which leads to the next, each arrow drawing as the speaker explains it |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `grow` |
| Elements | `icon-label`, `connector` |
