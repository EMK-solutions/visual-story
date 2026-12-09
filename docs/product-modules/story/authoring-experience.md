# Feature: Authoring experience

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

This is how a user goes from "I need to explain X" to an animated story. The flow is built so that each step ends in something the user can **see and approve** before the next, more expensive step starts. Content is fixed before layout, layout before motion, and motion before voice. The engine side is in [Motion verbs](./motion-verbs.md) and the [story model](./model.md). The order of delivery is in the [roadmap](./roadmap.md).

## Problem statement

Slide tools ask for the visuals first, so the message is discovered while pushing boxes around. Animation tools ask for keyframes and curves, which business users do not think in. Our users (PMs, team leads, analysts; see [product summary](../../product-summary/product-summary.md)) think in **messages, the things that carry them, and the order they are told in**. The flow below asks for those, in that order, and leaves geometry and timing to the engine.

## User experience

| # | Step | The user does / sees | Approves | Engine object |
|---|------|----------------------|----------|---------------|
| 1 | **Objective** | States the topic, the audience, the one takeaway, the length (e.g. 90 s) and the tone. A multi-topic deck lists its topics | — | `Project` (`intent`) |
| 2 | **Outline** | Writes or edits the sections. Each section has one message, its key items (with an icon idea) and a few lines (format below) | the outline | `Scene`s, elements, `line`s |
| 3 | **Storyboard** | Sees a static filmstrip of the *key frames* of each section. Each frame is a known pattern: list, hub and children, main and columns, comparison, timeline, focus/detail. No motion yet | each section's frames | key `Snapshot`s |
| 4 | **Visual vocabulary** | Picks the look of each item (icon, icon + label, card with icon + title + body, stat, list card, composite card, titled group box; see [element library](./element-library.md)), then the theme | the look | `Element.content`, `Theme` |
| 5 | **Animate** | For each section, motion verbs connect the key frames and add interim frames. The user plays the section in step mode and auto-play, then approves it or asks for an alternative | each section's motion | transitions, interim snapshots |
| 6 | **Delivery mode and voice** | Chooses how the story is driven (modes below): presenter clicks, narrated by TTS, or the user's own voice or video | — | `Speech`, player mode |
| 7 | **Review and present** | Full run in auto-play and step mode; share or embed. Video later | the whole story | player |

### Step 2: the outline

An outline is the story's skeleton in plain text: **what each section says, and with which items**. It holds no layout and no motion. One **section** is one message, usually 3–8 beats. A **beat** is one sentence and one picture.

For the first product tests the user writes the outline by hand, from this guide and example. Later inputs are on the [roadmap](./roadmap.md):
- an AI that turns a source text or description into a suggested outline;
- an import of static slides (PPT) that keeps their main visuals.

```
# Q4 platform plan                        ← title (the objective)
Audience: leadership · Length: 90 s
Takeaway: three pillars, payments first

## Three pillars                          ← section: one message
- main: Platform (icon: layers)            ← the item that is explained
- items: Payments (wallet), Search (search), Mobile (phone)
- say:
  - Our platform rests on three pillars.  ← one line per beat
  - Payments.
  - Search.
  - And mobile.

## Payments in depth
- focus: Payments                          ← move on to one item of the last section
- items: Checkout (shopping-cart), Refunds (refresh-cw), Fraud (shield, warning)
- say:
  - Payments come first this quarter.
  - It covers checkout, refunds and fraud.
```

How the outline maps to a story script:
- `main` + `items` → `explain`;
- `focus` → `focus`;
- a list with no main item → `grow`;
- "zoom in and come back" → `zoom` with `return`;
- a new topic → `travel`.

The agent proposes the verbs, so the user never has to name them. The outline above becomes Example 3 of the [authoring guide](./script-authoring-guide.md).

### Validation: by section, twice

Validate **each section twice**:
- once on the static storyboard (step 3), where content and layout are approved;
- once on the motion (step 5).

Then do a single whole-story pass for the bridges between sections and for pacing. Why per section:
- A section is one message with 3–8 beats. That is the size an agent writes reliably and a person reviews in one sitting.
- Regenerating a section leaves the others untouched. The story stays continuous because sections join on a shared picture (a *join*, see [story model](./model.md)).
- The static storyboard catches wrong content before any motion work. It also doubles as the printable or static export, which answers the audience's need for something to read afterwards.

### Delivery modes

The story's lines can play different roles. These are use cases and are not all built at once; the [roadmap](./roadmap.md) sets the order.

| Mode | Who drives | The lines are | Needs |
|------|-----------|---------------|-------|
| **D1 Presenter** | The presenter clicks Next while talking to people | an internal script or speaker notes, never shown or spoken | step mode (exists), a speaker-notes view |
| **D1r Review** | Auto-play with a short fixed hold per beat (e.g. 1.2 s), to check the motion without waiting for each sentence | ignored for timing | a fixed-hold option in the player |
| **D2 Narrated** | Text to speech per line; optional captions | spoken by a chosen voice | TTS per segment, holds timed by the audio, a captions toggle (exists) |
| **D3 Recorded** | The user's voice or video; the transcript's segments drive the beats | spoken by the user | upload, transcription, alignment of segments to beats |
| **D3.1 Rehearse, then record** | Tune the story with D2, then record over it beat by beat with the lines as a teleprompter. The recording replaces the TTS | spoken by the user | a per-beat recorder, audio replacement |

Today the timing is estimated from the words (150 per minute), which is D2's timing without the audio.

### Multi-topic projects

A presentation often covers several topics. Today a project holds **one** storyline (`Project.story`). The slide editor's "story groups" are hard-coded lists of separate demo projects, not user data. Until [roadmap](./roadmap.md) M7 (several storylines per project, sharing theme and assets, with a topic menu), one project is one storyline and its sections are scenes.

## Functional requirements

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-001 | An outline format with a guide and example that a user can write by hand | Must | `InProgress` (this doc) |
| FR-002 | Outline → story script by an agent following the [authoring guide](./script-authoring-guide.md) | Must | `ToDo` |
| FR-003 | Static storyboard of key frames per section, approve per section | Must | `ToDo` |
| FR-004 | Motion per section: play, approve, regenerate one section | Must | `ToDo` |
| FR-005 | Delivery modes D1 and D1r | Should | `ToDo` |
| FR-006 | D2 narrated (TTS), then D3 / D3.1 recorded | Should | `ToDo` |
| FR-007 | AI outline from a source text; PPT import | Could | `ToDo` |
