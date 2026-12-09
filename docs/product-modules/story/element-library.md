# Feature: Element library

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

Elements are the visual assets a story moves: icons, cards, text, lines. This page covers:
- what is built in today;
- what to add as built-ins;
- how custom elements work, both those made of animatable parts and those drawn by an opaque renderer.

Delivered in [roadmap](./roadmap.md) M2. The [use-case catalogue](./use-cases/README.md) names the cases each planned element unlocks (`planned:<kind>` in their `Elements` field). The current vocabulary is in [vocabulary and theme](./vocabulary-and-theme.md).

## Built in today

`content.kind` is a closed union in `packages/story-core/src/types.ts`. The **kind registry** (`packages/story-core/src/kinds.ts`, `KIND_REGISTRY`) holds what the engine knows about each kind: base size, whether it is a card (never shrinks), whether it is a stroke, whether it may hold children, and its title and icon. Each kind is drawn by an if-chain in `apps/story/src/components/SlotFace.tsx`.

| Kind | Fields | Notes |
|------|--------|-------|
| `icon` | `icon` | Round badge; scales freely |
| `shape` | `rect`, `rounded`, `circle`, `pill`, `line`, optional `label` | Scales freely |
| `icon-label` | `icon`, `label` | Card; switches to a row face when wide |
| `detail` | `icon`, `title`, `body` | Card |
| `text` | `text` | Heading or statement |
| `copy` | `title`, `body` | Card |
| `chapter` | `icon`, `label`, `title`, `body` | Card |
| `plate` | — | Background card |
| `lane` | `title` | Titled band |
| `connector` | `fromId`, `toId`, `arrow`, `flow` | Line between two elements' edges |
| `path` | `points` | Fixed polyline |
| `group` | optional `titleId`, `layout` (`column`, `row`, `grid`) | A titled box that holds its children and moves with them (M2a) |
| `card` | `variant`, `iconId`, `titleId`, `bodyId` | A card whose parts are children (M2b). Scripts write it inline (`icon`, `title`, `body`) |

`lane` and `plate` only *look* like containers. They are independent elements: nothing inside them moves with them. Card kinds never shrink below their base size (`verbs/common.ts`).

## Nesting: composites that move as one and decompose

> **M2a and M2b (`Done`):** the model, the timeline, the `group` and `card` kinds, `decompose` / `recompose`, and nested ids in every verb are built.

This is the core requirement. A card is made of parts (icon, title, body, and a body may hold its own parts). For a simple move, the card travels as **one moving part**. For other transitions it **decomposes**: for example its icon (or icon + title) moves and grows into a header elsewhere, while the other parts disappear or move to another place.

- **Model:** `Element.parentId?`. Only a kind whose registry entry has `canHaveChildren` (today `group`) may be a parent; connectors and paths cannot be children. Validation rejects unknown parents and cycles.
  - The children are real elements with stable ids, of any kind, and may have children of their own.
  - A composite is drawn by its parent (a frame: background, border, optional title) plus its children.
- **Attached children:** a child's state is stored **relative to its parent's box**, as fractions from 0 to 1 of the parent's width and height. A move that changes only the parent's state moves the whole card. During a move the child interpolates its relative box and rides its parent's interpolated box, so it never drifts out; its opacity is multiplied by the parent's.
- **World boxes:** `resolveWorldStates` (`nesting.ts`) turns a still's states into world boxes. Playback (`stateAt`, `blendSnapshots`) does this before connectors and renderers read the boxes, so they only ever see world coordinates.
- **Detached children:** a snapshot may mark a child detached (`ElementState.detached: true`), with its state in world coordinates.
  - The timeline resolves both ends of a move to world boxes and interpolates in world space, so a child flies out of its card smoothly and can resize.
  - Re-attaching is the same move backward.
