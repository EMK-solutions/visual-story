# Use cases: Voice

> **Category:** `VOICE` · [Catalogue](./README.md)

A story today runs on estimated time: each line lasts as long as its words take at 150 words per minute, and there is no sound. These cases are for a story that follows a real voice. The speaker records the story's lines, the words get times, and the pictures, the captions and single items follow them. They are planned for the [voice master plan](../plans/voice-sync/master-plan.md) and ordered by how often a talk needs them. IDs say nothing about priority. The product manager confirmed all three, and accepted their criteria, on 2026-12-13. The spoken texts below are in [P0](../plans/voice-sync/P0-use-cases.md#spoken-texts). Acceptance criteria and test data are in [acceptance/voice.md](./acceptance/voice.md).

## Voice drives the picture

### UC-VOICE-001: Pictures follow the voice

| Field | Value |
|-------|-------|
| Summary | Each picture starts to move as the speaker starts its line, a pause holds the picture, and another voice on the same story changes only the timing |
| Sub-category | Voice drives the picture |
| Labels | `voice`, `icon`, `layout`, `camera` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `L` |
| Milestone | `VS2` |
| Gaps | Optional `Project.voice`; a word matcher; the timeline reads the voice; a media element as the clock in the player (VS2) |
| Elements | `icon-label`, `text`, `connector` |
| Demo | `script:uc-voice-001` |

**Audience sees:** The story *Local AI Media Library*, read by a speaker. "Can local AI power your photo and video library?": a big photo icon and a big video icon appear, one by one. "Can your PC do what Google Photos and Apple Photos do, while keeping your data fully private?": a question mark, about twice as big, arrives between them. "Find a photo or video by describing it in plain language": a big search icon with its label below. Each of the next lines brings its own big icon, for faces, similar images, invoices, speech and "And more", and the icon before it gets smaller and joins a row at the top. "That's the challenge I took on a few months ago, as a proof of concept": the six icons move into a ring around the title "Local AI Media Library", and their labels disappear. "It wasn't as easy as I thought,": the icons fade back a little. "but it worked!": a big green check mark pops in. Then, without words, lines run from the title to the icons. "Let's start with face detection and recognition": the camera zooms into the face icon. Each picture starts as its line starts. When the speaker pauses, the picture holds. With another speaker, or the same one at a slower pace, the pictures and their order are the same and only the times differ.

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
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `VS2` |
| Gaps | A caption for any time `t`, with the current word marked; the player's captions, which show the whole line today, show parts of it with the mark (VS2) |
| Elements | `planned:caption` |
| Demo | `script:uc-voice-001` |

**Audience sees:** The story *Local AI Media Library*. While the speaker says "Transcribe speech to text, and then search it", that sentence shows below the picture. "Transcribe" is highlighted as it is said, then "speech", and so on to "it". In the silence between two lines no word is highlighted. Then "And even more" replaces it, with "And" highlighted. A long line, such as the second one, shows in parts, one after another.

**Author says:** "Show what I say as captions, with the current word marked."

**Avoid:** A caption with more than about twelve words; a caption that mixes two lines; text that jumps as the highlight moves.

### UC-VOICE-003: Items appear as they are named

| Field | Value |
|-------|-------|
| Summary | In one sentence that names several items, each item arrives on its own word |
| Sub-category | Voice drives the picture |
| Labels | `voice`, `progressive` |
| Proposed | AI, 2026-12-13 |
| Stage | `Defined (PM, 2026-12-13)` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `VS3` |
| Gaps | A time window per entering element, set by the word that names it (VS3) |
| Elements | `card` |
| Demo | `script:uc-voice-003` |

**Audience sees:** The story *Payments first*. "Payments come first this quarter": the word "Payments" is on screen. "The work covers checkout, refunds and fraud, and a few smaller topics": four cards arrive in this one line. Checkout arrives as "checkout" is said, Refunds as "refunds" is said, Fraud as "fraud" is said. Invoices is never named, so it arrives with the end of the line. "Checkout gets the most time, because every customer sees it": the same picture stays.

**Author says:** "When I say checkout, refunds and fraud, show each card as I say it."

**Avoid:** A card that arrives well before its word, so that it gives the next point away; a card that is never named and is still not on screen by the end of the line.
