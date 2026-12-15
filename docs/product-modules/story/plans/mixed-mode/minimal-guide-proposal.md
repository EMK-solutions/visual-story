# Proposal: start from a minimal guide, add presets one at a time

Status: `ToDo` (proposal, waiting for the author's review). Date 2026-12-15.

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
| ML.1 | The author agrees on the levels and on new words for the use cases | ToDo |
| ML.2 | New words for the 24 use cases (archive the old ones) | ToDo |
| ML.3 | `arrange` in the engine, with tests; the L0 guide (`mixed-l0`) | ToDo |
| ML.4 | Run L0 on the 24, as gallery versions; look at the stills; the author reviews | ToDo |
| ML.5 | Each further level, one at a time, kept only if it wins | ToDo |
