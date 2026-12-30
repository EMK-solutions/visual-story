# Feature: Animastory MCP server

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P1-high`
> **MVP:** No

## Overview

A person can make a storyboard from Claude Code, Codex or another harness, without opening the pages. The harness connects to one MCP endpoint of the story app, `/api/mcp`, and does the steps of the [Storyboard studio](./storyboard-studio.md): create a storyboard, set the brief, write the script scene by scene, make key frames or an animated draft, and get a link to look at the result in *Review*.

A storyboard made through MCP is the same one the studio shows. The documents, checks, runs, credits and row rules are those of the studio.

Built so far:

- the endpoint and the tools for the brief and the script (P1): `list_options`, `list_storyboards`, `get_storyboard`, `create_storyboard`, `set_brief`, `add_scenes`, `update_scene`, `delete_scenes`;
- key frames and animated drafts, for the whole script or for chosen scenes (P2): `get_own_model_request` and `submit_own_model_answer` for the harness's own model, `estimate_generation`, `start_generation` and `get_generation` for our server's model, and `get_version` to read the result in words;
- the *Review* step (P3): `add_notes`, `delete_notes`, `approve_frames`, `restore_version`, and mode `update`, which carries out the notes;
- an open studio page and the harness can work on one storyboard at the same time (P3): see [When the studio is open too](#when-the-studio-is-open-too);
- the log-in for the hosted site, with the pages `/oauth/consent` and `/connect` (P4): see [Signing in](#signing-in-p4).

Not done yet: the settings of the hosted site ([steps](../auth/authentication.md#connect-claude-code-and-codex-hosted-settings)) a trial with the real Claude Code, and a run of our server's model through these tools (both not tried yet). The real Codex was tried in full: [trial](./test-plans/mcp-server-trial.md). Each tool below is marked with the phase that built it. Plan: [master plan](./plans/mcp-server/master-plan.md). Decision record: [ADR-027](../../technical-architecture/adr-027-mcp-server.md).

## Set it up and use it

You need Claude Code or Codex. Another harness that speaks MCP can use the dev server, but the hosted site lets in only these two.

### On the hosted site

The hosted site offers this only after the [hosted settings](../auth/authentication.md#connect-claude-code-and-codex-hosted-settings) are made.

1. Log in on app.animastory.app and open *Connect* in the left panel.
2. Follow the part for your app, and copy with *Copy*. The page puts the client id of each app into its text. The `<client-id>` below only stands for it, so take the text from the page.

**Claude Code.** Run this in your terminal:

```
claude mcp add --transport http --client-id <client-id> --callback-port 21418 animastory https://app.animastory.app/api/mcp
```

Then type `/mcp` in Claude Code, choose `animastory` and log in.

**Codex.** Add this to `~/.codex/config.toml`:

```toml
[mcp_servers.animastory]
url = "https://app.animastory.app/api/mcp"

[mcp_servers.animastory.oauth]
client_id = "<client-id>"
callback_port = 21419
```

Then run this in your terminal and log in:

```
codex mcp login animastory
```

3. The browser opens. Log in with the code from the email, if you are not logged in already. The next page names the app and your account. Press *Allow*.

**Disconnect** an app on the page *Connect*, under *Connected apps*. It counts at once: the next call of the app is refused. See [Disconnect](#disconnect).

### On the dev server

No log-in is needed: see [Connect on the dev server](#connect-on-the-dev-server).

### An example conversation

The words are an example. Your harness will say it differently.

| You say | What the harness does |
|---|---|
| "Make a storyboard in Animastory. Our support team now answers most questions within a day. I want to show the leads how we got there and what comes next." | Makes the storyboard with a brief and a script of a few scenes (`create_storyboard`). Then its own model draws the key frames: it reads the request (`get_own_model_request`), sends its answer (`submit_own_model_answer`) and corrects the faults that the server names. It gives you the link to *Review*. |
| You open the link and look at the key frames. | Nothing. The pictures are in *Review*, not in the chat. |
| "Two notes. In the second scene, show the three changes one by one. And the last frame needs less text." | Reads the ids of the version (`get_version`) and writes the two notes (`add_notes`). |
| "Update it." | Carries out the notes with its own model, in mode `update`. The result is a new version, and the earlier one stays. It says which notes were not carried out, and why. |
| "Now make an animated draft." | Its own model draws the draft, in mode `animated`. It tells you that the draft is drawn from the script and does not start from the key frames. |

You can also write the notes on the page *Review* yourself, and then ask for the update. The studio can stay open the whole time: see [When the studio is open too](#when-the-studio-is-open-too).

### Limits

- **Your harness's model does the drawing.** This is the default, and it takes no credits.
- **Our server's model works only when you ask for it.** It takes credits. The harness shows the estimate first and waits for your yes. An update has no estimate, so the harness says that.
- **On the hosted site no key of a model is set now,** so runs of our server's model are refused there. Your harness's own model works.
- **An animated draft is drawn from the script.** It does not start from the key frames.
- **On the hosted site a run of our server's model is cut off after 300 seconds.** Ask for fewer scenes when a run is too long.
- **One request gets at most three answers.** Faults that are left after the third one are named.
- **You can disconnect an app** at any time, on the page *Connect*.
- **Not possible through these tools:** voice and recordings, creating variants, video export, and deleting storyboards. Variants that exist can be worked on. For what is planned, see [MCP server, later](./roadmap.md#mcp-server-later).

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
- On the hosted site: `https://app.animastory.app/api/mcp`, with a log-in through OAuth: see [Signing in](#signing-in-p4). The page `/connect` shows what to type. It works once the [hosted settings](../auth/authentication.md#connect-claude-code-and-codex-hosted-settings) are made. Until then it answers 401 and nobody can connect.

