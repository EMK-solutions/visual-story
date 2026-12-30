# Feature: Storyboard studio

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P1-high`
> **MVP:** Yes

## Overview

The Storyboard studio is where an author makes a story in steps they can see and steer: first the look, then the scenes and their words, then a **storyboard** of static key frames, and only after that the animation. Each step ends in something the author approves before the next, more expensive one starts.

Today the Script lab turns a whole script into a finished animation in one model call (*Draft animation*). That is quick when the draft is close, and costly when its direction is wrong: every note sends the whole story back. The studio adds a cheaper first pass. *Create storyboard* answers with the key frames of every scene, the **key visuals** that recur in them, and a **transition hint** into each frame, in plain words. The author marks frames, writes notes, and updates only what the notes name. *Create animated draft* (the one-pass mode of today) stays one click away.

Plan and decisions: [master plan](./plans/storyboard-studio/master-plan.md). Decision record: [ADR-010](../../technical-architecture/adr-010-key-frames-first.md) (Proposed). Animating approved scenes is the next plan ([roadmap](./roadmap.md#storyboard-studio-later)).

## The workflow

```
 1 Brief               2 Script              3 Create                  4 Review                (next plan)
 goal, colours,     →  scenes: words and  →  storyboard: key       →  approve, notes,       →  Animate
 font, style, pace     description           frames, key visuals,     update, versions          approved scenes
                                             hints; or an
                                             animated draft
```

The steps are named **Brief, Script, Create, Review**, each with a page of its own ([studio steps plan](./plans/studio-steps/master-plan.md)). How key frames are made scene by scene: [ADR-014](../../technical-architecture/adr-014-key-frames-scene-by-scene.md); [trial](./test-plans/studio-steps-trial.md) with a real model.

## Words used

| Word | Meaning |
|---|---|
| **Storyboard** | The key frames of a story, each with the words it covers and a hint for the move into it, and the key visuals. No motion is made yet |
| **Key frame** | A whole picture the viewer stops on. It covers one or more speech segments |
| **Key visual** | An element that recurs across frames ("the warehouse", "a parcel", "the price tag"): made once, with a name and a role, and used by id in every frame it is in, so it looks the same everywhere and can move later. Since TT P4 the key visuals only name and order the building blocks; the Review step no longer shows them as a strip |
| **Building block** | A thing the storyboard is built from, worked out by code: a template with its copies, an element in two or more key frames, a drawing or an icon. The Review step shows each alone; a note on it changes it in every frame it reaches |
| **Transition hint** | How the story gets into a key frame from the one before: one or more move words (`cut`, `fade`, `move`, `build`, `zoom-in`, `zoom-out`, `pan`, `count`, `morph`, `replace`; up to three that together say the move: `cut` alone, at most one camera word, `fade` only with a camera word), one sentence, and the key visuals that stay |
| **Rough play** | The storyboard played with moves code makes from the hints, at no model cost; step 4 plays it in the large frame (*Play as*) |
| **Animated draft** | Every picture and every move from one model call: the mode of the Script lab's *Draft animation*, in spec v3 |
| **Version** | What one *Create*, *Update* or *Apply new look* made. Earlier versions can be compared and restored |
| **Speech segment** | The smallest piece of the script with its own time (as in [script to draft](./script-to-draft.md#words-used)) |

## The storyboard document

A storyboard is a document of its own (ADR-010), not a project: projects are made from its versions. It holds one script and one or more [variants](./story-variants.md) of it (ADR-016). The goal and the words of the scenes are shared; the other settings, the layouts, versions, notes and approvals belong to a variant. Read as one variant, it has:

- **Settings**: the goal (audience, one takeaway, what it is for), the style and pace presets with the author's own text when they customised one, the theme (a preset, or *Let the model choose*), the font, the model picked under *Advanced* (only large and middle models are offered, never a small one such as GPT-6 Luna or Haiku; a stored storyboard that names one gets the default), and the **format**: the shape of the story (16:9 or 9:16) and the usual layout of its scenes with a speaker ([speaker-room.md](./speaker-room.md); never the speaker alone). The format is no part of the look, so *Back to default look* keeps it. Older documents read as 16:9 without a speaker.
- **Scenes** with stable ids: a title, what the scene shows (never spoken) and its speech, and in `staging` a layout of its own when it differs from the usual one. *Duplicate* copies the layout, a pasted script keeps the id and the layout of the scene with the same words, else the same title, else (when there are as many scenes as before) the same place, and an example comes with new ids and without layouts. For a scene that the speaker fills, what it shows is not sent to the model, and a change of it asks for no new key frames. The scenes read from and write to today's script format (`# title`, `> what it shows`, the speech), by the same rules as the script plan, so a plain narration opens as one scene.
- **Versions**: one record per *Create*, *Update* or *Apply new look* (mode, the version it was based on, what it was made from, the files of its answer, project and prompt, cost, seconds; an update also records the notes it was sent, what stayed fixed, the notes not applied, and in `toCheck` the notes whose part came back the same though the model did not list them), and the current version. There are six modes: `storyboard` (a whole storyboard), `animated`, `update`, `scenes` (a run that kept other scenes), `look` (*Apply new look*) and `copy` (the first version of a variant made with key frames; it names its source in `copiedFrom`). `update`, `scenes` and `look` name their base in `basedOn`. `scenes` lists the scenes of the version: the document's scene, the title, description and segments it was made from, and its scene in the answer; for versions stored before, it is worked out. A version of mode `scenes` also has `kept`, the scenes and key frames taken over, by the ids of the answer.
- **Notes** of the author and **approvals** of key frames. Both belong to a version: a note is on the story, a scene, a key frame or a **building block** **of that version** (several notes per place and version, each with the key frame it was written on and the part of it in `on`, `{ frameId, part? }`, when it was written on one; one note per building block, whose id is `template:<name>` or `element:<id>`; an update takes at most 200 notes; older notes on key visuals still read and are still sent, but the studio no longer writes them), an approval is on a key frame of it. Step 4 shows the notes and approvals of the version shown, so nothing moves when versions change: a new version from *Create* starts with copies of the notes and approvals of the scenes it kept, and one from *Apply new look* with copies of all (the base keeps its own; an approval is copied only when the key frame still looks as in the stored project); a new version from *Update* starts with no notes and with the approvals of its base version on the frames that stayed fixed (the server adds them when it keeps the version); *Restore* only changes which version is current. Documents written before approvals existed read with none.

**Layouts are stored as chosen and fitted when used** (`lib/story-format.ts`). `beside` is for 16:9 and `stacked` for 9:16, but the document may hold either, so trying the other shape and going back loses nothing:

| Stored | Used in 16:9 | Used in 9:16 |
|---|---|---|
| `beside`, any side and share | itself | the speaker below, half the height |
| `stacked`, any place and share | the speaker on the left, animation 60% | itself |
| `content`, `speaker`, `over` | itself | itself |

The room for the animation is the story's in every scene: a scene stores the place of the speaker only (`stagingOfScene`), and a share found on one is ignored. Another room in *Brief* is therefore a changed layout for all scenes that share the picture.

A version records in `input.layout` the shape and the fitted layout of each of its scenes, by their segments. It is the only place a version keeps them, and it is left out for 16:9 without a speaker.

**Files and API.** On the hosted site a story is in the database of its workspace, and its sound in a private bucket ([ADR-023](../../technical-architecture/adr-023-hosted-stories.md)). In development without the log-in it is files (git-ignored): one folder `apps/story/storyboards/<id>/` with `storyboard.json` and, per version, `<v>.answer.json`, `<v>.project.json`, `<v>.prompt.json`. Changes of one storyboard run one after the other; each file is written to a temp file and renamed. A storyboard holds at most 40 scenes, 200 speech segments and 200 versions; one run makes at most 12 scenes with 80 segments.

