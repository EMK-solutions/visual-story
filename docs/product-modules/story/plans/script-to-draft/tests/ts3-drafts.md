# TS3: test round of the drafts

Date: 2026-12-14 · Master plan: [master-plan.md](../master-plan.md) · Model: `gpt-6.2-sol` ([why](./ts3-model-choice.md)) · Set: `set-20261214-173015`

**Result: accepted by the product manager after one round.** The guide was not changed. There was one answer for all drafts, with no remarks per script or per criterion.

| Script | Attempts | Scenes | Key frames | Interim frames | Longest still picture | Shortest step | Faults | Cost |
|---|---|---|---|---|---|---|---|---|
| Photo library, first draft | 1 | 4 | 6 | 4 | 6.3 s | 2.0 s | 0 | $0.04 |
| Photo library, second draft | 2 | 3 | 6 | 4 | 6.3 s | 2.0 s | 0 | $0.08 |
| `script-first-weeks` | 2 | 3 | 9 | 1 | 7.6 s | 1.8 s | 0 | $0.10 |
| `script-quarter-review` | 1 | 5 | 10 | 1 | 5.3 s | 1.7 s | 1 | $0.05 |
| `script-warehouse` | 1 | 3 | 8 | 4 | 5.4 s | 1.5 s | 0 | $0.05 |

All five speak the words of their script, every segment once and in order, with times from a generated voice. The costs are those of the model, without the voice. The numbers come from `run-briefs report`.

The photo library was tested with the product manager's own version of the text, under the name `script-local-ai-library`. `script-media-library` itself was not drafted in this round.

## Criteria for the eye

| Criterion | Answer |
|---|---|
| AC-TXT-002-5 Scenes change where the topic changes | No separate answer |
| AC-TXT-002-6 Each picture fits what is said | No separate answer. One note on a draft: "change icon" |
| AC-TXT-002-7 Nothing rushed, nothing stuck | No separate answer |
| AC-TXT-002-8 A good enough start to keep working on | **Accepted** for the drafts as a whole |

## What to change by hand

Input for the fine-tuning plan. One entry so far, so the order of that plan still has to come from the product manager:

1. Change the icon of an item (photo library, last picture).

## Found on the way

- `script-quarter-review`: 2.5 s without a word before picture 3.1, at 17.9 s. The only fault in the report; not looked into.
- A generated voice can say its last sentence twice. Fixed before this round (TS3.4d, TS3.fix2).
- A try with the local model `qwen3.5:9b` on `script-warehouse` gave no story: its third answer was still not valid JSON. The script and the story before it stayed.

## Not done in this round

- The comparison of the photo library with the demo `uc-voice-001`, and the same draft with the product manager's own recording.
- The criteria for the eye of UC-VOICE-004 to 007. They stay open in [acceptance/voice.md](../../../use-cases/acceptance/voice.md).
