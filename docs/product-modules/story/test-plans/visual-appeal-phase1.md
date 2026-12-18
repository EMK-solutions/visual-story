# Why the drafts look plain: Phase 1

> **Status:** `Done` (the author judged the three warehouse versions on 2026-12-15, see [The author's verdict](#the-authors-verdict); the demo sorting is still open). Date: 2026-12-14. Standard: [visual-standard.md](../visual-standard.md).

## The author's verdict

Given on 2026-12-15, after watching the three warehouse versions. **It overrules my scores where they disagree.**

| Version | My score | The author |
|---|---|---|
| Gold, hand-made | 15 | Looks great |
| Sol's draft | 3 | Still basic, but **much better** than the spec-only version: big icons and cards fill the frame, without empty space or too much text |
| Spec only, hand-made | 10 | **The worst of the three** |

What the author saw in the spec-only version:

- **Too empty:** key pictures 3 and 4, and the interim pictures before picture 4, show few small things in a large empty frame.
- **Arrows from the centre:** a main item in the middle with arrows out to its parts (`ring` with `main`) does not look good. It is rarely the right picture, and it needs work anyway. It is not the main focus now.
- **Good:** picture 5, the three items in a row with arrows, is clear and simple. Only the arrow ends need a fix.
- **Counting numbers:** a number that counts up shows its zero for a long time first. Better not to show the zero at all before the quick count.

**What this changes in the findings below:**

1. **My scorecard weighs motion far too much against the stills.** I gave the spec-only version 10 points for carrying things over and zooming. That motion came at the cost of empty pictures, and the author prefers full, plain pictures. A sum of points can't be trusted as long as one judge sets them. The next rounds compare two versions side by side instead ([next rounds](../plans/visual-appeal/next-rounds.md)).
2. **"The guide holds the motion back" is still true, but lifting the brakes alone makes it worse.** The layouts that carry and zoom (`ring`, `center` with one small item, a zoom into one item) draw small things in a large frame. So the look of those layouts has to be fixed **before or together with** a guide that asks for them.
3. **Not every story needs to move as much as the gold version.** How much a story moves should be a choice: see *Motion style* in [next rounds](../plans/visual-appeal/next-rounds.md#motion-style).

Everything to fix that this round found is in one list: [to fix](../plans/visual-appeal/to-fix.md).

## Answer (before the author's verdict)

**There are two causes, and they need two fixes.**

1. **The motion is plain because of our guide.** The spec format can do much more than `gpt-6.2-sol` asks of it. I rewrote the warehouse draft by hand *in the same format*: changes that carry or transform something went from 0% to 56%, and the score from 3 to 10 of 16.
2. **The pictures are plain because of the format and the look.** Sol often asks for the largest size, but the largest icon we draw fills 3% of the frame. My rewrite still shows small icons on a dark, empty frame. The hand-made gold version (15 of 16) needs things no spec can ask for: a place with a route through it, amounts shown as units, and a number that changes.

**Recommendation: go on with Phase 2 (a better guide).** It is cheap and fixes the larger part of the gap. Don't expect it to fix the stills; that is Phase 4. [Three changes to the plan](#recommendation) follow from what I found.

## Scores

Points per line of the [scorecard](../visual-standard.md#the-scorecard). I gave them all myself, knowing which story was which, and I also made the gold version.

| Story | 1 Leads | 2 Grows | 3 Camera | 4 Shape | 5 Changes | 6 Pace | 7 Stills | 8 Meaning | Sum |
|---|---|---|---|---|---|---|---|---|---|
| **Reference films** (5) | | | | | | | | | **11 to 16** |
| **Gold warehouse** (hand-made) | 2 | 2 | 2 | 2 | 2 | 2 | 1 | 2 | **15** |
| **Warehouse, spec only** (hand-made) | 2 | 2 | 1 | 1 | 1 | 1 | 0 | 2 | **10** |
| Sol: quarter review (`lpt`) | 1 | 0 | 1 | 0 | 0 | 1 | 1 | 2 | **6** |
| Sol: local AI, first draft (`2d6`) | 2 | 0 | 1 | 0 | 0 | 0 | 0 | 2 | **5** |
| Sol: warehouse (`via`) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | **3** |
| Sol: first weeks (`c92`) | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 2 | **3** |
| Sol: local AI, media library (`utg`) | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 2 | **3** |

The weakest film has 11 points and the best draft 6, so the scorecard tells good from plain. Sol never adds a meaningless effect (line 8), because it adds hardly any effect.

## What the counts say

`run-briefs variety` on the same stories:

| Story | Key pictures | Carry or transform | Camera | Replace | Pictures where one thing leads | Frame filled (median) |
|---|---|---|---|---|---|---|
| Professional data videos ([Tang et al.](https://ar5iv.labs.arxiv.org/html/2009.05233)) | – | 23% carry, 20% transform | 15% | 53% | – | – |
| Gold warehouse | 15 | 93% | 57% | 7% | 12 of 15 | 57% |
| Warehouse, spec only | 8 | 56% | 11% | 44% | 5 of 8 | 45% |
| Sol: warehouse | 8 | 0% | 0% | 100% | 4 of 8 | 34% |
| Sol: quarter review | 10 | 11% | 11% | 89% | 5 of 10 | 36% |
| Sol: first weeks | 9 | 0% | 0% | 100% | 3 of 9 | 23% |
| Sol: local AI, media library | 6 | 0% | 0% | 100% | 1 of 6 | 38% |
| Sol: local AI, first draft | 6 | 0% | 0% | 100% | 4 of 6 | 21% |

**Sol clears the stage almost every time.** It has five stories here from four scripts, as one script was drafted twice. A sixth run (`6p5`) has no story: its answer was not valid JSON.

**Sol's one zoom in the warehouse can't be seen.** It zooms into "Shelves", which already stands alone in the middle, so the camera moves by less than 1%.

**Checked by hand:**

- **Sol's warehouse:** 12 held pictures give 11 changes: 5 replace, 3 build up, 3 only add a caption. The report says the same.
- **Beyond slides:** 10 held pictures give 9 changes, all carried, and one return. The report says the same.

## What each level can do

| Need | Engine | Story script | Spec | Guide | Sol | Gap |
|---|---|---|---|---|---|---|
| `row`, `center`, `column`, `grid`, `compare` | yes | yes | yes | yes | used | none |
| `ring`, `cycle`, `sequence`, `timeline`, `tree`, `sides`, `sidebar`, `columns` | yes | yes | yes | by the words of a brief | never | not chosen |
| Keep an item by listing it again | yes | yes | yes | one half-sentence for scripts | once in five stories | held back |
| `zoom into` | yes | yes | yes | "only when the brief asks"; allowed for scripts | rarely | held back |
| `back` | yes | yes | yes | the same | never | held back |
| `move on` | yes | yes | yes | "only when the brief asks"; not named for scripts | never | held back |
| Spotlight (`others: dim`), `bigger` | yes | yes | yes | described, no script example | never | not chosen |
| `reveal: typing` | yes | yes | yes | described | never | not chosen |
| Size `hero` and `large` | yes | yes | yes | described | often | none, but see *icon and text sizes* |
| Colour with a meaning (`tone`) | yes | yes | yes | "`null` for almost everything" | never | held back |
| Parts come out of a main item | yes | yes | only with `main` and lines (`ring`, `tree`) | not said | never | partly |
| Lines drawn on a beat of their own | yes | yes | only if the picture brings nothing else | not said | never | partly |
| **A number that changes (400 → 40)** | yes | `count` | no | – | – | **can't be said** |
| **A card that opens into its parts** | yes | `decompose`, `recompose` | no; it can fill in place | – | – | **can't be said** |
| **Entrance, exit, speed, curved path** | yes | yes | no | – | – | **can't be said** |
| **`explain`, `focus`, `grow`, `reshape`, `regroup`, `boxes`** | yes | yes | no; a layout gives a similar still | – | – | **can't be said** |
| **Maps and all map verbs** | yes | yes | no | – | – | **can't be said** |
| **A place with a route through it** | yes | no | no | "use the closest layout" | – | **can't be said** |
| **Amounts as units (90 parcels), blocks that become shelves** | yes | no; it takes a project of free boxes | no | – | – | **can't be said** |
| **A changing number without a white card** | **no** | – | – | – | – | **engine** |
| **Icon and text sizes that fill a frame** | **no** | – | – | – | – | **look** |
| **Line width and colour, a colour that changes** | **no** | – | – | – | – | **engine** |

Where this stands in code:

- **Verbs:** `from-spec.ts` writes only `place`, `zoom`, `travel` and `back`.
- **Numbers:** I tried "400 m" and then "40 m" with the same caption. The compiler makes two elements and swaps them.
- **Parts:** `entries` in `place.ts` lets items pop out of `main` when there are lines.
- **Lines:** `lineTiming` in `place.ts` gives them the whole move when nothing else changes.

**How large one item is, alone in the middle of the frame** (measured on a compiled spec):

| `size` | Number on a card | Text | Icon of `icon-top` |
|---|---|---|---|
| `normal` | 26% of the frame | 6% | 2% |
| `large` | 35% | 8% | 2% |
| `hero` | 46% | 10% | 3% |

So a picture of one icon stays empty whatever the model asks for.

**Two claims in the plan were too strict:** parts that come out of their parent, and lines on their own beat. Both can be asked for in part.

**The lines in the guide that hold back** ([storyboard-spec-guide.md](../storyboard-spec-guide.md)):

- "Use a `via` only when the brief asks for one."
- "`tone` is `null` for almost everything."
- "Add nothing the brief does not name." This is right for briefs. A speech script names no picture at all.
- The script section has one example, without a camera move.

## The gold version

**What "made by hand" means.** The gold version runs entirely on our engine: the project format, the timeline (`resolveTimeline`, `stateAt`), the camera, easing, timing windows per element, lines that draw themselves (`path`, `draw`), a number that counts (`value`, `counting`), and the player's `Stage`. Only the **authoring layers** were skipped. No spec, no story script and no verb laid it out: I wrote the box (x, y, width, height, opacity) of every element in every one of its 25 pictures, the camera of each, and the timing of the moves (`fixtures/gold-warehouse.ts`, about 350 lines).

What is missing, so that a spec or a script could produce it:

| Missing | Today |
|---|---|
| Amounts as units: one icon for 10 parcels, in a grid | Only by placing 90 boxes by hand |
| One element becoming another: an hour block turning into a shelf | A verb can carry an element, not change its kind or look into another's |
| A place with a route: a hall, stops on the way, a line that grows from stop to stop, a walker | Only `path` and `lane` placed by hand; no layout or verb for it |
| A number that changes from one value to another (400 → 40) | The engine can (`count` in a script); a spec can't say it |
| Numbers that stand freely on the stage, without a white card | A `stat` is always on a card; gold uses plain text, which can't count |


It speaks the words of `script-warehouse`, unchanged (a test checks this). What it does that the draft does not:

1. **An amount you can see.** One parcel becomes 90; one box stands for 10 parcels.
2. **Hours become shelves.** The five hours of searching are five blocks, and the blocks turn into the five shelves.
3. **One place.** The route runs from the door past the lamp and the cable, up the stairs and back.
4. **The number changes.** 400 m counts down to 40 m while the items move together and the route shrinks to a tenth.

It is a project with boxes placed by hand (`fixtures/gold-warehouse.ts`), not a script. **No model could write it in today's formats.**

**What is still weak in it:** the number sits on a white card, because the engine draws every counting number so. It has no voice; the times are estimates.

## Demo sorting (proposal)

22 of our demos by the same scorecard. *Keep* means: may be shown to a model as an example. *Rework* and *drop* say nothing about the demo as a test of a feature; nothing gets deleted.

| Demo | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | Sum | Proposal | Why |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `kl3-10-back-saas-whole` | 2 | 2 | 2 | 2 | 1 | 1 | 2 | 2 | 14 | **Keep** | Goes into a part and comes back; fills the frame |
| `map-world-to-canton` | 2 | 2 | 2 | 2 | 1 | 1 | 1 | 2 | 13 | **Keep** | One journey in and out again |
| `uc-map-010` | 2 | 2 | 1 | 2 | 1 | 1 | 1 | 2 | 12 | **Keep** | One map, countries light up as they are named |
| Beyond slides | 0 | 2 | 2 | 2 | 1 | 1 | 1 | 2 | 11 | **Keep** | Everything grows out of what was there |
| Launch review (`chapters-rail`) | 2 | 2 | 1 | 1 | 1 | 1 | 1 | 2 | 11 | **Keep** | A chapter becomes the side rail |
| `map-photo` | 2 | 2 | 2 | 2 | 1 | 1 | 1 | 1 | 12 | Rework | A chain of feature tests, no story |
| Verbs demo | 2 | 2 | 2 | 1 | 1 | 1 | 0 | 1 | 10 | Rework | Good motion, 8% of the frame filled |
| `c01-media-library` | 1 | 2 | 1 | 1 | 1 | 1 | 1 | 2 | 10 | Rework | Sound build-up, small things |
| `c02-departments-org` | 0 | 2 | 1 | 2 | 1 | 1 | 1 | 2 | 10 | Rework | Clear shape, nothing leads |
| `kl3-04-zoom-sidebar-biology` | 0 | 2 | 1 | 2 | 1 | 1 | 1 | 2 | 10 | Rework | Good idea, no way back |
| `uc-data-001` | 2 | 2 | 1 | 0 | 2 | 1 | 0 | 2 | 10 | Rework | A number that counts, very small |
| Quarterly review | 1 | 2 | 2 | 1 | 0 | 1 | 0 | 2 | 9 | Rework | Good camera, empty stills |
| `kl4-11-keep-pro-bright` | 1 | 2 | 1 | 1 | 1 | 1 | 0 | 2 | 9 | Rework | A clear spotlight, small cards |
| `kl5-16-cycle-feedback` | 0 | 2 | 1 | 2 | 0 | 1 | 1 | 2 | 9 | Rework | The right shape, nothing happens in it |
| `uc-struct-006` | 0 | 2 | 1 | 1 | 2 | 1 | 0 | 2 | 9 | Rework | A card that opens, small |
| Gather | 0 | 2 | 1 | 1 | 1 | 0 | 1 | 1 | 7 | Rework | A nice move without a story |
| Follow the route | 2 | 2 | 1 | 2 | 0 | 0 | 0 | 1 | 8 | Drop | Shows one technique |
| Branch | 0 | 2 | 1 | 2 | 0 | 0 | 1 | 1 | 7 | Drop | Shows one technique |
| `kl5-08-compare-old-new` | 0 | 2 | 1 | 1 | 0 | 0 | 1 | 2 | 7 | Drop | A table of text |
| Camera moves | 0 | 2 | 1 | 1 | 0 | 1 | 0 | 1 | 6 | Drop | Shows one technique |
| `c05-quarterly-kpis` | 1 | 0 | 1 | 0 | 0 | 0 | 1 | 2 | 5 | Drop | Even rows of numbers |
| `uc-voice-006` | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 2 | 4 | Drop | An even row of small icons; its point is the voice |

**Our demos share the weakness of the drafts:** only one gets 2 points for its stills. So the look is a matter of the product, not of the model.

I looked at the demos as stills next to each other and read their counts. I did not watch each one from start to end.

## Recommendation (before the author's verdict)

Replaced by [next rounds](../plans/visual-appeal/next-rounds.md). Kept for the record:


By the plan's rule, *held back* leads to Phase 2 and *can't be said* to Phase 4. Both are true here, for different lines of the scorecard:

| Lines | Gap | Fixed by |
|---|---|---|
| 1 Leads, 2 Grows, 3 Camera, partly 4 Shape and 6 Pace | Not chosen or held back | Phase 2, the guide |
| 5 Changes, 7 Stills, the rest of 4 Shape | Can't be said, or the engine's look | Phase 4 |

**Phase 2 next, with three changes:**

1. **The example for the guide is the spec-only warehouse, not the gold one.** The gold version can't be written as a spec, so a model can't learn the format from it.
2. **Leave out arm D** (Sol writes a full story script). It was meant to show whether the format is the ceiling. The gold version has answered that: yes, and for the place, the route and the units the story script is no way around it either. This saves 8 of 56 answers.
3. **Expect about 7 to 10 points, not more.** I reached 10 by hand with this format. The pass mark of 3 points more than today can stay.

**For Phase 4, the order I would choose:**

1. Larger icons and texts at `large` and `hero`. This is a change in code only, and it would show in every draft without asking a model. It could even come before Phase 2.
2. A number without a card, and a number that changes. Both fit nearly every business script.
3. A card that opens into its parts.
4. A place with a route, and amounts as units. The strongest effect in the gold version, and the most work.

## Limits

- **One script** has a gold version. Whether the others gain as much is open.
- **`variety` does not see everything.** It leaves out titles, lines that draw themselves and countries that rise. A zoom from one map into the next counts as *replace*, so I judged line 2 of the maps by reading. A lone small card counts as *leads*.
- **The films were seen without sound.**
- **Motion faults:** the gold version has 217, nearly all of them parcels that pass each other on the way to their places.

## How to look at it

Start the app with `pnpm dev:story`, or on another port with `pnpm --filter @visual-flow/story exec next dev --port 3011`.

| What | Where |
|---|---|
| Gold version | Start page, *Combined patterns* (was *Storylines*), **Warehouse (gold, hand-made)**, then *Play* |
| Spec-only version | `/lab?script=warehouse-spec-only` |
| Sol's draft | `/lab?script=script-warehouse`, where the author's local files are |

## Open

- [ ] The author compares the gold version with Sol's draft: clearly better?
- [ ] The author confirms or changes the demo sorting.
