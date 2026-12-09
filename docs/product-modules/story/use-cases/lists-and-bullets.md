# Use cases: Lists and bullets

> **Category:** `LIST` · [Catalogue](./README.md)

The most common thing in a business presentation is a list: priorities, risks, findings, next steps. On a slide the whole list appears at once and the audience reads ahead of the speaker. Here a list is built **one item per sentence**, and the detail behind an item appears only when the speaker gets to it.

## Plain and icon bullets

### UC-LIST-001: Bullets appear one at a time

| Field | Value |
|-------|-------|
| Summary | A heading, then each bullet joins the list as the speaker says it |
| Sub-category | Plain and icon bullets |
| Labels | `progressive`, `text` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `start`, `grow` |
| Options | `arrange: column`, `enterStyle: rise` |
| Elements | `text` |
| Demo | `fixture:columnZoomStory`, `fixture:pointsStory` |

**Audience sees:** The heading sits at the top ("Three things to remember"). With each sentence one bullet rises into the column below it; the bullets already there slide up a little so the column stays centred. Nothing appears before it is spoken.

**Author says:** "List our three risks, one at a time." · "Three things to remember about onboarding."

**Variants:** A row instead of a column for 2–4 short items; a grid for 4–6 items; items sliding in from the left (`enterFrom: left`).

**Avoid:** More than 6–7 bullets in one view (page them, LIST-008); full sentences as bullets (the speech carries the sentence, the bullet carries the keyword).

**Script sketch:** `start` heading → `grow` column with one line per bullet.

### UC-LIST-002: Icon and text bullets

| Field | Value |
|-------|-------|
| Summary | Each bullet is a small card with an icon and a short label, added one at a time |
| Sub-category | Plain and icon bullets |
| Labels | `progressive`, `icon` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `start`, `grow` |
| Options | `arrange: column`, `arrange: grid` |
| Elements | `icon-label`, `text` |
| Demo | `script:claude-q4-priorities` |

**Audience sees:** Under the heading, a card with an icon and a two-to-four-word label appears for each point ("Hire two engineers" with a people icon). The icon lets the audience recognise the point later, when it comes back in a detail or a recap.

**Author says:** "Our Q4 priorities: hiring, the new billing system, and EU launch."

**Variants:** Icons only first, labels added in a second pass; a row of cards for three to four items; a grid for six.

**Avoid:** Decorative icons that do not mean anything; mixing icon and plain bullets in one list.

**Script sketch:** `start` heading → `grow` column of `icon-label` cards.

### UC-LIST-006: Numbered steps

| Field | Value |
|-------|-------|
| Summary | Steps that must be followed in order, each with a number badge, revealed one by one |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `M2` |
| Verbs | `grow` |
| Elements | `text`, `icon-label` |
| Gaps | A number badge on the card (`card` variant, M2); today the number is part of the text |

### UC-LIST-009: Bullets in two columns or a grid

| Field | Value |
|-------|-------|
| Summary | Six to eight short items arranged in a grid, filled one at a time |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `grow` |
| Elements | `icon-label` |

## Status lists

### UC-LIST-003: Status bullets (state icon, optional flag)

| Field | Value |
|-------|-------|
| Summary | Each bullet shows a state icon (to do, in progress, done) and, when needed, a second flag icon (warning, blocked) next to its text |
| Sub-category | Status lists |
| Labels | `progressive`, `icon`, `status` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `M2` |
| Elements | `icon-label`, `planned:card`, `planned:chip` |
| Demo | — |
| Gaps | A card variant with a state slot and a flag slot (`card` + `chip`/`badge`, M2); a status vocabulary in the theme (tones for done, in progress, blocked); a legend element built from that vocabulary |

**Audience sees:** A project status list builds row by row: a green tick and "Billing migration", an amber half-circle and "EU launch" with a small red warning flag, a grey circle and "Partner API". The state icons line up in one column and the flags in another, so the audience scans status at a glance. A small legend in a corner of the frame explains each state and flag icon; it appears with the first status row, or with the first row that uses a flag.

