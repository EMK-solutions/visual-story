# Use cases: Emphasis and focus

> **Category:** `EMPH` · [Catalogue](./README.md)

Pointing at what matters right now: one item among many, a part of a picture, the one sentence to remember. Emphasis works only if the rest of the picture stays, so the audience sees *what* is highlighted *within* the whole.

## Highlight

### UC-EMPH-001: Highlight one, dim the others

| Field | Value |
|-------|-------|
| Summary | Everything stays in place; the item being discussed stays bright and the others fade back |
| Sub-category | Highlight |
| Labels | `layout` |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `Later` |
| Elements | `icon-label` |
| Demo | — |
| Gaps | `emphasize` verb (dim others, optional scale-up of the one), Later. The engine can already interpolate opacity; only the verb is missing |

**Audience sees:** Four teams on a ring. "Sales had the hardest quarter": the other three fade to a third of their strength, Sales grows slightly. "Now marketing": Sales fades back and Marketing comes forward. When the speaker steps back, all four return to full strength.

**Author says:** "Go through the four teams, highlighting each one as I talk about it."

**Variants:** Highlight with an outline instead of a size change; highlight two items to compare them.

**Avoid:** Dimming so much that the context is lost; highlighting without a sentence that says why.

**Script sketch:** after the group is on screen, `emphasize` one member per line, then `emphasize` none.

### UC-EMPH-002: Spotlight on a part

| Field | Value |
|-------|-------|
| Summary | The camera zooms in on one part of the picture; the neighbours fade; detail appears |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `zoom` |
| Elements | `icon-label`, `detail` |
| Demo | `fixture:verbsDemoStory` |

### UC-EMPH-004: Callout on a part

| Field | Value |
|-------|-------|
| Summary | A short note with a pointer line appears next to one element and leaves when the speaker moves on |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Gaps | A callout element placed relative to another element, and an exit when the next beat starts (`clear`) |

## Messages

### UC-EMPH-003: The one takeaway

| Field | Value |
|-------|-------|
| Summary | A single statement fills the view, alone, so the audience remembers it |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `start`, `travel` |
| Elements | `text` |
| Demo | `fixture:beyondSlidesStory` |

### UC-EMPH-005: Quote with attribution

| Field | Value |
|-------|-------|
| Summary | A customer or expert quote appears, then its author |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Low` |
| Complexity | `S` |
| Milestone | `M2` |
| Elements | `planned:quote` |
| Gaps | `quote` element (M2) |