### Connect on the dev server

Start the story app (`pnpm dev:story`) and add the server to Claude Code:

```
claude mcp add --transport http animastory http://localhost:3001/api/mcp
```

When the app runs on another port, use that port. The page `/connect` of the app shows the command with the right address, and the lines for Codex.

## Common rules of the tools

### Fields that many tools take

| Field | Type and limit | Notes |
|---|---|---|
| `storyboardId` | string: a slug of up to 40 characters, a dash, 6 hex digits, like `q3-review-1a2b3c` | From `list_storyboards` or `create_storyboard` |
| `editionId` | string: `e1` to `e9999`, optional | The [variant](./story-variants.md). Needed when the storyboard has more than one, archived ones counted, and no version is named. Without it the tool names the variants |
| `versionId` | string: `v1` to `v9999` | From `get_storyboard`. It also says which variant is meant |
| `sceneId` | string: `scene-` and 1 to 32 lower case letters or digits | A scene of the script, from `get_storyboard` |

A scene of the script and a scene of a version have different ids. Notes use the ids of the version, from `get_version`. A note on a scene also takes the id of the script scene.

### What a tool answers

- Every tool that changes something answers with the new state in short and the studio link.
- The studio link is `/create?id=<storyboardId>&step=<1 to 4>`, with `&edition=<editionId>` when a variant was chosen, on the address of the app. Step 4 is *Review* and opens once a version exists.
- Read tools carry `readOnlyHint`. `delete_scenes` and `delete_notes` carry `destructiveHint`. `start_generation` alone carries `openWorldHint`: it asks a model outside of the studio, which is paid.

### Errors every tool can have

| When | In words |
|---|---|
| A field is missing, has the wrong type or is over its limit | The tool names the field and the limit |
| No storyboard with this id | "No such storyboard." |
| No variant with this id | "No such variant." |
| Several variants and no `editionId` | The storyboard has several variants: give `editionId`. The variants are listed with id and name |
| No version with this id | "No such version." |
| The stored storyboard cannot be read or saved | "The storyboard could not be read." or "The storyboard could not be saved." |
| Hosted, no token, or one that was refused or has ended | The request is refused with 401: the harness logs in or renews its token, and sends the request again |
| Hosted, the account cannot be checked | The request is refused with 503: "Your account could not be checked. Try again in a moment." The log-in stays |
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

