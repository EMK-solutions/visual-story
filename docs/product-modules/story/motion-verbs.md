# Feature: Motion verbs

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

Motion verbs are the vocabulary an authoring agent uses to write a story without coordinates. A verb is one thing the audience **sees happen while one sentence is spoken**: a list grows, a diagram reshapes, the camera dives into a part, or the camera travels to new canvas. The agent names elements, shapes and directions. The engine computes every box and camera window, following the camera rules in [competitive analysis §8](../../product-summary/competitive-analysis.md#8-canvas-and-continuity-tools): 16:9, no rotation, and at most 4× zoom per move.

The agent writes a **story script**. `compileScript` turns it into an ordinary project that passes `validateProject`, and the player plays that project the same way as a hand-written one. The script is authoring input and is not stored on the project. The schema does not change.

A script may carry an **authoring trace** that playback ignores: `intent` (the user's request) at the top, and `why` on any step (why that verb was chosen). Both are optional strings, so variants of one intent can be compared and reviewed.

## The vocabulary

A step names its target. Any element a step does not name **holds** its box. That is the continuity rule: nothing cuts unless a verb says so.

| Target kind | Meaning | Verbs |
|---|---|---|
| Group (a list of element ids) | Arranged together as one shape: `row`, `column`, `grid`, or `cycle` | `grow`, `reshape`, the `enter` group of `travel`, the `reveal` group of `drill` |
| One element | The focus of the step | `drill` (`into`), the `around` hub of a `reshape` cycle |
| The view | Where the audience looks: the camera, not elements | `travel`, `drill` |

| Verb | The user would say | What the audience sees | Beats |
|---|---|---|---|
| `start` | "Open on our goal" | The first elements, laid out in the frame | 1 |
| `grow` | "List three risks, one at a time" | Members join a row, column or grid. Earlier members slide over so the shape stays centred | 1 per member |
| `reshape` | "Show that these form a loop around the goal" | The same elements travel, on arcs, into a new shape. The hub stays put | 1 |
| `drill` | "Zoom into the chart, show the numbers, then come back" | The camera dives into one element. Its neighbours fade, detail fades in below it once the camera lands, and an optional return goes back to the picture the audience left | 1, or 2 with `return` |
| `travel` | "Now let's talk about the team" | The camera pans to empty canvas next to the view, and new elements rise or fade in there. `keep` widens the view to hold elements that must stay visible | 1 |

**What each verb writes.** Every beat holds a key snapshot.

- `drill` also writes an interim *landing* still, crossed with `via`, so the detail appears after the camera has landed. Its snapshot is a sub-frame (`parentSnapshotId`) of the still it drills from. Its `return` reuses that earlier snapshot rather than copying it.
- Entering elements get an entry box on the previous still: below their cell for `rise`, on the cell for `fade`.
- A connector is drawn automatically once both of its ends are on screen, and it draws on from its start.

**When a verb refuses.** It throws with the scene and step that caused it, for example `scenes.0.steps.1 (reshape): Unknown element "nobody"`, so an agent can fix that step. A verb refuses:

- an unknown id;
- `grow`/`travel` on an element already on screen (`reshape` moves those);
- `drill` on an element not on screen;
- `reshape` on an element that has never been placed. An element a drill faded counts as placed: `reshape` moves it and fades it back in;
- a move that would zoom more than 4×. A drill clamps its own zoom to 4×.

## Layout rules

The script chooses only discrete options: the shape (`row`, `column`, `grid`, `cycle`), an `area` of the view, a `to` direction, a hub, a `keep` list and an optional `size`. Fixed rules in `verbs/arrange.ts` and `verbs/common.ts` turn them into boxes.

- **Cards never shrink.** Card kinds (`icon-label`, `detail`, `copy`, `plate`, `chapter`, `lane`) render text at fixed font sizes, so they are never laid out smaller than their base size (`detail` is 960×460, `icon-label` 440×140). When a group does not fit, the camera widens instead (`fitCamera`, still within the 4× zoom rule). Icons and shapes may shrink to fit.
- **A `grow` with no `area`** uses the largest free band beside what is already on screen (below, right, above, then left; `verbs/free-space.ts`), so a new group does not overlap a heading.
- **A drill window** is 3× the element's width, enlarged until the revealed detail fits below the element.

## Example

[`quarterly-review.script.json`](../../../packages/story-core/src/fixtures/projects/quarterly-review.script.json) is the script an agent would write for *"Quarterly review: our goal, the three teams that feed it, and the numbers behind sales"*:

`start` (goal) → `travel` right with three teams, keeping the goal → `reshape` into a cycle around the goal → `drill` into Sales, revealing Jul/Aug/Sep, then `return`.

It compiles into:

- 5 beats and 4 key snapshots;
- a landing interim;
- 5 step-mode stops (the return is a stop again);
- about 19 s of estimated speech.

## Builder API

Code can call the verbs directly:

```ts
let draft = openScene(startStory({ id, title, elements }), 'Elements persist');
draft = start(draft, { show: ['idea'], line: 'It starts with one idea.' });
draft = travel(draft, { to: 'right', keep: ['idea'], line: '…' });
draft = grow(draft, { group: ['people', 'chart', 'goal'], lines: ['…', '…', '…'], area: 'right' });
draft = reshape(draft, { group: ['people', 'chart', 'goal'], into: 'cycle', around: 'idea', line: '…' });
draft = drill(draft, { into: 'chart', reveal: ['bar-1', 'bar-2'], line: '…', return: { line: '…' } });
const project = finishStory(draft); // validated
```

Drafts are immutable. `commitStill` and `returnTo` are the low-level steps a new verb builds on.

## Not in this feature

- Per-element stagger, and a different curve per object. One transition still has one clock.
- Content that changes on the same element.
- An editor that edits a script visually. The [Script lab](#script-lab) edits the JSON.

`compileSequence` stays as it is. `grow` is the verb form of the same idea, applied to a story in progress.

## Script lab

A dev-only page at `http://localhost:3001/lab` for trying the vocabulary from a prompt:

- **Generate:** type an intent; `POST /api/story-agent` sends the [authoring guide](./script-authoring-guide.md) and the intent to a local Ollama model (`qwen3.5:9b` by default; `STORY_AGENT_BASE_URL`, `STORY_AGENT_MODEL`, `STORY_AGENT_NUM_CTX`). Ollama constrains decoding to `agentScriptJsonSchema()`. `generateScript` compiles the reply and sends the issues back, up to 3 attempts.
- **Edit and play:** the JSON recompiles as you type; issues list their step, and a playable script plays in the same viewer as the player (auto and step mode).
- **Files:** scripts load from and save to `apps/story/scripts/*.script.json` (`/api/scripts`). Both API routes return 404 outside development.
- **Claude Code as the agent:** `/story-agent <intent>` follows the same guide, writes a file there and compiles it with `pnpm --silent --filter @visual-flow/story-core compile-script <file>`.

The guide is one source of truth for both agents, so the same intent can be compared across models.

## Code

| Kind | Path |
|------|------|
| Verbs, builder, script | `packages/story-core/src/verbs/` (`arrange`, `builder`, `common`, `free-space`, `start`, `grow`, `reshape`, `drill`, `travel`, `script`, `generate`) |
| Authoring guide (agent instructions) | `docs/product-modules/story/script-authoring-guide.md` |
| Script lab | `apps/story/src/app/lab/`, `apps/story/src/components/lab/`, `apps/story/src/app/api/` (`scripts`, `story-agent`), `apps/story/src/lib/server/`, `apps/story/scripts/` |
| Compile command | `packages/story-core/scripts/compile-script.ts` |
| Demos | `packages/story-core/src/fixtures/verb-demos.ts`, `fixtures/projects/quarterly-review.script.json` |
| Tests | `packages/story-core/src/__tests__/verbs.test.ts`, `verbs-arrange.test.ts`, `verbs-script.test.ts`, `verbs-generate.test.ts` |
| Player | `http://localhost:3001`, Storylines: **Quarterly review (script)** and **Motion verbs** |
