# Proposal: start from a minimal guide, add presets one at a time

Status: `InProgress`. Proposed 2026-12-15; the author chose to join L0 and L1 and to start on 8 use cases with new words.

## Why

In the `mixed-open` prompt, Part A (layouts) is 29.6k characters and Part B (free) is 11.3k: 72 % of the instructions teach presets. Part A also pushes in four ways:

- **A decision tree and a table that map words to layouts.** "steps, process, pipeline" leads to `sequence`, with arrows; "around, hub" leads to `ring`. Scripts that use these words get the preset almost every time.
- **13 worked layouts.** Each fixes its own lines and looks: `ring`, `sequence`, `cycle`, `tree` and `sides` always draw lines or arrows, and "plain lines instead of arrows" is listed as *cannot do yet*.
- **A list of about 90 preferred icons.** The player can draw any Lucide icon (the whole `lucide-react` set), so the list only narrows the choice.
- **Rules for a brief that does not exist.** "brief" appears 18 times. Part A was written for the brief → spec flow of the KL rounds; in mixed mode the model gets only the script. Rules such as "add nothing the brief does not name" and "Scene 1: in a brief" make no sense here.

`status` chips (done, in progress, todo, blocked) are also baked into the items. They answer one kind of script only.

## The levels

Each level is a guide on its own, built from parts, run on the same use cases and compared in the gallery and on the key-frame page. A level is kept only if its pictures are better than those of the level below.

| Level | The model gets | What it adds | Needed? |
|---|---|---|---|
| **L0** | Free scenes only: elements, drawings, icons (any Lucide, or its own), text, boxes, camera, moves. **Plus one helper: `arrange`.** It places elements the model made itself in a `row`, `column`, `grid` or `center`, inside an area the model names. | Code computes even positions and sizes; the model decides everything that is seen. No lines, arrows, looks or statuses come from code. | The base. |
| L1 | + text fitting and the `card` and `stat` kinds as plain options, not defaults | Words that always fit their box, numbers that count | Likely; the model's own text boxes overflow often |
| L2 | + a `connect` helper: a line from A to B with the model's choice of `straight`, `elbow` or `curve`, an arrow head or none, dashed or flowing | Lines that follow their ends when things move | Probably; drawn arrows do not follow moving boxes |
| L3 | + build-up: one key picture whose items arrive one by one, each with its words (code makes the interim steps) | The "4 icons one by one" pattern with no extra key pictures; it also gives *main key snapshots* for the gallery | Yes; a model asked to write every step by hand writes too many key pictures |
| L4 | + camera moves by name (`zoom`, `travel`, `back`) | Zoom into one part and back to the whole | Test it; free scenes already move the camera themselves |
| L5 | + compound layouts (`timeline`, `tree`, `cycle`, `compare`), each with its limits written out | Fast, even diagrams | Only if L0 to L4 draw these worse. Otherwise leave them out |

**L0 for `mixed-open`.** The prompt keeps Part B, the script rules and `arrange`. Part A goes, apart from its camera and timing rules, which move into Part B. Expected length: about 14k characters, against 43.8k now.

`arrange` is new engine work, small and local: it fills the boxes of named elements in one snapshot from a layout and an area:

```jsonc
"arrange": [{ "layout": "row", "ids": ["a", "b", "c"], "area": { "x": 160, "y": 300, "width": 1600, "height": 400 }, "gap": 40 }]
```

Boxes the model writes itself win over it.

## The presets that bake in too much

| Layout | What it forces | Advice |
|---|---|---|
| `sequence` | An arrow between every two steps, one arrow head, steps as cards | Leave it out of L0. Steps are `arrange` row or column plus the model's own marks (drawn chevrons, numbers, lines). L2 brings lines that follow their ends. |
| `ring` | A line from the middle to every item | Leave it out of L0. If it comes back (L5), only without lines, and written as "items on a circle around one in the middle; no lines; draw your own if you need them". |
| `cycle` | Arrows round the circle | Same as `ring`. |
| `tree` | Elbow lines, one level only | Leave it out until L5. An org chart is `arrange` row under one element, with lines from L2. |
| `sides` | Arrows in and out | Leave it out. The model draws the flow. |
| `timeline` | One line, stops on it | Keep it for L5 only, with its limits written out. |

