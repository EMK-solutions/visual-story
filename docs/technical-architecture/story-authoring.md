# Story authoring

A story plays a project. Authoring is how that project gets written. The player does not read a user's sentence, and it does not read a sequence recipe. It reads stills and transitions.

## From an intention to a picture

```mermaid
flowchart TD
  intent["User intent"]
  agent["AI agent"]
  recipe["Sequence recipe"]
  compile["compileSequence"]
  script["Story script (motion verbs)"]
  compileScript["compileScript"]
  project["Story project"]
  play["Player and export sample stateAt"]

  intent --> agent
  agent -->|"Grow a row or a column, then zoom"| recipe
  recipe --> compile
  compile --> project
  agent -->|"Grow, reshape, drill, travel"| script
  script --> compileScript
  compileScript --> project
  agent -->|"Each object has its own boxes"| project
  project --> play
```

Someone says what they want. "Add a review step to this process." "Stack three points, then zoom the second." A later agent reads that intention. This slice does not include the agent. The compiler only knows the form the agent would fill in.

Whatever path it takes, the agent's output is a **project document** (JSON) that passes `validateProject`. That is the contract. The [Beyond slides demo](../product-modules/story/beyond-slides-demo.md) is one such document, written by hand in exactly that form. Within it the agent picks:

- **scenes** with titles (the parts of the storyline), and **beats** (one sentence each). A speech `durationSeconds` may be left out and is estimated from the words;
- **snapshots**, marking each one `key` (a slide the audience sees in step mode) or `interim` (an in-between step);
- **elements** from the [vocabulary](../product-modules/story/vocabulary-and-theme.md): shapes, `"<set>:<name>"` icons (Lucide, or a `custom:` SVG it draws into `assets.icons`), text, connectors and paths, coloured by tone roles, never hex values;
- **transitions** with a curve and a path, following the camera rules in [competitive analysis §8](../product-summary/competitive-analysis.md#8-canvas-and-continuity-tools).

There are three ways to fill in the boxes.

- **A story script of [motion verbs](../product-modules/story/motion-verbs.md)**, the default for an agent. The script names elements, shapes (`row`, `column`, `grid`, `cycle`) and directions, one verb step per sentence: `grow`, `reshape`, `drill` and `travel`. `compileScript` computes every box and camera window under the §8 camera rules, and names the step that cannot apply.
- **A sequence recipe**, when the intention is a row or a column that grows, with an optional zoom onto one slot. `compileSequence` measures the stills, the beats, the speech holds, and the transitions. The same slot id lasts for the whole story, so a step can slide into a new place instead of being replaced.
- **A story project**, when each object needs its own placement. The agent writes each element's box on each still. The player interpolates those boxes. Gather already works this way: four tokens start in the corners and travel into a row. Each token's path is its own, because the arc is drawn between that token's start and that token's end.

The shared part of a move is the clock. One transition has one duration, one curve (`arrive`, `settle`, `depart`, or `linear`), and one path style (`straight` or `arc`) for every element in that move. Different boxes produce different travel. A drawn road, a different curve per object, or a camera that follows a route, is later work.

The recipe is authoring input. It is not stored on the project, so playback still has one picture. Adding a slot compiles the whole list again, because a centered row gives every earlier slot a new box.

## What the recipe can describe

The form is small.

- A list of slots. Each slot has an id, content, and the line spoken when it arrives.
- A row or a column, inside a stage box, with an item size and a gap.
- `start` keeps earlier slots still. `center` recenters them when a slot joins.
- `one-by-one` is a still per prefix. `together` shows every slot on one still, then the optional zoom.
- `fade` parks a hidden slot on the cell it will occupy. `offstage` parks it outside the stage. The previous still stores that box. A missing box would fade in at the destination, which is the wrong entrance for a slide.
- An optional anchor, a heading or plate that stays on every still and speaks the opening line.
- An optional focus. After the full row or column, each slot gets a still where that slot grows into a focus box. The others dim, or they stay. Those stills are children of the overview. Playback still walks the beats in order. A focus that changes the card's aspect splits an icon and a label into their own boxes, so the icon stays round and the type is set again instead of stretched. That rule is in [Story frame layout](./story-frame-layout.md).

Rows and columns are the limit of this recipe. They are not the limit of a story. Anything else is a project of boxes.

## Where it lives

| Piece | Role |
|-------|------|
| [sequence.ts](../../packages/story-core/src/sequence.ts) | `SequenceRecipe` and `compileSequence` |
| [sequence-demos.ts](../../packages/story-core/src/fixtures/sequence-demos.ts) | Row growth, and a column that then zooms |
| [verbs/](../../packages/story-core/src/verbs/) | Story builder, the motion verbs, `StoryScript` and `compileScript` |
| [verb-demos.ts](../../packages/story-core/src/fixtures/verb-demos.ts) | Quarterly review (a script) and Motion verbs (the builder API) |
| `apps/story` player | Plays those two demos beside the hand-authored stories |
| [Sequence recipe](../product-modules/story/sequence.md) | The feature as a user-facing capability |

`stateAt`, `measureLayout`, and the schema stay as they are. `SCHEMA_VERSION` stays 1. Points, Slide on, and Four cards keep their hand-authored coordinates. The compiled demos show the same intentions for any number of slots.

## Later

The agent, and an editor that edits a script and recompiles, come after the verbs. Next in the engine: per-element stagger and per-object curves inside one move, open-into-detail (a rail copy, a selection ring, and a second column), and content that changes on the same element from still to still. A system that invents a transition by diffing two stills waits until a verb, or an agent, is writing the transitions on purpose.