| Route | What it does |
|---|---|
| `GET`, `POST /api/storyboards` | List (newest first); create `{ name? }` |
| `GET`, `PUT /api/storyboards/<id>` | Read the document (`?since=<updatedAt>`: `{ unchanged: true }` when the storyboard still has that time); replace name, settings, scenes, notes and approvals (never the current version: a body with it is refused). `knownVersionId`, optional: the newest version the page knows, null for none. The stored notes and approvals of later versions then stay, so a page that did not see a run end cannot delete the marks copied for it; the answer brings them to the page. Without it notes and approvals are replaced whole. `base`, sent by the page: for each part it changed, the value it started from (with `unsure`, what saves without a clear answer sent). Then only those parts are written, merged with what is stored; when one of them was changed by somebody else too, or the merged lists are over a limit, 409 `{ error, parts }` and nothing is saved |
| `POST /api/storyboards/<id>/restore` | `{ versionId }`: make an earlier version the current one (*Restore*) |
| `POST /api/storyboards/<id>/versions` | Keep a new version (answer, project, prompt); it becomes the current one. A project that is not a story is refused (400, also by the store itself); a storyboard that holds the most versions it can keep answers 409 |
| `DELETE /api/storyboards/<id>/versions` | `?newest=<v>` (and `?edition=<e>`): *Delete all versions* of the variant, with their files, notes and approvals. `newest` is the newest version the page knows; when the variant has another by now, nothing is deleted (409) |
| `GET /api/storyboards/<id>/versions/<v>` | A version with its answer, project and prompt |
| `GET /api/storyboards/<id>/estimate` | What each create action would about cost and take, and why none can run now (no words, too long, a provider without key). Reads the storyboard and the guides; no model call. With `?scenes=<ids>&base=<v>` (`base` left out when there is none): the same for a run of these scenes |
| `POST /api/storyboards/<id>/look` | `{ versionId }`: *Apply new look*. The stored project of the version, drawn in the colours and font of the saved settings, is kept as a `look` version with copies of all notes and approvals. No model call. An animated draft gets it too and keeps its pictures and moves. 400 when the look is the same, or when the colours change and the version has no guide record; 409 when no version can be added |
| `GET /api/storyboard-presets` | Style and pace presets with the text of their guide part |
| `GET /api/storyboard-examples` | The examples of *Start from an example* (id, title, whether they have scenes) |
| `GET /api/storyboard-examples/<id>` | One example with its script text |
| `POST /api/storyboard-agent` | *Create storyboard* (`mode: 'key-frames'`) and *Animated draft* (`mode: 'animated'`), runs `model`, `prompt`, `answers` as `/api/v3-agent`; a run `prompt` also answers with `messages`, the turns as the model gets them (used by the [MCP server](./mcp-server.md)). Either a `storyboardId` (settings and scenes from the document, and the seconds its voice takes where there is one; a finished run that built a project is kept as a version: `storyboard` or `animated`) or the settings and scenes inline (`segments`, `scenes`, `style`, `guide`, `font`; nothing is kept). Answers with the attempts, the project in the chosen theme and font, the storyboard sheet (key frames only) and `saved`. *Update storyboard* is `mode: 'update'` with a `storyboardId` and `basedOn` (the version to update): the notes and approvals of that version come from the document. *Create* for chosen scenes is a create with `sceneIds` and `basedOn` (the version shown, null when there is none): `mode: 'key-frames'` on a storyboard or on nothing, `mode: 'animated'` on an animated draft, else 400; when other scenes keep their key frames, the version has mode `scenes`, else `storyboard`. For an update, and for a run that keeps scenes, the model answers with the new and changed entries only, and code merges them into the base version ([ADR-013](../../technical-architecture/adr-013-updates-answer-with-changes.md)): `projectAnswer` of the response is the merged storyboard, as it is kept, and `answer` the last text of the model. A finished update that built a project is kept as an `update` version with the notes sent, what was fixed and the notes not applied, and its response adds `basedOn`, `fixed` and `notApplied` (by note id). An answer that breaks the fixed input is never kept. 400 when `basedOn` is an animated draft, when it has no notes or when every frame is fixed. 409, before the model is asked, when the storyboard already holds 200 versions (every mode). With `stream: true` (run `model` only, else 400; the page always sends it) the response is NDJSON, one object per line: `start` at once, `answer` (`number`, `most`, `faults`) after each checked answer, and last `result` (the body of the plain response) or `error` (`status`, `error`, `costUsd`). An answer whose check breaks counts as a faulty answer: the model is asked again, and the reason is only in the server's log. An error that comes after a paid answer, such as a model that stops answering or a version that cannot be saved, says what the run cost (`costUsd`, `seconds`), and the page shows it. What is refused before the run starts is plain JSON with its status, as without `stream`; once it has started the HTTP status is 200 and an error is the last line. When the page is closed the run goes on, and its version is kept. `GET` lists the modes and runs. With the log-in required, an answer beyond the credits is refused: 402 with `kind: 'limit'`, 503 with `not-checked`, 400 with `no-price`; a guest of the workspace gets 403 |

## The storyboard answer

What the model answers in *Create storyboard* (ADR-010): a spec v3 answer restricted to key pictures, read by the same code, with these differences.

- **`keyVisuals`**: a top-level list of 1 to 12 entries `{ "id", "name", "role", "elementId" }`: the elements that recur across the frames, each a whole element of `elements` (not a part of one), each named once.
- **`hint`** on every key frame after the first (also the first frame of a new scene): `{ "moves": ["<word>", …], "text": "<one sentence>", "keeps": ["<id>", …] }`. `moves` holds one to three words of the table below, each once, that together say the move; `text` says what moves, where to and why; `keeps` lists the ids that stay from the frame before (left out: none).
- **No `transitions`**: code makes one move into every frame from its hint words. No interim frames, and no `reveal` on a frame: a key frame is still, and "one after another" is the word `build`.
- **Each key frame is shown by one beat**, and the snapshots are written in the order the beats show them. A frame covers more segments through `moreSegmentIds`.

| Word | Use it when | Goes with |
|---|---|---|
| `cut` | the next frame stands at once; nothing carries over | nothing: alone |
| `fade` | one picture dissolves into the next | a camera word only |
| `move` | what stays goes to its new place; the rest leaves or comes | any but `cut`, `fade` |
| `build` | the new things arrive one after another | any but `cut`, `fade` |
| `zoom-in` | the camera goes closer, into a part | any but `cut` and the other camera words |
| `zoom-out` | the camera goes back out to the whole | the same |
| `pan` | the camera slides sideways at the same size | the same |
| `count` | a number changes and counts | any but `cut`, `fade` |
| `morph` | a thing that stays changes its shape or size | any but `cut`, `fade` |
| `replace` | one thing gives way to another in its place | any but `cut`, `fade` |

The three combination rules: `cut` stands alone; at most one camera word (`zoom-in`, `zoom-out`, `pan`); `fade` goes only with a camera word. A move lasts as long as its longest word (at most 1.6 s; `cut` 0.3 s).

**Who writes the layout** (US-SR-103): the author chooses it, code writes it. The model never writes `staging`; one it writes is dropped. For 9:16 or a story with a speaker, the request ends with a section *Layouts* (`layoutRequest`): the size of each scene's picture, where the speaker is, and which place to keep clear. When an answer is read, the layout of each scene goes onto the snapshots its beats show (`withStagings`, before the assembly); one snapshot shown in scenes of two layouts is a fault. A key frame that the speaker fills keeps only its id, title and hint, and does not count when key visuals are asked for. The answer is stored as the model wrote it, and the layouts stand in the version's `input.layout`. A run whose scenes are all filled by the speaker is refused before the model is asked.

**The guide changes with the layouts** (`lib/server/guide-layouts.ts`, the texts in `apps/story/mixed/v3/layouts/`): what it says of the frame, the camera and the room under a title becomes true for the pictures of this story, and it gets a section *The layouts of this story*. The section starts with `intro.md`, then one part per row that applies. A 16:9 story without a speaker gets the guide as it was.

| Part | When | Files |
|---|---|---|
| `beside` | a scene is `beside` | `beside.md` |
| `stacked` | a scene is `stacked` | `stacked.md` |
| `vertical` | the shape is 9:16 and a scene is `content`, or no scene is listed | `vertical.md` |
| `over` | a scene is `over` | `over.md`, then `over-16x9.md` or `over-9x16.md` |
| `changes` | the pictures have two sizes or more; a scene that the speaker fills has none | `changes.md`, then `changes-key-frames.md` or `changes-animated.md`; the example `changes-16x9.md` or `changes-9x16.md` only when a scene is `content` |

**Checks** (story-core, sent back to the model in the same chat):
- *The reader* (`readKeyFramesAnswer`): the shape (one object, no transitions), the frames (key only, no `reveal`), the beats (each frame shown once, in written order); these stop the assembly. Then the key visuals and the hints (words, combinations, text, keeps): a hint with a fault is played as `move` until it is fixed.
- *The frames* (`keyFrameFaults`, on the assembled project): every key visual is seen in at least two frames; every id of `keeps` is an element (one that is not seen in both frames of its move, such as a title that gets new words, is no fault: code takes it out, so the sheet and *Review* name only what stays); `zoom-in` needs a smaller camera than the frame before, `zoom-out` a larger one, `pan` one of the same width elsewhere; `count` needs a figure whose `value` changes or that has `"counting": true`.
- *The v3 still checks* (`assembleFreeStory` with the fault scope `stills`): segments, overlaps and cut-offs, design, camera shape, areas. The motion and silence checks are left out: the model writes no moves. Where a speaker stands over the picture, pictures at rest are also checked for what lies under them (`keepClearFaults`): content there is a fault. The ground of a picture (a backdrop, a floor, a wall, a ground line) may run on there, a thing or a word in a large drawing may lie there when another picture shows it free and about as large, and things may pass under the speaker in a move.

**Rough play** (`withRoughTiming`, story-core): code times every move into a frame by the words of its hint, so the storyboard plays before it is animated. What stays moves to its new place, what is new fades in, what leaves fades out; the camera eases between the two frames' cameras over the whole move. Each element gets one window (fractions of the move), by the first rule that applies to the words present:

| Words present | Leaving | Moving | Entering |
|---|---|---|---|
| `cut` (always alone) | 0 to 0.5 | 0 to 1 | 0.5 to 1 |
| `fade` (alone or with a camera word) | 0 to 0.6 | 0 to 1 | 0.4 to 1 |
| `replace` | 0 to 0.5 | 0.2 to 1 | 0.5 to 1; with `build` too: one after another from 0.5 |
| `build` (no `replace`) | 0 to 0.3 | 0 to 0.5; with `move` or `morph` too: 0.2 to 1 | one after another from 0.3, in reading order |
| otherwise (`move`, `morph`, `count`, camera words) | 0 to 0.4 | 0.2 to 1 | 0.5 to 1 |

