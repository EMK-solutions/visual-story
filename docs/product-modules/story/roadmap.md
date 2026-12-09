# Story roadmap

> **Module:** Story playback
> **Status:** `InProgress`

This is the master plan from the motion engine to a product a business user can author with. Each milestone ends in a state that can be tested and tuned in the Script lab (`http://localhost:3001/lab`) or the editor before the next one starts. The user flow it serves is the [authoring experience](./authoring-experience.md).

| M | Name | Delivers | Testable via | Status |
|---|------|----------|--------------|--------|
| M0 | Concept and roadmap | [Authoring experience](./authoring-experience.md), this roadmap, [element library](./element-library.md), the verb vocabulary plan in [motion verbs](./motion-verbs.md#vocabulary-roadmap) | review | `Done` |
| M1 | Motion verbs v2 | timing windows (stagger); entrances and exits from a frame side, the centre or an element; lines that meet box edges and retract; `explain`; `focus`; `drill` renamed `zoom` (alias kept); `travel.drop` | lab scripts `focus-child`, `explain-layouts`; engine tests | `Done` |
| M2 | Element library v1 and nesting | nested elements: composites that move as one and can decompose; titled group box; kind registry and renderer registry; card family; `stat` with count-up; elbow connectors; verbs `decompose`, `recompose`, `count` | a lab script per element | `Done` |
| M3 | Outline → storyboard | outline guide and example in the lab; agent: outline → script; storyboard tab (static key frames per section, approve per section); static or print export of key frames | `/lab` | `ToDo` |
| M4 | Animate per section, review mode | motion pass per section; approve and lock; regenerate one section with alternatives; rollback (script versions); D1 presenter notes; D1r fixed-hold review | `/lab` | `ToDo` |
| M5 | Editor prototype | projects and scripts stored in **localStorage** (Supabase with RLS later); opened in the editor; a step-list editor instead of raw JSON; content edits on the frame, such as a status list kept current in two clicks ([UC-LIST-010](./use-cases/lists-and-bullets.md#uc-list-010-edit-a-status-list-in-place)) | editor | `ToDo` |
| M6 | Voice | D2 TTS with captions; then D3 recorded voice or video with alignment; D3.1 rehearse → record | player | `ToDo` |
| M7 | Multi-topic projects | several storylines in one project (schema 3, `Project.stories[]`); topic menu; bridges between topics; replaces the hard-coded story groups | player, editor | `ToDo` |
| Later | Import and AI input | source text → suggested outline (AI); PPT import → outline and key frames that keep the main visuals | `/lab` | `ToDo` |

## M2 increments

M2 ships in three parts, each with its own lab demo:

| Part | Delivers | Demo | Status |
|------|----------|------|--------|
| M2a | Kind registry (`kinds.ts`); `Element.parentId` with child states relative to the parent, resolved to world boxes by the timeline; `detached` children that move in world space; `group` kind with a title child; children laid out inside their composite by the builder; a composite's size comes from its children (never squeezed, may be wider than the frame); lines between any two elements except an element and its own ancestor | `uc-struct-005`, `nested-focus` | `Done` |
| M2b | Composite `card` (variants `icon-left`, `icon-top`, `icon-title-body`, `title-only`; written inline in a script, its parts become children); `text` styles `title` and `body`; `decompose` / `recompose`; every verb accepts nested ids (the element leaves its composite) | `uc-struct-006`, `nested-focus` | `Done` |
| M2c | `stat` with `ElementState.value` and `count`; `list` (rows as children) and `chip`; elbow connectors; `icon-label` and `detail` in scripts compile to cards; card `status` and `flag` | `uc-data-001`, `uc-data-002`, `uc-list-003`, `uc-struct-004` | `Done` |
| M2d | Card `align` (icon-top centres its text) and `iconShape` (`circle`, `rounded`, `square`, `outline`, `plain`); `connect` verb (lines in their own beat); `reshape` `area`; no line drawn to an end outside the view (design rule 7, `offFrameConnectors`); UC-STRUCT-005 demo reworked | `card-styles`, `uc-struct-005` | `Done` |

## Use cases per milestone

The [use-case catalogue](./use-cases/README.md) lists the presentation situations the product must handle, and each case's `Milestone` field says when it is (or will be) supported. Its [implementation sequence](./use-cases/README.md#implementation-sequence) orders the demos:

| Wave | Milestone | Use cases it unlocks |
|------|-----------|----------------------|
| W1 | M1 (`Done`), demos only | Bullets one at a time, icon bullets, overview → zoom and back, overview → focus → parts, main item and parts, hub and spoke, steps with arrows, cycle, inputs → outputs, title, chapter change |
| W2 | M2 | Status bullets, sub-bullets, numbered steps, big number, KPI row, titled containers, card → header |
| W3 | Later (verbs) | Highlight one, status change in place, before and after, two columns, timeline, return to overview, agenda revisited |
| W4 | Later (widgets) | Bars, progress, funnel, org chart, swimlanes, roadmap lanes |

## Notes on order

- **Motion before elements:** M1 proves the explainer moves (structure, then focus on a part) with today's elements. M2 then adds the elements those moves need most: cards whose icon or title can leave the card.
- **Storyboard before editor:** M3–M4 run in the lab with JSON underneath, so authoring is tuned before any editor UI is built (M5).
- **Voice late:** the timing model already takes a duration per segment, so TTS and recordings (M6) do not change the schema.
- **Video export** (Hyperframes) stays parked until the web player flow is proven.
