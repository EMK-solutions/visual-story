# Feature: Storyboard review, one frame at a time

> **Module:** Story playback, [Storyboard studio](./storyboard-studio.md) step 4
> **Status:** `Done`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

Built in phases SR P1 to P5 (2026-12-22). AC-SR-003-4 was tested with a real model the same day ([trial](./test-plans/storyboard-updates-trial.md)).

Step 4 of the studio is a page for writing feedback. The author sees one large frame, plays the story in the same place, selects any part of the frame and writes a note on it. Everything else (script, motion, building blocks, the last update) is one click away and hidden until asked for.

Mock-up: [Storyboard review: UX alternatives](https://claude.ai/artifact/1bqcfNWQnwpkPEmsUf7juo) (private). The product owner chose alternative A on 2026-12-22.

## Problem statement

The page before this one showed everything at once, with the details first. Measured on 2026-12-22 with `sb-round-1-hiring-steps` v3 in a 1440 × 900 window:

- the first key frame started about 1450 px down the page, below the update summary and the building blocks;
- a key frame was 378 px wide, although the window had room for more than twice that;
- the note box sat in the narrowest of three columns, 189 px wide;
- a frame took one note only, and a note could not say which part of the frame it meant.

## The page

```
┌ ← Hiring steps   1 Brief  2 Script  3 Create  4 Review     Version 3 of 3 ▾  Compare  [Update storyboard · 3 notes] ┐
├──────────────┬────────────────────────────────────────────────────────────┬──────────────────────────────────────────┤
│ One frame|All│ 1.2 Write the role brief                       [⤢ Enlarge] │ Notes   Script   Motion   Blocks         │
│ ▾ 1 Five steps ┌──────────────────────────────────────────────────────┐   │ Note on: Scene 1 › Frame 1.2 › Card      │
│   ┌────┐     │ │                                                      │   │ [ What should change?                  ] │
│   │1.1 │ ✓   │ │            the frame, which is also the player       │   │ Applies to: [This frame|Scene 1|Story]   │
│   └────┘     │ │            click a part to select it                 │   │ May change frames 1.2 to 1.6.            │
│   ┌────┐     │ │                                                      │   │ ── This frame ──                         │
│   │1.2 │ 1   │ └──────────────────────────────────────────────────────┘   │ Caption: "Make this text larger"         │
│   └────┘     │   It starts when a manager writes down what the role needs.│ ── All of scene 1 ──                     │
│ ▸ 2 How long │ ▒ Five steps ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒ How long ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒ │ [✓ Approve frame]                        │
│              │ ──●────●────○────○────○─────────────────────────────────── │                                          │
│              │ (Play all) ← [Play] → Restart  9.0s / 41.0s  ☑ Captions    │                                          │
│              │ Play as [With voice|Stills|…] [Sound] [All|This]           │                                          │
└──────────────┴────────────────────────────────────────────────────────────┴──────────────────────────────────────────┘
```

The page uses the full width of the window. Only on large screens is the width limited. The other steps have the same page and top row; their content is narrower.

## How it works for the author

### 1. Open and watch

1. Step 4 opens paused on the first frame (or where the author left it, see below). The frame is the player, with the same controls as the [player's page](./storyline-playback.md) (`PlayerControls`).
2. *Play* plays the story. While it plays there are no pins, no selection and no notes, only the picture, its caption and the time line.
3. A storyboard has no animation yet. *Play as* says how it plays. With a [voice](./studio-voice.md) it has *With voice* first and opens on it, paused (point 8). Without one: *Stills* shows one frame after another, each for as long as its words take; *With speech timing* adds the moves made from the hints (*rough play*); *Motion only* plays those moves without the waits for the speech. Without a voice it is on *Stills* at first, and *Play* or *Restart* turns it to *Motion only*, until the author chooses one; that choice stays until the page is reloaded. *Play this move* in the *Motion* tab shows its one move either way.
4. *Pause* always ends on a frame. Pressed in the middle of a simulated move, the player finishes the move and stops on the frame it leads to. The slider can be dragged anywhere; let go, it settles on the frame shown.
5. With *Play all* off, *Play* goes one frame on; from the last one it goes back to the first. *Captions* off gives the picture their room; *Motion only* has no captions. In *Motion only* each key frame stays 2 seconds longer than its motion needs, so that it can be looked at (`KEY_FRAME_STAY_SECONDS` in `review-config.ts`; no control on the page). It is not the *Motion only* of the player: neither switches the other.
6. *All scenes*, *This scene* and *With neighbours* choose which scenes the strip and the slider cover, and where *Play* ends. *This scene* is that of the frame last chosen in the band, on the strip or with the arrows; playing does not change it. *With neighbours* adds the scene before and the one after. ← and → can leave these scenes, and the strip follows. The band always shows the whole story.
7. These choices last until the page is reloaded, also in another version.
8. *With voice* is shown only when the version has a voice. It plays the simulated moves on the words of the voice: the picture moves in while its line is said, and captions show the words.

| With voice | Behavior |
|---|---|
| A click on a frame, ← →, the slider let go | Rests on the frame, silent; no move is played |
| *Play* | From the first word of the frame shown to the end of the scenes covered. Paused inside a line, it goes on from there. At the end, it starts the scenes covered again |
| *Pause* | While the picture stands, stops there. In a move, stops the sound at once and rests on the frame that was coming |
| *Play all* off | *Play* says the words of one frame and stops; the next press says those of the next frame. After the last one it goes back to the first |
| *Play this move* | Plays the move into the frame shown, with sound |
| *Sound* | A button beside *Play as*; off, the story plays on the same times without sound |

9. While *With voice* is on, one line below the controls says *Loading the voice…*, or why the sound did not come (*It plays without sound.*, with *Try again*), or which scenes are silent: *Scene 3 has no voice and plays silently.* A silent scene takes as long as it would without a voice.
10. When the author had chosen *With voice* and a version has none, it plays *With speech timing*. A new voice opens the same frame again, paused.

### 2. Move between frames

1. The left band lists the scenes with their frames, each scene a card as in *Script*; the card of the scene shown has a dark border. *All* has the same cards. Each frame shows its state: approved, or its number of notes.
2. A scene folds and unfolds. Its number of frames, approvals and notes shows in both.
3. The band, the time line, the arrows and the arrow keys all pick a frame. The band follows the player, and unfolds the scene of the frame shown.
4. *All* shows every frame as a grid with the same states. A click on a frame opens it.
5. A scene of the script that has no key frames yet stands in the band and in *All* as a dashed place, after the scene that is before it in the script. It has no number. Opened, it shows its first line with *Create this scene* and *Edit its script* (without words only the second); a frame, *All* or *Esc* closes it. The player and the arrows pass over it.
6. Under a scene's title stands *Script changed* when its words or description are not those its key frames were made from, *Layout changed* when only its layout is not, and *Removed from the script* when the script no longer has it. On a frame of a changed scene a yellow bar offers *Show the change* (in the *Script* tab) and *Create again*; when the whole story has another shape, the bar says so on every frame and *Create again* ticks all scenes. The scene's menu has *Make this scene again*, and the top bar *3 scenes need key frames*. All of them lead to Create with those scenes ticked; none starts a run.
7. A version opens where the author left it. One made for chosen scenes opens first on its first new key frame, one in a new look where its base was left.
8. *Script* and *Review* show the same scene. *Script* opens the scene of the frame shown. Back in *Review* the same frame and tab are there; when another scene was chosen in *Script*, its first frame, or its dashed place. A scene that the script no longer has leaves *Script* where it was. After a run, or with another version chosen, point 7 counts.
8. *Enlarge* shows the frame over the whole window. Selecting parts and writing notes work there too, with the note in a pop-up beside the part. *Note on this frame* opens it for a note on no part, *Done* closes it.

### 3. Select a part of the frame

1. On a still frame, a click selects what is under the pointer: a group such as a card, or an element that stands alone.
2. A click on what is already selected goes one level in: from the card to the text in it. *Esc* goes one level out.
3. A click on the empty space of a layout area (header, main, row of steps) selects the area. An element that is in no area belongs to the frame directly.
4. The path above the note shows where the selection is, such as *Scene 1 › Frame 1.2 › Row of steps › Role brief card*. Every step of the path can be clicked.
5. With nothing selected, a note is on the frame.
6. The place of a [speaker](./speaker-room.md) is no part: a click on it is a click on the frame. A frame that shows only the speaker has no parts, and takes notes on the frame, its scene or the story.

Keys, everywhere but in a field:

| Key | Does |
|---|---|
| All keys but Esc, while a place without key frames is open | Nothing; *Esc* closes the place |
| ← → PageUp PageDown | The frame before or after; the focus stays in the picture. Except with *Stills*, → plays the move. They also work from a checkbox and the slider |
| Space | Plays and pauses; on a part it selects, on a checkbox it switches it |
| Enter, on a part | Selects it; when it is selected, its first part inside |
| ↑ ↓, on a part | The part before or after on the same level |
| B, held, on a still frame of an update | The same frame in the version before, as *Hold to see before* |
| N and B on a keyboard with another alphabet | The keys at the places of N and B on a US keyboard. A Latin layout, such as Dvorak or AZERTY, keeps the printed letter |
| N, on a still frame | The cursor goes into the note field of what is selected. A part that has the focus is selected first. In *Enlarge* with nothing selected it opens the note on the frame |
| Esc | In the note field: back to the part. In another field: nothing. Else, in this order, one step for each press: closes an open menu, goes one level out, closes *Enlarge* |

### 4. Write notes

1. The author types; the note is saved as they type. There can be several notes on one frame, one scene and the story, and more than one on the same part. Selecting a place opens the last note written there; *Add another note* starts a new one.
2. *Applies to* says how far a note reaches: *This frame* (the default), *This scene* or *Whole story*. A line below names the frames that may change and the approved ones that stay.
3. With a wider reach the selected part is the **example**: "add an orange border", written on the active step of frame 1.2 and applied to the scene, means the active step of every frame of the scene.
4. A click on a scene's title in the band selects the scene, for a note about no part, such as "too many frames here". A click on the frame in the band goes back to a note on the frame.
5. The panel lists the notes that reach the frame shown, in three groups: *This frame*, *All of this scene*, *Whole story*. A click on a note selects its frame and its part. Pins on the picture show the parts with notes, with the numbers of the list. A note whose frame is not in the version can only be deleted there. A note for a frame, a scene, a building block or a key visual that the version does not have stands on every frame, in a last group *Not in this version*, to be deleted.
6. A note on a building block is written in the *Blocks* tab, as today: it changes the block in every frame that uses it.

### 5. Approve

1. *Approve frame* locks a frame: an update cannot change it. On an approved frame *Take back approval* stands in place of the note field; a note for the scene or the story can still be written there. A note for the scene or the story cannot be moved to an approved frame alone. The approval is never taken back without a press. Code checks this after every answer of the model; an update that breaks it is not kept.
2. *Approve all frames* in a scene's menu (`⋯` beside the scene's title in the band) approves every frame of the scene that has no note of its own, and says which ones it left out. *Take back approvals* in the same menu takes back every approval of the scene.
3. A frame is approved or has notes of its own, never both. Notes that reach it from the scene or the story do not block its approval, and do not change it.
4. To keep one frame out of a scene note, the author approves that frame.

### 6. Update and check

1. *Update storyboard* (*Update draft* on an animated draft) in the top bar shows the number of notes. Pressing it opens a short summary: the notes that are sent, how many earlier notes go along, the frames that may change, the frames that stay. Earlier notes are those of the updates that led to this version which were carried out, in full or in part, and reach a frame that may change, also when runs of scenes or new looks lie between; they go along so that what the author asked for before is kept. Notes that were not applied or are marked *Check* do not. It starts nothing: *Start update* inside is the one confirm, and starting it is a paid model run. A changed script does not stop it: an update keeps the words and scenes of its version. It is off, with one reason, while a new look is being applied, when there is no note or more than 200, when a note is for something that is not in the version, when an approved frame has a note of its own, when a note's part is not found, or when no frame may change because every frame the notes reach is approved. Fixed frames never change because of a neighbour: the move between them adapts, and what cannot be done without changing one, the model reports as not applied, with its reason (product owner, 2026-12-22). There is no warning about jumps and no extra button. The server refuses such a run too, before the model is asked: a page with older approvals is told to reload. It also refuses a new version of a storyboard that already has 200, the most it can keep. A note whose block or key visual is seen in an approved frame, or whose frames are all approved, says so.
2. While the update runs, notes and approvals are read-only, and the progress shows in the top bar, in the place of *Update storyboard*: saving, then the current step with its time: *Writing the changes*, *Fixing 3 problems · pass 1 of 2* while the model corrects its answer (at most two passes), *Finishing* while the version is saved. From the first finished answer on, a box below the bar lists the finished steps, each with its time, and the total. It lies over the page, so the frame stays where it is (between about 1200 and 1250 px of window width the longer words can take the bar to a second row); its button in the bar (*Steps of the run*) folds it for the rest of the run. The author can go on looking at the frames. When the connection to the app breaks during the run, the page says that a new version may still come and to reload before changing anything. The row under the bar shows only a failure, or faults left in a kept version.
3. The new version opens with an extra tab, *Update*: each note with *Applied*, *Partly applied*, *Not applied* and the reason, or *Check: this part looks the same*. What needs attention is first: *Not applied*, *Partly applied*, *Check*, then *Applied*. *Check* means that the part the note was written on came back exactly as before, and the model did not say that it left the note out. It is no error, because a note can be carried out by moving a neighbour: the author looks and decides. A click on a note shows its frame; it does not select the part, so the list stays. Below the list: the frames that stayed as they were. While the tab is there, the band and *All* mark the frames that changed (*Changed*) or are new (*New*), as *Compare* finds them, and the tab names them, with the frames that are gone. One difference: for a frame the update kept fixed, only another title, hint or words count, because the check of the update saw that the rest came back as it was. A version laid out by an earlier engine differs in places and looks, which *Compare* still shows; so after an engine change a frame that was free to change can be marked though the model left it as it was.
4. *Hold to see before*, on every version made by an update, shows the same frame in the version before, for as long as the button or the key B is held; a screen reader's press turns it on and off. It says when the frame did not change, and a frame that is new says so. It goes by *Compare*, so after an engine change it can show a difference on a frame that stayed fixed.
5. *Got it* closes the tab. The version menu keeps how many notes were applied, and *Show this update* opens the tab again. The tab is remembered until the page is reloaded; after that it is found there too.

### 7. Change a text by hand

Nothing here calls a model ([ADR-024](../../technical-architecture/adr-024-text-edits-by-hand.md)).

1. A double click on a text, or Enter or F2 on a selected one, opens its words on the picture. Ctrl+Enter or a click outside keeps them, *Esc* drops them. In anything but running text, Enter keeps them too. A single click still selects: first the card, then what is in it; while the tab *Text* is open, at once the text under it. A number and its label are one part with two texts: a double click opens the one it is on.
2. Beside the selected text: size, bold, italic, left, centre, right, colour from the theme, *Reset text*. In *Enlarge* these are on top of the note. The tab *Text* has the same tools; while it is open nothing lies on the picture.
3. The handles at the sides change the width, the box itself can be dragged; a body also has a handle for its height. It rests on the middle of the frame, the edges of its area and other texts (Alt: exactly where it is let go). Alt with an arrow key moves it, with Shift in small steps. A text in a card stays in the card.
4. ⚠ *Also changes frames 1.3 and 1.4*, or *Size, style and place change all 4 copies made from this template*, shows before the first change. A press lists the frames and names the approved ones, which stay approved.
   A text of a template's copy has a choice, *Applies to*: *All 4 copies* (the default) or *Only this one*. A copy changed alone stays a copy: it keeps what it has of its own when the others change that too, and takes over every other change. A smaller title stays smaller, and still turns bold with the others. *Same as the others* takes its own changes back. A copy that differs opens with *Only this one* chosen.
5. ⚠ *Words are cut off* offers only what helps: *Widen box*, *Make box taller*, *Wrap to two lines*, *Shrink text*. A box that now lies on another text or leaves the frame gives a warning, no more.
6. *Undo* and *Redo* (Ctrl+Z, Ctrl+Shift+Z) work after a reload too. The tab lists the steps; *Back to the original* takes back all of them.
7. Title, caption, statement and body get everything. A number and its label are two texts: each is selected, typed, sized and styled alone, and the other one keeps its size and makes room. They share their place: they always stand in the middle of one box, which is moved and made wider for both. Where the width of that box limited the letters, a wider one makes them larger. Chips, lane titles, labels of shapes and numbers of a fixed size get other words only. Words inside a drawing the model made stay with notes, and the tab says so.
8. Edits belong to the version. The version menu counts them, *Compare* shows them, and a version made from an edited one takes them along. The script does not change: these are the words on the picture.
9. Nothing can be changed during a run, while the story plays, or by people who may only read.

### Tabs of the panel

| Tab | Shows |
|---|---|
| *Notes* | The note on the selection, and the notes that reach this frame. Open by default |
| *Text* | The words and the look of the selected text, *Undo*, *Redo* and the list of text edits |
| *Script* | The words spoken on this frame, with the words before and after in grey. For a changed scene, above them, what changed in its words, its description and its layout |
| *Motion* | How the frame arrives (the hint) and what stays; plays that one move |
| *Blocks* | The building blocks seen in this frame; *Show all* lists templates, recurring elements, drawings and icons |
| *Update* | What the update did: after an update until *Got it*, or from *Show this update* |

The chosen tab stays when the frame changes.

## User stories

The test files under *Tested by* are in `apps/story/src/components/create/__tests__/`; `storyboard-doc.test.ts` and `storyboard-notes.test.ts` in `apps/story/src/lib/__tests__/`; `storyboard-update.test.ts` in `apps/story/src/lib/server/__tests__/`; `key-frames-*.test.ts` in `packages/story-core/src/__tests__/`.

### US-SR-001: See the story and its frames large — `Done`

| ID | Criterion | Check | Tested by |
|---|---|---|---|
| AC-SR-001-1 | In a 1440 × 900 window the frame is at least 850 px wide, and the frame, its controls and the note box show without scrolling | eye, measured | By eye, measured in headless Chrome (SR P2): picture 880 × 495, bottom of the controls at 888, at 1440 × 900. Measured again after P4, on a storyboard and an update version: the same picture, controls end at 888, note field at 263, no page scroll; at 1280 × 720 the picture is 720 × 405 and the controls end at 708. With the player's controls (2026-12-23): 880 × 495 and 888 at 1440 × 900; 716 × 403 at 1440 × 780, or 844 × 475 without captions |
| AC-SR-001-2 | Step 4 opens with the player on the first frame; building blocks and the last update are not shown until asked for | auto | `review-board.test.ts`, `update-tab.test.ts` |
| AC-SR-001-3 | Pausing during a simulated move ends on the frame the move leads to | auto | `use-review-playback.test.ts`, `review-board.test.ts` |
| AC-SR-001-4 | *Enlarge* shows the frame over the whole window, and *Esc* with nothing selected closes it | auto | `review-board.test.ts`, `review-selection.test.ts` |
| AC-SR-001-5 | Scenes in the band fold and unfold; the scene of the frame shown unfolds by itself | auto | `frame-band.test.ts`, `review-board.test.ts` |
| AC-SR-001-6 | *Play* turns *Play as* to *Motion only*, unless the author chose one; with *Stills* no move shows | auto | `use-review-playback.test.ts`, `review-board.test.ts` |
| AC-SR-001-7 | The strip, the slider and *Play* cover the scenes chosen: all, the selected one, or it and its neighbours | auto | `scene-range.test.ts`, `use-review-playback.test.ts`, `review-frame.test.ts` |
| AC-SR-001-8 | *Script* and *Review* show the same scene when I go from one to the other, also with an animated draft | auto | `active-scene.test.ts` |

### US-SR-002: Write a note on a part — `Done`

| ID | Criterion | Check | Tested by |
|---|---|---|---|
| AC-SR-002-1 | An area, a group and a single element can each be selected by pointer and by keyboard | auto | `selection-layer.test.ts`, `key-frames-parts.test.ts` |
| AC-SR-002-2 | A frame can have several notes, also two on the same part | auto | `storyboard-notes.test.ts`, `use-open-note.test.ts`, `note-editor.test.ts` |
| AC-SR-002-3 | No pin, selection or note shows while the story plays | auto | `review-board.test.ts`, `review-selection.test.ts` |
| AC-SR-002-4 | The request to the model names the part a note is on, in ids of the answer it wrote | auto | `storyboard-update.test.ts`, `key-frames-update.test.ts`, `key-frames-parts.test.ts` |
| AC-SR-002-5 | Notes written before this change still read, show and are sent | auto | `storyboard-doc.test.ts`, `note-list.test.ts`, `storyboard-notes.test.ts`, `key-frames-update.test.ts` |

### US-SR-003: Write a note for a scene or the story — `Done`

| ID | Criterion | Check | Tested by |
|---|---|---|---|
| AC-SR-003-1 | A note written on a part can apply to the frame, its scene or the story, and its reach can be changed later | auto | `note-editor.test.ts`, `use-open-note.test.ts` |
| AC-SR-003-2 | A scene note shows on every frame of the scene, and only the frames it reaches may change in an update | auto | `note-list.test.ts`, `key-frames-update.test.ts`, `storyboard-update.test.ts` |
| AC-SR-003-3 | The line under *Applies to* names the frames that may change and the approved ones that stay | auto | `note-editor.test.ts`, `reach-words.test.ts` |
| AC-SR-003-4 | "Add an orange border to the active step", written on one card and applied to the scene, changes the active step of each frame that is not approved | eye, a paid run | [Trial of updates that send only changes](./test-plans/storyboard-updates-trial.md#notes-on-one-card) (2026-12-22): met; the approved frame stayed and the note was reported as partly applied. What code does for such a note is tested (AC-SR-002-4, AC-SR-003-2). |

### US-SR-004: Know what an update did — `Done`

| ID | Criterion | Check | Tested by |
|---|---|---|---|
| AC-SR-004-1 | Before an update the author sees what is sent, what may change and what stays | auto | `update-run.test.ts`, `update-summary.test.ts` |
| AC-SR-004-2 | After an update the *Update* tab is open once; after *Got it* it is found in the version menu | auto | `update-run.test.ts`, `update-tab.test.ts` |
| AC-SR-004-3 | The band marks exactly the frames *Compare* calls changed or new; of a frame the update kept fixed, only a changed title, hint or words | auto | `changed-frames.test.ts` |
| AC-SR-004-4 | *Approve all frames* never approves a frame that has a note of its own | auto | `board-review.test.ts`, `scene-menu.test.ts` |

### US-SR-005: Change an animated draft with notes — `Done`

A story that was animated straight from the script is reviewed and changed like a storyboard, and stays animated ([ADR-022](../../technical-architecture/adr-022-notes-on-animated-drafts.md), [plan](./plans/draft-notes/master-plan.md)). Built: the draft on this page with notes, approvals and *Update*, tried with a real model ([trial](./test-plans/draft-updates-trial.md)). *Compare*, *Apply new look* and new variants work for a draft too. Single scenes of a draft can be made again, from *Create* or with *Create again* here; the other scenes stay exactly as they are ([plan](./plans/draft-notes/P5-scene-runs.md)), not yet tried with a real model.

| ID | Criterion | Check | Tested by |
|---|---|---|---|
| AC-DN-1 | A draft opens in *Review* with its frames, its notes panel and its real moves | auto | `review-step.test.ts`, `animated-draft-voice.test.ts` |
| AC-DN-2 | I write notes and approvals on a draft's frames, scenes, parts and building blocks, and they are kept with the version | auto | `review-notes.test.ts` |
| AC-DN-3 | A frame of a draft shows all the words spoken on it, also when it is revealed in steps | auto | `key-frames-sheet.test.ts` |
| AC-DN-4 | *Update* on a draft gives a new version that is animated | auto | `storyboard-update-draft.test.ts`, `update.test.ts`, `update-draft.test.ts` |
| AC-DN-5 | A frame without a note looks and moves as before; the move into it may change only when the frame before it changed | auto | `draft-update.test.ts`, `storyboard-update-draft.test.ts` |
| AC-DN-6 | A note that asks only for another move is carried out, or listed as not applied with a reason | auto, a paid run | `storyboard-update-draft.test.ts`, `update-draft.test.ts`; [trial](./test-plans/draft-updates-trial.md), 2026-12-25 |
| AC-DN-7 | Storyboards of key frames behave as before; their requests to the model are byte-identical | auto | `key-frames-golden-update.test.ts` |
| AC-DN-8 | *Compare* offers drafts, and names a move that changed between two of them | auto | `storyboard-compare.test.ts`, `compare-view.test.ts` |
| AC-DN-9 | *Apply new look* on a draft changes colours and font, no picture and no move | auto | `storyboard-look.test.ts`, `new-look.test.ts` |
| AC-DN-10 | *Create* shows the scenes of a draft as they stand, animates the ticked ones, and says what the others keep | auto | `create-step.test.ts`, `create-ticks.test.ts`, `outlook-words.test.ts` |
| AC-DN-11 | With one scene of a draft made again, every frame and move of the other scenes is the same, but for the move into a frame that follows another one now | auto | `key-frames-scene-run-draft.test.ts`, `storyboard-scenes-draft.test.ts` |
| AC-DN-12 | The new version is an animated draft with the notes and approvals of the kept scenes | auto | `storyboard-scenes-draft.test.ts`, `scenes.test.ts` |
| AC-DN-13 | A scene that cannot stay as it is is named before anything is paid | auto | `storyboard-scenes-draft.test.ts` |

### US-SR-006: Change a text by hand — `Done`

As an author I want to change the words and the look of a text on the frame myself, so that a small correction costs no model run. Built 2026-12-27 ([plan](./plans/text-edits/master-plan.md)); not tried by the product owner yet.

| ID | Criterion | Check | Tested by |
|---|---|---|---|
| AC-TE-1 | I type on the picture; Enter keeps the words, *Esc* drops them, and the focus goes back to the text | auto | `review-text-edits.test.ts` |
| AC-TE-2 | I change size, style, alignment and colour, and nothing else on the frame moves | auto, browser | `review-text-edits.test.ts`, `text-edits.test.ts`, `text-by-hand.test.ts` |
| AC-TE-3 | I make the box wider or move it; a text in a card stays in the card | auto, browser | `text-snap.test.ts`, `text-editing.test.ts` |
| AC-TE-4 | Before the first change I see which frames and copies it reaches, the approved ones named | auto | `review-text-edits.test.ts` |
| AC-TE-5 | When words are cut off I am told, and every fix offered makes them show | auto | `text-editing.test.ts` |
| AC-TE-6 | Edits are saved by themselves; undo works step by step, also after a reload, back to the identical original | auto, browser | `use-text-steps.test.ts`, `storyboards-text-edits.test.ts` |
| AC-TE-7 | An update starts from my words and keeps my looks; words that fail the checks do not stop it | auto, browser with a prepared answer | `storyboards-text-edits.test.ts` |
| AC-TE-9 | A change of a copy is for all copies unless I choose *Only this one*; that copy keeps its difference when all change later | auto, browser | `review-text-edits.test.ts`, `text-edits.test.ts` |
| AC-TE-10 | A double click on the label of a number opens the label, on the number the number; with the tab *Text* open one click selects a text in a card | auto, browser | `review-text-stat.test.ts` |
| AC-TE-11 | A number and its label are selected and changed apart: words, size, bold, italic and colour; the arrow keys go from one to the other | auto, browser | `review-text-stat.test.ts`, `text-edits.test.ts`, `stat-face.test.ts` |
| AC-TE-8 | Nothing can be edited during a run, while the story plays, or by people who may only read | auto | `review-text-edits.test.ts` |

## What the code did before

Facts the implementation had to deal with, checked on 2026-12-22 (`dev`, f225412). Kept to explain the decisions; [ADR-012](../../technical-architecture/adr-012-notes-on-parts-of-a-frame.md) and the code say what holds now.

| Area | Before | What it means |
|---|---|---|
| Notes | One note per place and version; the note id is made from the version, scope and target (`apps/story/src/lib/storyboard-notes.ts`) | Several notes per place need ids that do not come from the place |
| Note shape | A strict schema: `scope`, `target`, `versionId`, `text`, `at` (`storyboard-doc.ts`); an update keeps a copy of the notes it sent | A part needs new optional fields; old documents and old update records must still read |
| Limits | 2000 notes per document, 200 notes in one update | The author must hear about a limit before it is reached |
| What may change | `fixedInputOf` (`packages/story-core/src/key-frames/update.ts`) frees whole frames, by note scope | A note on a part still frees its **whole frame**; the model is told the part, code does not check it |
| A note not carried out | `untouchedNote` in the same file sees whether the frame changed at all | With several notes on a frame, one ignored note can hide behind another that was carried out |
| Parts of a frame | Every kept version stores its layout areas (`Snapshot.areas`) and nested elements (`parentId`). Some elements are in no area (up to 36 in one planning-board version) | Area → group → element can be read from the project, with no change to what the model writes |
| Selecting | `Stage` lets a click reach only the items of a last-frame menu | Selecting parts needs its own layer over the stage |
| Player | `StoryViewer` owns the time, and listens to arrow keys and Space on the whole window; the lab, the gallery and the player use it too | The studio needs to read and set the frame shown; keys must not clash with selecting |
| Page width | `StoryboardStudio` limits every step to `max-w-5xl` (1024 px) | Only step 4 widens |

## Decisions

Product owner, 2026-12-22:

- Alternative A: one frame at a time, a frame band on the left, one panel with tabs on the right.
- Scenes in the band fold. There are no groups of scenes, and none are added.
- Notes show only on a still frame, never during play.
- Several notes per frame and per scene, each linked to a part when the author selects one.
- Scene notes stay, with *Applies to* on each note.
- *Approve all frames* for a scene, and *Pause* finishes the move.
- A summary with a confirm before an update (6.1). Today the button starts the paid run at once.
- *Approve all frames* skips frames with notes of their own, instead of removing the notes.
- *Compare* stays as it is. *Hold to see before* is the quick check beside it.
- The old *Sheet* view goes; *All* takes the place of *Grid*.

Product owner, 2026-12-23:

- One set of play controls for the player and step 4. Two things stay different, because notes belong to a finished frame: step 4 never rests between two frames, and its keys leave selecting and typing alone.
- *Play as* is one choice in place of two checkboxes (*Simulate animation*, *Motion only*), because the second did nothing without the first.
- Steps show stills. *Play* simulates the moves without the waits for the speech, with 2 more seconds on each key frame.
- The band stays as it is, and there is no row of frames under the controls. Other views (scenes at the left, frames at the bottom) come later.

## Out of scope

- **Direct edits** of anything but texts (icons, cards, pictures, the layout). Texts can be changed by hand since 2026-12-27 (US-SR-006); what may come later is in its [plan](./plans/text-edits/master-plan.md#later).
- A check by code that only the selected part changed. Changing one part often moves its neighbours.
- Groups of scenes, replies to notes, several reviewers.
- Editing a move of an animated draft by hand. Notes on a draft are in scope since 2026-12-25 (US-SR-005).
- Phones and narrow windows beyond keeping the page usable.

## Code

Paths without a folder are in `apps/story/src/components/create/`.

| Kind | Path |
|------|------|
| Page | `ReviewStep`, `ReviewStepBar`, `ReviewBoard`, `ReviewTopBar`, `use-compare.ts` |
| Scenes of the script (SS P6) | `review-scenes.ts`, `use-scene-place.ts`, `ScenePlaceView`, `BandPlace`, `SceneMarkLine`, `ScriptChangedBar`, `scene-change.ts`, `SceneChangePart`, `use-script-change.ts` |
| *Apply new look* (SS P6) | `ApplyNewLook`, `new-look.ts`, `use-new-look.ts` |
| Player | `OneFrame`, `ReviewFrame`, `use-review-playback.ts`, `use-review-choices.ts`, `review-config.ts`, `review-time.ts`; shared, in `apps/story/src/components/`: `PlayerControls`, `scene-range.ts`, `SegmentedSwitch` |
| Band and *All* | `FrameBand`, `BandScene`, `BandPlace`, `scene-card.ts` (the border of a scene), `FrameTile`, `AllFrames`, `SceneMenu`, `frame-states.ts`, `scene-approval.ts` |
| Place of the author | `use-review-places.ts` (frame and tab per version, the scene asked for), `use-script-place.ts`, `review-view.ts` (`openingPlace`), both held by `StudioWorkspace` |
| Selection | `SelectionLayer`, `use-selection.ts`, `use-frame-parts.ts`, `packages/story-core/src/key-frames/parts.ts` |
| Notes | `NoteEditor`, `NoteList`, `NotePins`, `NotePopup`, `use-open-note.ts`, `note-list.ts`, `note-places.ts`, `reach-words.ts`, `apps/story/src/lib/storyboard-notes.ts` |
| Text edits (TE) | `TextToolbar`, `TextControls`, `TextNotices`, `TextEditField`, `TextBoxHandles`, `TextOnPicture`, `TextTab`, `TextHistory`, `use-text-editing.ts`, `use-text-steps.ts`, `text-editing.ts`, `text-snap.ts`, `text-layer.ts`, `text-step-words.ts`, `edited-version.ts`, `live-text-steps.ts`; `apps/story/src/lib/version-text-edits.ts`, `lib/server/author-words.ts`; `packages/story-core/src/text-edits/` |
| Update | `UpdateMenu`, `UpdateSummary`, `update-summary.ts`, `RunStatus`, `RunNow`, `RunSteps`, `run-view.ts` (the steps of a run), `UpdateTab`, `update-report.ts`, `use-update-tabs.ts`, `HoldBeforeButton`, `use-hold-before.ts`, `use-base-version.ts`, `packages/story-core/src/key-frames/part-change.ts` |
| Voice (SN P2) | `use-voiced-version.ts`, `use-joined-sound.ts`, `voice-play.ts`, `VoiceNotice`, `voice-notice-words.ts`, `apps/story/src/lib/voiced-version.ts` |
| Keys | `use-review-keys.ts` |
| CSS | `.review-page`, `.review-room`, `.review-picture`, `review-wide` in `apps/story/src/app/globals.css` |

## Related

- [Master plan](./plans/storyboard-review/master-plan.md): how it is built, phase by phase.
- [Storyboard studio](./storyboard-studio.md): the workflow, the update route and the version rules this page keeps.
- [ADR-010](../../technical-architecture/adr-010-key-frames-first.md): key frames first, and what an update may change.
- [ADR-024](../../technical-architecture/adr-024-text-edits-by-hand.md): text edits laid over a version.
- [ADR-012](../../technical-architecture/adr-012-notes-on-parts-of-a-frame.md): notes on parts of a frame, and *Check*.
