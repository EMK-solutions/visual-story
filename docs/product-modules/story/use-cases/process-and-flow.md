# Use cases: Process and flow

> **Category:** `FLOW` · [Catalogue](./README.md)

How something happens: a request goes through approval, an order reaches the customer, a ticket escalates. The steps arrive in the order they happen and the arrows draw after each step lands, so the audience follows the flow instead of decoding a finished diagram.

## Linear processes

### UC-FLOW-001: Steps with arrows, one at a time

| Field | Value |
|-------|-------|
| Summary | A process grows step by step; an arrow draws from each step to the next once both are on screen |
| Sub-category | Linear processes |
| Labels | `progressive`, `connector` |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `start`, `grow`, `zoom` |
| Options | `arrange: row` |
| Elements | `icon-label`, `connector` |
| Demo | `script:order-flow`, `fixture:rowGrowthStory` |

**Audience sees:** "It starts with a request": one card. "Then someone reviews it": a second card rises to its right and an arrow draws between them. And so on until the flow is complete. Optionally the camera then zooms into one step to show what happens inside it.

**Author says:** "Explain how an order gets to the customer, and what happens in shipping."

**Variants:** A column for a top-down flow; a zoom into one step (DRILL-001); a flowing (dashed) arrow for material that keeps moving (FLOW-002).

**Avoid:** More than six steps in one row (split into phases); arrows that do not mean "then".

**Script sketch:** `start` first step → `grow` row with the other steps (connectors declared between neighbours) → optional `zoom` into one step.

### UC-FLOW-002: A pipeline with things flowing through it

| Field | Value |
|-------|-------|
| Summary | Stages linked by lines whose dashes keep moving, to show a continuous stream |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `grow` |
| Elements | `icon-label`, `connector` |
| Demo | `fixture:flowLinkStory` |

### UC-FLOW-007: Follow one item along the route

| Field | Value |
|-------|-------|
| Summary | The camera follows one parcel or ticket along the path through each stage |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `Low` |
| Complexity | `M` |
| Milestone | `Later` |
| Elements | `path` |
| Demo | `fixture:followRouteStory` |
| Gaps | Hand-built fixture only; no verb moves a marker along a route |

## Branches and loops

### UC-FLOW-003: A decision that branches

| Field | Value |
|-------|-------|
| Summary | A flow reaches a decision and splits into two paths, each followed in turn |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Verbs | `explain` |
| Elements | `icon-label`, `connector` |
| Demo | `fixture:branchStory` |
| Gaps | A branch layout and elbow connectors (M2); the fixture is hand-built |

### UC-FLOW-005: A cycle

| Field | Value |
|-------|-------|
| Summary | Steps that repeat form a loop, with arrows going round |
| Sub-category | Branches and loops |
| Labels | `layout`, `connector` |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `grow`, `reshape` |
| Options | `into: cycle`, `around`, `path: arc` |
| Elements | `icon-label`, `connector` |
| Demo | `fixture:verbsDemoStory`, `script:q-review` |

**Audience sees:** Build, measure, learn appear in a row as they are named. Then the speaker says "and it never stops": the three cards travel on arcs into a ring, and the arrows close the loop.

**Author says:** "Show our build-measure-learn loop."

**Variants:** Around a hub (the goal in the middle); straight into a ring without the row first.

**Avoid:** A cycle of more than six steps; using a cycle for a process that ends.

**Script sketch:** `start` heading → `grow` row → `reshape` `into: cycle`.

### UC-FLOW-008: Escalation path

| Field | Value |
|-------|-------|
| Summary | A normal flow, then a side path that only some cases take (escalation to engineering) |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `M2` |
| Verbs | `grow`, `reshape`, `zoom` |
| Elements | `icon-label`, `connector` |
| Demo | `script:qwen-support-ticket` |
| Gaps | Elbow connectors for the side path; placing the detour next to one step needs `explain` from a step plus elbows |

## Multi-party processes

### UC-FLOW-004: Funnel

| Field | Value |
|-------|-------|
| Summary | Stages that narrow (visitors, sign-ups, customers), each with its number |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Gaps | A funnel widget or shrinking-band shapes, and `stat` values (M2) |

### UC-FLOW-006: Swimlanes: who does what

| Field | Value |
|-------|-------|
| Summary | Lanes for each team; steps appear in their team's lane as the process moves along |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `Later` |
| Elements | `lane`, `connector` |
| Demo | `fixture:lanesStory` |
| Gaps | Lanes are not in the agent's vocabulary and no verb places a step in a lane |
