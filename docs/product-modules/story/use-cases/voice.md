# Use cases: Voice

> **Category:** `VOICE` · [Catalogue](./README.md)

A story today runs on estimated time: each line lasts as long as its words take at 150 words per minute, and there is no sound. These cases are for a story that follows a real voice. The speaker records the story's lines, the words get times, and the pictures, the captions and single items follow them. They are planned for the [voice master plan](../plans/voice-sync/master-plan.md) and ordered by how often a talk needs them. IDs say nothing about priority. All three are `Proposed` and wait for the product manager's confirmation in step VS0.4 of [P0](../plans/voice-sync/P0-use-cases.md). The spoken texts below are in [P0](../plans/voice-sync/P0-use-cases.md#spoken-texts). Acceptance criteria and test data come in step VS0.5, not in this file.

## Voice drives the picture

### UC-VOICE-001: Pictures follow the voice

| Field | Value |
|-------|-------|
| Summary | Each picture starts to move as the speaker starts its line, a pause holds the picture, and another voice on the same story changes only the timing |
| Sub-category | Voice drives the picture |
| Labels | `voice`, `camera` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `L` |
| Milestone | `VS2` |
| Gaps | Optional `Project.voice`; a word matcher; the timeline reads the voice; a media element as the clock in the player (VS2) |
| Demo | — |

**Audience sees:** The story *Getting started*, read by a speaker. "New customers often ask us how long it takes to get started": the question appears as text. "The answer is four steps, and about 15 minutes": "15 min" shows as a big number. "First, sign up with your work email": step 1 of 4 appears, from left to right. "Then connect your data": step 2 follows, with an arrow. "Next, invite your team": step 3. "And then see your first report": step 4. "Let's look at the second step, because that is where people get stuck": the camera zooms into "Connect your data". "You can upload a spreadsheet, or link the tools you already use": two ways appear beside it. "We check the data for you, and tell you if something is missing": a third card, "Checked for you". Then, without words, the camera goes back to the four steps. "That's all it takes: four steps, 15 minutes, and your first report is ready": the four steps, as the speaker ends. Each picture starts as its line starts. When the speaker pauses, the picture holds. With another speaker, or the same one at a slower pace, the pictures and their order are the same and only the times differ.

**Author says:** "Record me reading the story, and let the pictures follow my voice." "I read it again more slowly. Keep the scenes."

**Variants:** A recording of the same text made by text to speech instead of a person (later, see the [roadmap](../roadmap.md#voice)).

**Avoid:** A move that runs past the start of the next line; a picture that starts after its line is already half spoken.

### UC-VOICE-002: Captions follow the voice

| Field | Value |
|-------|-------|
| Summary | The spoken sentence shows below the picture, and the word being said is highlighted |
| Sub-category | Voice drives the picture |
| Labels | `voice`, `text` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `VS2` |
| Gaps | A caption for any time `t`, with the current word marked; a captions view in the player (VS2) |
| Demo | — |

**Audience sees:** The story *Getting started*. While the speaker says "The answer is four steps, and about 15 minutes", that sentence shows below the picture. "The" is highlighted as it is said, then "answer", and so on to "minutes". In the silence between two lines no word is highlighted. Then "First, sign up with your work email" replaces it, with "First," highlighted.

**Author says:** "Show what I say as captions, with the current word marked."

**Avoid:** A caption with more than about twelve words; a caption that mixes two lines; text that jumps as the highlight moves.

### UC-VOICE-003: Items appear as they are named

| Field | Value |
|-------|-------|
| Summary | In one sentence that names several items, each item arrives on its own word |
| Sub-category | Voice drives the picture |
| Labels | `voice`, `progressive` |
| Proposed | AI, 2026-12-13 |
| Stage | `Proposed` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `VS3` |
| Gaps | A time window per entering element, set by the word that names it (VS3) |
| Demo | — |

**Audience sees:** The story *Payments first*. "Payments come first this quarter": the word "Payments" is on screen. "The work covers checkout, refunds and fraud, and a few smaller topics": four cards arrive in this one line. Checkout arrives as "checkout" is said, Refunds as "refunds" is said, Fraud as "fraud" is said. Invoices is never named, so it arrives with the end of the line. "Checkout gets the most time, because every customer sees it": the same picture stays.

**Author says:** "When I say checkout, refunds and fraud, show each card as I say it."

**Avoid:** A card that arrives before its word; a card that is never named and is still not on screen by the end of the line.
