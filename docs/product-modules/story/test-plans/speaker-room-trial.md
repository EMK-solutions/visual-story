# Trial: room for a speaker

Status: `Done` (RS P6, 2026-12-23). Plan: [P6](../plans/speaker-room/P6-trial.md), decision: [ADR-015](../../../technical-architecture/adr-015-speaker-layouts.md), module: [Room for a speaker](../speaker-room.md).

## Result

**Passed.** All eight storyboards and both animated drafts came out without faults within the usual three answers (goal: 7 of 8). Nothing that matters lies under a speaker in any key picture. Every change of layout plays without a jump, a gap or a stretched speaker. Four flaws were found and fixed; a repeat of four runs showed the fixes. Total USD 2.10 of the 3.00 allowed.

## Setup

GPT-6.2 Sol (`gpt-6.2-sol`), the real route, theme *Midnight*, style *Business*. Two scripts: `hiring-steps` (7 segments) and `weekly-warehouse-status` (6 segments), each in three scenes. Brief: `apps/story/scripts/briefs/speaker-room-trial.json`, runner `storyboard-round`. No judge model: the lead looked at all 91 key pictures and at the changes of layout in five steps each. Raw results are git-ignored.

## Round 1

| Story | Layout | Answers | Faults per answer | USD | Seconds |
|---|---|---|---|---|---|
| `hiring-beside` | 16:9, speaker left | 2 | 1, 0 | 0.140 | 119 |
| `warehouse-beside` | 16:9, speaker right | 3 | 10, 9, 0 | 0.152 | 153 |
| `hiring-stacked` | 9:16, speaker below | 3 | 19, 11, 0 | 0.260 | 264 |
| `warehouse-stacked` | 9:16, speaker below | 1 | 0 | 0.092 | 75 |
| `hiring-over` | 16:9, bottom left corner | 2 | 3, 0 | 0.185 | 157 |
| `warehouse-over` | 9:16, bottom right corner | 3 | 5, 5, 0 | 0.227 | 195 |
| `hiring-change` | 16:9, speaker left, content only, speaker left | 1 | 0 | 0.117 | 99 |
| `warehouse-change` | 9:16, speaker below, content only, speaker below | 2 | 2, 0 | 0.153 | 126 |
| `hiring-change`, animated | the same | 1 | 0 | 0.089 | 68 |
| `warehouse-change`, animated | the same | 2 | 1, 0 | 0.156 | 128 |

USD 1.57. 54 of the 66 faults were one rule: a hint's `keeps` named a title that had got new words.

**Seen in the pictures.** They are laid out for their room: diagrams go down in 9:16, one picture and a progress line beside a speaker, a figure or a small picture in the free cell next to a corner. Half of a tall picture is enough for the animation, so `stacked` keeps 50% as its default.

## Fixes

| Found | Fix |
|---|---|
| `keeps` names an element not seen on both sides of the move: about six paid answers for nothing | Code takes it out of the hint, no fault. Holds for ordinary 16:9 storyboards too |
| "95%" at the edge of a drawing lost half a digit | Words that reach out a little are shown |
| Round dots became ovals when the picture got wider | A drawing is laid out in the shape of its box |
| Cards came in over a figure that was still fading, in one draft | In a change of layout, what leaves fades first |

The last three hold only for stories with a speaker or in 9:16. The stored answers of round 1, drawn again, show the whole label and round dots.

## Repeat

| Story | Answers, before → after | USD, before → after | Faults left |
|---|---|---|---|
| `warehouse-beside` | 3 → 2 | 0.152 → 0.137 | 0 |
| `hiring-stacked` | 3 → 2 | 0.260 → 0.184 | 0 |
| `warehouse-over` | 3 → 1 | 0.227 → 0.100 | 0 |
| `hiring-change`, animated | 1 → 1 | 0.089 → 0.109 | 0 |

The three storyboards: 9 answers → 5, USD 0.64 → 0.42 (34% less). One run each, so this shows the direction, not an exact share. No `keeps` fault came back. USD 0.53.

## Left open

- **Small words in the drawing of a route, stacked:** in both rounds `hiring-stacked` needed an answer more because the words in its route were 32 high. The check works; a sentence in the guide could save the answer.
- **Words over a line inside a drawing the model made:** in the repeat of `warehouse-over`, "Peak week" stands on the base line of the chart. No check looks for that inside one drawing.
- **The middle of a change is nearly empty** for about a third of a second, because what leaves goes before what comes. It looks calm; whether it should be quicker is a matter of taste.
- **Two scripts, one theme, one model.** Maps and photos beside a speaker were not tried with the model.
- **Buttons of vertical apps** are left as they are ([Not covered](../speaker-room.md#not-covered)).