- **Layout inside:** a composite lays its children out with a local [frame layout](../../technical-architecture/story-frame-layout.md) grid (reuses `measureLayout`), so a card can hold a grid of components. The builder does this (`verbs/children.ts`): every still that places a composite gets its children's relative boxes.
- **Size comes from the children:** a composite has no fixed size. Its natural size is computed bottom-up (`naturalSize`, `compositeLayout`): each child keeps its own natural size (a card's base size, or a nested group's natural size), and the group adds its title band, padding and gaps. Five cards in a column make a tall group; ten in a row make a group wider than the frame, and the camera widens (or travels) to show it. Cards are never squeezed.
- **Lines:** a connector may join any two elements, nested or not (a part of group A to a part of group B, group A to a part of group B), except an element and its own ancestor. Lines draw above group frames and below cards.
- **Verbs on nested ids:** `focus`, `explain`, `zoom` and `reshape` accept a nested id. The element leaves its composite (it becomes detached at its current box) and moves like any top-level element; its own parts go with it. It stays out until `recompose`. A verb that places a child that is not on screen places it on its own, detached.
- **Drawing order:** the player stacks a child above its ancestors (one z-layer per nesting level).
- **Verbs:**
  - `decompose { from, keep: [icon], into: header | rail | center | <cell>, exitStyle }`;
  - `recompose`;
  - `focus` and `explain` accept nested ids;
  - see [motion verbs](./motion-verbs.md#vocabulary-roadmap).

### Titled group box

A `group` kind: a box with an optional title and border that holds cards, boxes or icons. It uses the same parent mechanism, so the group moves as one, and a verb can still bring one member out of it (M2b).

- **The title is a child element**, not a text field: usually a `text` element with `parentId` set to the group, named by the group's `titleId`. It sits in a header band at the top of the group and keeps its own styling, so it can later be decomposed into a header like any other part.
- The other children fill the body below the title, in a `column` (default), `row` or `grid`.
- The group itself draws only its frame: a tinted background and border in its tone.
- Demo: lab script `uc-struct-005` (UC-STRUCT-005).

### Card

A `card` kind whose parts are children: an icon (`icon` element), a title and a body (`text` elements with `style: 'title'` and `style: 'body'`), named by `iconId`, `titleId`, `bodyId`. A script writes it inline and the compiler adds the parts:

```json
{ "id": "eu", "content": { "kind": "card", "icon": "lucide:globe", "title": "EU launch" }, "tone": "warning" }
```

becomes `eu` (the card frame) with children `eu-icon` and `eu-title`. Variants: `icon-left` (440×140, the default with an icon), `icon-top` (320 wide), `icon-title-body` (960×460, the default with a body), `title-only`. A title that has left its card turns light on the dark stage.

### Decompose and recompose

- `decompose { from, keep, into }`: the kept parts (by role `icon`, `title`, `body`, or child id) fly out and are scaled together into the header, rail or centre of the view, keeping their arrangement; the rest of the composite and everything else on screen leaves. Demo: `uc-struct-006`.
- `recompose { into }`: the parts fly back (world-space interpolation into their attached boxes) and the last picture in which the composite stood returns; elements added since leave.

## Built-ins to add (M2)

| Kind | What | Notes |
|------|------|-------|
| `card` | Variants `icon-top`, `icon-left`, `icon-title-body`, `title-only` | `Done` (M2b). `icon-label` and `detail` as aliases: M2c |
| `stat` | A number and a label | The value is tweened between snapshots (count-up) |
| `list` | A title and bullet rows | Rows are children, so they can be `grow`n one by one |
| `chip` / `badge` | A short tag | |
| `image` | A picture from the project's assets | |
| `avatar` | A person | |
| `quote` | A quotation with attribution | |

## Custom widgets

For visuals that are drawn as a whole (a chart, a gauge, "a growing number of items", a grid of dots), use `content: { kind: 'widget', type, props }`:

- A **kind registry** in `story-core` holds each kind's base size, whether it is a card (never shrinks), and a Zod schema for its props. It replaces the hard-coded `BASE_SIZES` and `CARD_KINDS` in `verbs/common.ts`, so built-ins and widgets follow one path.
- A **renderer registry** in `apps/story` maps a type to a React component, with a placeholder for an unknown type.
- **Animated values:** `ElementState.value` (a number) is interpolated by the timeline like a box. A widget draws from it: a counter counts up, a dot grid shows `value` dots, a bar fills. The picture stays a pure function of time, so preview and export match.

Prefer a composite when the parts must move independently. Use a widget when the visual is one thing that changes inside its box.
