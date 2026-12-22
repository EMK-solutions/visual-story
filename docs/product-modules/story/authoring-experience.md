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
| 3 | **Storyboard** | Sees a static filmstrip of the *key frames* of each section. Each frame is a whole picture, written as a title and a layout: one big element, a row, a list, columns, a grid, a sidebar with detail, a hub with a ring around it (later: sequence, timeline, tree, comparison). No motion yet. The model writes it as a [storyboard spec](./storyboard-spec-guide.md) (spec v2, [vocabulary](./plans/key-snapshot-layouts/vocabulary.md)), and code derives the motion. In a story where a picture [stays while the speech goes on](./motion-verbs.md#a-picture-that-stays), each frame lists its speech segments with the numbers of the voice panel | each section's frames | key `Snapshot`s |
| 4 | **Visual vocabulary** | Picks the look of each item (icon, icon + label, card with icon + title + body, stat, list card, composite card, titled group box; see [element library](./element-library.md)), then the theme | the look | `Element.content`, `Theme` |
| 5 | **Animate** | For each section, motion verbs connect the key frames and add interim frames. The user plays the section in step mode and auto-play, then approves it or asks for an alternative | each section's motion | transitions, interim snapshots |
| 6 | **Delivery mode and voice** | Chooses how the story is driven (modes below): presenter clicks, narrated by TTS, or the user's own voice or video | — | `Speech`, player mode |
| 7 | **Review and present** | Full run in auto-play and step mode; share or embed. Video later | the whole story | player |

The [Storyboard studio](./storyboard-studio.md) (built, [ADR-010](../../technical-architecture/adr-010-key-frames-first.md)) is these steps as an author's page rather than the Script lab: steps 1 and 4 become *Brief* (goal, colours, font, style, pace), step 2 becomes *Script* (the scenes, each with the words the author wrote beside a description of the picture), step 3 becomes *Create* (every scene with its first key frame and a tick, one action for the ticked scenes with its time and cost) and *Review* (the storyboard of key frames with key visuals and a transition hint into each frame, then steered by notes and approvals); step 5 is the next plan.

### Step 2: the outline

An outline is the story's skeleton in plain text: **what each section says, and with which items**. It holds no layout and no motion. One **section** is one message, usually 3–8 beats. A **beat** is one sentence and one picture.

The user doesn't have to write this format. In the [Script lab](./motion-verbs.md#script-lab)'s *Describe* step they describe the story in their own words (the **brief**: topic, audience, length, what to go deeper into). A model then drafts the outline (`generateOutline`, following the [outline authoring guide](./outline-authoring-guide.md)), and the user edits the draft in the *Outline* step. Writing the outline by hand still works. A user who has the speech already skips this step: *Use my script*, *Draft animation* goes from the script to a storyboard with a voice, in the author's own words ([script to draft](./script-to-draft.md#what-the-user-does-in-the-lab)). An import of static slides (PPT) that keeps their main visuals is on the [roadmap](./roadmap.md).

The outline stays as the format between the brief and the script, for three reasons. It fixes the shape (sections become scenes, `say` lines become beats), so the script generator can be checked and retried mechanically. It is what the user approves before any motion is made. And it is small enough to review in one sitting.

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

Fields of a section, one per line:

| Field | Meaning |
|-------|---------|
| `- main: Label (icon)` | The item the section explains |
| `- items: A (icon), B (icon, tone)` | The section's items, comma-separated. In the parentheses: a [lucide](https://lucide.dev/icons) icon name, optionally `icon:` before it, and optionally a tone role (`accent`, `warning`, …) |
| `- focus: Label` | Move on to an item of an earlier section |
| `- hint: zoom` or `travel` | Ask for that motion instead of letting the agent choose |
| `- say:` then indented `- line` | One line per beat, at most 8 per section |

The header takes `Audience:`, `Length:` (`90 s`, `2 min` or `1:30`) and `Takeaway:`, on one line separated by `·` or on separate lines. Text after `←` is a comment.

How the outline maps to a story script:
- `main` + `items` → `explain`;
- `focus` → `focus`;
- a list with no main item → `grow`;
- "zoom in and come back" → `zoom` with `return`;
- a new topic → `travel`.

The agent proposes the verbs, so the user never has to name them. The outline above becomes Example 3 of the [authoring guide](./script-authoring-guide.md).

### What an outline can show (first version)

Every outline item becomes a **card with a Lucide icon and a label** (`icon-label`), with an optional tone. The section's fields pick the motion verb and the picture:

| Section fields | Verb | Picture |
|---|---|---|
| `main` + `items` | `explain` | The main card, then its items around it (`around`), as a tree below it (`below`), or as a column beside it (`right`), each linked to it by a line |
| `items` only | `grow` | Items join one per beat in a row (steps in time) or a column (a ranking) |
| `focus: X` + `items` | `focus`, then `explain` | X becomes the header (or left rail) of a fresh picture, the rest leaves, then this section's items explain X |
| `hint: zoom` | `zoom` with `reveal` and `return` | The camera zooms into one item, shows detail below it, and comes back (two beats) |
| `hint: travel` | `travel` | The camera pans to empty space for the new items, keeping what links them |

When a section has more `say` lines than these verbs need, the script agent may also use `connect` (lines in their own beat), `reshape` (for example into a `cycle` around a hub) or `count`.

Not reachable from an outline yet, though the engine and the script format have them: `stat` numbers, `list` cards, `group` boxes, `detail` cards with a body sentence, `card` variants and status flags, and `decompose`/`recompose`. They need new outline fields, and the visual vocabulary step (step 4) is where they belong. Charts, tables and images are not in the engine yet.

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
| **D2 Narrated** | Text to speech per line; optional captions | spoken by a chosen voice | TTS per segment (the lab's *Use my script* makes a generated voice with a time per segment), holds timed by the audio, a captions toggle (exists). Scenario S3 in the [roadmap](./roadmap.md#main-scenarios) |
| **D3 Recorded** | The user's voice or video; the transcript's segments drive the beats | spoken by the user | upload, transcription, alignment of segments to beats. Scenarios S1 (video) and S2 (audio) in the [roadmap](./roadmap.md#main-scenarios) |
| **D3.1 Rehearse, then record** | Tune the story with D2, then record over it beat by beat with the lines as a teleprompter. The recording replaces the TTS | spoken by the user | a per-beat recorder, audio replacement. Scenario S3 in the [roadmap](./roadmap.md#main-scenarios); voice sync (`VS0` to `VS3`) builds its second half, with one recording for the whole story; recording a single line again comes later |

Today the timing is estimated from the words (150 per minute), which is D2's timing without the audio.

### Multi-topic projects

A presentation often covers several topics. Today a project holds **one** storyline (`Project.story`). The slide editor's "story groups" are hard-coded lists of separate demo projects, not user data. Until [roadmap](./roadmap.md) M7 (several storylines per project, sharing theme and assets, with a topic menu), one project is one storyline and its sections are scenes.

## Functional requirements

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-001 | An outline format with a guide and example that a user can write by hand | Must | `Done` (`parseOutline`; lab *Outline* panel) |
| FR-002 | Outline → story script by an agent following the [authoring guide](./script-authoring-guide.md) | Must | `Done` (`generateScript({ outline })` improving the `outlineToScript` baseline, falling back to it; `/story-agent <file.outline.md>`) |
| FR-003 | Static storyboard of key frames per section, approve or request a change per key frame, comment on any interim frame | Must | `Done` (lab *Storyboard* tab, interim frames as a thumbnail strip, `<name>.review.json`, print view) |
| FR-009 | Send a story's frame change requests to the agent, which revises only the sections they name | Should | `Done` (KS5: *Revise with notes*) |
| FR-004 | Motion per section: play, approve, regenerate one section | Must | `ToDo` |
| FR-005 | Delivery modes D1 and D1r | Should | `ToDo` |
| FR-006 | D2 narrated (TTS), then D3 / D3.1 recorded. Voice sync comes first; see the [main scenarios](./roadmap.md#main-scenarios) | Should | `ToDo` |
| FR-007 | AI outline from the user's own description (brief) | Could | `Done` (`generateOutline`, lab *Describe* step, `/api/outline-agent`) |
| FR-008 | AI outline from a source document; PPT import | Could | `ToDo` |