Camera words and `count` add no window: the camera eases over the whole move, and a figure counts over its own window (or during the hold with `"counting": true`). A child of a panel takes the panel's window. A move lasts as long as its longest word (`cut` 0.3 s, `fade` 1 s, `move` and `replace` 1.2 s, `morph` 1.4 s, the others 1.6 s). Between pictures with areas the engine's own moves (areas, lines, the title morph, slots, walkthroughs) are kept; only with `build` do the new things arrive one after another as the table says.

Lines and connectors never take part in that one-after-another: a line that comes in is timed from its two ends, so it never shows while either end is still unseen. Without a window from the engine it draws once both ends are there (from the later end of their windows, at 0.9 at the latest, and never before either end starts); with `build`, a line the engine timed keeps its end and starts no earlier than either end starts.

The same steps are open to Claude Code, Codex and other harnesses through the [MCP server](./mcp-server.md). Built: brief, script, key frames, animated drafts, notes, approvals, updates and the log-in. The page `/connect`, *Connect* in the left panel under *Make*, shows what to type and which apps are connected ([Signing in](./mcp-server.md#signing-in-p4)). On the hosted site its settings are still to be made:

| Also through | Status |
|---|---|
| [MCP server](./mcp-server.md) | `InProgress` |

## User experience

A page `/create`, *Storyboard studio* in the *Make* area of the top bar. One row on top of every step: back to the list, the storyboard's name, the steps (what each holds shows on hover), the save state, and on the right the step's action: *Next: Script*, *Next: Create*, in Review its own controls; in Create the actions are on the page. The page has the height of the window and the row stays in sight; in a small window (under 1024 × 600) the whole page scrolls. Every step saves itself; the author can go to any step from the row. The Script lab stays as the developer's tool.

The page opens on the list of storyboards (newest first) with *New storyboard*. The URL keeps the storyboard and the step (`/create?id=…&step=2`), so a reload returns to the same place. The header shows the save state ("Saving…", "Saved", or "Not saved" with *Retry*; "Not saved" in amber after a conflict). Step 4 opens once a version exists.

*A change from outside the page* (another page, or a tool of a harness through the [MCP server](./mcp-server.md#when-the-studio-is-open-too)): the page looks on focus, when it becomes visible and every 15 seconds while visible, when nothing is unsaved, and takes the change over. When both changed the same part, a bar names all such parts and offers *Reload*; until then nothing of the page is saved. *Reload* gives up only the named parts and saves the rest. In *Review* a new current version does not move the page: a bar offers *Show it*. When the answer to a save is lost, the next save also names what that save sent, so it is not taken for a change from outside.

*Leaving for the list* (the arrow *All storyboards*): the page saves first. When the last changes do not get to the server (a conflict, a failed or a refused save), the storyboard stays open and shows why. A second press tries once more, then asks "Your last changes are not saved. Leave and lose them?". A storyboard that no longer exists is left without a question. Another variant opens only when everything is saved. The left panel, the browser's back button and closing the tab load or leave the whole page, so the browser asks.

### Step 1 · Brief

```
┌ ← Q3 review   [1 Brief]  2 Script  3 Create  4 Review   Saved                 [Next: Script] ┐
│ ┌ Goal ──────────────────────────────────────────────────────────────────────────── Change ┐ │
│ │ Audience            What it is for        The one takeaway                               │ │
│ │ Leadership team     Quarterly update      Payments first                                 │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│ ┌ Format: 16:9, speaker left ────────────────────────────────────────────────────── Change ┐ │
│ │ [speaker | animation]    The speaker is on the left. The animation has 60% of the width. │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│ Look   Changed for this storyboard   Back to default                                         │
│ ┌ Colours: Midnight ─────────────────────────────────────────────────────────────── Change ┐ │
│ │ [words on the background, on a card]     [a chart in all six colours]                    │ │
│ └──────────────────────────────────────────────────────────────────────────────────────────┘ │
│ ┌ Font: Inter ────── Change ┐ ┌ Style: Editorial ── Change ┐ ┌ Pace: Balanced ──── Change ┐ │
│ │ Large heading             │ │ Calm and led by type: …     │ │ Chosen scene by scene: …   │ │
│ └───────────────────────────┘ └─────────────────────────────┘ └────────────────────────────┘ │
│ Advanced                                                                                     │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

The page shows what is chosen. *Change* opens all options of one section in place, *Done* or *Esc* closes it; opening a section closes the one that was open. Every choice is saved as it is made, so closing loses nothing.

| Section | Closed | After *Change* | Text the author can edit? | Default |
|---|---|---|---|---|
| **Goal** (optional) | the fields that are filled in: *Audience*, *What it is for*, *The one takeaway*, in this order; none: one line with *Add a goal* | the three fields | yes | empty |
| **Format** | the usual layout as a picture, with a sentence; the heading names the shape and the speaker: "Format: 16:9, speaker left" | *Shape*: *Wide 16:9*, *Tall 9:16*; a card with a picture per layout: *No speaker*, *Speaker left*, *Speaker right* (9:16: *below*, *above*), *in the left corner*, *in the right corner*; where they share the picture, *Room for the animation*: 60% or 70% (9:16: 50% or 60%) | no | 16:9, no speaker |
| **Colours** | two sample pictures in the chosen theme and font | both pictures large, beside a card with a picture for each of the six themes: *Midnight*, *Daylight*, *Slate*, *Ocean*, *Forest*, *Sunset*; and *Let the model choose* (closed: "chosen by the model", and no theme is shown) | no | Midnight |
| **Font** | a sample in the font: heading, text and numbers, small text, bold | seven fonts and the chosen one as cards, each in its own font; *Show all 12 fonts* | no | Inter |
| **Style** | what the preset means | *Business presentation*, *Explainer*, *Editorial*, *Data story*, each with a sample picture in the chosen theme and font and what it means | yes: *Edit the style instructions* shows the preset's instructions in a text box, with *Reset* | Business presentation |
| **Pace** | what the preset means | *Calm*, *Balanced* (chosen per scene by its content), *Lively*, each with what it means | yes: *Edit the pace instructions* | Balanced |
| *Advanced* | the button only | the model | no | GPT-6.2 Sol |

**Sample pictures** are small stories of one still, written by hand and drawn by the player, so they show what the chosen theme and font really look like. *Colours* has two: words on the background and on a card with the five colours that mean something, and the six colours at work in one chart. *Style* has one per preset: a dashboard (Business presentation), a tea flask cut open (Explainer), one large statement (Editorial), a figure beside bars (Data story). When the model chooses the colours, *Colours* shows a sentence instead and *Style* is drawn in Midnight, with a line that says so. The sources are in `apps/story/src/lib/style-samples/`; their colours are theme tones only, never hex. `/lab/samples` shows all of them in all themes, also three spare pictures kept in reserve (`spares/`).

- **Own instructions**: the heading ends with "(custom)" and the section says "Your own instructions, based on Editorial." in place of the preset's meaning; the chosen card reads "Custom (from Editorial)". Switching to another preset asks first, because the text is dropped.
- **Variants**: a story with several shows them as cards under the goal. One click opens one and shows its format and look; the heading *Look* says for which variants it counts ([Variants of a story](./story-variants.md#in-the-studio)).
- **Default look**: the style, pace, colours and font of a new storyboard. Beside *Look* stands "Your default look", or "Changed for this storyboard" with *Back to default*, which asks first when own instructions would be dropped. Goal, format and model are not part of the look.
- **Format**: the layout is the usual one; a scene can have another (step 2). Another shape keeps the choice as it was made: a speaker on the left is shown below in 9:16, and stands on the left again after going back.
- The order of the goal fields is for the page only; the request to the model keeps its order (audience, takeaway, what it is for).

What changes the meaning or the tone (goal, style, pace) is text the model reads, so the author may edit it. What makes the look (colours, font) is applied by code, so it is a choice that can't come out wrong. The voice is not asked here: key frames need none.

### Step 2 · Script

```
┌ ←  Monthly review   1 Brief [2 Script] 3 Create 4 Review   Saved      [Next: Create] ┐
│ Scenes          «  ┌──────────────────────────────────────────────────────────────┐ │
│ ┌────────────────┐ │ October: planned against done                      38 s   ⋯  │ │
│ │ 1 October: …   │ │ What is said                What the scene shows             │ │
│ │ 38 s           │ │                              optional, never spoken          │ │
│ └────────────────┘ │ ──────────────────────────  ──────────────────────────────── │ │
│ ┌────────────────┐ │ Here is our team's board    A board with three columns:      │ │
│ │ 2 November: …  │ │ for the November planning.  Planned, In progress, Done.      │ │
│ │ No words yet   │ │ In October we planned …                                      │ │
│ └────────────────┘ │                                                              │ │
│ [   Add scene    ] │                                                              │ │
│ Voice              │                                                              │ │
│ Import or copy     │                                                              │ │
│ the script         │                                                              │ │
│ 2 scenes · 96      │ ▸ 96 words · 7 segments                                      │ │
│ words · about 38 s └──────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

- **The scene list**: number, title and time of every scene (150 words a minute), or *No words yet*; *Check the words* when a line of the speech starts with `#` or `>` and would be read as a scene line. A click opens a scene. « collapses the list to numbers. The open scene and the collapsed list stay through a change of step; a reload opens the first scene. Script and Review share one active scene: Script opens the scene of the frame last shown in Review, and Review opens at the scene chosen in Script ([Review](./storyboard-review.md#2-move-between-frames)). Under the list: *Add scene*, *Voice*, *Import or copy the script* and the totals.
- **Voice**: the link opens the [*Voice* panel](./studio-voice.md#generated-voice) in place of the scene, where the voice is made and heard. The panel also records the author and takes [sound and video files](./studio-voice.md#my-recordings), and while a recording waits to be used the link says *Voice · recording not saved*. Once a scene has a voice, the link counts them (*Voice · 3 of 4 scenes*) and every scene with words says how its voice stands: *Generated voice*, *My voice*, *No voice yet*, *Voice out of date*, *4 words differ* or *My voice, words not known yet*. *Voice out of date* and differing words are marked in amber, in a collapsed list with a dot. The time of a scene, on its page and in the totals too, is then that of its voice where the voice fits the words, else the estimate. A duplicated scene keeps the voice. When the [credits](../../technical-architecture/adr-021-usage-limits.md) of the month do not allow the next request, the run ends and the panel says how many credits it needs and how many are left: finished scenes keep their new voice, scenes under way finish if their credits still fit, and no other scene starts. *Transcribe* says the same for a recording. Words that are saved already cost nothing.
- **The open scene**: its title, and "What is said" beside "What the scene shows" (optional, never spoken). In a window of at least 1024 × 600 each text scrolls in its own field, so the description stays beside a long speech; under 900 px the two stand one under the other. "96 words · 7 segments" opens the speech segments as the engine cuts them. What is wrong with a line stands under "What is said".
- **The layout of a scene** is one line under the title: a small picture, "Layout: speaker left", *as the story* in grey while the scene has no layout of its own, and *Change*. It opens the layouts as cards above the texts: *As the story* first, then the other ones, and *Speaker only* last. A choice is kept at once; *Done* or *Esc* closes. The room for the animation is always that of the story, set in *Brief*. For *Speaker only* the line says that nothing is drawn. In the scene list a scene has one more line, such as "Speaker only", where its layout differs from the usual one.
- **The menu ⋯** moves the scene up or down (it stays open for the next press), duplicates it or deletes it (asks first when it has words). Alt+↑ / Alt+↓ move the scene too, in its texts and in the list. After an add, a duplicate, a delete or an import the focus is on the title of the scene that is open then.
- Typing stops at the limits: 40 scenes; title 200, what the picture shows 3000, speech 20 000 characters. A counter shows when a field is near its limit. Words are never cut silently: a paste longer than the room left is cut at the limit, and a note says how many characters were left out.
- **Import or copy the script** takes the place of the scene until *Done*, or until a scene is chosen. *Paste or open a script* reads the script format of today (`# title`, `> what the picture shows`, then the words) into scenes, pasted or from a file such as a saved `*.narration.md`; it asks before it replaces scenes, and an unread text stays in the box while the storyboard is open. *Copy as text* writes the script back. A script or an example that breaks a limit is refused with the reason: nothing is cut, except a title that is too long, which is shortened with a notice above the scene (*Hide*).
- **Split into scenes**, under the box with the script, is for a text without scene titles. It opens *Scenes from your script*, where the author chooses where scenes start, or presses *Propose scenes* to let a model propose starts and titles. *Make scenes* adds them after the scenes that are there ([From a pasted script](./studio-voice.md#from-a-pasted-script)).
- *Start from an example* fills the step from a story of the business set. Only *Monthly review and planning board* comes with scenes; the others open as one scene. An untitled storyboard takes the example's title as its name.
- **An empty storyboard** shows the ways to start at once: *Write the first scene*, *Start from recordings*, a script, an example.
- **Start from recordings**: the author speaks first or adds files, divides the words into scenes, and *Make scenes* puts them into the script with their voice ([Script from recordings](./studio-voice.md#script-from-recordings)). In a storyboard with scenes the same page opens from the *Voice* panel with *Make scenes from recordings*. *Propose scenes* works there too ([Let AI propose the scenes](./studio-voice.md#let-ai-propose-the-scenes)).

### Step 3 · Create

```
┌ ←  Monthly review   1 Brief  2 Script [3 Create] 4 Review   Saved ────────────────────────┐
│ Which scenes need key frames?   New and changed  All  None  ┌ Create key frames for 2 … ┐ │
│ ┌───┬───────┬──────────────────────────┬────────────────┐   │ About 30 s, about $0.04   │ │
│ │ ☐ │ still │ 1 October: planned …     │   All approved │   │ ▸ About this estimate     │ │
│ │   │       │ Here is our team's …     │   6 key frames │   │ 1 scene keeps its key     │ │
│ ├───┼───────┼──────────────────────────┼────────────────┤   │ frames, notes and         │ │
│ │ ☑ │ still │ 2 November: the plan     │ Script changed │   │ approvals.                │ │
│ │   │       │ For November, we …       │   4 key frames │   │ Look …                    │ │
│ ├───┼───────┼──────────────────────────┼────────────────┤   │ Other options             │ │
│ │ ☑ │ ┆   ┆ │ 3 Risks                  │  No key frames │   └───────────────────────────┘ │
│ └───┴───────┴──────────────────────────┴────────────yet─┘                                 │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

- **The scenes**, in the order of the script: a tick, the first key frame, number and title, the first spoken line, the state and the number of key frames. The states: *No words yet* (cannot be ticked; also a scene that has only `#` or `>` lines), *No key frames yet*, *Script changed* (its words or its description differ from those its key frames were made from), *Layout changed* (only its layout does), *Shape changed* (the story has another shape now, so this stands on every scene that has key frames; a new title alone, a layout of its own like the usual one, and the default share written out change nothing), *All approved*, or only the number. They are held against the **base**: the version shown in Review, a storyboard or an animated draft. When it cannot be read, its message and *Try again* stand above the list. Without scenes: "No scenes yet." and *Go to Script*.
- **The ticks**: new and changed scenes are ticked at first. *New and changed*, *All* and *None* set them at once. They stay through a change of step and go along to the version that *Apply new look* makes. With another base (after a run, *Restore*, or another version viewed) they start anew.
- **The main action**, *Create key frames for 2 scenes*, on the right, makes the ticked scenes from the script as it is now. Every other scene that has key frames keeps them as they are, with its notes, approvals and the words it was made from. A scene without key frames that is not ticked is left out, and so is one that was deleted from the script. The order is that of the script. Code checks the answer and asks again, at most twice, when it has faults.
- **With a voice** ([Voice in the studio](./studio-voice.md#what-the-model-is-told)) the request gives each speech segment the seconds it is spoken instead of an estimate, also for an animated draft and an update.
- **The panel says before the run** what applies: which approved key frames are made again; how many scenes keep theirs, or that a whole new storyboard is made; "Starts from version v1, not from the newest one (v5)." when an older version is the base; which kept scenes have older words or an older layout; whose notes stay behind; that a new style or pace is for the ticked scenes only; that the kept scenes get the new colours or font too (colours and font belong to the whole version); and that it is safer to tick fewer scenes above 20 speech segments. When the story has another shape than the base, a warning stands above all this: key frames cannot change their shape, so all scenes have to be made again and nothing is kept; scenes left without a tick have no key frames in the new shape until they are made. On an animated draft the main button says *Animate 2 scenes*: the run makes these scenes with their moves, the other scenes keep their pictures, moves, notes and approvals, and the version stays an animated draft ([ADR-022](../../technical-architecture/adr-022-notes-on-animated-drafts.md)). Only the move into the first key frame of a kept scene is made again when another picture comes before it now, and the panel says so. Under the names of the look stands the *Format* (*9:16, speaker below*), unless the story is 16:9 without a speaker. What stops a run (no words, too long, a provider without key, a kept scene that cannot stay without another one) stands above the button, which is then off.
- Under it the **Look** of the run in words: style, pace, colours and font. When the colours or font of the Brief differ from those of the version, ***Apply new look*** makes a new version in them: no model is asked, it costs nothing, and content, notes and approvals stay. A new font can bring new faults, which are counted there. While it is made, no run and no update can start.
- ***Other options*** holds *Create animated draft*, the one-pass mode in spec v3 with the same settings, with its own estimate. When an animated draft is shown it holds *Create key frames only* instead: a new storyboard of the whole story.
- Before a run the autosave is sent, and a run does not start while the last change is not saved. In a window of at least 1024 × 600 the scenes and the panel each scroll by themselves; in a lower window the page scrolls and the panel stays in sight; under 900 px the panel stands under the scenes.
- **During a run** the panel shows its title (*Creating key frames for 2 scenes*, *Animating 2 scenes*, *Creating the animated draft*, or *Updating from your notes* for an update started in Review) and "You can keep writing. This run uses the words as they were when it started."; no create button is on the page, and the scenes and the look stay. The model answers all ticked scenes at once, so the panel shows the steps of the run, not the scenes: the current one with its time and about how long one answer takes (*Writing the storyboard*, then *Fixing 3 problems · pass 1 of 2* while the model corrects its answer, *Finishing* while the version is saved), above it each finished step with its time, and from the first finished answer on the total. The times of the steps add up to the total. When the connection to the app breaks during the run, the page says that a new version may still come and to reload before changing anything. After the run: the answers with their faults (`Answer 1: 4 faults, asked again`), the key frames of each scene that was made and the kept version; errors are shown as the route says them. A failure says which run failed and is shown under the button, with *Hide*. A kept run opens step 4 when the author is still on step 3; an author who went back to edit stays where they are, and step 4 shows the new version.

**Credits** ([ADR-021](../../technical-architecture/adr-021-usage-limits.md)). Where an account is needed, each answer of a model is counted by itself, on the organization of the person's workspace. Before an answer, the most it can cost is reserved; after it, the real cost is counted, also when the answer has faults or cannot be used. When the credits left are not enough, the model is not asked and the page shows "This can take up to 500 credits, and you have 120 left. New credits come on 1 January." A run can stop this way before its second or third answer. Then nothing is saved, and the error also says what the run cost. When the credits cannot be checked, nothing starts either. On a dev server without the log-in nothing is counted.

**Estimates.** Under each button stands one line, such as "About 30 s, about $0.04", and *About this estimate*, closed, with what up to three answers could take and where the numbers come from. They come from three sources, in this order: (1) this storyboard's own last run of the same kind (for key frames: a storyboard of mode `storyboard` or `scenes`; for an animated draft: a draft of mode `animated` or `scenes`; never an update or a new look) with the model that would answer now, scaled by the number of speech segments; (2) measured runs: the real prompt's length of this storyboard, a measured answer length per segment, and the price list of the chosen model, with the time only for the model that was measured; (3) else "Time and cost not measured yet: the first run shows them." Three is the most answers the route asks for. Key frames are measured on five GPT-6.2 Sol storyboard runs of the P6 test round (2026-12-19): 809 output tokens and 9.23 s per answer and segment ([round 1](test-plans/storyboard-studio-round1.md#estimates)); the animated draft is measured on five GPT-6.2 Sol runs (2026-12-17), a basis the round found too low (two of three drafts cost more than its "most").

### Step 4 · Review

One large frame that is also the player, a band of frames on the left, one panel with tabs on the right. How the page works, its keys and its criteria: [Storyboard review, one frame at a time](./storyboard-review.md). Below: the rules of notes, updates and versions.

- Frames are watched and noted on one by one; *All* shows them as a grid.
- The frame plays the kept project with the moves code made from the hints (*rough play*), or as stills, by what *Play as* says; neither needs a model call. An animated draft opens on the same page with its own moves; without a voice it is on *With speech timing* at first. The version button names it (*Version 2 of 2 · Animated draft*), and how it was made when it came from another one (*Animated draft · update*, *· new look*, *· copy*).
- *Approve frame* locks a frame. A note says what should change, on a frame or a part of it, a scene, the story or a building block.
- *Update storyboard* (*Update draft* on an animated draft) sends the notes of the version shown. Approved frames, and key visuals no note names, are fixed: code refuses an answer that changes them.
- Scenes of the script without key frames stand in the band as dashed places, and changed scenes are marked *Script changed* or *Layout changed*; the *Script* tab shows the words, the description and the layout before and now. Another shape of the story is said once, in the bar above the picture, and there *Create again* ticks all scenes with words. *Create this scene*, *Create again* and *3 scenes need key frames* lead to Create with those scenes ticked; none of them starts a run.
- *Apply new look* is in the version menu too.
- Every *Create*, *Update* and *Apply new look* is a new version; *Compare* shows two versions side by side with the changed frames marked; *Restore* makes an earlier one current.

The *Blocks* tab shows each building block (TT P4) alone, those of the frame shown or, with *Show all*, of the storyboard, in three groups, *Templates*, *Recurring elements* and *Drawings and icons*, with its name and role, and links that open the key frame: *Used by* (each copy of a template) and *In frames* (each frame of an element). A drawing or an icon seen in two or more frames is a recurring element, and its tile says *Drawing* or *Icon*. A block is drawn in its own look; the variants frames pick (TT P5) show in the frames. The version menu shows any version without changing the current one.

Notes and approvals (the page's controls: [sections 4 and 5 of the review page](./storyboard-review.md#4-write-notes)): a frame is approved or has notes of its own, never both. A place takes several notes, a building block **one**. A note on a block warns when the block reaches approved frames, because an update cannot change its look then (product owner, 2026-12-19). Older notes on key visuals are listed under *Older notes on key visuals* with *Remove note*, and an update still sends them. Blank text removes a note; a note is cut at 2 000 characters with a line that says so. Notes and approvals are kept with the version they were written on: another version shows its own. While a run is under way they are read-only. An animated draft takes notes and approvals too, on the same page; its *Update* is not built yet: [US-SR-005](./storyboard-review.md#us-sr-005-change-an-animated-draft-with-notes--todo) ([ADR-022](../../technical-architecture/adr-022-notes-on-animated-drafts.md)).

*Update* (the route, built in P5; an animated draft is updated the same way with its own guide, its moves may change too, and it stays animated: [ADR-022](../../technical-architecture/adr-022-notes-on-animated-drafts.md)): an update is one chat with the model. The system turn is the key-frames guide of the document's current settings (with *Let the model choose*, in the colours the base version is drawn in), the first user turn the script request as for a create, with the words and scenes **of the base version**, whatever the script says now, then **the base version's answer as the model's own turn** (without its `notApplied` field), then the notes: each with a handle `N1`, `N2`, … and its place (the story, scene 2 "On the road" with its key frames, key frame "p3" (2.1), building block "element:parcel" with its element and frames, or "template:step" with its copies and frames; an older key visual "parcel" with its element and frames; a note on a part of its key frame also names that part, as in `on part "label" of element "brief" (template "step")`, and a scene or story note written on a key frame names that frame, and the part, "as an example"; a note whose frame or part is not in the base version refuses the update before the model is asked), then the **earlier notes** that were carried out on the way to the base version, the key frames and key visuals that stay fixed, how to carry out a note, and the answer's extra field `notApplied` (`[{ "note": "N2", "partly": false, "reason": "…" }]`, `[]` when every note was carried out). **Earlier notes** (SU P2), oldest first and without a number, so the model cannot report on them: those applied or partly applied in the updates that led to the base version, also through runs of scenes and new looks (not those of an abandoned branch, and not those not applied or marked *Check*) whose place still reaches a key frame that may change, without those that a new or later note repeats, at most the last 20. Each says when it was carried out only in part or its part is no longer there, and without any of them the request has no such section. **The model answers with its changes only** ([ADR-013](../../technical-architecture/adr-013-updates-answer-with-changes.md)): the new and changed elements, key frames, key visuals and scenes, each complete, the new and changed names of `templates`, `icons` and `palette`, the title when it changes, and `remove` with the ids to take out. Code merges them into the base version's answer (`mergeUpdateAnswer`): an entry takes the place of the one with its id, a new one goes to the end, what is left out stays, and the key frames are put in the order of the beats. The checks see the whole merged storyboard, as for a create. What the merge cannot read (an entry without an id or sent twice, an id both sent and removed, an id to remove that is not there) is a fault that goes back to the model but does not stop a version from being kept. A kept version stores **the merged storyboard**, not the text of the model, so the next update, *Compare* and *Restore* work as for a created one. What is **fixed**: a key frame may change only when a note is on it, on its scene, on a key visual seen in it, a building block that reaches it (every frame any copy or part of it is in, and every element that uses one of its own icons), or when there is a story note; every other key frame is fixed, and an approved key frame always is. A key visual is fixed unless a note names it or a noted building block holds its element. **The same** is checked by code on the assembled storyboards, the base version's answer assembled again with today's engine, words and font: the frame is still there and covers the same segments, the same elements are seen in it, each in the same place and size (within 0.5 design px; an attached child within 0.0005 of its parent's box; other numbers within 0.001), each element's record (content, tone, look, …) is unchanged, together with the drawing of the model's own icons it uses and, when the theme is *Let the model choose*, the palette colours of its tones (the request tells the model that its icons and palette are shared by every key frame), and the camera is the same. Elements the engine numbers itself (an area's backdrop, a text's other wording) are matched by what they are, not by their number, and the view anchor code derives from camera moves is not compared (it can lift an element above another in a fixed frame: a known leak). A storyboard gives every coloured element a tone when it is assembled (its parent's when nested, else primary; light panels and the rows of a list too), so no colour depends on the element's position in the list, and with *Let the model choose* the theme colours a drawing uses (`tone:<role>`) count as its tones. Numbers side by side share one width across the story and keep the decimals they have anywhere: the request says so, and when the engine changes a number of a fixed frame that the model wrote as before, the fault says so and quotes the `width` and `decimals` it had, to set on it. The hint and the title of a fixed frame may change. Fixed frames never change because of a neighbour: the move between the two adapts, and what a note cannot get without changing a fixed frame, the model reports in `notApplied` with its reason (product owner, 2026-12-22). A key frame takes over what it does not write itself (header, footer, pins, changed texts) from the frames before it, so a change in one frame can show in a later fixed one: the model may then send the fixed frame too, with what keeps it looking the same written in it. A fixed key visual keeps its id, name, role and element, and the element looks the same. Faults go back to the model in the same chat, at most three answers, and each time the model is asked for all its changes again, because every answer is merged into the base version and never into an earlier answer of the run: an answer that changes fixed input never counts as built, so when all three break it **nothing is kept**; code never puts a fixed frame back by itself. An answer where nothing changed is not kept either (a new hint or title is a change, except in a fixed frame): when it lists every note in `notApplied` with a reason, the run stops there, no version is made (not even from an earlier answer of the run), and step 4 shows each note with "Not applied: <reason>"; when some note is neither carried out nor listed, it is sent back. The other faults (stills, hints, a note neither carried out nor listed in `notApplied`) are sent back too but do not stop a version from being kept; a note the kept answer still ignores without listing it is kept as not applied, with the reason "Not carried out, and the model gave no reason." A note written on a part that came back the same, though its key frame may have changed, and that is not listed in `notApplied`, is no fault: the version keeps its id in `toCheck`, for the author to look at. Ids of key frames, elements and scenes are at most 120 characters (the limit of approvals): a longer one is sent back as a fault. An update keeps the words and scenes of its base version, so notes can be carried out while the script has changed; an animated draft cannot be updated.

**Layouts of a run on an earlier version** (US-SR-103). An *update* keeps the shape and the layouts of its base version, whatever Brief and Script say now; a key frame it adds has the layout of its scene, and with a layout the request says that layouts are set under Script, so a note on the speaker's place comes back as not applied. A *run of scenes* takes the layout of the script for the ticked scenes and that of the base for the kept ones. When the script has another shape than the base, nothing can be kept: the run is an ordinary create of the ticked scenes, the others are named as left out, and notes and approvals stay with the old version; the next run finds the new version and keeps its scenes. *Apply new look* changes neither shape nor layouts. The assistant turn never holds a layout, also when a stored answer has one.

*Update storyboard* in step 4: before the run, a summary says what is sent, which frames may change and which stay ([section 6 of the review page](./storyboard-review.md#6-update-and-check)); *Start update* is the one confirm. The notes are saved first (a note typed just before is sent; when the save fails nothing is asked). It is off, with its reason, when no frame may change or while a new look is being applied. A changed script does not stop it: the update keeps the words of its version. The server refuses before the model is asked when every frame is fixed by now (400, as from a page with older approvals), and every run of a storyboard that already holds 200 versions (409). There is no estimate of cost or time for an update yet. While it runs, the top bar shows its steps as step 3 does ([section 6 of the review page](./storyboard-review.md#6-update-and-check)). A kept update is shown at once, and its *Update* tab says for each note **Applied**, **Partly applied: <reason>**, **Not applied: <reason>** (a note the model ignored without saying why reads "Not applied: Not carried out, and the model gave no reason.") or **Check: this part looks the same**. Its approved frames are the base version's approvals on the frames that stayed fixed (they came back the same, checked by code). When no answer kept the fixed input, nothing is kept: the faults are shown, the base version stays and its notes are kept, so the author can approve less or write the note differently.

*Restore* (built in P5): when the version shown is not the current one, the version menu has *Restore this version*. It makes that version current at once, **without a confirm**: nothing is lost, because the other version stays and can be restored back. Notes and approvals stay with their versions. The script does not change either: a scene the restored version does not have shows as a place without key frames, and is ticked in Create. The current version changes only by a new version (*Create*, *Update*, *Apply new look*) or by *Restore*, never by the autosave; a late answer of a save sent before a restore or a kept version never undoes it.

*Delete all versions…* is last in the version menu, to start over, for example with another style, pace or colours, without keeping the old versions. It deletes every version of the open variant, storyboards and animated drafts, **after a confirm that says it cannot be undone**, and then opens Create.

- **What goes**: the versions, their files, and the notes and approvals on them, which mean nothing without their key frames.
- **What stays**: the brief, the script, the voice and all other variants. A copy that another variant started with keeps its own files and still says *Copy of v1*.
- **Numbers are not used again**: after v1 to v3 are deleted, the next version is v4 (`lastVersion` in the document). So an old page, file or `copiedFrom` never points at another version than it meant. Marks that a page from before still sends for a deleted version are dropped.
- It is off during a run and while a new look is applied. The estimates in Create no longer know what the deleted runs cost.

*Compare* (built in P5): the *Compare* toggle in the top bar shows the version shown ("after", on the right) beside another version ("before", on the left), by default the one it was made from (else the newest earlier one of its kind, else the newest of its kind, else any other); *Compare with* picks another, storyboards and animated drafts alike. Two drafts are compared with their moves ("The move into it changed"); a draft beside a storyboard by the pictures alone, without hints and key visuals, which only a storyboard has. It is disabled when there is no other version. The rows are grouped by scene, and a scene can be a *New scene*, *Made again* or *Not in v4*. Another look is said in one line ("Colours and font: Midnight, Inter → Daylight, Lora"), and so is another shape ("Shape: 16:9 → 9:16"): each side is drawn in its own shape, every scene of both sides is *Made again*, and a frame both sides have then says only *Its layout changed*, as every place on it means something else. A frame whose layout changed within one shape lists beside *Its layout changed* only changes of its content (an element that is new or gone, or has other words, numbers, another icon or kind), not what moved, changed size or looks different in the new room. Key frames are matched by id and each row is marked **Changed**, **Same**, **New** or **Gone**, with what changed in words ("The parcel moved or changed size", `"truck" is new here`, "The view changed", "Covers other words"); a summary ("1 of 4 key frames changed · 1 new") and the key visuals that changed, are new or are gone come first. The rule of "the same" is the one of the fixed-input check, but Compare reads the two versions **as stored**, so two versions made by different engine versions can show a frame as changed that the model did not change. Compare is read-only (it only reads versions); while it is on, the band, the frame, the panel and *Update storyboard* are hidden, and showing another version turns it off. *Hold to see before* is the quick check of one frame.

### Why this flow

1. **The words lead.** Frames are tied to speech segments; the words are never rewritten by the model.
2. **Cheap before expensive.** Look and words cost nothing; a storyboard was planned at about a fifth of an animated draft (measured in round 1: 1.14 times an animated draft, so the claim does not hold yet; see [round 1](test-plans/storyboard-studio-round1.md#storyboard-against-animated-draft) and the roadmap's follow-up); animation comes only for approved scenes.
3. **Presets first, edits one click away.** Nobody has to write a style guide to start.
4. **Change only what is named.** A frame, a scene or a key visual can be redone; approved work is locked in an update and in a scene that is kept. A ticked scene is made again, after a warning.
5. **Nothing is lost by accident.** Autosave, versions, compare, restore. Only *Delete all versions* deletes generated work, and it asks first.

## User stories

### US-SB-001: Set the goal and the look of my story — `InProgress`

| ID | Criterion | Check |
|---|---|---|
| AC-SB-001-1 | A style, a pace, a colour theme and a font can be chosen; each preset has a name and one line that says what it does | eye |
| AC-SB-001-2 | The instructions of a style or pace can be edited and reset; an edited one is marked as custom | auto |
| AC-SB-001-3 | The chosen theme and font are those of every frame and draft made from it, from the next run or *Apply new look* on | auto |
| AC-SB-001-4 | A light theme gives dark words on the stage, a dark theme light ones | auto |
| AC-SB-001-5 | Brief shows the chosen goal, colours, font, style and pace without opening anything; all options of a section show only after *Change* | auto: `components/create/__tests__/brief-step.test.ts`, `brief-section.test.ts` |
| AC-SB-001-6 | The colour samples show all six meaning colours in the chosen theme and font; I find the samples attractive and true to what I get | auto: `lib/style-samples/__tests__/`, `components/create/__tests__/style-sample.test.ts`, `theme-picker.test.ts`, `brief-step.test.ts`; eye: met ("I find"), the product owner chose the pictures (2026-12-22) |
| AC-SB-001-7 | New colours or a new font can be given to an existing storyboard without a model call; content, notes and approvals stay | auto: `components/create/__tests__/apply-new-look.test.ts`, `new-look.test.ts`, `lib/server/__tests__/storyboard-look.test.ts`, `app/api/storyboards/__tests__/look.test.ts` |

### US-SB-002: Write my story as scenes — `InProgress`

| ID | Criterion | Check |
|---|---|---|
| AC-SB-002-1 | Scenes can be added, duplicated, deleted and reordered | auto: `scenes-step.test.ts`, `scene-list.test.ts` |
| AC-SB-002-2 | A script in today's format (`# title`, `> what it shows`, words) reads into scenes and writes back to the same text | auto: `storyboard-scenes.test.ts`, `script-import.test.ts`, `copy-script.test.ts` |
| AC-SB-002-3 | Each scene shows its words, its length and its speech segments as the engine cuts them | auto: `scenes-step.test.ts` (*shows words, time, segments and totals*), `storyboard-scenes.test.ts` |
| AC-SB-002-4 | Leaving and coming back keeps everything, without a *Save* | auto: `use-storyboard.test.ts`, `autosave.test.ts` |
| AC-SB-002-5 | A scene shows its words and its description side by side | eye (open until the product owner looks); both on the page at once: `scenes-step.test.ts` |

### US-SB-003: Get a storyboard of key frames — `InProgress`

| ID | Criterion | Check |
|---|---|---|
| AC-SB-003-1 | Every scene of the version has at least one key frame; every segment of those scenes is in exactly one frame, in order | auto |
| AC-SB-003-2 | Every key frame after the first has a hint: one or more move words, one sentence, the key visuals that stay, which are in both frames | auto |
| AC-SB-003-3 | Every key visual has a name and a role and is in at least two frames | auto |
| AC-SB-003-4 | Nothing overlaps or is cut off in a key frame (AC-COMMON-1 and 2) | auto |
| AC-SB-003-5 | The storyboard costs at most a third of an animated draft of the same script | auto (test round); **failed in round 1** (R2: 1.14 in total, 0 of 3 stories at or under a third) |
| AC-SB-003-6 | The hints read as a plan for the motion I would want | eye; round 1 (R4): pass for 5 of 5 kept storyboards, confirmed by the lead |
| AC-SB-003-7 | While the model works, the page shows each finished answer, the correction under way and the time | auto: `components/create/__tests__/run-view.test.ts`, `create-progress.test.ts`, `create-step.test.ts`, `read-run.test.ts`, `use-create-run.test.ts`, `lib/server/__tests__/run-stream.test.ts`, `app/api/storyboard-agent/__tests__/stream.test.ts` |
| AC-SB-003-8 | I can create key frames for the scenes I tick; every other key frame, its approvals and its notes stay | auto: `lib/server/__tests__/storyboard-scenes-run.test.ts`, `app/api/storyboard-agent/__tests__/scenes.test.ts`, `components/create/__tests__/create-ticks.test.ts`, `carry-marks.test.ts`; [trial](./test-plans/studio-steps-trial.md) |
| AC-SB-003-9 | Create and Review show which scenes have no key frames and which have a changed script | auto: `components/create/__tests__/create-ticks.test.ts`, `create-scenes.test.ts`, `review-scenes.test.ts`, `scene-place.test.ts`, `script-changed.test.ts` |
| AC-SB-003-10 | A scene added between two others gets key frames, in the order of the script | auto: `packages/story-core/src/__tests__/key-frames-scene-run.test.ts`, `key-frames-scene-merge.test.ts`, `lib/server/__tests__/storyboard-scenes-run.test.ts`; [trial](./test-plans/studio-steps-trial.md) |

Stays `InProgress`: the [test round 1](test-plans/storyboard-studio-round1.md#criteria) (2026-12-19) failed the cost criterion (R2, AC-SB-003-5: a storyboard cost 1.14 times an animated draft) and the time criterion (R3: median *Create storyboard* run 182 s against about a minute); R1, R4 to R6 have no formal verdict, as only 3 of 6 stories completed within the budget. AC-SB-003-8 to 10 came with the [studio steps plan](./plans/studio-steps/master-plan.md); they are built, and the [trial](./test-plans/studio-steps-trial.md) with a real model kept every run and changed no kept frame; the product owner's own look at the new scenes is still open.

### US-SB-004: See the storyboard move before it is animated — `Done`

| ID | Criterion | Check |
|---|---|---|
| AC-SB-004-1 | *Rough play* plays the storyboard from start to end without a model call | auto: `components/create/__tests__/use-review-playback.test.ts`, `review-step.test.ts` |
| AC-SB-004-2 | A key visual that stays moves from its place to its next one; one that is new fades in; one that leaves fades out | auto |

### US-SB-005: Steer the storyboard with notes — `InProgress`

| ID | Criterion | Check |
|---|---|---|
| AC-SB-005-1 | A note can be written on a key frame, a scene, a building block and the whole story; a key frame can be approved | auto: `components/create/__tests__/review-notes.test.ts`, `building-blocks.test.ts` |
| AC-SB-005-2 | An update never changes an approved frame or a key visual no note names | auto: `packages/story-core/src/__tests__/key-frames-compare.test.ts`, `lib/server/__tests__/storyboard-update.test.ts`, `app/api/storyboard-agent/__tests__/update.test.ts` |
| AC-SB-005-3 | Notes the model did not apply are named | auto: `components/create/__tests__/update-run.test.ts`, `update-tab.test.ts` |
| AC-SB-005-4 | Every create and update is a version that can be compared and restored | auto: `components/create/__tests__/update-run.test.ts`, `compare-view.test.ts` |
| AC-SB-005-5 | An update answers with the changed entries only, and the kept version is the whole storyboard | auto: `packages/story-core/src/__tests__/key-frames-merge.test.ts`, `key-frames-update.test.ts`, `lib/server/__tests__/storyboard-update.test.ts`, `app/api/storyboard-agent/__tests__/update.test.ts` |
| AC-SB-005-6 | Earlier notes that were applied go along with a new update; those of an abandoned branch do not | auto: `lib/__tests__/storyboard-notes.test.ts`, `packages/story-core/src/__tests__/key-frames-update.test.ts`, `lib/server/__tests__/storyboard-update.test.ts`, `app/api/storyboard-agent/__tests__/update.test.ts` |
| AC-SB-005-7 | While the model works on an update, the page shows each finished answer, the correction under way and the time | auto: `components/create/__tests__/run-view.test.ts`, `run-status.test.ts`, `update-run.test.ts`, `read-run.test.ts`, `use-create-run.test.ts`, `lib/server/__tests__/run-stream.test.ts`, `app/api/storyboard-agent/__tests__/stream.test.ts` |
| AC-SB-005-8 | Notes can be carried out while the script of another scene has changed | auto: `lib/server/__tests__/storyboard-update.test.ts`, `app/api/storyboard-agent/__tests__/update.test.ts`, `components/create/__tests__/script-changed.test.ts` |
| AC-SB-005-9 | All versions of a variant can be deleted after a confirm; the brief, script, voice and other variants stay | auto: `components/create/__tests__/delete-versions.test.ts`, `lib/server/__tests__/storyboards-editions.test.ts`, `app/api/storyboards/__tests__/editions.test.ts` |

AC-SB-005-5 to 7 came with the [partial updates plan](./plans/storyboard-updates/master-plan.md) ([ADR-013](../../technical-architecture/adr-013-updates-answer-with-changes.md)); its [trial](./test-plans/storyboard-updates-trial.md) ran them on a real model.

### US-SB-006: Still get an animated draft in one go — `Done`

| ID | Criterion | Check |
|---|---|---|
| AC-SB-006-1 | *Create animated draft* makes a spec v3 story from the same settings and scenes and opens it in the player | auto |
| AC-SB-006-2 | Its scenes are the author's scenes, in order | auto |

## Functional requirements

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-SB-001 | Style, pace, colour and font presets; editable style and pace text | Must | `Done` |
| FR-SB-002 | A storyboard document with settings, scenes, versions and notes, kept as files through an API | Must | `Done` |
| FR-SB-003 | A scene list and the page of one scene, with import and export of the script format | Must | `Done` |
| FR-SB-004 | The key-frames answer: key visuals, key frames, hints; checks; assembly with rough motion | Must | `Done` |
| FR-SB-005 | The storyboard in step 4: frames, building blocks, rough play | Must | `Done` |
| FR-SB-006 | Notes, approvals, update with fixed input, versions, compare, restore, delete all versions | Must | `Done` |
| FR-SB-007 | The animated draft in spec v3 from the studio | Should | `Done` |

## Code

Filled in as the phases land.

| Kind | Path |
|------|------|
| Credits | `apps/story/src/lib/server/usage/` (the meter of a request), `lib/server/models/index.ts` (`createChat` counts each answer), `lib/server/models/model-cost.ts` (what an answer costs, and the most it can cost). See [ADR-021](../../technical-architecture/adr-021-usage-limits.md) |
| Route / URL | `apps/story/src/app/create/`, `apps/story/src/components/create/` → `http://localhost:3001/create` |
| Workspace of the person | `apps/story/src/lib/accounts/current-workspace.ts`, `components/auth/WorkspaceFailed.tsx`: the page opens the workspace first when an account is needed. Stories stay files. See [Authentication](../auth/authentication.md#organization-and-workspace) |
| Settings, presets | `packages/story-core/src/theme-presets.ts`, `apps/story/src/lib/guide-presets.ts`, `apps/story/src/lib/server/guide-theme.ts`, `apps/story/mixed/l0/parts/` (the style files `business`, `explainer`, `editorial`, `data-story`), `apps/story/src/lib/server/mixed-guide.ts` (P1) |
| Storyboard document | `apps/story/src/lib/storyboard-doc.ts`, `storyboard-scenes.ts` (the scene list as script text and back), `lib/server/storyboards.ts`, `app/api/storyboards/`, `app/api/storyboard-presets/` (P1) |
| Page parts | `apps/story/src/components/create/` (`StoryboardStudio`, `StudioEditor`, `ScenesStep`, `SceneList`, `SceneListItem`, `SceneTotals`, `OpenScene`, `ScenePage`, `ScenePageMenu`, `SceneColumn`, `WordsToCheck`, `ScriptTools`, `ToolSection`, `ScriptImport`, `CopyScript`, `ExamplePicker`, `ImportNotices`; `scene-list.ts`, `use-script-place.ts` (which scene is open, the script in the import box, the notices), `use-script-tools.ts`, `use-script-reader.ts`, `use-example-import.ts`, `use-item-in-sight.ts` with `list-scroll.ts`, `use-scene-actions.ts` (add, duplicate, delete, move, the focus after them), `page-field.ts`; `autosave.ts`, `use-storyboard.ts`, `studio-api.ts`; tests in `__tests__/`) (P2, SS P3) |
| Changes from outside the page | `apps/story/src/lib/storyboard-merge.ts` (merge by part), `lib/server/save-conflict.ts`, `components/create/` (`use-outside-look.ts`, `OutsideNotice`, `part-words.ts`, `leave-storyboard.ts`); tests `lib/__tests__/storyboard-merge.test.ts`, `lib/server/__tests__/storyboards-merge.test.ts`, `components/create/__tests__/` (`two-writers.test.ts`, `use-outside-look.test.ts`, `outside-notice.test.ts`, `leave-storyboard.test.ts`, `part-words.test.ts`, `use-storyboard.test.ts`, `autosave.test.ts`) |
| Top row and Brief (SS P2) | `apps/story/src/components/create/` (`StudioWorkspace`, `StudioHead`, `StudioStepper`, `StudioTopBar`, `StudioStepPage`, `studio-steps.ts`; `BriefStep`, `BriefSection`, `GoalSection`, `GoalFields`, `ColoursSection`, `ThemePicker`, `ColourSamples`, `FontSection`, `FontSample`, `FontOptions`, `StyleSection`, `StylePicker`, `PaceSection`, `PacePicker`, `PresetCards`, `PresetInstructions`, `PresetTextEditor`, `LookHeading`, `StudioAdvanced`; `preset-words.ts`, `brief-look.ts`, `use-section-toggle.ts`) |
| Create (SS P4) | `apps/story/src/components/create/` (`CreateStep`, `CreateScenes`, `CreateSceneItem`, `CreatePanel`, `EstimateNote`, `OtherOptions`, `CreateRunning`, `CreateProgress`; `create-scenes.ts`) |
| Scene by scene, pages (SS P6) | `apps/story/src/components/create/`: Create (`use-create-scenes.ts`, `scene-ticks.ts`, `outlook-words.ts`, `RunOutlookLines`, `use-scenes-estimate.ts`); Review (`review-scenes.ts`, `use-scene-place.ts`, `ScenePlaceView`, `BandPlace`, `SceneMarkLine`, `ScriptChangedBar`, `scene-change.ts`, `SceneChangePart`, `use-script-change.ts`, `ReviewStepBar`); new look (`new-look.ts`, `use-new-look.ts`, `ApplyNewLook`); versions (`use-studio-versions.ts`, `workspace-actions.ts`, `StudioStepBody`, `use-compare.ts`, `compare-scenes.ts`, `DeleteVersions`) |
| Scene by scene, server (SS P5) | `apps/story/src/lib/` (`version-record.ts`, `version-scenes.ts`, `version-look.ts`, `carried-marks.ts`), `lib/server/` (`storyboard-scenes-run.ts`, `storyboard-scenes-check.ts`, `storyboard-look.ts`), `app/api/storyboard-agent/body.ts`, `app/api/storyboards/[id]/look/`; `packages/story-core/src/key-frames/scene-run*.ts` |
| Shape and layouts (RS P3) | `apps/story/src/lib/story-format.ts`, `layout-words.ts`, `packages/story-core/src/staging/write.ts` (`withStagings`), `key-frames/content-change.ts` (what changed in a frame with another layout); `apps/story/src/components/create/` (`FormatSection`, `SceneLayout`, `LayoutOptions`, `LayoutPicture`; `layout-options.ts`, `scene-layout.ts`, `change-words.ts`); two hand-written stories with every layout: `lib/server/__tests__/speaker-answers.ts` |
| Sample pictures (SS P1, P2.3) | `apps/story/src/lib/style-samples/`, `components/create/StyleSample.tsx`, `ColourSamples.tsx`, `components/lab/samples/SampleSheet.tsx`, `app/lab/samples/` |
| Examples | `apps/story/src/lib/storyboard-examples.ts`, `lib/server/storyboard-examples.ts`, `app/api/storyboard-examples/` (P2) |
| Key-frames mode | `packages/story-core/src/key-frames/` (`types.ts` vocabulary and schemas, `read.ts` the reader, `checks.ts` the frame checks, `assemble.ts` `assembleKeyFrames`, `sheet.ts` the sheet, `blocks.ts` the building blocks (TT P4), `rough.ts` rough play), `packages/story-core/src/fixtures/key-frames.ts` (`parcel`, `shops`), the fault scope in `free/faults.ts`; the guide `apps/story/mixed/v3/key-frames.md` (an overlay of `mixed/v3/core.md`), `apps/story/src/lib/server/guide-overlay.ts`, `key-frames-guide.ts`, `key-frames-story.ts` (the answer check), `agent-rounds.ts` (up to three answers in one chat), `storyboard-run.ts`, `apps/story/src/app/api/storyboard-agent/` (modes `key-frames`, `animated` and `update`) (P3, `update` P5) |
| Runner | `pnpm --filter @visual-flow/story mixed-run <fa id> --format v3 --mode key-frames` (also `--prompt <dir>`, `--answers <dir> --model <id>`, `--set`): a storyboard of a frame-area story through `/api/storyboard-agent`; run file `test-runs/v3/<id>-<pace>-<model>[-agent]-key-frames-<time>.json` with the sheet (`apps/story/scripts/v3-run.ts`, `lib/server/v3-run.ts`) (P3). `--shape 16:9\|9:16` and `--layout <word>[,<word>…]` give the story a format: one word for the whole story, or one per scene. The words: `content`, `speaker`, `over-left`, `over-right`, in 16:9 `beside-left`, `beside-right` (with `-70` the animation has 70% of the width), in 9:16 `stacked-top`, `stacked-bottom` (with `-60`, 60% of the height). Both go only with `--format v3`, and a layout not with `--gallery` |
| Create and review (P4) | `apps/story/src/components/create/` (`ReviewStep`, `BuildingBlocksPanel`, `BlockTile`, `BlockNote`, `KeyVisualNotes`; `create-outcome.ts`, `storyboard-view.ts`, `key-visual-still.ts`, `use-create-run.ts`, `use-estimates.ts`, `use-storyboard-version.ts`; `LimitedField`, `paste-fit.ts` for long pastes in step 2), `lib/storyboard-estimate.ts`, `lib/server/storyboard-estimate.ts`, `app/api/storyboards/[id]/estimate/` |
| Steps of a run (SU P3) | `apps/story/src/lib/run-lines.ts` (the lines, shared by the route and the page), `lib/server/run-stream.ts` (`streamRun`), `apps/story/src/components/create/` (`read-run.ts` reads the lines, `run-view.ts` the words and times, `RunNow` the current step, `RunSteps` the finished ones and the total, shown by `CreateProgress` in step 3 and `RunStatus` in step 4) |
| Notes, update, versions (P5) | `apps/story/src/lib/storyboard-notes.ts`, `lib/server/storyboard-update.ts`, `packages/story-core/src/key-frames/compare.ts`, `update.ts`, `merge.ts` (`mergeUpdateAnswer`, SU P1), `apps/story/src/components/create/` (`NoteBox`, `CompareView`, `CompareRow`; `board-review.ts`, `review-actions.ts`, `storyboard-compare.ts`) |
| The page of step 4 (SR) | see [Storyboard review](./storyboard-review.md#code) |
| Judge of a storyboard version (P6) | `apps/story/src/lib/judge-types.ts`, `app/api/judge/`, `app/lab/gallery/still/`, `components/lab/gallery/JudgeStill.tsx` |
| Test round (P6) | `apps/story/src/lib/server/storyboard-round.ts`, `storyboard-round-report.ts`, `apps/story/scripts/storyboard-round.ts`, `round-judge.ts`, `scripts/briefs/storyboard-round1.json`; the report [`test-plans/storyboard-studio-round1.md`](test-plans/storyboard-studio-round1.md). A brief may give a `name`, per story a `key` (so one story can stand in it twice), a `format` and the `steps` to run, and per scene a `staging`; `scripts/briefs/speaker-room-trial.json` is the trial of the layouts. `--spent <usd>`, with `--dry-run`, counts what earlier rounds spent against the cap |

## Dependencies

- Spec v3 and frame areas ([ADR-008](../../technical-architecture/adr-008-frame-areas.md)): the format of every frame.
- Scene notes and speech segments ([script to draft](./script-to-draft.md)).
- Voice of a storyboard: [voice in the studio](./studio-voice.md).
- Project fonts ([text and fonts](./text-and-fonts.md)).

## Out of scope

In the [roadmap](./roadmap.md#storyboard-studio-later): animating approved scenes (the next plan), a scene breakdown proposed by the AI, alternatives of a frame, direct edits on a frame, a brand kit, storage in Supabase (M5), other aspect ratios.
