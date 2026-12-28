# Feature: Animastory MCP server

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P1-high`
> **MVP:** No

## Overview

A person can make a storyboard from Claude Code, Codex or another harness, without opening the pages. The harness connects to one MCP endpoint of the story app, `/api/mcp`, and does the steps of the [Storyboard studio](./storyboard-studio.md): create a storyboard, set the brief, write the script scene by scene, make key frames or an animated draft, and get a link to look at the result in *Review*.

A storyboard made through MCP is the same one the studio shows. The documents, checks, runs, credits and row rules are those of the studio.

Built so far (P1), on the dev server: the endpoint and the tools for the brief and the script (`list_options`, `list_storyboards`, `get_storyboard`, `create_storyboard`, `set_brief`, `add_scenes`, `update_scene`, `delete_scenes`). Not built yet: making key frames and animated drafts (P2), notes, approvals and updates (P3), the log-in on the hosted site (P4). Each tool below is marked with the phase that builds it. Plan: [master plan](./plans/mcp-server/master-plan.md). Decision record: [ADR-027](../../technical-architecture/adr-027-mcp-server.md).

## Problem statement

Today a storyboard can only be made on the pages. People who work in a harness have their material and their model there, and would have to copy it over by hand.

## User experience

### The way of a storyboard through the tools

| Step | Tools | Phase |
|---|---|---|
| See what can be chosen | `list_options` | P1 |
| Find or make a storyboard | `list_storyboards`, `create_storyboard`, `get_storyboard` | P1 |
| Brief | `set_brief` | P1 |
| Script | `add_scenes`, `update_scene`, `delete_scenes` | P1 |
| Before a run | `estimate_generation` | P2 |
| Create, the harness's own model (the default) | `get_own_model_request`, `submit_own_model_answer` | P2 |
| Create, our server's model (only when asked) | `start_generation`, `get_generation` | P2 |
| Look at the result | `get_version`, the link to *Review* | P2 |
| Review | `add_notes`, `delete_notes`, `approve_frames`, `restore_version`, then an update | P3 |

The server says this order in its `instructions`, as far as the tools are built. The first 512 characters are complete in themselves.

### Connecting

- On the dev server: `http://localhost:3001/api/mcp`, no log-in. It refuses a foreign `Origin` or `Host`, so a web page cannot reach it.
- On the hosted site: `https://app.animastory.app/api/mcp`, with a log-in through OAuth (P4). Until P4 it answers 401.

### Connect on the dev server

Start the story app (`pnpm dev:story`) and add the server to Claude Code:

```
claude mcp add --transport http animastory http://localhost:3001/api/mcp
```

When the app runs on another port, use that port.

An open studio page saves its own copy of the storyboard, so it can write over a change made from the harness. Reload the page after such a change, until P3 solves this.

## Common rules of the tools

### Fields that many tools take

| Field | Type and limit | Notes |
|---|---|---|
| `storyboardId` | string: a slug of up to 40 characters, a dash, 6 hex digits, like `q3-review-1a2b3c` | From `list_storyboards` or `create_storyboard` |
| `editionId` | string: `e1` to `e9999`, optional | The [variant](./story-variants.md). Needed when the storyboard has more than one, archived ones counted. Without it the tool names the variants |
| `versionId` | string: `v1` to `v9999` | From `get_storyboard` |
| `sceneId` | string: `scene-` and 1 to 32 lower case letters or digits | A scene of the script, from `get_storyboard` |

A scene of the script and a scene of a version have different ids. Notes use the ids of the version, from `get_version`.

### What a tool answers

- Every tool that changes something answers with the new state in short and the studio link.
- The studio link is `/create?id=<storyboardId>&step=<1 to 4>`, with `&edition=<editionId>` when a variant was chosen, on the address of the app. Step 4 is *Review* and opens once a version exists.
- Read tools carry `readOnlyHint`. `delete_scenes` and `delete_notes` carry `destructiveHint`.

### Errors every tool can have

