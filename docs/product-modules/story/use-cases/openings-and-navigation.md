# Use cases: Openings and navigation

> **Category:** `NAV` · [Catalogue](./README.md)

How a presentation starts, moves between its parts and ends. On one continuous canvas, a chapter change is a move to new space, and coming back to an earlier picture is a real return, so the audience always knows where they are in the story.

## Openings

### UC-NAV-001: Open on the title or goal

| Field | Value |
|-------|-------|
| Summary | The story opens on one statement (the goal or the question) that later elements gather around |
| Sub-category | Openings |
| Labels | `text` |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `start` |
| Elements | `text`, `icon`, `icon-label` |
| Demo | `fixture:beyondSlidesStory`, `fixture:quarterlyReviewStory` |

**Audience sees:** An empty canvas, then one statement settles in the centre: "Grow revenue 20% in 2027". It stays on screen, or moves to a corner, as the parts of the story arrive around it.

**Author says:** "Open on our goal for next year."

**Variants:** An icon with the goal; a question to answer by the end (NAV-005).

**Avoid:** An opening with several elements at once; a title that is only the presentation's name.

**Script sketch:** `start` with one element.

### UC-NAV-002: Agenda

| Field | Value |
|-------|-------|
| Summary | The sections of the talk appear as a list of chapter cards before the first one starts |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `grow` |
| Elements | `icon-label`, `chapter` |
| Demo | `fixture:chaptersStory` |

### UC-NAV-005: Question hook

| Field | Value |
|-------|-------|
| Summary | The story opens with a question; the answer arrives at the end in the same place |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Partial` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `Later` |
| Verbs | `start` |
| Elements | `text` |
| Gaps | `back` to the opening picture and `swap` of the question for the answer |

### UC-NAV-007: Speaker or team introduction

| Field | Value |
|-------|-------|
| Summary | Faces and names of the people presenting or involved, appearing one at a time |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M2` |
| Elements | `planned:avatar` |
| Gaps | `avatar` and `image` elements (M2) |

## Moving between parts

### UC-NAV-003: Chapter change to new space

| Field | Value |
|-------|-------|
| Summary | The camera travels to empty canvas next to the current picture for the next chapter, keeping what must stay visible |
| Sub-category | Moving between parts |
| Labels | `camera` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `travel` |
| Options | `to: right`, `keep`, `drop` |
| Elements | `icon-label`, `text` |
| Demo | `fixture:verbsDemoStory`, `script:q-review` |

**Audience sees:** "Now let's talk about the team": the view pans right to fresh space and the new elements rise in there. The goal from the first chapter comes along at the edge (`keep`), so the link between chapters stays visible. Elements that are done leave (`drop`).

**Author says:** "Now move on to the team, keeping the goal in view."

**Variants:** Travel down for a sub-topic; a chapter title card first, then the content.

**Avoid:** Travelling for every beat (save it for chapter changes); keeping so much that the new view is crowded.

**Script sketch:** `travel` `to: right`, `keep` the goal, new group in `enter`.

### UC-NAV-004: Return to the overview

| Field | Value |
|-------|-------|
| Summary | After a chapter, the story goes back to the overview picture it left, so the audience sees where the next chapter fits |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `Later` |
| Verbs | `zoom` |
| Gaps | `back` verb to any earlier key frame (Later); today only a `zoom` `return` comes back |

## Closing

### UC-NAV-006: Closing call to action

| Field | Value |
|-------|-------|
| Summary | The story ends on what the audience should do next: one action, or a short list of a few actions appearing one at a time, with the goal still in view |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `travel`, `grow` |
| Elements | `text`, `icon-label` |
