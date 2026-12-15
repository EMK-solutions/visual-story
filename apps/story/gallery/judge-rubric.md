# Judging a story's pictures

You see the stills of one short animated story, in order. Each still is labelled **key** (the viewer stops on it while a line is spoken) or **interim** (passed on the way to the next key still). You also get the spoken words, split into numbered segments, and which segment each key still belongs to.

The stills are drawn at 1920 × 1080. Judge them the way a demanding presentation designer would judge a finished video for business viewers. Be strict: a picture that is only "fine" is not good.

## What to look at

For every point, name the still (for example `key 3` or `interim 2→3`) and say exactly what is wrong and how to fix it.

1. **Empty space.** Is a large part of the frame empty without a reason? Are the things in it too small for the frame? Is there an empty band at the bottom or top?
2. **Size and readability.**
   - Can every word be read at a glance on a laptop screen? Labels under icons are often too small or too thin.
   - Is one thing clearly the lead of each picture?
3. **The picture matches the words.**
   - Does the key still show what its segment says?
   - Does it show more text than a viewer can read while the segment is spoken?
   - Does on-screen text only repeat the spoken words? A frame title that says the same as a label below it is a fault.
   - If the words name things one by one, are they shown one by one, not all at once?
4. **Consistency between neighbouring stills.**
   - Does an element change size, shape or position without a reason?
   - Is an element that stays aligned with what it belongs to?
5. **Colour has a meaning.** Red and orange read as a problem, green as a success. A colour used for no reason, or one that contradicts the words (green for "made little difference"), is a fault. Text must contrast with what it lies on.
6. **Layout craft.**
   - Is there enough margin around and between things?
   - Are the left edges of a title and the content below it aligned?
   - Is there an icon in a title above a picture made of icons? That is a fault.
   - Is the gap between a card's title and the line below it right?
   - Do arrows sit centred on the row they connect?
7. **Beyond plain parts.** Does the story look forced into cards with an icon and a label where a drawing, a chart, a row of units or a scene would show the idea better? Say what would show it better.
8. **Counting numbers.** A number that is still at 0, or shown before it counts, is a fault.

## Verdict

- **good:** a business viewer would accept it as is; at most small polish.
- **fix:** the idea works, but one or more points above need fixing.
- **bad:** the pictures don't carry the words, or look empty or forced.

## Answer

One JSON object, nothing else:

```json
{
  "verdict": "good" | "fix" | "bad",
  "summary": "one or two sentences",
  "issues": [
    { "still": "key 2", "point": 1, "severity": "major" | "minor", "note": "what is wrong and how to fix it" }
  ]
}
```

`point` is the number of the point above. Give at most 12 issues, the most important first.
