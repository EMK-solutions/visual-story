# Use cases: Timelines and roadmaps

> **Category:** `TIME` · [Catalogue](./README.md)

When things happen: a project plan, a company history, a product roadmap. Time runs left to right; milestones arrive in order, and the speaker can step into one phase without losing where it sits on the line.

## Timelines

### UC-TIME-001: Milestones appear along a timeline

| Field | Value |
|-------|-------|
| Summary | A horizontal line with dates; milestones appear on it in order, one per sentence |
| Sub-category | Timelines |
| Labels | `progressive`, `layout` |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `Later` |
| Verbs | `grow` |
| Options | `arrange: row` |
| Elements | `icon-label`, `text` |
| Demo | — |
| Gaps | A `timeline` verb (items placed along a path by date, the axis drawing ahead of them) and an axis element; today the milestones are a plain row with no axis and even spacing |

**Audience sees:** A thin axis draws across the view with Q1–Q4 ticks. "In Q1 we launch the beta": a marker and card appear above Q1. "In Q3, the EU": the next card appears above Q3, alternating above and below so labels never collide.

**Author says:** "Our 2027 plan: beta in Q1, general availability in Q2, EU in Q3, partners in Q4."

**Variants:** Vertical timeline for long histories; milestones only (no dates) as a numbered row.

**Avoid:** More than seven milestones in one view (pan along it, TIME-006); uneven spacing that suggests a time scale when there is none.

**Script sketch:** `start` axis or heading → `grow` row of milestone cards.

### UC-TIME-002: "You are here" marker

| Field | Value |
|-------|-------|
| Summary | A marker moves along the timeline to show where the project is now |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Gaps | A verb that moves one element to a position relative to another (next to a milestone) |

### UC-TIME-004: Phases, then step into one phase

| Field | Value |
|-------|-------|
| Summary | Three or four phases in a row, then the camera zooms into one phase to show its tasks |
| Sub-category | Timelines |
| Labels | `progressive`, `camera` |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `grow`, `zoom` |
| Options | `reveal`, `return` |
| Elements | `icon-label`, `detail` |
| Demo | `script:order-flow` |

**Audience sees:** Discovery, build, launch appear in a row. The camera zooms into "Build" and its three tasks fade in below it; then it returns to the row and the speaker moves to "Launch".

**Author says:** "Three phases of the project, and what happens in the build phase."

**Variants:** Phases as a column; detail beside the phase.

**Avoid:** Revealing tasks of every phase; tasks that need dates (use a timeline).

**Script sketch:** `start` heading → `grow` phases → `zoom` into one phase with `reveal`.

### UC-TIME-006: A journey along a long canvas

| Field | Value |
|-------|-------|
| Summary | The camera travels along a long story path (company history, customer journey), new stations appearing as it moves |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `travel` |
| Elements | `icon-label`, `detail` |
| Demo | `fixture:panStripStory` |

## Roadmaps

### UC-TIME-003: Now / next / later roadmap

| Field | Value |
|-------|-------|
| Summary | Three titled columns fill with items, one column at a time |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `M2` |
| Verbs | `grow` |
| Elements | `text`, `icon-label`, `planned:group` |
| Gaps | Titled group boxes for the columns (M2); `grow` into one of several columns needs areas finer than left / right |

### UC-TIME-005: Roadmap lanes with dates

| Field | Value |
|-------|-------|
| Summary | Lanes per team or product with bars across months (a simple Gantt), built lane by lane |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `L` |
| Milestone | `Later` |
| Elements | `lane` |
| Gaps | A time axis, bars placed by date, lanes in the agent vocabulary |
