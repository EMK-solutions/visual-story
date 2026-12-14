# Use cases: Voice

> **Category:** `VOICE` · [Catalogue](./README.md)

A story today runs on estimated time: each line lasts as long as its words take at 150 words per minute, and there is no sound. These cases are for a story that follows a real voice. The speaker records the story's lines, the words get times, and the pictures, the captions and single items follow them. They are planned for the [voice master plan](../plans/voice-sync/master-plan.md) and ordered by how often a talk needs them. UC-VOICE-004 to 007 belong to the [script-to-draft plan](../plans/script-to-draft/master-plan.md), which starts from a typed script and a generated voice. IDs say nothing about priority. The product manager confirmed UC-VOICE-001 to 003 with their criteria on 2026-12-13, and UC-VOICE-004 to 007 on 2026-12-14. The spoken texts below are in [P0](../plans/voice-sync/P0-use-cases.md#spoken-texts). Acceptance criteria and test data are in [acceptance/voice.md](./acceptance/voice.md).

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

### UC-VOICE-004: A generated voice reads the story

| Field | Value |
|-------|-------|
| Summary | A story without a recording is read by a generated voice, and pictures, captions and items follow it as they follow a person |
| Sub-category | Voice drives the picture |
| Labels | `voice` |
| Proposed | AI, 2026-12-14 |
| Stage | `Defined (PM, 2026-12-14)` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `TS1` |
| Gaps | Built in TS1. The product manager still has to judge the story with its pictures (AC-VOICE-004-4), at the latest in the test round of TS3 |
| Elements | `icon-label`, `text` |
| Demo | — |

**Audience sees:** The story *Local AI Media Library*, with no recording. A clear, natural voice reads it from the first sentence to the last. The pictures start as each sentence starts, the captions show what is said, and the word being said is marked. It looks and sounds like the story read by a person.

**Author says:** "Read my script to me, and let the pictures follow." "I don't have time to record it. Use a voice."

**Variants:** The author records the same script later. The scenes stay, and only the timing changes.

**Avoid:** A voice that says other words than the script; a robot voice that makes the pace of the story hard to judge; a sentence cut in two segments that sounds like two sentences.

### UC-VOICE-005: The speech goes on while the picture stays

| Field | Value |
|-------|-------|
| Summary | A picture appears with its first sentence and stays while the speaker goes on for more sentences |
| Sub-category | Voice drives the picture |
| Labels | `voice`, `icon`, `text` |
| Proposed | AI, 2026-12-14 |
| Stage | `Defined (PM, 2026-12-14)` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `M` |
| Milestone | `TS2` |
| Gaps | Several speech segments for one picture; moves, typing and counting within the first segment; captions never across segments (TS2) |
| Elements | `icon-label`, `text` |
| Demo | — |

**Audience sees:** A picture with a title and an icon appears with the first sentence. The icon is never named. The speaker goes on for two paragraphs, and the picture rests: nothing moves, nothing is added. Only when the speaker moves on to the next topic does the next picture come, a moment before its first words.

**Author says:** "Show the title and the icon, and keep them while I explain it." "Don't change the picture until I get to the next point."

**Variants:** A text is typed or a number counts up in the first sentence, and is complete before the second one starts. Two items named in the first sentence arrive on their words. An item first named in the third sentence does not wait for it.

**Avoid:** A picture that changes with every sentence; an item that appears halfway through the explanation; a picture that stands so still that it feels stuck.

### UC-VOICE-006: A picture grows in steps, with rests in between

| Field | Value |
|-------|-------|
| Summary | Each point comes with its first sentence and stays while the next sentences explain it, then the next point comes |
| Sub-category | Voice drives the picture |
| Labels | `voice`, `progressive` |
| Proposed | AI, 2026-12-14 |
| Stage | `Defined (PM, 2026-12-14)` |
| Engine | `NotYet` |
| Frequency | `High` |
| Complexity | `S` |
| Milestone | `TS2` |
| Gaps | Several speech segments for one step of a picture that grows (TS2) |
| Elements | `card` |
| Demo | — |

**Audience sees:** "Three things made the difference." The first card comes with its sentence and stays while the speaker explains it in two more sentences. Then the second card comes, and so on. Cards that are on screen do not move when the next one arrives. When the third card has been explained, the picture is complete.

**Author says:** "Show one card for each point, and leave it there while I talk about it."

**Avoid:** Cards that all appear at once and give the points away; a card that moves because the next one arrives; no sign of which card the speaker is talking about.

### UC-VOICE-007: One sentence runs from one scene into the next

| Field | Value |
|-------|-------|
| Summary | A sentence starts in one scene and ends in the next, and the camera moves on while it is spoken |
| Sub-category | Voice drives the picture |
| Labels | `voice`, `camera` |
| Proposed | AI, 2026-12-14 |
| Stage | `Defined (PM, 2026-12-14)` |
| Engine | `NotYet` |
| Frequency | `Medium` |
| Complexity | `M` |
| Milestone | `TS2` |
| Gaps | Several speech segments spoken during one camera move; the move starts with the first of them, also in the middle of a sentence (TS2) |
| Elements | `icon-label` |
| Demo | — |

**Audience sees:** "That's why we looked at the shelves first," ends the first scene. "And to see what we found there," is spoken while the camera moves on. "Let's walk through one single order." brings the first picture of the next scene. The voice does not pause at the change, and the move reads as one movement with the sentence.

**Author says:** "Let the camera move while I finish the sentence."

**Variants:** Two segments are spoken during one camera move. The move starts with the first, and the new picture comes with the segment after them.

**Avoid:** A pause in the voice at the scene change; a move that starts only after the sentence has ended; a caption that holds words of two segments. Known limit: in step mode the story stops at the last picture of the first scene, in the middle of the sentence. Playing through is not affected.
