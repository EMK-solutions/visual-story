# Trial: Freestyle

Status: `Done` (2026-12-28). Decision: [ADR-026](../../../technical-architecture/adr-026-freestyle-and-corrections.md).

Question: which guide gives more animated but clean content when the model decides look and motion itself?

## Setup

The author's script *AI Media Library*, scene 1 (8 segments, about 38 seconds, a speaker on the left), then scene 2 without a speaker. GPT-6.2 Sol, theme Daylight, pace Lively. 15 runs, USD 2.06 in total. One run per case, judged by eye from stills by Claude, so small differences mean little.

## Guides

| Name | What the model gets |
|---|---|
| Style only | Today's guide, with the text of Freestyle as the style |
| Free first | The guide laid over: free pictures, a camera, another example. From round 2 on with a shot plan |
| Bare | Free first, without the sections about areas and panels |
| Places | Free first, and a ground of its own for each place |
| Final | Free first, a calm ground for each place, and rules for faults that came back |

## Runs

| Round | Guide | Mode | Pictures | With a camera | With areas | Answers | Seconds | USD |
|---|---|---|---|---|---|---|---|---|
| 1 | Style only | key frames | 7 | 0 | 7 | 1 | 102 | 0.12 |
| 1 | Free first, no plan | key frames | 8 | 8, almost one size | 0 | 3 | 102 | 0.14 |
| 1 | Bare, no plan | key frames | 8 | 2 | 0 | 3 | 125 | 0.15 |
| 2 | Style only | animated | 8 | 0 | all | 2 | 129 | 0.16 |
| 2 | Free first | key frames | 8 | all | 0 | 1 | 101 | 0.12 |
| 2 | Free first | animated | 8 | all | 0 | 2 | 113 | 0.15 |
| 2 | Bare | animated | 8 | all | 0 | 2 | 124 | 0.15 |
| 3 | Places | animated | 8 | all | 0 | 3 | 120 | 0.13 |
| 3 | Free first, short lines | animated | 13 | all | 0 | 2 | 114 | 0.12 |
| 3 | Places, short lines | key frames | 12 | all | 0 | 1 | 100 | 0.12 |
| 3 | Places, short lines | animated | 13 | all | 0 | 1 | 131 | 0.15 |
| 4 | Final | key frames | 8 | all | 0 | 1 | 95 | 0.12 |
| 4 | Final | animated | 8 | all | 0 | 1 | 96 | 0.12 |
| 4 | Final, short lines | animated | 13 | all | 0 | 2 | 109 | 0.12 |
| 4 | Final, scene 2 | animated | 21 | all | 0 | 2 | 145 | 0.19 |

## What we saw

- **A style text alone does not free the model.** It kept a fixed title and areas in both modes.
- **Taking areas away is not enough.** Without a plan the model drew a fixed window or a menu and changed what is inside it.
- **The shot plan made the difference.** With it every picture had a camera, and the shots differed in size.
- **Bare is not better than Free first.** So areas and panels stay in the guide as tools.
- **A calm ground for each place adds depth.** Without the word "quiet" the model drew slanted bands and grids.
- **The length of the lines sets the pace.** In a film strip of one draft, moves took 1 to 2 seconds and the picture then stood still for up to 8. With 13 short lines in place of 8 segments the picture changed about every 4 seconds. This gave the most motion of all changes.

## Still weak

- Scene 2 has untidy pictures: a label over the face, a line that runs into a word, and one cloud for two services.
- Small words in a search field can stand too high in it.
- A person can still get a drawn face; in scene 2 it is made of flat facets.
- The final guide got one more sentence after round 4 (the largest size of a drawing). It was not run again.

## Next

Let code cut long lines into shorter segments for Freestyle, or let the picture move while a line is spoken. Not decided.
