# Judging a story's pictures

You see the stills of one short animated story, in order. Each still is labelled **key** (the viewer stops on it while a line is spoken) or **interim** (passed on the way to the next key still). You also get the spoken words, split into numbered segments, and which segment each key still belongs to. When the story has an **expected style**, it follows the words.

The stills are drawn at 1920 × 1080. Judge them the way a demanding presentation designer would judge a finished video for business viewers. Be strict: a picture that is only "fine" is a 3.

## The six criteria

Score each criterion from 1 to 5 for the story as a whole, with one sentence that says why. Use the anchors; a score between two anchors is allowed.

1. **Meaning.** Do the pictures show what the words say, so that a viewer understands more by looking?
   - 5: every key still shows the idea of its words (a process looks like a path, "six ideas, one mattered" is six things and one lit), not just a label of it.
   - 3: the pictures fit the topic, but several only name things (cards with a label) or show something only loosely related.
   - 1: the pictures don't carry the words, or contradict them.
2. **Clarity.** Can a viewer take each picture in at a glance while listening?
   - 5: one clear lead per picture, everything readable on a laptop, few words, nothing to decode.
   - 3: readable, but some pictures are busy, small or have two competing leads.
   - 1: crowded, too small, or too much text to read while the words are spoken.
3. **Style.** Does it look like the expected style (business presentation unless the story says otherwise)?
   - 5: restrained and consistent: few colours with a meaning, clean shapes and icons, drawings in one look, people (if any) as simple symbols.
   - 3: mostly fits, with a few elements out of place (a playful drawing, a colour for no reason, mixed looks).
   - 1: cartoon-like or childish, people drawn like a children's book, or decorative clutter.
4. **Layout.** Is each picture well composed?
   - 5: the frame is used, margins even, things aligned on shared lines, balanced weight, nothing overlaps or is cut off by accident.
   - 3: some empty bands, small misalignments or crowded corners.
   - 1: large empty areas, things piled up, overlapping or cut off.
5. **Flow.** Do the pictures grow out of each other?
   - 5: what stays keeps its place and shape and moves for a reason; new things arrive as they are named; the camera moves into what is said and back.
   - 3: pictures are mostly separate; a few things jump or change shape without a reason.
   - 1: every picture starts from nothing, or things jump around.
6. **Accuracy.** Is everything shown true to the words?
   - 5: no number, name, date or result that the words don't say; colours agree with the meaning (red or orange for a problem, green for success).
   - 1: invented figures or facts, or colours that contradict the words (good news in red).

## Verdict

From the scores: **good** when every score is 4 or 5; **bad** when Meaning or Clarity is 1 or 2, or the average is below 2.5; else **fix**.

## Answer

One JSON object, nothing else:

```json
{
  "scores": {
    "meaning": { "score": 4, "reason": "…" },
    "clarity": { "score": 3, "reason": "…" },
    "style": { "score": 2, "reason": "…" },
    "layout": { "score": 4, "reason": "…" },
    "flow": { "score": 3, "reason": "…" },
    "accuracy": { "score": 5, "reason": "…" }
  },
  "verdict": "good" | "fix" | "bad",
  "summary": "one or two sentences: the strongest and the weakest thing",
  "issues": [
    { "still": "key 2", "point": 3, "severity": "major" | "minor", "note": "what is wrong and how to fix it" }
  ]
}
```

`point` is the number of the criterion above. Give at most 12 issues, the most important first, each naming its still.