| When | In words |
|---|---|
| A field is missing, has the wrong type or is over its limit | The tool names the field and the limit |
| No storyboard with this id | "No such storyboard." |
| No variant with this id | "No such variant." |
| Several variants and no `editionId` | The storyboard has several variants: give `editionId`. The variants are listed with id and name |
| No version with this id | "No such version." |
| The stored storyboard cannot be read or saved | "The storyboard could not be read." or "The storyboard could not be saved." |
| Hosted, not logged in (P4) | The request is refused with 401, and the harness starts the log-in |
| Hosted, a guest changes something | "Guests cannot make anything here." |
| Hosted, the workspace cannot be opened | "Your workspace could not be opened. Try again in a moment." |

## The tools

### list_options (P1)

What can be chosen in a brief and for a scene. No fields.

Answers with titles and descriptions:

| Choice | From | Values |
|---|---|---|
| Styles | `STYLE_PRESETS` | The ids of `STYLE_IDS` in `lib/guide-presets.ts`. The list in the code decides how many there are |
| Paces | `PACE_PRESETS` | `calm`, `by-content` (*Balanced*), `lively` |
| Colours | `THEME_PRESETS` | `midnight`, `daylight`, `slate`, `ocean`, `forest`, `sunset`, and `model` (*Let the model choose*) |
| Fonts | `FONT_CATALOGUE` | `inter`, `roboto`, `open-sans`, `source-sans-3`, `ibm-plex-sans`, `manrope`, `noto-sans`, `montserrat`, `nunito`, `source-serif-4`, `lora`, `jetbrains-mono`; each with its label and category |
| Formats | `lib/story-format.ts` | `16:9`, `9:16` |
| Layouts | [speaker-room.md](./speaker-room.md) | See [Layouts](#layouts) |

Errors: none of its own.

### list_storyboards (P1)

No fields. Answers newest change first: id, name, date of the last change, number of scenes and of versions, and the names of the variants that are not archived when there is more than one. At most 100 storyboards; `total` says how many there are. A storyboard that cannot be read is left out.

### get_storyboard (P1)

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId` | see above |
| `fromScene` | integer from 1, optional: the position of the first scene to answer with. Default 1 |

Answers: name, brief, scenes (id, position, title, what it shows, spoken words, own layout, warnings), state per scene, versions (id, how it was made, date), the current version, the variants when there are several, the date of the last change and the studio link.

A very long script comes in parts: one answer holds the scenes whose "shows" and spoken words together stay within 40,000 characters, at least one scene. When scenes are left, `nextScene` says where to go on: call again with `fromScene` set to it.

Of the versions the answer lists the 10 newest, the last one first, and `total` says how many there are.

The state of a scene is one of: no words, no key frames, script changed, needs review, approved, and `unknown` when the files of the current version cannot be read. With "script changed", `changed` says what changed.

Errors: a `fromScene` past the last scene ("The script has 3 scenes.").

### create_storyboard (P1)

| Field | Type and limit |
|---|---|
| `name` | string, 1 to 120 characters, optional. Default: "Untitled storyboard" |
| `brief` | object, optional: the fields of `set_brief` without `name` |
| `scenes` | array, optional, at most 40: the entries of `add_scenes` |

Without a brief the storyboard has the defaults of the studio: style `business`, pace `by-content`, colours `midnight`, font `inter`, format `16:9` without a speaker, no goal.

Answers: the new id, the brief, the scene ids and the studio link.

Errors: those of `set_brief` and `add_scenes`.

### set_brief (P1)

Changes only the fields it is given. All are optional, and at least one is needed.

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId` | see above |
| `name` | string, 1 to 120 characters |
| `goal` | object: `audience`, `takeaway`, `purpose`, strings of at most 300 characters each. Only the given ones change; `""` clears one |
| `style` | object: `presetId` (an id of `STYLE_IDS`), `text` (own instructions, 1 to 4,000 characters, not blank; `null` resets to the preset's) |
| `pace` | object: `presetId` (`calm`, `lively`, `by-content`), `text` as for style |
| `colours` | a theme id of `list_options`, or `model` |
| `font` | a font id of `list_options` |
| `format` | object: `shape` (`16:9`, `9:16`) and `layout`, the usual layout of a scene, see [Layouts](#layouts). Never the speaker alone |

The goal and the name belong to the storyboard. The format belongs to the variant. Style, pace, colours and font belong to all variants that have no look of their own.

Another `presetId` for style or pace drops the own instructions, because they were written for the preset before. The same `presetId` keeps them. A `text` in the same call sets new ones.

Answers: the brief as it is now and the studio link.

Errors: "The name must be 1 to 120 characters."; an unknown style, pace, colour or font (the answer lists the known ones); a layout of the speaker alone as the usual one.

#### Layouts

| Layout | Fields | Meaning |
|---|---|---|
| `content` | | The animation has the whole picture |
| `speaker` | | The speaker fills the picture. For a scene only |
| `beside` | `side`: `left`, `right`; `share`: 60 or 70 | The speaker at one side (16:9). Default share 60 |
| `stacked` | `speaker`: `top`, `bottom`; `share`: 50 or 60 | The speaker above or below (9:16). Default share 50 |
| `over` | `corner`: `bottom-left`, `bottom-right` | The speaker over the picture |

`share` is the animation's part in percent. It counts in the usual layout only: every scene has the room of the story. A layout that does not fit the shape is kept as chosen and fitted when used.

### add_scenes (P1)

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId` | see above |
| `scenes` | array, at least 1; the script holds at most 40 scenes |
| `scenes[].title` | string, at most 200 characters |
| `scenes[].shows` | string, at most 3,000 characters: what the scene shows, never spoken |
| `scenes[].speech` | string, at most 20,000 characters: the spoken words |
| `scenes[].layout` | a layout without `share`, optional. Left out: as the story |
| `position` | integer from 1, optional: where the first new scene stands. Left out: at the end |

Every field of a scene may be empty. The server gives the ids.

Answers: the ids of the new scenes, all scenes in order with their ids but without their texts, and the studio link.

Errors: more than 40 scenes; a `position` past the end.

The words of the scenes are shared by all variants. The layout belongs to the variant.

A spoken line that starts with `#` or `>` is saved, but no run can be made while it is there: it would be read as a scene line. The answer warns about it.

### update_scene (P1)

Changes only the fields it is given.

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId`, `sceneId` | see above |
| `title`, `shows`, `speech` | as in `add_scenes` |
| `layout` | a layout without `share`; `null` resets to the story's |
| `position` | integer from 1: moves the scene |

Answers: the scene as it is now, without its texts (id, position, title, number of words, seconds, own layout, warnings), and the studio link.

Errors: no scene with this id; a `position` past the end.

Key frames made before stay as they are. When the words, what it shows or the layout change, the scene then shows as "script changed". A new title or place does not count.

### delete_scenes (P1)

Fields: `storyboardId`, `editionId`, `sceneIds` (array of 1 to 40 different scene ids).

Answers: the scenes that are left, without their texts, and the studio link.

Errors: a scene id that the script does not have. Then nothing is deleted.

The scenes go from the script of all variants. Versions made before keep their pictures.

### estimate_generation (P2)

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId` | see above |
| `sceneIds` | array of 1 to 40 different scene ids, optional: a run of these scenes only |
| `baseVersionId` | a version id, optional, with `sceneIds`: the version the run builds on. Left out: the current one |

Answers per action (`key-frames` and `animated`; with `sceneIds` the one that fits the base version): the model of our server, about how long one answer takes and at most, about how many credits and at most, and where the numbers come from. One credit is 0.001 US dollars of model cost. Numbers that were never measured are left out. A run of the harness's own model costs no credits. The studio has no estimate for an update, and neither has this tool.

It never calls a model.

Errors: it answers with why a run cannot be made: the errors of [a run](#errors-of-a-run), and a model whose provider has no key.

### start_generation (P2; mode `update` P3)

Asks our server's model. It costs credits on the hosted site.

The text of the tool says: by default the harness's own model writes the pictures (`get_own_model_request`); use this tool only when the person asks for our server's model; show the estimate and ask the person first.

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId` | see above |
| `mode` | `key-frames`, `animated`, or `update` (P3: carries out the notes of a version) |
| `sceneIds` | array of 1 to 40 different scene ids, optional, not with `update`: the scenes to make; the others of the base version are kept. One run makes at most 12 scenes |
| `baseVersionId` | a version id, optional. With `sceneIds`: the version shown. With `update`: the version whose notes are carried out. Left out: the current one. Without `sceneIds` a create takes none |

It answers at once with a run id. Only one run works on a storyboard at a time.

The model is the one of the storyboard (*Advanced* in *Brief*), else the server's default.

Errors: those of [a run](#errors-of-a-run); a second start while a run works.

### get_generation (P2)

Fields: `storyboardId`, `runId` (string, from `start_generation`).

Waits at most 40 seconds, so that a harness with a 60 second timeout does not stop it. A run takes about 3 minutes.

Answers:

- while it works: how far it is (each checked answer: its number, the most there can be, how many faults);
- when done: the new version id, what it cost, the seconds, the notes that were not carried out (update), and the link to *Review*. A run can end with faults left after the third answer; a version is kept when something could be built;
- when failed: why, and what the run cost before it failed.

Errors: no run with this id.

A run can fail because the model has no key, is busy, refuses or cannot be reached, or because the credits do not allow the next answer. On the hosted site a run is cut off after 300 seconds.

### get_own_model_request (P2; mode `update` P3)

The request that the harness's own model answers. It costs no credits.

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId`, `mode`, `sceneIds`, `baseVersionId` | as in `start_generation` |
| `part` | integer from 1, optional. Default 1 |

Answers: the text of this part and how many parts there are. A part is at most 40,000 characters. Read all parts before answering. Together they hold the guide, the request, and for an update or a run of chosen scenes the base answer that is changed or kept.

Errors: those of [a run](#errors-of-a-run), except the model and credit ones; a `part` that does not exist.

### submit_own_model_answer (P2; mode `update` P3)

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId`, `mode`, `sceneIds`, `baseVersionId` | the same as for the request |
| `answer` | string, 2 to 400,000 characters: the JSON object the guide asks for |
| `model` | string, 1 to 80 characters: the name of the model that wrote it. It is kept with the version |

The server checks the answer as it checks its own model's. See [Generation by the harness's own model](#generation-by-the-harnesss-own-model).

Answers: either the faults to correct, or the kept version with its id, the warnings, the notes that were not carried out (update) and the link to *Review*.

Errors: those of [a run](#errors-of-a-run); "The storyboard version could not be saved.".

### Errors of a run

These stop `estimate_generation` (as its reason), `start_generation` and the own-model tools before anything is paid.

| When | In words |
|---|---|
| No spoken words | "The storyboard has no words yet." |
| More than 12 scenes, 80 speech segments, or a segment over 600 characters in one run | The run is too long: choose fewer scenes with `sceneIds` |
| The story would hold more than 40 scenes or 200 speech segments | The story would be too large for a storyboard |
| A spoken line starts with `#` or `>` | The line and its scene are named |
| The speaker fills every scene of the run | "The speaker fills every scene of this run, so there is nothing to draw. Give a scene another layout, or tick one that has pictures." |
| A scene id that the script does not have | "One of the scenes is not in the script any more." |
| The variant has 200 versions | It can keep no more: start a new storyboard |
| `sceneIds` with `animated` and no animated draft to build on | An animated draft of chosen scenes needs an animated draft as its base |
| The base version holds the other kind of pictures than `mode` | "This version holds another kind of pictures." |
| A kept scene takes parts of its picture from a scene that is made again | The scenes to choose too are named |
| The kept scenes leave no room for their notes and approvals | Delete notes or take approvals back first |
| The base version can no longer be read | "Version v2 can no longer be read as a storyboard, so it cannot be updated." |
| Update: the version has no notes | "Version v2 has no notes: write a note first." |
| Update: more than 200 notes on the version | One update takes at most 200: delete some |
| Update: every frame the notes reach is approved | No frame may change: take an approval back |
| The model named in the storyboard is not known | "The model of this storyboard is not known." |
| Our server's model has no key (`start_generation`) | The provider has no key |
| The credits do not allow an answer (`start_generation`) | "This can take up to N credits, and you have M left. New credits come on …", or that the credits could not be checked |

### get_version (P2)

Fields: `storyboardId`, `versionId` (optional; left out: the current one).

Answers in words:

- how it was made, from which version, what it cost;
- per scene, with the version's scene id: its key frames (id, title, the words they cover, the hint into the frame);
- the key visuals (id, name, role, the frames they are seen in) and the building blocks (id, name). An animated draft has no hints and no key visuals;
- the warnings (words that hardly show), and for an update the notes not carried out and the notes to check;
- the notes (id, scope, target, text) and the approved frames of the version;
- the link to *Review*.

The answer has a cap on its length; P2 sets it. There are no pictures: the link to *Review* shows them.

Errors: the storyboard has no version yet.

### add_notes (P3)

| Field | Type and limit |
|---|---|
| `storyboardId`, `versionId` | see above. A note belongs to a version |
| `notes` | array, at least 1 |
| `notes[].scope` | `story`, `scene`, `frame` (a key frame), `key-visual` |
| `notes[].target` | string, 1 to 200 characters: the id of the scene, key frame or key visual in this version. Left out for `story` |
| `notes[].text` | string, 1 to 2,000 characters |

One version holds at most 200 notes, the most one update takes. A variant holds at most 2,000.

Answers: the notes of the version with their ids and the studio link.

Errors: a target that the version does not have; a `key-visual` note on an animated draft; too many notes.

The notes are carried out by an update: `start_generation` or the own-model tools with mode `update`.

### delete_notes (P3)

Fields: `storyboardId`, `versionId`, `noteIds` (array of 1 to 200 ids, each 1 to 64 lower case letters, digits or `-`).

Answers: the notes that are left and the studio link.

Errors: a note id that the version does not have. Then nothing is deleted.

### approve_frames (P3)

| Field | Type and limit |
|---|---|
| `storyboardId`, `versionId` | see above |
| `frameIds` | array of key frame ids of this version, at least 1 |
| `approved` | boolean, optional. Default `true`; `false` takes the approval back |

A variant holds at most 4,000 approvals. An update never changes an approved frame.

Answers: the approved frames of the version and the studio link.

Errors: a frame that the version does not have; too many approvals.

### restore_version (P3)

Fields: `storyboardId`, `versionId`.

Makes an earlier version the current one of its variant. Nothing is lost: the other versions stay. The script does not change.

Answers: the current version and the studio link.

Errors: "No such version.".

## Generation by the harness's own model

This is the default. The harness's model writes the pictures, and our server checks and keeps them. It costs no credits, and it works on the hosted site without any model keys.

1. `get_own_model_request`: read every part.
2. The model writes one JSON object, as the guide says.
3. `submit_own_model_answer` with that answer and the model's name.
4. The server checks it. When there are faults and fewer than three answers were given, it answers with the faults and a note that says what to send next. Nothing is kept yet.
5. The model corrects and submits again. A create asks for the whole corrected object. An update or a run of chosen scenes asks for all its changes again.
6. The run ends when an answer has no faults, or with the third answer. A version is kept when an answer built a storyboard or draft; faults that are left are said.

The server keeps the earlier answers of a run, so the model sends only the new one. A new `get_own_model_request` for the same storyboard, mode and scenes starts again. The answer is checked against the storyboard as it is when it is submitted.

An update whose answer changes nothing and says why for every note ends at once. No version is kept, and the reasons are answered.

## When the studio is open too (P3)

A save of the studio page names the document it started from. A save that is out of date is refused, so a change from the harness is not written over. A page with nothing unsaved takes the change over, on focus and while a run works. Otherwise it shows a short notice with *Reload*.

## Signing in (P4)

The OAuth 2.1 server of Supabase Auth. The harness opens the browser, the person logs in and allows access. Only clients that we enter by hand can connect: Claude Code and Codex, each with a client id and a fixed callback port. The page `/connect` shows the commands to copy and the connected apps, with *Disconnect*. After *Disconnect* a token works until it runs out, at most one hour.

## User stories

### US-MCP-001: Write a storyboard from my harness — `InProgress`

As a business user, I connect my harness and ask for a storyboard with a brief and scenes (P1).

- Claude Code on the dev server makes a storyboard with three scenes, and the studio shows the same.
- Changing one field leaves the others as they were.
- A wrong input is answered in words the model can act on.

### US-MCP-002: Get key frames from my own model — `ToDo`

As a user of a harness, I get key frames or an animated draft written by its model, without credits (P2).

- A faulty answer comes back with its faults, at most three rounds.
- The version opens in *Review* by the link.

### US-MCP-003: Get key frames from the server's model — `ToDo`

As a user, I see the estimate, agree, and let our server's model do the work (P2).

- The run is started, then asked about, and works with a tool timeout of 60 seconds.
- It happens only when I ask for it.

### US-MCP-004: Steer the storyboard from my harness — `ToDo`

As an author, I write notes, approve frames, update and go back to an earlier version (P3).

- An update never changes an approved frame.
- The answer names the notes that were not carried out.

### US-MCP-005: Work in the studio and the harness side by side — `ToDo`

As an author, I keep the studio open while the harness changes the storyboard, and lose nothing (P3).

### US-MCP-006: Connect to Animastory — `ToDo`

As a user of the hosted site, I connect Claude Code or Codex with my log-in (P4).

- I allow access on a page that says who asks and for what.
- Another account cannot read my storyboards.
- I can disconnect.

### US-MCP-007: Set it up from a guide — `ToDo`

As a new user, I follow a guide with the set-up, an example conversation and the limits (P5).

## Code

Paths are under `apps/story/src/`.

| Kind | Path |
|------|------|
| Endpoint | `app/api/mcp/route.ts` |
| Who may ask at all (`Host`, `Origin`, 401 while a log-in is required) | `lib/server/mcp/request-guard.ts` |
| Name, instructions, list of tools | `lib/server/mcp/server.ts` |
| Form of a tool, errors in words | `lib/server/mcp/tool.ts`, `fields.ts` |
| Tools | `lib/server/mcp/option-tools.ts`, `storyboard-tools.ts`, `brief-tools.ts`, `scene-tools.ts` |
| Behind the tools | `lib/server/mcp/open-storyboard.ts`, `answers.ts`, `scene-page.ts`, `brief-change.ts`, `script-change.ts`; `lib/server/storyboards.ts` (`editStoryboard`) |
| Tests | `lib/server/mcp/__tests__/` (`whole-way.test.ts`: from a new storyboard to what the studio loads; `mcp-client.ts`: a real MCP client on the route), `lib/server/__tests__/storyboards-edit.test.ts` |

Making pictures (P2) will use `app/api/storyboard-agent/`.

## Dependencies

- [Storyboard studio](./storyboard-studio.md) and its [review page](./storyboard-review.md): documents, runs, notes and versions.
- [Variants of a story](./story-variants.md).
- Usage limits ([ADR-021](../../technical-architecture/adr-021-usage-limits.md)) and hosted stories ([ADR-023](../../technical-architecture/adr-023-hosted-stories.md)).

## Out of scope

Later, not in this plan:

- voice and recordings;
- creating variants;
- video export;
- pictures of key frames inside the chat (the link to *Review* replaces them);
- an npm package or a stdio server;
- organization settings and billing;
- deleting storyboards.

## Open questions

- [ ] The studio no longer writes notes on key visuals: it writes notes on building blocks (`block`, one per block). Should `add_notes` take `block` instead of, or beside, `key-visual`? To settle in P3.
