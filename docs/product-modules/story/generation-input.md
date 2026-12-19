# What a version was made from

**Status:** `InProgress`: the record, its files and "What the model was given" in the Pattern gallery are built (spec v3 drafts and hand versions); the author's own guide in the UI, presets beyond the three parts and notes per key snapshot come with the next plan.

A story is made from two inputs: the **speech script** and the **instructions guide**. The guide is an always-included **core** plus **parameters** (style, pace, colours, more to come), each a **preset** the author may override with their own text, plus **notes of the author** at four scopes:

| Scope | Applies to | Today |
|---|---|---|
| `author` | every story of this author or team | `guide.author` of the route |
| `story` | this story | the pattern's expected style (`pattern.json` `style`); the goal of the Storyboard studio (audience, takeaway, purpose) as one note of its non-blank lines, before the style note |
| `scene` | one scene: its title, its segments | the author's scenes (`words.scenes.md`) |
| `snapshot` | one key snapshot ("make it look like a Kanban board") | not yet |

The parameters `style` and `pace` record the author's own text (`text`) when one replaced the preset's part file. A `theme` parameter (`{ name: 'theme', preset: <id> }`, after `colours`) is recorded only when the author chose one of the theme presets (`THEME_PRESETS`); *Let the model choose* leaves it out.

One use case may have several **variants**: the same script with other parameters, other notes or another model (a static, slide-like business look beside a more animated one with diagrams). Each gallery version is one variant, and its record says what it was made from.

## The record

`apps/story/src/lib/generation-input.ts` (zod schema `generationInputSchema`, version `schema: 1`):

- `made`: `model` (through its API), `agent` (a model that may read and write files), `hand`;
- `format`: `v3`, `key-frames` (a storyboard of the [studio](./storyboard-studio.md): key frames with hints, ADR-010), `mixed`, `spec`, `free`;
- `script.segments`;
- `guide`: `core` (a path from `apps/story`: `mixed/v3/core.md` for `v3`; `mixed/v3/key-frames.md` for `key-frames`, an overlay of `mixed/v3/core.md` whose sections replace the core's of the same title, `lib/server/guide-overlay.ts`), `version` (hash of the whole system prompt), `params` (`name`, `preset`, optional own `text`), `notes` (`scope`, `target`, `segments`, `text`); left out for a hand version;
- `model`: `provider`, `id`, `label`;
- `run`: `at`, `attempts`, `faults` left, `costUsd`, `seconds`, the run `file` under `test-runs/` (not in git);
- `note`.

Two files beside a gallery version, named in `pattern.json` (`input`, `prompt`): `<version>.input.json` (the record) and `<version>.prompt.json` (the system prompt and user message exactly as the model read them, with their guide version). Deleting a version keeps both with its project in `test-runs/gallery-deleted/`.

- **Written by** `mixed-run --format v3 --gallery` (`scripts/v3-run.ts`, `keepInput`): the prompt is asked again of `/api/v3-agent` in mode `prompt` (no model call) and kept only when its guide version is the run's.
- **Older versions**: `scripts/gallery-inputs.ts` wrote the records of the ten v3 drafts (from their run files; all ten prompts matched guide `38c366e2`) and of the hand versions. Mixed-mode and older versions have no record and say so.

## In the gallery

Each version card has a folded row **What the model was given** (**How it was made** for a hand version). Its summary shows chips (who made it, each parameter's preset, what the author added: `words only`, `story note, 2 scene notes`) and, when other versions of the same pattern were made by a model, **what this variant differs in** (`made by`, `pace`, `notes of the author`, …). Open, it lists the script (its segments when they are not the pattern's words), the guide (core, prompt version, each parameter, every note with its scope), the model and run, and a button that loads the exact prompt (`GET /api/gallery/prompt?pattern=&version=`).

## For the next plan

The record is the input of a generation, not only a report of one: the UI that lets the author write the script and their guide edits the same fields (`params` with presets and own text, `notes` by scope), and a run takes the record and writes it back beside the result. Steps that come later (sample pictures or assets to confirm first, then animating a few scenes at a time, a fine-tuning loop from feedback) add records of their own that point to the one they started from; the `schema` field lets the record grow without breaking the files already kept.