The engine has more than the presets show. The `connector` kind has an arrow head or none, a straight or elbow route, and flowing dashes. A drawing can make any arrow at all. The presets expose one of these choices only.

Every preset that stays gets one line in the guide: **"This layout can only do X. If the picture needs more, write the scene free and draw it yourself."**

## Icons, brief, status

- **Icons.** Drop the preferred list. The guide says: "Use any [Lucide](https://lucide.dev/icons) icon whose name you know, if it fits well. If none fits, draw your own: a `custom:` icon, or a drawing."
- **Brief.** Every "brief" becomes "script", and rules that only fit a brief go. In mixed mode the words are the only input.
- **Status.** Remove `status` from the guide and the spec. A model that needs a chip draws one, or uses the `chip` kind with its own words.

## The words of the use cases

Many use cases were written in the KL rounds to exercise one layout. Their words say what the layout shows ("Cost data goes in. … It produces a suggested price."), so a model picks that layout. The proposal:

1. Keep today's words as an archive (`words-kl.narration.md`).
2. Write new words as a presenter would say them to an audience, with the situation and why it matters, and no layout words. *Draft:* Claude, from the use case's purpose. *Approve:* the author.
3. Run L0 on the new words, then each level, and compare.

## Steps

| Step | What | Status |
|---|---|---|
| ML.1 | The author agrees on the levels and on new words for the use cases (L0 and L1 joined) | Done |
| ML.2 | New words, first for 8 use cases: `apps/story/gallery/use-cases-l0/` (group *Use cases L0 (new words)*); the old words stay in `gallery/use-cases/` | Done for 8 |
| ML.3 | `arrange`, `build` and inline cards for free scenes (`free-arrange.ts`, `free-build.ts`, `free-helpers.ts`); the guide `mixed/l0-guide.md` (variant `l0`; copy in `prompts/mixed-l0.md`) | Done |
| ML.4 | Run L0 on the 8, as gallery versions (`GAL-UCL-01` to `08`); look at the stills; ⏸ the author reviews | InProgress |
| ML.5 | Each further level, one at a time, kept only if it wins | ToDo |

## What was built (ML.3)

- **Building blocks with their limits.** The guide lists each block (text, number, card, icon, shape, chip, line, path, drawing) with what it does and **what it cannot do**, and opens with: before you use one, ask whether it shows what the words mean; if not, make your own.
- **`arrange`** (`free-arrange.ts`): equal cells of an area in a row, column, grid or the middle; each element keeps its proportions (a drawing its own, an icon square, a card its natural size).
- **`build`** (`free-build.ts`): one key snapshot with everything in place, and `steps`, one per segment of its beat. Code writes the in-between pictures as interim snapshots with a beat each, retargets the move into the snapshot to its first step, and adds the moves between steps. Any element can be a step; a card's or group's parts come with it (opacity is multiplied down the tree). `enter`: fade, rise, left, right, grow. `reflow`: arranged elements share the area until the rest arrive.
- **Inline cards** are expanded by the engine's `expandCards`, and every composite's parts get their boxes from `withChildren`, so a card is laid out inside whatever box it is given.
- **No status** in this guide; Lucide icons are open, with "draw your own" when none fits; the word "brief" is gone.

## First round of L0 (ML.4, 2026-12-15)

8 use cases with new words, gpt-6.2-sol: all passed, 4 on the first attempt; $1.39 for drafts, $0.28 for the judge (*fix* for all, 6 to 10 issues). 90 to 390 s per draft.

