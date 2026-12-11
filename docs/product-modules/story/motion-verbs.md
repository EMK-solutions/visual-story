# Feature: Motion verbs

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

Motion verbs are the vocabulary an authoring agent uses to write a story without coordinates. A verb is one thing the audience **sees happen while one sentence is spoken**: a list grows, an item is explained by its parts, a diagram reshapes, the camera zooms into a part, the story moves on to one child, or the camera travels to new canvas. The agent names elements, shapes and directions. The engine computes every box and camera window, following the camera rules in [competitive analysis §8](../../product-summary/competitive-analysis.md#8-canvas-and-continuity-tools): 16:9, no rotation, and at most 4× zoom per move.

The agent writes a **story script**. `compileScript` turns it into an ordinary project that passes `validateProject`, and the player plays that project the same way as a hand-written one. The script is authoring input and is not stored on the project. The schema does not change.

A script may carry an **authoring trace** that playback ignores: `intent` (the user's request) at the top, and `why` on any step (why that verb was chosen). Both are optional strings, so variants of one intent can be compared and reviewed.

## The vocabulary

A step names its target. Any element a step does not name **holds** its box. That is the continuity rule: nothing cuts unless a verb says so.

| Target kind | Meaning | Verbs |
|---|---|---|
| Group (a list of element ids) | Arranged together as one shape: `row`, `column`, `grid`, or `cycle` | `grow`, `reshape`, the `enter` group of `travel`, the `reveal` group of `zoom`, the `children` of `explain` |
| One element | The focus of the step | `zoom` (`into`), `focus` (`on`), `explain` (`main`), the `around` hub of a `reshape` cycle |
| The view | Where the audience looks: the camera, not elements | `travel`, `zoom`, `focus` with `mode: travel` |

| Verb | The user would say | What the audience sees | Beats |
|---|---|---|---|
| `start` | "Open on our goal" | The first elements, laid out in the frame. `typing` (also on `travel`): a text is typed in, letter by letter, while the line is spoken | 1 |
| `grow` | "List three risks, one at a time" | Members join a row, column or grid. Earlier members slide over so the shape stays centred. Only the last beat is a key snapshot unless `keys: 'each'`. `clear: true` starts on a clear view: the rest fades and the view returns to frame scale (a list that opens a scene) | 1 per member |
| `reshape` | "Show that these form a loop around the goal" | The same elements travel, on arcs, into a new shape. The hub stays put. `area` re-forms them in one part of the view (`top` frees the bottom for what comes next) | 1 |
| `explain` | "Show what the platform is made of" | Children appear next to a main item, by default emerging from it with a line from it to each one: on a ring `around` it, in a column `right`/`left`, a row `below`/`above`, split to both `sides` or both `ends`, or in `columns` under it (`split` children in the first column). `mainAt` first moves the main item to the centre or an edge of the view (main in the left column, children on the right, and so on). The ring is an ellipse that fits the view; entering children shrink a little rather than the camera zooming out. Only the last beat is a key snapshot unless `keys: 'each'`. `settleFirst`: when `mainAt` moves the main item, it moves there alone first, in a short silent interim snapshot | 1 per child, or 1 with `together` |
| `focus` | "Now let's go into payments" | One element becomes the **header** (top band), **rail** (left column) or **center** of a fresh picture; everything else leaves (scatters outward by default) and lines retract first. `mode: travel` does it in a new view next to this one | 1 |
| `zoom` | "Zoom into the chart, show the numbers, then come back" | The camera zooms into one element. Nothing is re-laid. Neighbours fade, detail fades in below it once the camera lands, and an optional return goes back to the picture the audience left. Formerly `drill`, which scripts may still use | 1, or 2 with `return` |
| `boxes` | "Frontend holds the web and mobile apps; next to it, the backend" | A row of titled boxes (groups) side by side in the free space. New boxes enter; one box (`fill`) gains its children one per beat. A box's `room` sets its size: `shown` (title plus the children shown so far, so it grows, and a box with none reads as a text box) or `all` (room kept for every child: a container). The row shares one scale, so it shrinks to make room rather than the camera pulling back. `header` moves the snapshot's title to the top first. A box that enters with children first shows alone in a short silent interim snapshot | 1 per child, else 1 |
| `regroup` | "Together, they make one library" | Many cards at once keep one part (the icon, unless `keep` names another); their frames and labels fade and the kept parts gather into a shape (`arrange`, a ring by default) in the free space, with an optional `hub` entering its centre (in the spec, the hub is its icon above its label, with no card). Other elements stay; `drop` sends some away | 1 |
| `decompose` | "Let's open the EU launch" | The kept parts of a card or group (its icon and title, say) fly out and grow into the header, rail or centre, keeping their arrangement; the rest of the card and everything else leaves | 1 |
| `count` | "We reached 2.4 million users" | A big number counts from the value it shows to the new one; nothing moves | 1 |
| `connect` | "Both apps call the API" | Lines draw on between elements already on screen; nothing moves. A connector named here waits for this beat instead of drawing as soon as both ends show | 1 |
| `recompose` | "Back to all three" | The parts fly back into their card, and the picture where the card last stood returns | 1 |
| `travel` | "Now let's talk about the team" | The camera pans to empty canvas next to the view, and new elements rise or fade in there. `keep` widens the view to hold elements that must stay visible; `drop` lists elements left behind that leave with an exit | 1 |

**Fade first.** `zoom`, `focus`, `decompose` and `regroup` take `fadeFirst: true`: the elements that will leave fade out where they stand, as a silent interim snapshot (0.6 s fade, 0.4 s hold), and only then does the main move start. The audience sees what stays, alone, before it moves. The spec patterns `zoom-into`, `rail-detail` and `regroup-circle` set it; scripts leave it off unless they ask (`verbs/fade-first.ts`).

**`regroup` sizes.** The ring is a flatter ellipse in a wide free space, with less room around each bare icon than around a card. A hub with an icon is sized so its icon is 1.3 times an icon on the ring. `scale` (the spec's `size` token) grows the icons and the hub; the ring and hub then shrink together until they fit the free space.

**`zoom` or `focus`?** `zoom` moves the *camera*: a peek at a part, usually followed by a return. `focus` moves the *elements*: the child takes the header or rail, the rest leaves, and the story continues about that child (its parts come in with `explain` or `grow` in the free space below or beside it). `focus` keeps the camera's scale, so the next cards read at the usual size.

### Entrances and exits

Every verb that brings elements in takes `enterFrom` and `enterStyle`; `focus` and `travel` (`drop`) take `exitTo` and `exitStyle` for elements that leave.

| Origin (`enterFrom` / `exitTo`) | Enter | Exit |
|---|---|---|
| `place` (default) | on its own cell | from its own cell |
| `left` `right` `top` `bottom` | slides in from past that edge of the view, keeping its row or column | slides out past that edge |
| `center` | grows out of the middle of the view | shrinks into the middle |
| an element id on screen | emerges from that element (default for `explain` children) | collapses into that element |

| Style | Enter (`enterStyle`) | Exit (`exitStyle`) |
|---|---|---|
| `fade` | appears | disappears |
| `rise` | comes up from below (default for `grow`, `travel`) | — |
| `pop` | grows from smaller (default for `explain`) | — |
| `slide` | moves in from its origin (default with a side) | moves out to its target (default with a side) |
| `shrink` | — | gets smaller |
| `scatter` | — | pushed away from the focus (default for `focus`) |

`entrance: rise | fade` is the older name of `enterStyle` and still works. `grow` also takes `from: <id>` as shorthand for `enterFrom`.

### Timing inside a move

A move has one clock, but each element can use only part of it: `Transition.timing` maps an element id to a `{ start, end }` window (fractions of the move). Verbs fill it so things happen in a readable order:

- a line whose end leaves **retracts** in `0–0.35` instead of fading; a new line **draws** in `0.6–1`, after its ends land;
- `explain` with `together` staggers the children and draws each line after its child;
- `focus` sends the others away in `0–0.45` and lands the focused element in `0.15–1`;
- `explain` with `mainAt` moves the main item in `0–0.45` before the children come out.

Lines run between the **edges** of the two boxes, on the line through their centres.

**What each verb writes.** Every beat holds a key snapshot.

- `zoom` also writes an interim *landing* still, crossed with `via`, so the detail appears after the camera has landed. Its snapshot is a sub-frame (`parentSnapshotId`) of the still it zooms from. Its `return` reuses that earlier snapshot rather than copying it.
- Entering elements get an entry box on the previous still (see [Entrances and exits](#entrances-and-exits)); leaving elements get an exit box on the new one, at opacity 0.
- A connector is drawn automatically once both of its ends are on screen, and it draws on from its start. When an end leaves, it retracts. `explain` adds its own connectors (`<main>--<child>`) unless `connect: false`.

**When a verb refuses.** It throws with the scene and step that caused it, for example `scenes.0.steps.1 (reshape): Unknown element "nobody"`, so an agent can fix that step. A verb refuses:

- an unknown id;
- `grow`/`travel`/`explain` on an element already on screen (`reshape` moves those);
- `zoom`, `focus`, or an `explain` main item that is not on screen; an element origin (`enterFrom: <id>`) that is not on screen;
- `explain` without one line per child (or `together` with one `line`);
- `reshape` on an element that has never been placed. An element a zoom faded counts as placed: `reshape` moves it and fades it back in;
- a move that would zoom more than 4×. A zoom clamps its own zoom to 4×.

## Layout rules

The script chooses only discrete options: the shape (`row`, `column`, `grid`, `cycle`), an `area` of the view, a `to` direction, a hub, a `keep` list and an optional `size`. Fixed rules in `verbs/arrange.ts` and `verbs/common.ts` turn them into boxes.

- **Cards never shrink.** Card kinds (`icon-label`, `detail`, `copy`, `plate`, `chapter`, `lane`) render text at fixed font sizes, so they are never laid out smaller than their base size (`detail` is 960×460, `icon-label` 440×140). When a group does not fit, the camera widens instead (`fitCamera`, still within the 4× zoom rule). Icons and shapes may shrink to fit.
- **A `grow` with no `area`** uses the largest free band beside what is already on screen (below, right, above, then left; `verbs/free-space.ts`), so a new group does not overlap a heading.
- **A zoom window** is 3× the element's width, enlarged until the revealed detail fits below the element.
- **`explain` bands** run from the main item to the view's edge (gap 6% of the view), centred on the main item across; a band is never thinner than one child, so a main item near the edge widens the camera instead of squeezing.
- **`focus` roles:** header = 60% × 16% of the view, 7% from the top, centred; rail = 24% wide, 5% from the left, full height inside an 8% margin; centre = the element's base size. Icons and shapes stay square. Cards never get smaller than their base size.

## Example

[`quarterly-review.script.json`](../../../packages/story-core/src/fixtures/projects/quarterly-review.script.json) is the script an agent would write for *"Quarterly review: our goal, the three teams that feed it, and the numbers behind sales"*:

`start` (goal) → `travel` right with three teams, keeping the goal → `reshape` into a cycle around the goal → `drill` (now `zoom`) into Sales, revealing Jul/Aug/Sep, then `return`.

Two lab scripts show the newer verbs (`http://localhost:3001/lab?script=<id>`):

- [`focus-child`](../../../apps/story/scripts/focus-child.script.json): platform → three pillars emerge below it with lines (`explain`, `mainAt: top`) → `focus` on Payments as the header (the rest scatter, lines retract) → its parts `explain`ed below → `focus` on Fraud as a rail in a new view → detail cards beside it.
- [`explain-layouts`](../../../apps/story/scripts/explain-layouts.script.json): `explain` around, main-left/children-right with `together`, and `sides` with inputs sliding in from the frame's left edge.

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
draft = zoom(draft, { into: 'chart', reveal: ['bar-1', 'bar-2'], line: '…', return: { line: '…' } });
draft = explain(draft, { main: 'idea', children: ['a', 'b', 'c'], layout: 'below', together: true, line: '…' });
draft = focus(draft, { on: 'b', as: 'header', line: '…' });
const project = finishStory(draft); // validated
```

Drafts are immutable. `commitStill` and `returnTo` are the low-level steps a new verb builds on.

## Vocabulary roadmap

See the [roadmap](./roadmap.md) for milestones. The [use-case catalogue](./use-cases/README.md) records which presentation situations each planned verb unlocks (its `Gaps` fields).

| When | Verbs and options |
|---|---|
| M1 (`Done`) | `explain`, `focus`, `zoom` (`drill` kept as an alias), `enterFrom`/`enterStyle`, `exitTo`/`exitStyle`, timing windows, `travel.drop`, line retract and edge anchoring |
| M2 | `decompose` / `recompose` (`Done`, M2b: a card's icon or title leaves the card and becomes a header, then returns; needs [nested elements](./element-library.md)); every verb accepts nested ids (`Done`, M2b); `count` (`Done`, M2c: tween a stat's value) |
| Later | `clear` (remove a set with an exit), `emphasize` (dim others / highlight), `swap` (replace in the same box), `connect` (explicit line draw as a beat), `compare` (two columns), `timeline` (items along a path), `back` (return to any earlier key frame); `reshape` with `mainAt` placement; elbow connectors |

## Not in this feature

- A different curve per object (windows give per-element timing; the curve is shared).
- Content that changes on the same element.
- An editor that edits a script visually. The [Script lab](#script-lab) edits the JSON.

`compileSequence` stays as it is. `grow` is the verb form of the same idea, applied to a story in progress.

## Script lab

A dev-only page at `http://localhost:3001/lab` for trying the vocabulary from a prompt:

The side panel holds the steps as collapsible sections: *Test runs*, *1 · Describe*, *2 · Outline*, *Quick script from one line*, and *3 · Script* (the file picker, the JSON and *Save*, folded by default).

- **Describe:** type the story in plain words (the brief) and press *Draft outline*. `POST /api/outline-agent` sends the [outline authoring guide](./outline-authoring-guide.md) and the brief to the same local model, constrained to `outlineDraftJsonSchema()`. `generateOutline` checks the JSON draft (shape, syntax characters in labels, a main item with items, unique labels, focus on an earlier item, known icons) and sends the issues back, up to 3 attempts. The draft fills the outline editor as text (`formatOutline`).
- **Test runs (test log):** every *Draft outline* starts a run. The script is then generated automatically from a successful draft. The run records:
  - the brief;
  - the outline attempt (text or issues, attempts, seconds, model, `guideVersion`, a short hash of the guide used);
  - every script attempt (`auto` or `manual`, the outline it used and whether it was edited after drafting, ok, `fallback`, issues, the script);
  - the storyboard approvals and notes;
  - a rating (*Good* / *OK* / *Bad*) and free-text *Feedback*. The rating saves on click. *Feedback* saves 600 ms after the last keystroke, at once when the box loses focus, and through a beacon if the page is closed or reloaded first.

  Runs are saved as `apps/story/test-runs/<set>/<run id>.json` (git-ignored) through `GET/POST /api/test-runs`. localStorage only remembers the current set's name. *New test set* starts a new folder; earlier sets stay on disk. Clicking a run reloads its brief, outline, latest script and review. *Generate script* while a run is active adds a `manual` attempt to it. An agent analyses a set by reading its folder, grouping by `guideVersion` to compare guide changes.
- **Outline:** write or paste an [outline](./authoring-experience.md#step-2-the-outline) (or press *Use example*). It is parsed on every edit (`parseOutline`), and its issues are listed with line numbers. *Generate script* sends it to the agent, which must keep one scene per section and one beat per `say` line (`outlineShapeIssues`). The request also carries a **baseline script** built from the outline in code (`outlineToScript`): the first line of each section opens it (`start`, `travel` to new space, or `focus`), and the rest go to `explain` or `grow`. Lines left over become a zoom into a child and back, or a `reshape`. The model improves the baseline. If none of its scripts plays after 3 attempts, the lab gets the baseline instead (`fallback` in the response, shown in the status line), so an outline always yields a playable script.
- **Generate:** type an intent (or send the outline); `POST /api/story-agent` sends the [authoring guide](./script-authoring-guide.md) and the request to the model picked in the lab (see *Model providers* below). The reply is held to `agentScriptJsonSchema()` as far as the provider allows. `generateScript` compiles the reply and sends the issues back, up to 3 attempts.
- **Model providers:** Anthropic, OpenAI, Google (Gemini) and Ollama, one adapter each in `apps/story/src/lib/server/models/`, all returning story-core's `ChatFn`.
  - **Keys.** Keys go in `apps/story/.env.local` (template: `apps/story/.env.example`) and can be added one at a time; restart the app after adding one. A provider without a key shows as *no key* in the picker and is never called. Keys stay on the server.
  - **Default.** `STORY_MODEL_PROVIDER` / `STORY_MODEL` if set, otherwise the first provider with a key (Anthropic, OpenAI, Google, then Ollama).
  - **Schema.** Each adapter turns the JSON Schema into the subset its provider takes:
    - Anthropic: structured outputs with closed objects and no length or number limits.
    - OpenAI: strict mode, with optional fields sent as nullable and the nulls dropped from the reply.
    - Gemini: the keywords listed for `responseJsonSchema`.
    - Ollama: `format`, as before.

    A schema with a record, such as the script's `count.values`, cannot go into a strict mode, so Anthropic and OpenAI then ask for JSON in words. story-core's checker validates every reply either way.
  - **Errors.** Errors map to one `ModelError`: no key, rate limit, refused, unreachable, bad reply.
  - **Lab picker.** The *Test runs* panel has a provider and model picker: catalog models plus the live ids the provider lists. The picked model is stored on the new run and used for all its agent calls.
  - **Logging.** Each attempt logs provider, model, seconds, token usage and a cost estimate from `models/catalog.ts` (prices carry their source and date).
  - **Rerun on…** drafts the active run's brief again with the picked model, as a new run in the same set (`rerunOf`).
  - **`GET /api/models`** lists providers, key status and models, never keys.
- **Storyboard** (default tab): every section's key frames as full-size stills, one under another. The storyboard scrolls on its own, apart from the side panel.
  - Each **key frame** has its line and its own *Approve*, a note (*What should change in this frame?*; Enter sends it) and *Needs changes*.
  - *Approve the rest* approves a section's unreviewed frames and leaves the ones sent back alone.
  - A frame whose section was edited after its review shows *Changed since review*.
  - Each entry is stored as `{ section, frame, line, verdict, note, hash }` under `frames` in `<name>.review.json` and in the active test run. Every change request then carries what an agent needs to act on it (`changeRequests` in `review.ts`). Older section-level verdicts are still read, and a section's old note is shown in its header. *Print view* opens `/lab/storyboard?script=<name>`, a read-only board laid out for A4 landscape (browser Print → Save as PDF).
- **Play:** the JSON recompiles as you type; issues list their step, and a playable script plays in the same viewer as the player (auto and step mode).
- **Files:** one name per story in `apps/story/scripts/`: `<name>.script.json`, `<name>.outline.md` and `<name>.review.json` (the approvals, kept out of the script). `/api/scripts?kind=script|outline|review` loads and saves them. Both API routes return 404 outside development.
- **Claude Code as the agent:** `/story-agent <intent>` or `/story-agent apps/story/scripts/<name>.outline.md` follows the same guide, writes the script there and compiles it with `pnpm --silent --filter @visual-flow/story-core compile-script <file> [--outline <outline>]`.

The guide is one source of truth for both agents, so the same intent can be compared across models.

## Code

| Kind | Path |
|------|------|
| Verbs, builder, script | `packages/story-core/src/verbs/` (`arrange`, `builder`, `common` (entrances, exits, stagger), `children` (composite layout), `cards` (inline cards), `free-space`, `start`, `grow`, `reshape`, `zoom`, `travel`, `explain`, `focus`, `decompose` (and `recompose`), `count`, `connect`, `script`, `generate`) |
| Authoring guide (agent instructions) | `docs/product-modules/story/script-authoring-guide.md` |
| Outline authoring guide (agent instructions) | `docs/product-modules/story/outline-authoring-guide.md` |
| Script lab | `apps/story/src/app/lab/`, `apps/story/src/components/lab/`, `apps/story/src/app/api/` (`scripts`, `story-agent`, `outline-agent`, `test-runs`), `apps/story/src/lib/server/`, `apps/story/scripts/` |
| Compile command | `packages/story-core/scripts/compile-script.ts` |
| Outline | `packages/story-core/src/authoring-outline.ts` (`parseOutline`, `formatOutline`, `outlineToPrompt`), `verbs/generate-outline.ts` (`generateOutline`), `fixtures/outlines.ts` (`Q4_PLATFORM_OUTLINE`) |
| Demos | `packages/story-core/src/fixtures/verb-demos.ts`, `fixtures/projects/quarterly-review.script.json`, `fixtures/projects/platform-pillars.script.json`, `apps/story/scripts/focus-child.script.json`, `explain-layouts.script.json`, `q4-platform.outline.md` + `q4-platform.script.json` |
| Tests | `packages/story-core/src/__tests__/verbs.test.ts`, `verbs-arrange.test.ts`, `verbs-script.test.ts`, `verbs-generate.test.ts`, `authoring-outline.test.ts`, `verbs-explain.test.ts`, `verbs-focus.test.ts`, `verbs-enter-exit.test.ts`, `timeline-stagger.test.ts` |
| Player | `http://localhost:3001`, Storylines: **Quarterly review (script)** and **Motion verbs** |
