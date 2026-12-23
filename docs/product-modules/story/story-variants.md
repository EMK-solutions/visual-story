# Feature: Variants of a story

> **Module:** Story authoring
> **Status:** `InProgress`
> **Priority:** `P1-high`
> **MVP:** No

## Overview

One script, several visualisations: a wide and a tall story, or several looks in the same shape. A **variant** is one of them.

Decision: [ADR-016](../../technical-architecture/adr-016-story-variants.md). Plan: [story variants](./plans/story-variants/master-plan.md). It is part of the [storyboard studio](./storyboard-studio.md).

## What is shared

| Shared by all variants | Own to each variant |
|---|---|
| Name of the storyboard | Name of the variant, such as "Vertical" |
| Goal: audience, takeaway, what it is for | Shape, usual speaker layout, and layouts set for single scenes |
| Scenes: order, title, speech, what the picture shows | Style, pace, colours, font, model |
| | Versions, current version, notes, approvals |

An edit of the script reaches every variant. Each shows which of its scenes are out of date, and the author chooses where to make them again. Every variant is made and paid for by itself.

## User stories

#### US-SV-101: Another visualisation of the same script — `InProgress`

As an author I add a variant to my storyboard, so that I get a tall story or another look without copying the script.

- [ ] AC-1: *New variant* asks for a name, the shape and how to start: empty, or with the current key frames (same shape only). No model is asked.
- [ ] AC-2: A new variant has the settings of the one it was made from. A change of its shape, look, layouts, versions, notes or approvals never changes another variant.
- [ ] AC-3: A copy brings the notes and approvals of the key frames along. It can be updated, partly made again and given a new look.
- [ ] AC-4: A storyboard with one variant looks and works as before, plus the way to add one.

#### US-SV-102: One script for all variants — `InProgress`

- [ ] AC-1: Words, titles, descriptions, order and goal changed in one variant are the same in all.
- [ ] AC-2: The scenes this makes out of date are marked in every variant, and only they are ticked on *Create*.
- [ ] AC-3: *Brief* and *Script* say what counts for all variants and what for this one, when there are two or more.
- [ ] AC-4: A pasted script with the scenes in another order keeps the layouts of every variant with their scenes.

#### US-SV-103: Find my way between variants — `InProgress`

- [ ] AC-1: The top row names the variant and lists the others with their shape, style and state. During a run they cannot be switched, and the page says why.
- [ ] AC-2: A variant can be renamed and archived and brought back. The last one that is not archived stays.
- [ ] AC-3: The address opens the same variant again.
- [ ] AC-4: The list of storyboards names the variants.

#### US-SV-104: See variants side by side — `ToDo`

- [ ] AC-1: *Compare* shows the key frames of two variants scene by scene, each in its own shape, without a verdict on what changed.

#### US-SV-105: Older storyboards — `Done`

- [x] AC-1: A storyboard from before opens as one variant with everything it had, and its old file is kept.

## Data and API

The stored form is `StoredStoryboard` (`apps/story/src/lib/story-editions.ts`); everything else works with one variant as a `StoryboardDoc`. The limits of 200 versions, 2,000 notes and 4,000 approvals count per variant. A storyboard holds at most 12 variants, archived ones included.

| Route | What it does |
|---|---|
| `GET /api/storyboards/<id>?edition=e2` | `{ doc, editionId, editions }`: one variant and the list of all. Without `edition`: the first that is not archived |
| `PUT …?edition=`, `GET …/estimate?edition=`, `POST …/versions?edition=`, `editionId` in `POST /api/storyboard-agent` | Work on this variant. Without it: the variant of the base version, else the only one there is; with several, archived ones included, 400 |
| `POST …/editions` | `{ name, from, shape, start: 'empty' \| 'copy' }`: a new variant. `copy` takes the current key frames of `from` with their notes and approvals; 400 in another shape |
| `PATCH …/editions/<e>` | `{ name }` or `{ isArchived }`; 409 for archiving the last one |

*Restore* and *Apply new look* find the variant from the version.

## Later

- Translations ([ADR-016](../../technical-architecture/adr-016-story-variants.md#languages-later)).
- Own words or descriptions per variant.
- [Alternatives of one key frame](./plans/story-variants/master-plan.md#alternatives-of-one-key-frame).