- **The model drew almost everything:** 82 drawings, 9 texts, 3 numbers; **no card, no `arrange`, no `build`** in any of the 8. One story in 5 scenes (Now, next, later), the others in one.
- **The pictures show the meaning**, not a list: Migration status became lanes from the current cloud to the new one, with a lock for the licence and a barrier for applications; Onboarding a workspace that fills up into a first report; Quarterly results a ring of customers with a gap for those who left.
- **The model invented numbers** the script never says (prices and margins in Pricing engine). After this round the guide says: show no number, name, date or result the script does not say.
- Smaller faults: a 3 % churn in orange (a problem colour for good news).
- **Open question for the next round:** with drawings this strong, are `arrange` and `build` worth keeping? They cost little in the guide; they may matter for stories with many like items, which these 8 lack.

## Round 2 of L0 (2026-12-15)

The author asked for a business style, more `arrange`, fewer elements, no cartoon people, stories that suit plain shapes and icons, an *expected style* per story, and a judge with criteria. 5 stories, gpt-6.2-sol: $0.59 for drafts (one failed run included), $0.30 for the judge (the two round-1 drafts scored again for comparison).

**What changed**
- The guide got a section *Style: a business presentation*: calm, at most about 6 things per picture, shapes and icons first, flat geometric drawings, people as symbols (no faces, hands or clothing), nothing cute. `arrange` is to be used whenever a picture holds several things of one kind.
- **Expected style:** `style` in a gallery pattern, a few words from the author. `mixed-run --group` sends it with the script (the model follows it) and the judge gets it too.
- Three new stories that suit icons and shapes: *Three pricing plans* (`GAL-UCL-09`), *Support team: one week in numbers* (`10`), *How we hire* (`11`). Org chart (`04`) and Feedback loop (`06`) again, with "people as simple symbols" as their style.
- **The judge scores six criteria** from 1 to 5 with a reason each (`gallery/judge-rubric.md`): meaning, clarity, style, layout, flow, accuracy. The verdict follows from them (good: all 4 or more). The gallery shows the scores beside the verdict.

**Results** (judge scores: meaning, clarity, style, layout, flow, accuracy)

| Story | Round 1 | Round 2 | Elements in round 2 |
|---|---|---|---|
| Org chart | 4 4 **2** 4 3 **1** (fix) | 4 4 **5** 4 4 **5** (good) | 5 cards, 8 icons, 1 drawing; `arrange` in 5 pictures |
| Feedback loop | 4 4 **2** 4 4 5 (fix) | 4 4 **5** 4 3 5 (fix) | 7 icons, 5 drawings; `arrange` once |
| Three pricing plans | — | 3 4 5 4 4 5 (fix) | 6 cards; `arrange` in 5 pictures |
| Support week | — | 3 3 5 4 4 **1** (fix) | 4 numbers in a grid with `build` (one per segment) |
| How we hire | — | 3 4 4 4 5 5 (fix) | 5 icons on a line with arrows; `arrange` in 7 pictures |

- **The style rule worked:** no faces anywhere; people are icons in circles. Style went from 2 to 5 for both re-runs.
- **The model now uses the helpers** when the story fits them: `arrange` in all 5, the first `build`, cards for plans and people.
- **Meaning is the weak point now (3):** the plainer pictures name things more than they show them. Round 1 drew more meaning, round 2 is more businesslike: the next round should find the middle (a drawing for the one idea, blocks for the rest).
- **The scores name the fault:** style 2 for "every person is drawn as a character with a face", accuracy 1 for an invented price comparison, and accuracy 1 for a rating of 4.6 shown as 5/5.

**Engine faults found and fixed**
- **A number lost its decimals:** 4.6 was shown as 5, as the guide never named `decimals`. Free scenes now keep the decimals a number is written with (`withStatDecimals`), and the guide names `decimals`.
- **Text cut off with "…" was not a fault:** "Manager call" and a card's caption were cut by their box. A new design fault names a one-line text that needs more than 1.28 × its box (labels needing 1.24 × showed whole, 1.31 × were cut).
- **A card's icon too small was named by its part** ("leo-icon"), which the model never wrote; it failed all three attempts. The fault now names the card and says to make the card or its area larger; the next run passed on the first attempt.
