# Use cases: Numbers and data

> **Category:** `DATA` · [Catalogue](./README.md)

Business presentations run on numbers: revenue, growth, conversion, headcount. A number lands harder when it counts up as it is said, and a chart is easier to read when its parts arrive in the order the speaker explains them.

## Big numbers

### UC-DATA-001: A big number counts up

| Field | Value |
|-------|-------|
| Summary | One headline number counts up from zero to its value while the speaker says it, with a short label under it |
| Sub-category | Big numbers |
| Labels | `data` |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `M2` |
| Elements | `planned:stat` |
| Demo | — |
| Gaps | `stat` element and `count` verb (tween `ElementState.value`, M2) |

**Audience sees:** An empty centre; "This year we reached" ... the number counts from 0 to 2.4M in about a second and settles, "active users" fades in under it. The count ends exactly when the speaker says the number.

**Author says:** "Open with our headline: 2.4 million active users."

**Variants:** With a delta badge ("+38%") that pops in after the count; a number that counts *down* (costs cut).

**Avoid:** Counting several numbers at the same time; counting a number that is not round enough to read while it moves (show precise values after it settles).

**Script sketch:** `start` with the stat at 0 → `count` to the value.

### UC-DATA-002: A row of KPIs

| Field | Value |
|-------|-------|
| Summary | Three or four key figures appear in a row, each counting up when it is named |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `M2` |
| Verbs | `grow` |
| Elements | `icon-label`, `planned:stat` |
| Gaps | The figures are labels today; `stat` and `count` (M2) |

### UC-DATA-005: Progress toward a target

| Field | Value |
|-------|-------|
| Summary | A bar or ring fills to the current value against a target line |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Gaps | A progress widget driven by an animated value |

## Charts

### UC-DATA-003: Bars grow one by one

| Field | Value |
|-------|-------|
| Summary | A bar chart where each bar grows from the axis as the speaker names its category |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `L` |
| Milestone | `Later` |
| Gaps | A chart widget with per-bar values, or shapes that grow from an edge |

### UC-DATA-004: Zoom into a chart

| Field | Value |
|-------|-------|
| Summary | The camera zooms into one part of a chart and the numbers behind it appear |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Verbs | `zoom` |
| Elements | `icon`, `icon-label` |
| Demo | `fixture:verbsDemoStory`, `script:q-review` |
| Gaps | The "chart" is an icon today; a chart widget is needed |

### UC-DATA-006: A total broken into its parts

| Field | Value |
|-------|-------|
| Summary | A total is shown, then splits into the parts that make it up, each with its share |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `M2` |
| Verbs | `explain` |
| Elements | `icon-label`, `planned:stat` |
| Gaps | `stat` values (M2); parts sized by share need a widget |
