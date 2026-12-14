# Acceptance criteria: Voice

> **Category:** `VOICE` · [Catalogue](../README.md) · use cases in [`voice.md`](../voice.md) · shared criteria in [`common.md`](./common.md)

One section per case, in priority order. Each row is answered yes or no. *auto* rows are tested without a browser or sound, on what `story-core` computes from a test transcript: the timeline, the picture at a moment (`stateAt`) and the caption at a moment. Everything that needs eyes and ears is *eye*, judged with a real recording.

The line numbers are those of the [spoken texts](../../plans/voice-sync/P0-use-cases.md#spoken-texts). Rows that start with "Variant" are tested with small test scripts built inside the test.

## Terms used in the criteria

The product manager accepted these values with the criteria on 2026-12-13 (step VS0.6). Later the same day (VS2) they added the variant without a pause before line 12, and the words outside the script in the criterion on unmarked words. VS3 added the last criterion of UC-VOICE-003 with their choice that items wait for their word only when one line names two or more new items of the same kind (option A). A later phase may change a number only by changing it here first.

| Term | Meaning in the criteria |
|---|---|
| Line starts, line ends | The `start` of the line's first word and the `end` of its last word in the data set. Words with `line` null do not count |
| Move | The change from one picture to the next, the camera included |
| Recording length | The length of the sound. For a data set, which has no sound: the end of the last word plus 1 s |
| Item starts | The first moment at which the item's `opacity` is above 0 |
| Fully visible | `opacity` is 1 |
| Caption | The text below the picture at a moment, taken from the story's line, not from the transcript |
| Segment starts, segment ends | The start of its first word and the end of its last word |
| Nothing changes | Every element has the same box and opacity in `stateAt`, and the camera window is the same |

The shared criterion "No silence over 2.5 s" is checked on the story without a voice. A speaker may pause for as long as they like, and `voice-pauses` does.

### UC-VOICE-001

Use case: [Pictures follow the voice](../voice.md#uc-voice-001-pictures-follow-the-voice) · Data: `voice-clean-read`, `voice-pauses`

| ID | Criterion | Check |
|---|---|---|
| AC-VOICE-001-1 | With each data set, every line is found, and every word is matched to the line given in the data set; "analyse" counts as "analyze" | auto |
| AC-VOICE-001-2 | With each data set, the move into the picture of each line from 2 to 12 starts 0 to 0.3 s before the line starts | auto |
| AC-VOICE-001-3 | Every move ends before the next move starts, also after the shortest lines ("Find similar images.", "And even more.") | auto |
| AC-VOICE-001-4 | The picture without words (lines run from the title to the icons) starts 0 to 0.5 s after line 11 ends and is complete before the move of line 12 starts | auto |
| AC-VOICE-001-5 | In `voice-pauses`, the picture does not change during the 2 s before the first word, nor during the first 3.5 s of the pause between lines 6 and 7 | auto |
| AC-VOICE-001-6 | The story is as long as the recording, tolerance 0.05 s | auto |
| AC-VOICE-001-7 | With `voice-clean-read` and `voice-pauses`, the pictures, their order and every element's box in every still are identical; only times differ | auto |
| AC-VOICE-001-8 | When the voice is removed, the timeline equals that of the story before it had a voice | auto |
| AC-VOICE-001-9 | Variant: one line is not spoken. The other lines still start on their words, the missing line keeps its place in between, and it is reported | auto |
| AC-VOICE-001-10 | Variant: a sentence that is not in the story is spoken between two lines. The lines after it still start on their words | auto |
| AC-VOICE-001-11 | With a real recording, pictures and voice feel in sync from the first line to the last | eye |
| AC-VOICE-001-12 | They are still in sync after pausing and after jumping to another place | eye |
| AC-VOICE-001-13 | The zoom into the face icon reads as following "Let's start with face detection", neither early nor late | eye |
| AC-VOICE-001-14 | A second recording at a slower pace needs no manual change to feel in sync | eye |
| AC-VOICE-001-15 | Variant: the speaker makes no pause after line 11. The picture without words still shows and is complete before the move of line 12 starts, and lines 11 and 12 still start on their words | auto |

### UC-VOICE-002

Use case: [Captions follow the voice](../voice.md#uc-voice-002-captions-follow-the-voice) · Data: `voice-clean-read`, `voice-pauses`

| ID | Criterion | Check |
|---|---|---|
| AC-VOICE-002-1 | At the middle of every matched word, the caption holds that word and marks it, and no other word | auto |
| AC-VOICE-002-2 | In a silence of more than 0.3 s, and while a word outside the script ("um") is spoken, no word is marked | auto |
| AC-VOICE-002-3 | A caption has at most 12 words and never holds words of two lines | auto |
| AC-VOICE-002-4 | The captions of one line, joined in order, give the line as it is written in the story ("analyze", not "analyse") | auto |
| AC-VOICE-002-5 | "um" and the repeated "then" in `voice-pauses` never show in a caption | auto |
| AC-VOICE-002-6 | No caption shows before the first line starts | auto |
| AC-VOICE-002-7 | Captions are readable and do not cover the picture | eye |
| AC-VOICE-002-8 | The text does not jump or re-wrap while the mark moves from word to word | eye |
| AC-VOICE-002-9 | Long lines break at places where a reader would pause | eye |

### UC-VOICE-003

Use case: [Items appear as they are named](../voice.md#uc-voice-003-items-appear-as-they-are-named) · Data: `voice-quick-list`, `voice-clean-read`

| ID | Criterion | Check |
|---|---|---|
| AC-VOICE-003-1 | Checkout, Refunds and Fraud each start 0 to 0.3 s before their own word starts | auto |
| AC-VOICE-003-2 | "refund" in the transcript brings the card *Refunds* | auto |
| AC-VOICE-003-3 | The cards start in the order they are spoken | auto |
| AC-VOICE-003-4 | Each named card is fully visible at most 0.6 s after its word starts | auto |
| AC-VOICE-003-5 | Invoices, which is never named, starts after Fraud and is fully visible when line 2 ends | auto |
| AC-VOICE-003-6 | No card moves to another place once it has appeared, and the camera stands still during line 2 | auto |
| AC-VOICE-003-7 | Line 3 names Checkout again: nothing appears or moves | auto |
| AC-VOICE-003-8 | Variant: the same four cards in a line that names none of them arrive as they do in UC-VOICE-001, together with the line | auto |
| AC-VOICE-003-9 | With a real recording, each card reads as "named, then shown", also when the names come quickly | eye |
| AC-VOICE-003-10 | The card that is never named does not look like a mistake | eye |
| AC-VOICE-003-11 | An item that is alone in its line does not wait for its word. In line 4 of *Local AI Media Library*, read as `voice-clean-read`, the face icon is fully visible at most 1 s after the line starts, and before "recognize" is said | auto |

### UC-VOICE-004

Use case: [A generated voice reads the story](../voice.md#uc-voice-004-a-generated-voice-reads-the-story) · Data: `voice-clean-read`

`TS1`.

| ID | Criterion | Check |
|---|---|---|
| AC-VOICE-004-1 | A voice marked as generated gives the same timeline and captions as a recording with the same words and times | auto |
| AC-VOICE-004-2 | The voice says the script word for word | eye |
| AC-VOICE-004-3 | It sounds natural enough to judge the pace of the story, also where a sentence is cut into two segments | eye |
| AC-VOICE-004-4 | Pictures and voice feel in sync from the first segment to the last | eye |

### UC-VOICE-005

Use case: [The speech goes on while the picture stays](../voice.md#uc-voice-005-the-speech-goes-on-while-the-picture-stays) · Data: `voice-still-picture`, `voice-quick-list`

`TS2`. The icon is never named.

| ID | Criterion | Check |
|---|---|---|
| AC-VOICE-005-1 | Everything in the picture is fully visible before its second segment starts, also items that are not named | auto |
| AC-VOICE-005-2 | From then until its last segment ends, nothing changes. Ambient motion (the flowing dashes of a connector, the slow drift of a photo in a country) may go on | auto |
| AC-VOICE-005-3 | The next picture starts 0 to 0.3 s before its own first segment | auto |
| AC-VOICE-005-4 | Step mode stops once for the picture, at the end of its last segment | auto |
| AC-VOICE-005-5 | A caption never holds words of two segments | auto |
| AC-VOICE-005-6 | Criteria 1, 2, 4 and 5 also hold on estimated time, without a voice | auto |
| AC-VOICE-005-7 | Variant: a typed text or a counting number is complete before the second segment starts | auto |
| AC-VOICE-005-8 | Variant: two items named in the first segment still arrive on their words | auto |
| AC-VOICE-005-9 | Variant: an item first named in the third segment does not wait for it | auto |
| AC-VOICE-005-10 | The still picture feels calm, not stuck | eye |

### UC-VOICE-006

Use case: [A picture grows in steps, with rests in between](../voice.md#uc-voice-006-a-picture-grows-in-steps-with-rests-in-between) · Data: `voice-still-picture`

`TS2`.

| ID | Criterion | Check |
|---|---|---|
| AC-VOICE-006-1 | Each new item arrives during the first segment of its own step | auto |
| AC-VOICE-006-2 | During the other segments of a step nothing changes. Ambient motion (the flowing dashes of a connector, the slow drift of a photo in a country) may go on | auto |
| AC-VOICE-006-3 | Items that are on screen do not move when the next one arrives | auto |
| AC-VOICE-006-4 | Step mode stops once, when the whole picture is there | auto |
| AC-VOICE-006-5 | It is clear which item the speaker is talking about | eye |

### UC-VOICE-007

Use case: [One sentence runs from one scene into the next](../voice.md#uc-voice-007-one-sentence-runs-from-one-scene-into-the-next) · Data: `voice-across-scenes`

`TS2`.

| ID | Criterion | Check |
|---|---|---|
| AC-VOICE-007-1 | The move into the next scene starts with its first segment, 0 to 0.3 s before its first word, also in the middle of a sentence | auto |
| AC-VOICE-007-2 | Segments spoken during a camera move each have their own time, and all their words are in the captions | auto |
| AC-VOICE-007-3 | Variant: two segments are spoken during one camera move. The move starts with the first, and the new picture comes with the segment after them | auto |
| AC-VOICE-007-4 | The voice does not pause at the scene change | eye |
| AC-VOICE-007-5 | The transition reads as one movement with the sentence | eye |

Known limit: in step mode the story stops at the last picture of the first scene, in the middle of the sentence.
