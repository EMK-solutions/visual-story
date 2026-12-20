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
| `group` | optional `titleId`, `layout` (`column`, `row`, `grid`), `iconId` (a child shown beside the title), `width` (least natural width), `height` (least natural height while it shows no children) | A titled box that holds its children and moves with them (M2a) |
| `card` | `variant`, `iconId`, `titleId`, `bodyId` | A card whose parts are children (M2b). Scripts write it inline (`icon`, `title`, `body`) |
| `map` | `map`, optional `scale` | A built-in map as one quiet backdrop (MP1). Scripts write it inline with `regions`; see [Maps](./maps.md#how-to-write-a-map) |
| `map-region` | `region`, optional `value`, `nameId`, `figureId` | One region of a map (a country, a canton, a continent), as a child of the map (MP1). It can leave its map for a corner of the frame (MP3), and rise out of a map that is tipped back (MP4). Its name and figure are `text` children |
| `marker` | `lon`, `lat`, optional `nameId`, `figureId` and more | An office or site at its place on a map, as a child of the map, as large on the frame at every zoom (MP2). Its name and figure are `text` children of the map. Scripts write it inline with `markers`; see [Maps](./maps.md#places-as-markers) |
| `legend` | `mapId`, optional `title`, `prefix`, `suffix`, `decimals`, `noData` | Explains the colour scale of a map (MP1) |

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
- **Size comes from the children:** a composite has no fixed size. Its natural size is computed bottom-up (`naturalSize`, `compositeLayout`): each child keeps its own natural size (a card's base size, or a nested group's natural size), and the group adds its title band, padding and gaps. Five cards in a column make a tall group; ten in a row make a group wider than the frame, and the camera widens (or travels) to show it. Cards are never squeezed. The texts a composite holds are measured with the project's measurer on the areas path (free scenes and spec v3: the real font in the browser) and with the estimate elsewhere ([text-and-fonts.md](./text-and-fonts.md), *The measurer seam*).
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
- Its size comes from all its children, so a group can open empty (only its title) at the size it will have when full: name its parts in a later `grow` and they wait hidden in their place, then appear one per beat. Two groups with the same number of parts open at the same size.
- Demo: lab script `uc-struct-005` (UC-STRUCT-005).
- **Forms.** The `place` verb shows a composite in a form (`as`): `whole`, only its `icon` or `title` part, or a group as a `box` (room for the children shown so far) or a `container` (room for all of them). A kept card shrinks to its icon and grows back out of it; content never changes. See [motion verbs](./motion-verbs.md#place-the-whole-picture).


### Card

A `card` kind whose parts are children: an icon (`icon` element), a title and a body (`text` elements with `style: 'title'` and `style: 'body'`), named by `iconId`, `titleId`, `bodyId`. A script writes it inline and the compiler adds the parts:

```json
{ "id": "eu", "content": { "kind": "card", "icon": "lucide:globe", "title": "EU launch" }, "tone": "warning" }
```

becomes `eu` (the card frame) with children `eu-icon` and `eu-title`. Variants: `icon-left` (440×140, the default with an icon), `icon-top` (320 wide), `icon-title-body` (960×460, the default with a body), `title-only`. A title that has left its card turns light on the dark stage.

- **Text alignment:** an `icon-top` card centres its title and body under the icon; every other variant aligns them left. The player goes by where the icon stands, as a card can have it over its label in one picture and beside it in another (`drawnAlignOf`). The card's `align` (`left`, `center`, `right`) overrides that for both parts, and a `text` part's own `align` overrides its card (`textAlignOf`).
- **Icon shape:** the icon's backdrop is the card's `iconShape`, or an `icon` element's own `shape` (`iconShapeOf`):

| `iconShape` | Look |
|---|---|
| `circle` (default) | A filled disc in the tone colour, white glyph |
| `rounded` | A filled square with rounded corners |
| `square` | A filled square with sharp corners |
| `outline` | A ring in the tone colour, glyph in the tone colour, no fill |
| `plain` | The glyph alone, larger, in the tone colour |

- **Surface:** a card's `surface: 'none'` drops its fill and shadow, so only the icon and title show, in light ink on the stage. The hub of a spec ring uses it with `icon-top`, and so do the spec looks `icon-top`, `icon-top-circle` and `icon-top-outline` and a bare icon next to its label (the spec cast picks the card from all looks an element has during the story). Omitted: `card`.
- **Width:** a one-row card (`icon-left`, `title-only`) is 440 wide and an `icon-top` card 320, which cuts a title of more than about 15 letters. The card's `width` (design pixels at natural size) replaces that: the title takes the extra room, the icon stays round, and an `icon-top` icon stays centred. Scripts may set it; a script-writing model is not offered it.
- **Statement width:** an unstyled `text` element (a statement) has a box wide enough for its words on one line (`statementSize`), because its font follows the box height. A size token in a spec never makes a box wider than 1760 px.
- Demo: lab script `card-styles`.

### Decompose and recompose

- `decompose { from, keep, into }`: the kept parts (by role `icon`, `title`, `body`, or child id) fly out and are scaled together into the header, rail or centre of the view, keeping their arrangement; the rest of the composite and everything else on screen leaves. Demo: `uc-struct-006`.
- `recompose { into }`: the parts fly back (world-space interpolation into their attached boxes) and the last picture in which the composite stood returns; elements added since leave.

### Stat and count

A `stat` shows `ElementState.value`, or its content's `value` when no still sets one. The builder writes the current value into every still that shows a stat, so the timeline tweens the number between stills like a box (count-up or count-down). The `count` verb sets new values and holds the boxes. Demos: `uc-data-001`, `uc-data-002`.

### List

A `list` is one card whose rows are its children, stacked under an optional title child, all as wide as the widest row (`listLayout`). A text row gets a marker (`bullet`, `number`, `none`); a card row (an inline item with `status`, `icon` or `flag`) sits flat on the list. Rows a script `grow`s are held: they wait hidden a little below their place until that `grow` reveals them, one per beat, while the list stays put. Demo: `uc-list-003`.

A one-row card that its parent widens (a list row) lays its parts out at that width: the title takes the room, the icon stays round, the flag stays at the right end.

### Chip and status

A `chip` is a pill-shaped tag in its tone colour. A card's `flagId` names a chip child at its right end. In scripts, `status` (`done`, `in-progress`, `todo`, `blocked`) picks a card's icon and tone from one vocabulary (`STATUS_LOOK`).

### Connectors: when they draw

A connector draws on as soon as both its ends show, unless a `connect` step names it: then it waits for that beat, so a story can show its parts first and link them afterwards. A connector never draws while one end is outside the camera window ([design rule 7](../../product-summary/competitive-analysis.md#design-rules-for-the-engine-and-its-stories)).

### Elbow connectors

`connector.route: 'elbow'` runs a line in horizontal and vertical segments: out of the side that faces the other box, to halfway, across, and in. Boxes stacked with space between them run vertically first (an org chart); side by side, horizontally. `explain` takes `route: 'elbow'` for its lines. Demo: `uc-struct-004`.

### Card aliases

In a script, `icon-label` and `detail` elements compile to cards (`icon-left`, and `icon-title-body` with a body), so their parts can leave them. Hand-built projects and fixtures keep the single-element kinds.

## Built-ins to add

| Kind | What | Notes |
|------|------|-------|
| `card` | Variants `icon-top`, `icon-left`, `icon-title-body`, `title-only` | `Done` (M2b; aliases, status and flag M2c) |
| `stat` | A number and a label | `Done` (M2c) |
| `list` | A title and bullet rows | `Done` (M2c). Sub-bullets that open under a row: Later |
| `chip` / `badge` | A short tag | `Done` (M2c) |
| `image` | A picture from the project's assets | |
| `avatar` | A person | |
| `quote` | A quotation with attribution | |
| `map`, `map-region`, `legend` | A map with regions that light up or show a value; a region that opens into its own map or becomes the legend in a corner; a map that tips back, with regions that rise out of it | `Done` (MP1, MP3, MP4) |
| `marker` | An office or site on a map | `Done` (MP2) |

## Templates and variants

Decided in [ADR-011](../../technical-architecture/adr-011-templates-variants-text-fit.md).

### Copies of a template — `Done` (TT P3)

A copy of a template keeps `template: { id, part? }` (`TemplateLink`) after expansion, so the engine knows which elements are copies of one thing. Labels of copies fit alike (`fit: "same"`, see [Text and fonts](./text-and-fonts.md#fit--done-tt-p3)).

The rules of the link (`expandTemplates`, `free/templates.ts`):

1. The copy, the element that writes `use`, gets `{ id: <template name> }`.
2. Every element inside the copy whose id the template defines gets `{ id: <template name>, part: <its id in the template> }`, at any depth of the children. An element given whole through a slot (in `with`) gets none.
3. The ready-made children of a preset panel inherit its link: on the copy `{ id, part: "title" }`; on a part `head` of the copy `{ id, part: "head--title" }`. So `part` is always the element's id with the copy's id and `--` taken off.
4. The innermost template wins: a template child that uses another template is a copy of that one (its place in the outer copy stays readable through `parentId`); a template whose root uses another template makes copies of the inner one.
5. A `template` a model writes on any element is removed before expansion: the link is the engine's alone.
6. Inline cards and lists and the versions of a text get no link of their own.

`templateCopyId(element)` gives the id of the copy an element belongs to: its own id for a copy, its id less `--<part>` for a part, nothing without a link. The link is kept through assembly and in stored projects (`validateProject` accepts it on stored elements; the script agent's schema does not show it). The templates themselves (their slots, their variants) are not stored in the project.

### Variants — `Done` (TT P5)

A variant is a look of an element besides its own, which a picture may pick: the step being spoken with a bold edge, a finished step with a quiet fill. It replaces an element laid over a card to mark it, which does not move with its card.

- **What it may change**: `look` (`border`, `fill`, `corners`, `shadow`) and `tone`, nothing else: never texts, size, place or the weight of letters (`VARIANT_LOOK_FIELDS`). A name starts with a letter and holds letters, digits, `-` and `_`, at most 40 (`VARIANT_NAME`).
- **Where it is written**: once, on a template or an element of a free answer, `"variants": { "active": { "look": { "border": { "width": 8, "tone": "accent" } }, "tone"?: … } }`, also on a template's children. A copy has its template's variants and its own, merged by name (its own wins whole for a name both have).
- **How a picture picks it**: `"variants": { "<element or copy id>": "active" }` on a snapshot. Naming a copy gives the variant to the copy and to each of its parts that has one of that name; when a part is named too, the nearer name wins (the element itself, else its nearest ancestor). An element a picture does not name keeps its own look: a picture names its variants each time, in every picture that shows them (`free/variants.ts` `pickedLooks`, on every picture of the snapshot, the steps of a reveal and the versions of a text included).
- **What is stored**: the picked look on the state, `ElementState.look` (`StateLook`: the variant's name and what it changes). The project stores no variants: they are read from the answer while it is assembled (`ElementVariant`, `readVariants`), so editing a variant needs the answer.
- **The move between looks**: `stateAt` gives the look of the still a move goes to and, while the look changes, the look it leaves and how far the element's move is (`ElementFrameState.lookMove`, in its timing window). The stage (`components/paper-look.ts`) mixes the colours, puts edge widths, fill strengths and corners in between and switches a shadow half-way; a field one end lacks is blended from the kind's own paper (a group's 3 px edge, its corners, its plain paper), so the edge grows instead of popping. Two copies do not trade one look: one fades out while the other grows (a travelling border is on the [roadmap](./roadmap.md)).
- **Faults** (to the model): a `variants` that is no object of named looks, a bad name, a key other than `look` and `tone`, a tone that is no tone, look fields a variant cannot change or values out of range, a variant on a line; on a picture: an id that is no element (with a guess), a variant the element and its parts do not have, an element the picture does not show.
- **Lines have none**: connectors and paths look the same in every picture. On a text, an icon or a marker only the tone of a variant shows (they have no paper): a text's words and a marker take the variant's tone (mixed during a move when both ends have a tone, switched half-way when only one has). The tones `neutral`, `surface` and `ink` leave a text's words as they are, and so do body texts and texts on a card's paper, as with an element's own tone. A drawing shows none of it: it picks its colours per part.
- **Building blocks**: a block's still shows the element in its own look (its design), not the variant its frame picks.
- **Compare**: a frame whose picked look changes is a changed frame (`look` difference: "shows the variant … instead of its own look"), and an update that changes the look of a fixed frame is faulted.

Built-in transitions between copies and copies as slide-mode menu items build on this: see the [roadmap](./roadmap.md).

## Custom widgets

For visuals that are drawn as a whole (a chart, a gauge, "a growing number of items", a grid of dots), use `content: { kind: 'widget', type, props }`:

- A **kind registry** in `story-core` holds each kind's base size, whether it is a card (never shrinks), and a Zod schema for its props. It replaces the hard-coded `BASE_SIZES` and `CARD_KINDS` in `verbs/common.ts`, so built-ins and widgets follow one path.
- A **renderer registry** in `apps/story` maps a type to a React component, with a placeholder for an unknown type.
- **Animated values:** `ElementState.value` (a number) is interpolated by the timeline like a box. A widget draws from it: a counter counts up, a dot grid shows `value` dots, a bar fills. The picture stays a pure function of time, so preview and export match.

Prefer a composite when the parts must move independently. Use a widget when the visual is one thing that changes inside its box.