**Author says:** "Status of the four workstreams: two done, one in progress with a risk, one not started."

**Variants:** With or without the legend (it can be left out when the icons are self-explanatory); legend listing only the states used in this list, or the full vocabulary; group by state (done first); a compact table-like grid; the flag pulses once when it appears. The same list is often used without animation, as a static status page that the author keeps up to date: see UC-LIST-010 (edit a status list in place) and UC-LIST-005 (a status changes during the story).

**Avoid:** Colour as the only signal (keep icon shapes distinct); more than one flag per row.

**Script sketch:** `start` heading → `grow` column of status cards; a flagged row gets its flag in the same beat.

### UC-LIST-005: Status changes in place (checklist ticks off)

| Field | Value |
|-------|-------|
| Summary | A to-do list where items tick to done, one by one, without the list moving; the animated sub-case of status bullets (UC-LIST-003) |
| Proposed | AI, 2026-12-09 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `Later` |
| Gaps | Content that changes on the same element (`swap` verb, or a state slot that switches), Later |

### UC-LIST-010: Edit a status list in place

| Field | Value |
|-------|-------|
| Summary | In static or fine-tuning mode, the author keeps a status list current directly on the frame: change an item's status in two clicks, edit its text, add or remove an item, and the list re-lays itself |
| Sub-category | Status lists |
| Labels | `status`, `editing` |
| Proposed | PM, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `M5` |
| Elements | `planned:card`, `planned:list` |
| Gaps | Status cards and a status vocabulary (UC-LIST-003, M2); editing on the frame in the editor (M5): click the state icon to pick a state from the vocabulary (two clicks), inline text edit, add and remove rows, with the animation beats updated to match. Static use of a story frame without playing it |

**Variants:** The same edits on any status list (UC-LIST-003), including one whose status changes during the story (UC-LIST-005); the legend updates when a state is used for the first time or no longer used.

## Nested lists and pacing

### UC-LIST-004: A bullet expands into sub-bullets

| Field | Value |
|-------|-------|
| Summary | One bullet opens to show its sub-bullets while the other bullets make room, then it closes again |
| Sub-category | Nested lists and pacing |
| Labels | `progressive`, `nested` |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Partial` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `M2` |
| Verbs | `grow`, `explain` |
| Options | `layout: right`, `layout: below` |
| Elements | `icon-label`, `text`, `planned:list` |
| Demo | — |
| Gaps | A `list` element whose rows are children, so sub-bullets insert under their parent and the rows below slide down (M2 nesting); collapse back (`clear` or `recompose`, Later) |

**Audience sees:** Three bullets are on screen. When the speaker reaches the second one, the third slides down and two indented sub-bullets appear under the second, one per sentence. When the speaker moves on, the sub-bullets fold back into their parent and the third bullet slides back up.

**Author says:** "Three findings; for the second one, show the two causes, then move on."

**Variants:** Today: the sub-bullets come out beside the bullet (`explain` with `layout: right`) instead of under it. Sub-bullets as smaller cards in a row under the parent.

**Avoid:** Opening more than one bullet at a time; three levels of nesting.

**Script sketch:** `start` heading → `grow` bullets → `explain` main = bullet 2, children = sub-bullets, `layout: right`.

### UC-LIST-007: Earlier bullets dim as the next one arrives

| Field | Value |
|-------|-------|
| Summary | The bullet being discussed stays bright; the ones already covered fade back |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `Later` |
| Gaps | `emphasize` verb (dim others), Later |

### UC-LIST-008: A long list in pages

| Field | Value |
|-------|-------|
| Summary | A list of ten or more items shown in groups of four, the view moving on to the next group |
| Proposed | AI, 2026-12-09 |
| Stage | `Confirmed (PM, 2026-12-09)` |
| Engine | `Supported` |
| Frequency | `Medium` |
| Complexity | `S` |
| Milestone | `M1` |
| Verbs | `grow`, `travel` |
| Options | `drop` |
| Elements | `icon-label` |
