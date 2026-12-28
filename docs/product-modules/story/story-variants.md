# Feature: Variants of a story

> **Module:** Story authoring
> **Status:** `Done`
> **Priority:** `P1-high`
> **MVP:** No

## Overview

One script, several visualisations. A **variant** is one of them, of one of two kinds:

| Kind | What it is for | What the model gets |
|---|---|---|
| **Same content, another format** | The same story on another screen: 9:16 for a phone from 16:9, or back | The script, and the key frames of the variant it adapts, to lay out anew |
| **New visuals** | Completely different pictures for the same script | The script only. Nothing of another variant |

Decisions: [ADR-016](../../technical-architecture/adr-016-story-variants.md), [ADR-017](../../technical-architecture/adr-017-one-look-for-all-variants.md) (one look), [ADR-025](../../technical-architecture/adr-025-two-kinds-of-variants.md) (the two kinds). Plan: [story variants](./plans/story-variants/master-plan.md). It is part of the [storyboard studio](./storyboard-studio.md).

## What is shared

| Shared by all variants | Own to each variant |
|---|---|
| Name of the storyboard | Name of the variant, such as "Vertical" |
| Goal: audience, takeaway, what it is for | Shape, usual speaker layout, and layouts set for single scenes |
| Scenes: order, title, speech, what the scene shows | Model |
| **The look**: style, pace, colours, font | A look of its own, when the author wants one |
| | Versions, current version, notes, approvals |

An edit of the script reaches every variant. Each shows which of its scenes are out of date, and the author chooses where to make them again. Every variant is made and paid for by itself.

## User stories

#### US-SV-101: Another visualisation of the same script — `Done`

As an author I add a variant to my storyboard, so that I get a tall story or another look without copying the script.

- [x] AC-1: *New variant* asks for the kind and a name, and for new visuals also the shape. No model is asked, and the variant starts without key frames.
- [x] AC-2: A new variant has the settings of the one it was made from. A change of its shape, own look, layouts, versions, notes or approvals never changes another variant.
- [x] AC-3: A variant that was made as a copy, before there were two kinds, still works: it can be updated, partly made again and given a new look.
- [x] AC-4: A storyboard with one variant looks and works as before, plus the way to add one.

#### US-SV-107: The same content in another format — `Done`

As an author I make a tall story from my wide one, so that people on a phone see the same content.

- [x] AC-1: The requests for key frames and for an animated draft hold the current key frames of the source, only of the scenes that are made (`adapted-story.test.ts`, `editions.test.ts` of the storyboard agent).
- [x] AC-2: They ask for the same key frames, things and texts, and for a new layout, not a scaled one (`adapted-story.test.ts`).
- [x] AC-3: A scene whose words have changed since is told by the new words (`adapted-story.test.ts`).
- [x] AC-4: *Create* names the source and its version. Without key frames there, it says that new ones are made from the script alone (`edition-words.test.ts`, `edition-menu.test.ts`).
- [x] AC-5: It cannot be chosen while the open variant has no key frames.

Not tried yet with a real model.

#### US-SV-108: New visuals for the same script — `Done`

- [x] AC-1: The first request is the same, letter by letter, as in a storyboard without other variants (`editions.test.ts` of the storyboard agent).
- [x] AC-2: Only the scenes that were ticked have key frames.
- [x] AC-3: The versions of a variant count from v1 (`version-names.test.ts`).
- [x] AC-4: When a run keeps scenes that were made in another style or pace, *Create* names them and warns (`kept-style.test.ts`, `outlook-words.test.ts`).

#### US-SV-102: One script for all variants — `Done`

- [x] AC-1: Words, titles, descriptions, order and goal changed in one variant are the same in all.
- [x] AC-2: The scenes this makes out of date are marked in every variant, and only they are ticked on *Create*.
- [x] AC-3: *Brief* and *Script* say what counts for all variants and what for this one, when there are two or more.
- [x] AC-4: A pasted script with the scenes in another order keeps the layouts of every variant with their scenes.

#### US-SV-103: Find my way between variants — `Done`

- [x] AC-1: The top row names the variant and lists the others with their shape, own look and state. During a run they cannot be switched, and the page says why.
- [x] AC-2: A variant can be renamed and archived and brought back. The last one that is not archived stays.
- [x] AC-3: The address opens the same variant again.
- [x] AC-4: The list of storyboards names the variants.

#### US-SV-104: See variants side by side — `Done`

- [x] AC-1: *Compare* shows the key frames of two variants scene by scene, each in its own shape, without a verdict on what changed.

#### US-SV-106: One look for all variants — `Done`

As an author I change the colours once and all variants follow, because most of mine differ only in their format.