A very long script comes in parts: one answer holds the scenes whose "shows" and spoken words together stay within 24,000 characters, at least one scene. When scenes are left, `nextScene` says where to go on: call again with `fromScene` set to it.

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
| `baseVersionId` | a version id, optional, only with `sceneIds`: see [The base version](#the-base-version) |
| `mode` | `key-frames` or `animated`, optional: only the estimate of this mode. With `sceneIds`, a mode that the base version does not fit is refused as its run would be |

Answers:

- the number of speech segments of the run;
- `estimates` per mode (`key-frames` and `animated`; with `sceneIds` only the one that fits the base version): the model of our server, `time` and `credits` for one answer and at most, and where the numbers come from. Numbers that were never measured are left out;
- `problem`: why a run cannot be made, in the words of [Errors of a run](#errors-of-a-run). When only the key of the provider is missing, the numbers are there too;
- `note`: what a credit is. One credit is 0.001 US dollars of model cost. A server without a log-in says: "This server counts no credits, but the provider of the model is paid: 1 credit stands for 0.001 US dollars.";
- that a run of the harness's own model costs no credits.

The credits are an estimate. The credits of a finished run (`get_generation`, `get_version`) are "about" too: they are rounded up once for the whole run, but the bill rounds each answer up by itself, so it can be a few credits higher.

It never calls a model. The studio has no estimate for an update, and neither has this tool.

Errors: "No such version."; "baseVersionId goes with sceneIds." with the rest of the sentence in [Errors of a run](#errors-of-a-run); "The guide could not be loaded.".

#### The base version

A run of chosen scenes builds on a version: the scenes that are not chosen are kept from it. `baseVersionId` names it.

| `baseVersionId` | Meaning |
|---|---|
| left out | The current version. A first run when there is none yet |
| a version id | This version |

A run of the whole script has no base: a version id is refused there. It draws from the script anew, an animated draft too: it does not start from the key frames of a version. The texts of `start_generation` and `get_own_model_request` say so.

#### Mode update

An update carries out the notes of one version and keeps the result as a new version. It takes `baseVersionId`, left out: the current version. The base can hold key frames or an animated draft, and the new version holds the same kind. `sceneIds` is refused: the notes say what changes. There is no estimate, so the harness says this when it asks the person before `start_generation`.

- An approved key frame does not change. The approvals go on to the new version, the notes stay on the base version.
- The answer names each note that was not carried out, with its reason. A note that was to be carried out but whose part came back unchanged is named in `notesToCheck` (its id and its words), with `check`: look at these notes with the person. The answer says `carriedOut`, "All notes were carried out.", only when a version was kept and there is no note of either kind.
- The scenes keep the script that the base version was made from. When a scene's words, what it shows or its layout changed since, the answer and `get_version` name it: see [A changed script](#a-changed-script).
- When an answer changes nothing and gives a reason for every note, the run ends at once: no version is kept, and the reasons are answered.

### start_generation (P2, P3)

Asks our server's model. It costs credits on the hosted site. On the dev server the provider of the model is paid.

The text of the tool says: by default the harness's own model writes the pictures (`get_own_model_request`); use this tool only when the person asks for our server's model; show the estimate and get a yes first.

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId` | see above |
| `mode` | `key-frames`, `animated` or `update`, which carries out the notes of a version: see [Mode update](#mode-update) |
| `sceneIds` | array of 1 to 40 different scene ids, optional: the scenes to make; the others of the base version are kept. One run makes at most 12 scenes. Not with `update` |
| `baseVersionId` | a version id, optional, only with `sceneIds` or `update`: see [The base version](#the-base-version). With `update`: the version whose notes are carried out |

It answers at once with a `runId` and the state `working`. Only one run works on a storyboard at a time, all variants together. A run that was started on the studio page is not known here: both are then kept, one after the other.

The model is the one of the storyboard (*Advanced* in *Brief*), else the server's default.

Errors: those of [a run](#errors-of-a-run), and:

| When | In words |
|---|---|
| A run works | "A run works on this storyboard already: run-… Ask get_generation how far it is." |
| Another start at the same moment | "Another run was just starting on this storyboard. Call start_generation again." |
| Hosted, the token of the app ends in less than 6 minutes | "No run was started and no credits were used: the log-in of this app has to be renewed first, or it could end before the run is saved. The app renews it by itself. Call start_generation again in N minutes." See [Signing in](#signing-in-p4) |

### get_generation (P2)

Fields: `storyboardId`, `runId` (string, from `start_generation`).

Waits at most 40 seconds, so that a harness with a 60 second timeout does not stop it. A run takes about 3 minutes, so the harness asks again. When the token of the app ends sooner, the wait ends 5 seconds before it and the answer is `working` as usual.

Answers by `state`:

| `state` | With |
|---|---|
| `working` | The seconds so far, and each checked answer: its number, the most there can be, how many faults |
| `done` | The new version id, the number of answers, the faults left (how many, and the first 10), the warnings (at most 20), about how many credits it cost, seconds and the link to *Review*. For an update also `notApplied`: the notes that were not carried out, see [below](#notes-that-were-not-carried-out) |
| `nothing kept` | The same without a version and a link: no answer could be built, or an update changed nothing and said why |
| `failed` | Why, about how many credits it cost before, the seconds, and `ownModel`: that a run of the harness's own model costs no credits |

Faults that differ only in the ids they name are one line, with the ids behind it: `…states.<id>.opacity: Invalid input (<id>: title, parcel)`. The same holds for `next` of `submit_own_model_answer`. `faultsLeft` counts each fault.

A run can end with faults left after the third answer. The credits are left out when the cost is not known.

Only the last run of a storyboard is known. On the hosted site it is kept in the database, so any server can answer. On the dev server it is kept in memory: **when the dev server restarts, a run that works is lost**, with the answers that were paid for, and `get_generation` does not know it any more. A run without a sign of life for 30 seconds is answered as `failed`: "The run stopped before its end. Look at the versions in get_storyboard. Ask the person before you start again."

Errors: "No such run. Only the last run of a storyboard is known. get_storyboard lists the versions."

A run can fail because the model is busy, refuses or cannot be reached, or because the credits do not allow the next answer. On the hosted site a run is cut off after 300 seconds. `get_generation` then says that it stopped before its end.

#### Notes that were not carried out

Each entry of `notApplied` has `noteId`, `partly` (true when a part of the note was carried out), `reason`, and `note`: the text of the note, cut to 120 characters. `note` is left out when the note was deleted meanwhile.

### get_own_model_request (P2, P3)

The request that the harness's own model answers. It costs no credits and needs no model key.

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId`, `mode`, `sceneIds`, `baseVersionId` | as in `start_generation` |
| `part` | integer from 1, optional. Default 1, which starts again without the earlier answers |

With mode `update` the request holds the notes and the storyboard so far.

Answers with plain text, not JSON: the part, between two marks that say which part it is of how many, and what to call next. Read all parts in order before writing. Joined they hold the guide, the request, for a run of chosen scenes the scenes that are kept, and how to send the answer.

A part has at most 30,000 characters, about 10,000 tokens at worst: Codex keeps only that much of a tool answer by default. In its last 2,000 characters a part ends after a paragraph, an entry of the JSON, a line or a word, where there is one. A request has about 2 to 4 parts, with a large base version up to 6.

Errors: those of [a run](#errors-of-a-run), except the model key and the credits; "The request has 3 parts."; the storyboard changed since the part before, see [below](#generation-by-the-harnesss-own-model).

### submit_own_model_answer (P2, P3)

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId`, `mode`, `sceneIds`, `baseVersionId` | the same as for the request |
| `answer` | string, 2 to 400,000 characters: the JSON object the guide asks for |
| `model` | string, 1 to 80 characters: the name of the model that wrote it. It is kept with the version |

The server checks the answer as it checks its own model's. See [Generation by the harness's own model](#generation-by-the-harnesss-own-model).

Answers by `state`:

| `state` | With |
|---|---|
| `correct it` | Which answer it was, the most there can be (3), how many faults, and `next`: the faults in words and what to send. Nothing is kept yet |
| `done` | The kept version: its id, the number of answers, the faults left, the warnings and the link to *Review*. When it was built on another version than the current one, also `basedOn` and a `note`: "Built on v1, not on v2, which was current. What only v2 holds is not in it." For an update also [`notApplied`](#notes-that-were-not-carried-out) |
| `nothing kept` | The third answer could not be built either: the faults. For an update that changed nothing and gave a reason for every note: `notApplied` |

Errors: those of [a run](#errors-of-a-run), except the model key and the credits; the storyboard changed since the request; "The storyboard version could not be saved.". After the last one the same answer can be sent again.

### Errors of a run

These stop `start_generation` and the own-model tools before anything is paid. `estimate_generation` answers with most of them as its `problem`.

| When | In words |
|---|---|
| No spoken words | "The storyboard has no words yet." |
| More than 12 scenes, 80 speech segments, or a segment over 600 characters in one run | The run is too long, with the limits: choose scenes with `sceneIds`, or fewer |
| The story would hold more than 40 scenes or 200 speech segments | "The story would have 41 scenes; a storyboard holds at most 40." |
| A spoken line starts with `#` or `>` | The line and its scene are named |
| The speaker fills every scene of the run | "The speaker fills every scene of this run, so there is nothing to draw. Give a scene another layout, or choose one that has pictures." |
| A scene id that the script does not have | "One of the scenes is not in the script any more." |
| The variant has 200 versions | "This storyboard has 200 versions, the most it can keep, so no new one can be made. Start a new storyboard." |
| `baseVersionId` without `sceneIds`, in a mode other than `update` | "baseVersionId goes with sceneIds. Without them the whole script is drawn anew, an animated draft too: it does not start from the key frames of a version." |
| `versionId` given to `estimate_generation`, `start_generation`, `get_own_model_request` or `submit_own_model_answer` | "There is no field versionId here: the version a run starts from is baseVersionId, which goes with sceneIds or with mode update." |
| `update` with `sceneIds` | "sceneIds does not go with mode update: the notes say what changes." |
| `update`, and there is no version | "The storyboard has no version to update yet. Make key frames first." |
| `animated` with `sceneIds`, and no version to build on | "An animated draft of chosen scenes needs an animated draft as its base, and there is none yet." |
| `animated` with `sceneIds` on key frames | "An animated draft of chosen scenes needs an animated draft as its base, and v1 holds key frames." |
| `key-frames` with `sceneIds` on an animated draft | "Version v2 is an animated draft: use mode animated, or give the baseVersionId of a version with key frames." |
| A kept scene takes parts of its picture from a scene that is made again | The scenes are named: add them to `sceneIds` |
| The kept scenes leave no room for their notes and approvals (`start_generation`, and the `problem` of `estimate_generation`) | Delete notes or take approvals back first |
| `update`: the base version can no longer be read | "Version v2 can no longer be read as a storyboard, so it cannot be updated." (of a draft: "as an animated draft") |
| `update`: the version has no notes | "Version v2 has no notes: write a note first." |
| `update`: more than 200 notes on the version | "Version v2 has 201 notes; one update takes at most 200. Delete some first." |
| `update`: every frame the notes reach is approved | "No frame may change: every frame the notes reach is approved. Take an approval back first." |
| The model named in the storyboard is not known | "The model of this storyboard is not known." |
| Our server's model has no key (`start_generation`) | The provider has no key |
| The credits do not allow an answer (`start_generation`) | "This can take up to N credits, and you have M left. New credits come on …", or that the credits could not be checked. Said by `get_generation`, when the run has begun |

The room for notes and approvals is not checked for the harness's own model. There the first notes that fit are copied to the new version, and all stay on the base version.

### get_version (P2)

| Field | Type and limit |
|---|---|
| `storyboardId`, `editionId` | see above |
| `versionId` | a version id, optional. Left out: the current one |
| `fromScene` | integer from 1, optional: the number of the first scene to answer with. Default 1 |

Answers in words. Lists that are empty are left out.

- `versionId`, and `isCurrent`: whether it is the current version;
- how it was made and from which version, whether it holds key frames or an animated draft, the model, the date, and where known the credits, the number of answers and the faults left;
- the key visuals (id, name, role) and the building blocks (id, name), each with the places it is seen in, like `1.2`: scene 1, second key frame. An animated draft has no key visuals;
- the warnings (words that hardly show), and for an update the notes not carried out and the notes to check;
- `scriptChanged`, when the script of a scene changed since the version was made: see [A changed script](#a-changed-script);
- `notes: { total, newest }`: how many notes the version has, and the newest ones first (id, scope, target, text);
- per scene its id in the version, `scriptSceneId` (the scene of the script, where known), number, title and key frames: id, place, title, the words they cover, and the hint into the frame. The first key frame and an animated draft have no hints. An approved key frame has `isApproved: true`;
- the link to *Review*.

There are no pictures: the link to *Review* shows them.

An answer stays within about 30,000 characters. A long version comes in parts: when scenes are left, `nextScene` says where to go on, so call again with `fromScene` set to it. A part holds at least one scene. Only the part from scene 1 has what is said once of the version: how it was made, key visuals, blocks, warnings and notes.

| Cut to | What |
|---|---|
| 20 | Notes, notes not carried out, notes to check, warnings |
| 30 | Building blocks, and the places of one key visual or block |
| 300 characters | A note, a warning, the words of a key frame. A cut text ends with `…` |

Beside a list that was cut a field with `Total` in its name says how many there are, like `blocksTotal` or `warningsTotal`. Notes always have their `total`.

Errors: "The storyboard has no version yet. Make key frames first."; "No such version."; "Version v2 has no pictures."; a `fromScene` past the last scene ("The version has 2 scenes.").

#### A changed script

`scriptChanged` has `scenes` (each with `sceneId`, `title` and `changed`: `words`, `shows`, `layout`, `shape`) and `next`: the version holds the earlier script of these scenes, an update keeps it, and the new one gets in by drawing them anew with their ids as `sceneIds` and this version as `baseVersionId`. `get_version` answers it with the first part, and the answer to a kept update does too.

### add_notes (P3)

| Field | Type and limit |
|---|---|
| `storyboardId`, `versionId` | see above. A note belongs to a version, and the version says which variant |
| `notes` | array of 1 to 200 |
| `notes[].scope` | `story`, `scene`, `frame` (a key frame), `block` (a building block) |
| `notes[].target` | string, 1 to 200 characters: the id of the scene, key frame or building block in this version, from `get_version`. A scene also takes the id of the script scene, from `get_storyboard`; the note keeps the id of the version. Left out for `story` |
| `notes[].text` | string, 1 to 2,000 characters, not blank |

The rules are those of the studio page:

- A building block has one note. A second one is refused, also in the same call; it does not replace the first. Scenes, key frames and the story take several.
- A key frame is approved or has notes of its own, never both.
- There is no `key-visual` scope: a key visual that recurs is a building block too. Old notes on key visuals can still be deleted.
- Blocks exist in animated drafts too, so every scope works on a draft.

One version holds at most 200 notes, the most one update takes. A variant holds at most 2,000. When one note of a call is refused, none is written.

Answers: `added` (the new ids, in the order of `notes`), `notes: { total, newest }` of the version (the 20 newest, as in `get_version`) and the link to *Review*.

Errors:

| When | In words |
|---|---|
| No `target` | "A note on a scene needs a target." (also "a key frame", "a building block") |
| A `target` for the story | "A note on the story has no target." |
| A target that the version does not have | `"scene-1" is no scene of version v2. Its scenes: s1, s2. Take the ids from get_version.` (at most 20 ids) |
| A note on an approved key frame | "Key frame p2 is approved. Take the approval back first, or put the note on its scene." |
| A block that has a note | "Building block element:parcel has a note already (n-v1-block-…). Delete it first, or write both in one note." |
| A block named twice in one call | "Building block element:parcel is named twice. Write one note." |
| Too many notes on the version | "Version v2 has 198 notes and can hold 200. Delete some first, or update the storyboard." |
| Too many notes in the variant | "The storyboard has 1,999 notes in all versions and can hold 2,000. Delete some first." |

The notes change nothing by themselves. An update carries them out: see [Mode update](#mode-update).

### delete_notes (P3)

Fields: `storyboardId`, `versionId`, `noteIds` (array of 1 to 200 different ids, each 1 to 64 lower case letters, digits or `-`). The harness asks the person first: the person may have written the notes.

Answers: `notes` of the version that are left (left out when there is none) and the link.

Errors: "Version v2 has no note n-….". Then nothing is deleted.

### approve_frames (P3)

| Field | Type and limit |
|---|---|
| `storyboardId`, `versionId` | see above |
| `frameIds` | array of 1 to 200 different key frame ids of this version, from `get_version` |
| `approved` | boolean, optional. Default `true`; `false` takes the approval back |

The text of the tool says to approve only when the person says that a frame is approved or finished: "leave it as it is" is no approval.

A variant holds at most 4,000 approvals. An update never changes an approved frame. A frame that is in the wanted state already is fine.

Answers: `approved` (the approved frames of the version in story order, each with `id` and `place`), `frames` (how many key frames the version has) and the link.

Errors: a frame that the version does not have (as in `add_notes`); "Key frame p3 has a note of its own. Delete the note first."; "The storyboard can hold 4,000 approvals. Take some back first.".

### restore_version (P3)

Fields: `storyboardId`, `versionId`.

Makes an earlier version the current one of its variant. Nothing is lost: the other versions stay. The script does not change. For the current version nothing is saved.

Answers: `currentVersionId`, `made` (how the version was made) and the link.

Errors: "No such version.".

## Generation by the harness's own model

This is the default. The harness's model writes the pictures, and our server checks and keeps them. It costs no credits and needs no model keys. It also works on the hosted site, where no model keys are set.

1. `get_own_model_request`: read every part.
2. The model writes one JSON object, as the guide says.
3. `submit_own_model_answer` with that answer and the model's name.
4. The server checks it. When there are faults and fewer than three answers were given, it answers with the faults. Nothing is kept yet.
5. The model corrects and submits again. The note of the server (`next`) says what to send: the whole object, or the changes only.
6. The run ends when an answer has no faults, or with the third answer. A version is kept when an answer built a storyboard or draft; faults that are left are said.

What the server remembers between the calls:

- **The earlier answers of the run**, so the model sends only the new one. They are kept for 6 hours after the last use: on the hosted site in the database, for each person apart, and on the dev server in memory, for at most 100 runs. They belong to the storyboard, variant, mode, scenes and base version of the request.
- **The base version.** A run of chosen scenes stays on the version it was asked for, also when another one is current by then. The answer then says so with `basedOn` and `note`.
- **What the request was made from.** When the script, the brief or something else in the request changed since, the answer and every later part are refused: "The storyboard has changed since you read the request. Call get_own_model_request again from part 1, with the same fields, and write a new answer." The same is said when the base version was deleted, and when a first run of chosen scenes finds that there is a version by now. Sending the same call again does not help: only part 1 takes the new request. So no pictures for old words are kept.
- **The end of the run.** The last answer, sent again with the same fields, gets the same reply, and no second version is kept. This is for a harness whose reply got lost.

Part 1 of `get_own_model_request` with the same fields starts again. An answer that is sent twice in a row counts once.

**Nothing is compared when no request is stored**: after a restart of the dev server, after the 6 hours, when the fields are not those of the request, or when a run has ended and another answer comes without a new request. That answer counts as the first one, on the storyboard as it is now. Then a changed script is not noticed, and an answer that was already kept is kept a second time after a restart.

Two sessions of one person that work on the same storyboard with the same fields share the three answers. On the hosted site two calls can reach two servers at the same moment. The second one is then answered "Another call with the same fields was just being handled. Send it again." The later parts of a request can be read at the same time without this answer. When both send an answer that is good enough, two versions can be kept.

An update whose answer changes nothing and says why for every note ends at once: see [Mode update](#mode-update).

## When the studio is open too

A person can keep the studio page open while the harness works. A save of the page never writes over a change of the harness. The other way round there is no check: a harness that rewrites a scene from an older reading replaces what the person wrote there since. The instructions ask it to read the scene again first. A page that was opened before this was built must be reloaded once: its saves still replace everything.

**A save is merged part by part.** The parts are the name, each setting, the order of the scenes, each scene, each note, each approval and the text edits of each version. A save says for every part the page changed what the part was before. A part that only one side changed is taken from that side. When both changed the same part, the whole save is refused and nothing is written. Both sides can add and delete scenes; the order is a conflict only when both moved scenes that were there before. New versions, restores, voice and variants never refuse a save.

When the answer to a save is lost (no connection, an error of the server), the save may have arrived all the same. The next save therefore also names what such saves sent (`unsure`), so the page's own lost words do not count as a change from outside.

**The page looks for changes** when it gets the focus, when it becomes visible and every 15 seconds while it is visible, but only while nothing is unsaved. It takes a change over without a word, in the parts the person did not touch.

**Conflict.** One bar above the page, for example: "Scene 2 was also changed outside this page. Your changes are not saved yet. To keep your text, copy it before you reload." with *Reload*. It names every part, however many. While it is open, nothing of the page is saved, also not changes in other scenes, and the save state says "Not saved". *Reload* gives up only the parts the bar names, takes the text from outside for them, and saves the rest. When it cannot read the storyboard, the bar says why and stays.

**A new current version** while *Review* is open does not move the page. A bar says "A new version was made outside this page." or "Another version was made the current one outside this page." with *Show it*. In the other steps the page follows the current version by itself.

A conflict also comes when both sides together add more than 40 scenes. After *Reload* the page then holds more than 40 and says "Not saved: a storyboard can have 40 scenes. Delete one.". The same goes for 2,000 notes and 4,000 approvals.

## Signing in (P4)

Only where the log-in is required: always on the hosted site, on the dev server with `STORY_REQUIRE_LOGIN=on`. Without it the dev server takes every request from its own computer.

The log-in is the OAuth 2.1 server of Supabase Auth. What the person sees:

1. **The page `/connect`**, in the left panel under *Make*, shows what to type for Claude Code (one command) and for Codex (lines for `~/.codex/config.toml` and one command), each with *Copy*. An app without a client id on this site says "Not set up on this site yet."
2. The harness opens the browser. The person logs in with an email code, or is logged in already.
3. **The page `/oauth/consent`** names the app and the account, says what the app may and may not do, and has *Allow* and *Don't allow*. The app then goes on in the harness. The next time it is let in without a question, until it is disconnected.
4. `/connect` lists the connected apps with the day and *Disconnect*.

### Who may connect

Only the apps that we enter by hand in the Supabase project. No app can register itself.

| App | Port | Where it waits for the answer |
|---|---|---|
| Claude Code | 21418 | `http://localhost:21418/callback` |
| Codex | 21419 | `http://127.0.0.1:21419/callback/<id>`; the id comes from the address of the MCP server |

Supabase compares the whole address, so the ports are fixed and Codex is entered for each site. The script `mcp-clients` works the addresses out. The client ids are public. The consent page sends an answer only to an address on the person's own computer.

### How a harness finds the log-in

A request without a good token gets 401 with `WWW-Authenticate: Bearer … scope="email", resource_metadata="<site>/.well-known/oauth-protected-resource/api/mcp"`. That address is open. It names the MCP endpoint and the Supabase project, where the harness asks for its token.

The endpoint takes only the token of an app, in the `Authorization` header. A session of the browser does not open it. The token of an app opens nothing else of the site, also not in the place of the session cookie. A request from a page of another site is refused with 403.

**A token works until it ends**, one hour after it was made. Then the endpoint answers 401 and the harness renews it. It is not refused earlier: Codex renews a token only at its end, and with an early 401 it started without any tool.

**Only `start_generation` needs 6 more minutes** (360 seconds). A run goes on for up to 300 seconds after the answer and saves with the same token. With less time left the tool starts nothing, costs nothing and says in how many minutes to call again. By then the token has ended and the harness has renewed it.

### What an app reaches

The app works as the person, and the rules of the database take some of the rights away:

| What | An app may |
|---|---|
| Storyboards and their versions | read, add and change; not delete |
| Recorded voice: the times and the words | read; not the sound files |
| Its runs and the answers of its model | everything the tools need |
| Organization and workspace: names, ids and roles of the members | read |
| The person's own credits | read |
| Everything else: presentations, profile, sound files | nothing |

Deleting scenes and notes is a change of a storyboard, so it works. No password can be set with a token ([ADR-019](../../technical-architecture/adr-019-shared-sign-in.md)). What stays open: [ADR-027](../../technical-architecture/adr-027-mcp-server.md#the-sign-in-as-built-2026-12-29).

### Disconnect

It counts at once for our server: the next call gets 401, and the renewal fails. Our server asks Supabase about the token at each request. Only the data API of Supabase, asked directly, takes the old token until it ends, at most one hour. The other app and the browser stay logged in.

After it Codex only says that it has no Animastory tools. Log in again with `codex mcp login animastory`.

A run of our server's model that is under way when the app is disconnected goes on to its end, at most 300 seconds: it uses its credits and saves its version.

## User stories

### US-MCP-001: Write a storyboard from my harness — `InProgress`

As a business user, I connect my harness and ask for a storyboard with a brief and scenes (P1). Seen with the real Codex; Claude Code is not tried yet.

- Claude Code on the dev server makes a storyboard with three scenes, and the studio shows the same.
- Changing one field leaves the others as they were.
- A wrong input is answered in words the model can act on.

### US-MCP-002: Get key frames from my own model — `Done`

As a user of a harness, I get key frames or an animated draft written by its model, without credits (P2). Seen with the real Codex.

- A faulty answer comes back with its faults, at most three rounds.
- The version opens in *Review* by the link.

### US-MCP-003: Get key frames from the server's model — `InProgress`

As a user, I see the estimate, agree, and let our server's model do the work (P2). Codex showed the estimate and asked; no run has gone through yet, because OpenAI refused it.

- The run is started, then asked about, and works with a tool timeout of 60 seconds.
- It happens only when I ask for it.

### US-MCP-004: Steer the storyboard from my harness — `Done`

As an author, I write notes, approve frames, update and go back to an earlier version (P3).

- An update never changes an approved frame.
- The answer names the notes that were not carried out.

### US-MCP-005: Work in the studio and the harness side by side — `Done`

As an author, I keep the studio open while the harness changes the storyboard, and lose nothing (P3).

### US-MCP-006: Connect to Animastory — `InProgress`

As a user of the hosted site, I connect Claude Code or Codex with my log-in (P4). Built, and tried with the real Codex on a local trial instance. Open: Claude Code, and the hosted settings.

- I allow access on a page that says who asks and for what.
- Another account cannot read my storyboards.
- I can disconnect.

### US-MCP-007: Set it up from a guide — `Done`

As a new user, I follow a guide with the set-up, an example conversation and the limits (P5).

## Code

Paths are under `apps/story/src/`.

| Kind | Path |
|------|------|
| Endpoint | `app/api/mcp/route.ts` |
| Who may ask at all (`Host`, `Origin`, 401 and 503) | `lib/server/mcp/request-guard.ts` |
| The token of an app, and the person behind it | `lib/auth/client-token.ts`, `lib/auth/server.ts` |
| Where a harness finds the log-in | `lib/server/mcp/resource-metadata.ts`, `app/.well-known/oauth-protected-resource/` |
| The two apps, and the script that enters them | `lib/server/mcp-clients.ts`, `apps/story/scripts/mcp-oauth/enter-clients.ts` |
| The page `/oauth/consent` | `app/oauth/consent/`, `components/auth/ConsentView.tsx`, `ConsentFailed.tsx`, `lib/server/oauth-consent.ts` |
| The page `/connect` | `app/connect/`, `components/connect/`, `lib/connect-commands.ts`, `lib/server/connected-apps.ts` |
| Runs and rounds in the database | `lib/server/mcp/hosted-runs.ts`, `hosted-rounds.ts`, `story-row.ts`; `supabase/migrations/20261229130100_generation_runs.sql` |
| What an app reaches in the database | `supabase/migrations/20261229130000_app_access.sql` |
| The trial with a script in the place of the harness | `apps/story/scripts/mcp-oauth/` (`trial.ts`: the auth server and the database, `--server`: what a token opens in the app, `--way`: the whole way of two people, `--open`: with a person in the browser) |
| Name, instructions, list of tools | `lib/server/mcp/server.ts` |
| Form of a tool, errors in words | `lib/server/mcp/tool.ts`, `fields.ts` |
| Tools | `lib/server/mcp/option-tools.ts`, `storyboard-tools.ts`, `brief-tools.ts`, `scene-tools.ts`, `version-tools.ts`, `own-model-tools.ts`, `generation-tools.ts`, `review-tools.ts` |
| Behind the tools | `lib/server/mcp/open-storyboard.ts`, `answers.ts`, `scene-page.ts`, `brief-change.ts`, `script-change.ts`, `fold-faults.ts` (faults that differ only in ids as one line), `script-behind.ts` (scenes whose script changed after a version); `lib/server/storyboards.ts` (`editStoryboard`) |
| A version in words, in pages | `lib/server/mcp/version-page.ts`, `version-view.ts` |
| Notes and approvals by the tools, with the rules of the page | `lib/server/mcp/review-change.ts` |
| Saves merged part by part | `lib/storyboard-merge.ts` (pure), `lib/server/save-conflict.ts`, `lib/server/storyboards.ts` (`updateStoryboard`), `app/api/storyboards/[id]/route.ts` (`since`, 409) |
| The page beside the harness | `components/create/use-storyboard.ts`, `autosave.ts`, `use-outside-look.ts`, `use-studio-versions.ts`, `OutsideNotice.tsx`, `part-words.ts` |
| What a run works on (variant, base version), its call and its errors in words | `lib/server/mcp/run-target.ts`, `agent-call.ts` (calls `app/api/storyboard-agent/` in the same process), `run-words.ts` |
| Runs of our server's model | `lib/server/mcp/generation-runs.ts`, `generation-answers.ts`, `credits.ts` |
| Request and answers of the harness's own model | `lib/server/mcp/own-request.ts`, `own-rounds.ts` |
| Tests | `lib/server/mcp/__tests__/` (`whole-way.test.ts`: brief and script, from a new storyboard to what the studio loads; `generation-way.test.ts`: key frames, one more scene and an animated draft; `review-tools.test.ts`, `review-change.test.ts`, `update-way.test.ts`: from notes to a new version; `mcp-client.ts`: a real MCP client on the route; `parcel-story.ts`: a storyboard and answers for it), `lib/server/__tests__/storyboards-edit.test.ts`, `storyboards-merge.test.ts`, `lib/__tests__/storyboard-merge.test.ts`, `components/create/__tests__/` (`two-writers.test.ts`: the page and the tools on one storyboard; `use-storyboard.test.ts`, `use-outside-look.test.ts`, `outside-notice.test.ts`, `part-words.test.ts`); the log-in: `lib/auth/__tests__/client-token.test.ts`, `src/__tests__/app-token.test.ts`, `lib/server/mcp/__tests__/` (`request-guard.test.ts`, `resource-metadata.test.ts`, `token-way.test.ts`, `hosted-runs.test.ts`, `hosted-rounds.test.ts`), `lib/server/__tests__/` (`mcp-clients.test.ts`, `oauth-consent.test.ts`, `connected-apps.test.ts`), `lib/__tests__/connect-commands.test.ts`, `app/oauth/consent/__tests__/`, `app/connect/__tests__/`, `components/auth/__tests__/consent-view.test.ts`, `components/connect/__tests__/`, and in `packages/db/test-database/` `app-access.test.ts` and `generation-runs.test.ts` |

## Dependencies

- [Storyboard studio](./storyboard-studio.md) and its [review page](./storyboard-review.md): documents, runs, notes and versions.
- [Variants of a story](./story-variants.md).
- [Authentication](../auth/authentication.md): the log-in, the workspace and the hosted settings.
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
