# Use cases: Comparison

> **Category:** `COMP` · [Catalogue](./README.md)

Choosing between things: options, before and after, us and the competition. The audience needs to see the two sides **at the same time**, aligned so matching points sit side by side, and built point by point so each difference is explained.

## Side by side

### UC-COMP-001: Two columns, point by point

| Field | Value |
|-------|-------|
| Summary | Two headings side by side; matching points appear in pairs, one row per sentence |
| Sub-category | Side by side |
| Labels | `progressive`, `layout` |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `Later` |
| Verbs | `start`, `grow` |
| Options | `area: left`, `area: right` |
| Elements | `text`, `icon-label` |
| Demo | — |
| Gaps | A `compare` verb that keeps rows aligned across the two columns and adds a pair per beat; today two `grow` steps fill each column separately |

**Audience sees:** "Build" on the left, "Buy" on the right. "Cost": a card appears under each heading at the same height. "Time to market": the next pair. The audience reads across each row.

**Author says:** "Compare building our own billing with buying one, on cost, time and control."

**Variants:** Today: fill the left column, then the right one (two `grow` steps with `area`). A verdict row at the end, highlighted.

**Avoid:** Unmatched points (a row with only one side); more than five rows.

**Script sketch:** `start` two headings → `grow` left items `area: left` → `grow` right items `area: right`.

### UC-COMP-003: Pros and cons

| Field | Value |
|-------|-------|
| Summary | Pros on one side, cons on the other, each with its own icon |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `Later` |
| Verbs | `grow` |
| Elements | `icon-label` |
| Gaps | Same as COMP-001: aligned columns (`compare`) |

### UC-COMP-004: Options against criteria

| Field | Value |
|-------|-------|
| Summary | Three options scored against four criteria, filled one criterion at a time |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `Later` |
| Gaps | A table or matrix element with cells that appear and change |

## Change over time

### UC-COMP-002: Before and after

| Field | Value |
|-------|-------|
| Summary | The current state is shown, then it transforms into the future state in the same place |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `Later` |
| Verbs | `reshape` |
| Elements | `icon-label` |
| Demo | `fixture:shrinkRailSwapStory` |
| Gaps | `swap` verb (replace an element in the same box); today only a re-arrangement of the same elements (`reshape`) or a hand-built swap |

### UC-COMP-005: Us versus them

| Field | Value |
|-------|-------|
| Summary | Our product and competitors in a row; ours is highlighted on each point where we win |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Gaps | `emphasize` verb and aligned comparison rows |