- [x] AC-1: A change of style, pace, colours or font in one variant counts for all that share the look, and for no other (`story-editions.test.ts`, `storyboards-editions.test.ts`).
- [x] AC-2: *Use an own look* starts as the shared look; *Use the shared look* goes back and asks first when the looks differ. A save that was under way does not undo it (`edition-cards.test.ts`, `storyboards-editions.test.ts`).
- [x] AC-3: *Brief* shows the variants as cards; one click opens one and stays on *Brief*. A look is named only when it is an own one (`edition-cards.test.ts`).
- [x] AC-4: Key frames made in another look stay as they are, and their variant says *new look not applied* (`edition-states.test.ts`).
- [x] AC-5: The scene the author is at stays when another variant is opened (`edition-cards.test.ts`).

#### US-SV-105: Older storyboards — `Done`

- [x] AC-1: A storyboard from before opens as one variant with everything it had, and its old file is kept.
- [x] AC-2: In a storyboard whose variants each had a copy of the look, no variant looks different. The look most active variants had is the shared one; any other stays an own look.

## In the studio

- **Menu** in the top row, after the name of the storyboard (`EditionMenu`). With one variant it is *New variant*. With more it bears the name of the open one and lists the others with shape, own look and standing: *up to date*, *2 scenes out of date*, *no key frames yet*. *Rename*, *Archive* and *Bring back* are there too. Opening another variant saves first and keeps the step; a new one opens at step 1. During a run and while a new look is applied no other variant can be opened or added. The page stays editable while a variant is made: what was typed is saved before the new one opens, and a run started meanwhile keeps the open one.
- **Cards** on *Brief*, under the goal, for two or more (`EditionCards`): outline of the shape, name, standing, and `Own look: Lora` with only what differs from the shared look. *New variant* opens the form under them. How the variants stand is asked for again a moment after a change.
- **The heading *Look*** (`LookShare`) says *Same in all variants*, *Used by 2 of 3 variants* or *Only this variant*, with *Use an own look* or *Use the shared look*. The same content in another format has the look of its source; new visuals start with an own look. Both can be changed here.
- **New look not applied**: *Apply new look* gives key frames new colours and a new font at no cost; a new style or pace needs a run.
- With colours chosen by the model, variants share that choice but not the colours; the page says so.
- **Marks** *All variants* and *This variant* (`ScopeMark`) on *Brief* and *Script*, only when there are two or more.
- **Versions** are numbered in their variant, from v1 (`versionNameIn`, `useVersionName`). Their ids count over the whole storyboard and are not shown. After *Delete all versions* the numbers start at v1 again.
- **Compare** lists the current key frames of the other variants under *Other variants*. Scenes are paired by the scene of the script they were made from, else by the same words.
- The address holds the variant (`&edition=e2`) once one was chosen.

## Data and API

The stored form is `StoredStoryboard` (`apps/story/src/lib/story-editions.ts`); everything else works with one variant as a `StoryboardDoc`. The limits of 200 versions, 2,000 notes and 4,000 approvals count per variant. A storyboard holds at most 12 variants, archived ones included.

| Route | What it does |
|---|---|
| `GET /api/storyboards/<id>?edition=e2` | `{ doc, editionId, editions }`: one variant and the list of all. Without `edition`: the first that is not archived |
| `PUT …?edition=` with `hasOwnLook` | Whether the page took the look for the variant's own. When it is the other kind by now, the look is left out of the save |
| `PUT …?edition=`, `GET …/estimate?edition=`, `POST …/versions?edition=`, `editionId` in `POST /api/storyboard-agent` | Work on this variant. Without it: the variant of the base version, else the only one there is; with several, archived ones included, 400 |
| `GET …/editions` | All variants with `outdated`: how many scenes are new, changed or gone since their key frames were made; null: not known, or no key frames; and `isLookNew`: they were made in another look. Reads their projects |
| `POST …/editions` | `{ name, from, shape, start: 'empty' \| 'adapt' \| 'copy', look: 'shared' \| 'own' }`: a new variant. `adapt` stores `from` as `adaptedFrom`; 400 without key frames there. `copy`, which the studio does not offer, takes the current key frames of `from` with their notes and approvals, or the current animated draft, which stays one; 400 in another shape |
| `PATCH …/editions/<e>` | `{ name }`, `{ isArchived }` or `{ hasOwnLook }`; 409 for archiving the last one |

*Restore* and *Apply new look* find the variant from the version.

## Later

- Translations ([ADR-016](../../technical-architecture/adr-016-story-variants.md#languages-later)).
- Own words or descriptions per variant.
- **Alternatives of one scene** (wanted by the product owner, 2026-12-27): the model makes several alternatives of the same scene and the author chooses one, above all for the first one or two scenes. They belong to a version, not to a variant ([sketch](./plans/story-variants/master-plan.md#alternatives-of-one-scene)).
