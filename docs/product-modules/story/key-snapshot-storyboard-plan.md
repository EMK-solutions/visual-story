# Key-snapshot storyboard — master plan

> **Module:** Story authoring
> **Status:** `InProgress`
> **Milestone:** KS (see [roadmap](./roadmap.md))

This is a trial: practical use during implementation tunes the details, while the direction below stays.

> **Patterns are history.** The patterns named in this plan (`intro`, `title-and-columns`, `regroup-circle` and the rest) were replaced by the layouts of spec v2 in [KL2](./plans/key-snapshot-layouts/P2-spec-v2.md); the old names map to new fields in [vocabulary §10](./plans/key-snapshot-layouts/vocabulary.md#10-old-patterns-and-what-replaces-them). Only `zoom-into` and `rail-detail` remain, until KL3. Read the sections below as the record of what KS built.

Update the **Status** column of [Phases](#phases) in the same commit as each step.

## Context

Trials in `/lab` (runs in `apps/story/test-runs/`) show the current chain is too coarse:

- **One beat per line.** Today one `say` line = one beat = one key snapshot in the storyboard. The user reviews 6 snapshots for what is really "start → end state".
- **No way to state layout.** The outline (`main / items / focus / hint / say`) cannot say how things are laid out. "Two columns: left A,B / right C,D", "main moves to the top and stays", "same card size throughout" and "no lines" are all lost.
- **Review notes keep hitting engine behaviour:**
  - the main item moved down;
  - zooming out made the cards tiny and pushed them left;
  - connector lines appear by default;
  - card sizes change between snapshots.
- **One local model.** Only the 9B model is wired in, and its limits shape the design.

**Goal:**
- The user describes 1–3 scenes and reviews **key snapshots** (start and end states, which carry the layout).
- The **interim snapshots** that animate between them are generated too, but they are secondary.
- Notes on key snapshots go back to the AI, which regenerates the storyboard.
- The engine covers the visual vocabulary of the [four examples](#examples).
- The model is pluggable: Anthropic, OpenAI, Google and Ollama behind one interface. Keys can be added one at a time, and the same brief can be compared across models.

**Terms (engine names, used throughout):**

| Term | Meaning |
|---|---|
| Key snapshot | `Snapshot.kind: 'key'`. A still the audience stops on in step mode. |
| Interim snapshot | `kind: 'interim'`. An in-between still that plays but is never a stop. |
| Beat | One use of a snapshot together with one speech segment. |
| Transition | The move from one snapshot to the next. |
| Scene | One section of the storyline. |
| Storyboard spec | New in this plan. The author-facing description of a scene's key snapshots, which replaces the outline. |

## Direction

1. **Model decides content and structure; code decides geometry and motion.** This is the intended end state, not a stopgap.
   - The model writes the storyboard spec. Per key snapshot, it covers:
     - the pattern and its parameters;
     - the elements, their looks and their wording;
     - icons, emphasis and reveal order;
     - the say lines.
   - Code compiles the spec into a script with the existing verbs, using deterministic layout, sizes, timing and consistency checks. No model computes coordinates.
   - The model-written script (today's story agent) stays as an escape hatch for anything the spec can't express yet. Each one is a signal for a new pattern.
2. **Patterns, not global defaults.** There is no "one size fits all", so this plan does not change engine defaults. It adds a **pattern catalogue** between the spec and the verbs (see KS3):
   - Each pattern is a named arrangement plus motion, for example `title-and-columns`, `hub-and-spoke`, `grid-catalogue`, `rail-detail`, `boxes-side-by-side` and `regroup-circle`.
   - Each pattern has a *when to use / when not* rule, parameters and its own defaults. For example, `hub-and-spoke` draws lines because the lines show relationships, while `title-and-columns` has none.
   - The model picks a pattern from those rules, and the spec can override any parameter.
   - The review notes become the patterns' defaults: elements keep their size once shown, the main item settles once, room is made by move/resize rather than zoom-out, and the layout stays centred.
3. **Key and interim snapshots use `Snapshot.kind`.**
   - The model defines key snapshots plus a reveal mode (`together`, or `one by one` with one say line per step).
   - Code derives the interim snapshots from the pair of key snapshots and that reveal mode, so the model never designs interim snapshots.
   - Everything is drafted in one call, so the interim snapshots are ready, but the review is ordered: key snapshots first.
   - Changing a key snapshot regenerates its interim snapshots in code.
   - Splitting this into two model calls (key snapshots, then say lines) happens only if KS6 trials show quality needs it.
4. **Audience and Takeaway become optional.** `Style` and `Length` stay, because they shape the say lines and pacing. The takeaway is used only for a closing snapshot.
5. **One Describe covers 1–3 scenes.** `Scene N:` markers in the brief map to scenes. Breaking a brief into scenes is on the roadmap (KS7).

## Motion during a spoken line

**Not today, but the architecture doesn't block it.**

`resolveTimeline` (`packages/story-core/src/timeline.ts`) lays the time out strictly in sequence:

1. the transition (motion);
2. then a *hold* while the beat's speech segment plays.

So elements are still while a line is spoken. During a transition, the caption shows the next line.

There are two ways to get motion during speech:
- **Today:** split a line into several beats over interim snapshots.
- **Later:** add a small, contained engine change:
  - an optional overlap on the transition (start the move at some point in the speech, for example 40% in, or at a word cue once real voice timing exists in M6);
  - `resolveTimeline` would emit overlapping move and speech instead of a strict sequence.

  The data model stays the same, and `stateAt` remains a pure function of time.

This goes on the roadmap (KS7).

## Phases

- Each step is one commit (Conventional Commits, scope `story`).
- Each phase is one PR into `dev`.
- Status is tracked in the table below.

| Step | What | Done when | Status |
|---|---|---|---|
| **KS0** | Commit the M3 work (outline drafting, baseline/fallback, test runs, per-snapshot review) and open its PR; add this plan and link it from the roadmap | `pnpm check` green, PR open | `Done` (#12) |
| **KS1** | **Model providers (Anthropic, OpenAI, Google, Ollama)** | The same brief runs on every provider that has a key; the lab picks the provider and model per run; the run file records both | `Done`: live on Ollama; Anthropic, OpenAI and Google covered by mocked tests until their keys are added |
| **KS2** | **Interim snapshots in the storyboard** | Q4 and onboarding: an explain scene shows 2 key snapshots, each with its interim snapshots as thumbnails underneath | `Done` |
| **KS3** | **Storyboard spec and pattern catalogue** (patterns replaced by [spec v2](./plans/key-snapshot-layouts/P2-spec-v2.md), KL2) | The four example briefs draft valid specs; every spec compiles and plays | `Done` (example 2 waits for regroup-circle, KS4b) |
| **KS4** | **Engine capabilities for the examples** | Each example reproduced and accepted in the storyboard | `Done` (4a–4e built; examples 1–4 approved; 4e's typed question waits for review) |
| **KS5** | **Revision loop** | A note on snapshot 1.2 changes only scene 1; approved key snapshots stay identical | `InProgress` (built; waits for a trial) |
| **KS6** | **Test batch and tuning** | Findings and guide changes committed | `InProgress` (round 1 done: [report](./test-plans/ks6-openai-round1.md); adjustments 6–10 continue in [KL](./plans/key-snapshot-layouts/master-plan.md)) |
| **KS7** | **Roadmap entries (no code)** | Written into `roadmap.md` | `ToDo` |

### KS1 — Model providers

**Shape.** One adapter per provider in `apps/story/src/lib/server/models/`:
- `ollama.ts`, moved from `lib/server/ollama.ts`;
- `anthropic.ts`, `openai.ts`, `google.ts`.

Each adapter returns the same `ChatFn` (`(messages) → text`) that the story-core loops already take (`generateOutline`, `generateScript`, and later the spec and revise loops). Nothing in story-core changes. An adapter's job:
- turn the shared JSON schema into what its provider accepts (each provider supports a different subset);
- ask for JSON-only output;
- map errors to one `ModelError` (no key, rate limit, refused, unreachable).

**SDKs** (official ones only, added to `apps/story`):

| Provider | SDK | Structured output | Notes |
|---|---|---|---|
| Anthropic | `@anthropic-ai/sdk` | `output_config.format` (JSON schema) | Adaptive thinking; refusal fallback `"default"`; prompt caching on the guide and catalogue |
| OpenAI | `openai` | JSON schema output, strict mode | Strict mode wants every field required plus `additionalProperties: false`, so the adapter rewrites optional fields as nullable (the same trick as for Ollama today) |
| Google | `@google/genai` | `responseMimeType: application/json` plus a response schema | Gemini accepts a subset of JSON Schema; the adapter drops what it can't take, and story-core's own checker still validates every reply |
| Ollama | none (HTTP, as today) | `format` (JSON schema) | Qwen-only workarounds stay in this adapter. `Parked` since 2026-12-17: kept runnable, no further work ([report](./plans/mixed-mode/local-model-qwen.md)) |

**Keys and config** (`apps/story/.env.local`, never committed; placeholders in `.env.example`):

```
ANTHROPIC_API_KEY=        # or `ant auth login`
OPENAI_API_KEY=
GEMINI_API_KEY=           # Google AI Studio key
OLLAMA_URL=http://localhost:11434
STORY_MODEL_PROVIDER=     # optional default: anthropic | openai | google | ollama
STORY_MODEL=              # optional default model id for that provider
```

- **Keys can arrive one at a time.** A provider with no key shows as "no key" in the lab and is never called. Nothing fails because a key is missing.
- **Default provider:** `STORY_MODEL_PROVIDER` if set. Otherwise the first provider with a key, in this order: Anthropic, OpenAI, Google, then Ollama.
- **Model ids per provider** come from a small table in `models/catalog.ts` (id, label, and price tier for the cost estimate), not hard-coded in routes. New ids are a one-line change.
- **Keys stay on the server.** They are read only in API routes, never sent to the browser or written into run files, and the routes stay `devOnly()`.

**Lab:**
- A model picker in the Test runs panel lists the providers that have a key, with their models.
- The choice is used by every agent call in that run: draft, script, and later spec and revise.
- Each attempt in the run file records `provider`, `model`, duration, and token usage where the provider reports it. That makes cost and speed comparable.
- **"Rerun on…"** replays a saved run's brief on another model into the same test set, so results can be compared side by side on the same input.

**Commits:**
- `refactor(story): model adapters behind one ChatFn`
- `feat(story): anthropic, openai and google model adapters`
- `feat(story): lab model picker, per-attempt model and usage log`

**Tests:**
- a schema adapter test per provider (input JSON schema → provider schema);
- the provider-selection rules (which default is picked with which keys set);
- error mapping.

All of these use mocked SDK clients; no real API calls in tests.

### KS2 — Interim snapshots in the storyboard

**Engine.** Reveal verbs mark each step's snapshot interim, except the last:
- `explain` (one child per beat);
- `grow`;
- list rows.

The helpers are `commitStill(kind)` (`verbs/builder.ts`), `explain.ts` and `grow.ts`. A verb option keeps today's every-step-key behaviour.

**Storyboard:**
> **Changed 2026-12-12.** The interim snapshots were a collapsible section of full-size stills under each key snapshot. A thumbnail strip replaced it, which the first version of this plan had ruled out: the steps are now visible without making the page longer.

- One large frame per key snapshot. It shows the key snapshot by default.
- Below it, a row of thumbnails in playback order (`1.2a`, `1.2b`, then `1.2` tagged *Key*) that scrolls left and right. No row when there are no interim snapshots.
- Choosing a thumbnail (click, or the arrow keys, Home and End) shows that frame large, with its line above.
- The print view wraps the row, so paper shows every step.

**Review:**
- Review stays per key snapshot.
- Key-snapshot numbering counts key beats only; reviews saved under the old numbering show as "changed".
- Interim snapshots can take a comment too (optional), which is useful once the key snapshots are agreed. It does not block the key snapshot's approval.
- One comment box, always about the frame shown large. Unsaved text is kept per frame. A thumbnail shows a solid dot for a saved comment and a hollow one for an unsaved comment.
- Every comment on a key snapshot and its steps is listed below the box; choosing one shows its frame.
- Later, in the product UI: a comment pinned to an element or a point of the frame, and threads with replies and *resolved*.

**Built (KS2):**
- `explain` (one child per beat), `grow` and list rows take `keys: 'last' | 'each'`. Omitted means `last`: the steps before the end state are interim snapshots. `each` keeps every step a key snapshot.
- `keySnapshotGroups(scene)` (`outline.ts`) groups each key beat with the interim beats leading to it; trailing interim beats join the scene's last key beat.
- Storyboard: `StoryboardFrame.tsx` holds the chosen frame and the unsaved comments, `FrameStrip.tsx` the thumbnails, `FrameComment.tsx` the comment box and list, `frame-strip.ts` their order (pure, unit tested). A note on an interim snapshot is stored as `{section, frame, step}` (key `Section#2.1`) with verdict `changes`, so it joins `changeRequests`.
- The section hash gained a numbering prefix, so reviews saved before KS2 show as "changed since review" instead of pointing at another snapshot.

**Tests:**
- snapshot kinds per beat in `verbs-explain.test.ts`;
- grouping beats under key snapshots as a pure helper with a unit test.

### KS3 — Storyboard spec and pattern catalogue

> **Replaced by spec v2 (KL2).** This section is the history of KS3. The patterns below and `packages/story-core/src/patterns/` are gone: a key snapshot now describes a whole picture (title, layout, items) and the layouts live in `layouts/catalogue.ts`. The old names map to the new fields in [vocabulary §10](./plans/key-snapshot-layouts/vocabulary.md#10-old-patterns-and-what-replaces-them); today's format is in the [spec guide](./storyboard-spec-guide.md) and [P2](./plans/key-snapshot-layouts/P2-spec-v2.md). Only `zoom-into` and `rail-detail` remain, until KL3.

**Pattern catalogue** (`packages/story-core/src/patterns/`, data plus compile functions). Each entry has:
- `name`, `purpose`, `useWhen`, `avoidWhen`;
- parameters with defaults;
- a compile function onto the existing verbs;
- a tiny example.

The guide's catalogue section is **generated from this registry**, so the prompt and the engine can't drift apart.

First patterns, taken from the [examples](#examples):

| Pattern | What it does |
|---|---|
| `intro` | One element centred: icon, icon-label or text, at `hero` size |
| `title-and-columns` | The main element moves to the top and stays; items appear in named columns, without lines |
| `grid-catalogue` | Items in a grid or row, one by one |
| `hub-and-spoke` | Main element in the centre with children around it, with lines (today's `explain around`) |
| `regroup-circle` | Labels fade, icons regroup in a circle, a hub enters the centre |
| `boxes-side-by-side` | Titled boxes; children are added one by one; a box shrinks or moves to make room |
| `text-to-containers` | Text boxes become titled containers |
| `rail-detail` | Focus on one element: it moves to the left rail without its label, and lines are added on the right |
| `zoom-into` | Zoom into one element; the others leave |

**Spec format.** Readable text that the AI drafts and the user can edit. Parser, formatter and checker go in `packages/story-core/src/storyboard-spec.ts`. Sketch:

```
# AI Media Library
Style: informal · Length: 45 s

## Scene 1 — Library overview
### Key snapshot: intro
- pattern: intro · AI Media Library (layers) · icon-label · hero
- say: Meet the AI Media Library.
### Key snapshot: capabilities
- pattern: title-and-columns · main: AI Media Library
- columns: left: Face detection, Search | right: Analysis, Data extraction
- look: icon-label below · large
- reveal: one by one
- say:
  - It spots faces in photos and videos.
  - … (one line per interim step)
```

**Shared vocabulary for the looks:**

| Kind | Values |
|---|---|
| Looks | `icon` (plain or with a filled shape), `icon-label` (label below or to the left), `text` (title or body), `box` (a title and children of those looks) |
| Sizes | `hero`, `large`, `normal`, `small` |
| Places | `centre`, `top`, `left rail`, `right` |

**Pipeline:**
- `compileStoryboardSpec(spec) → StoryScript` is deterministic.
  - A pattern or parameter that isn't supported yet is a check issue, never a silent drop.
  - Code derives the interim snapshots from the reveal mode.
- `generateStoryboardSpec` (brief → spec) uses the same generate → check → retry loop as `verbs/generate-outline.ts`, with a new guide, `docs/product-modules/story/storyboard-spec-guide.md`.
- In the lab, "2 · Outline" becomes "2 · Storyboard spec": an editor with live issues and a direct compile. "Polish with AI" (the script agent) is optional.
- v1 outlines convert to specs, so old runs still open.

**Built (KS3):**
- `storyboard-spec.ts` parses and formats the spec text (scenes `##`, key snapshots `### Key snapshot: name`, fields `pattern`, `main`, `items`, `columns: a, b | c, d`, `look`, `size`, `reveal`, `lines`, `arrange`, `say`; several fields may share a line with ` · `).
- `patterns/catalogue.ts` holds the catalogue:
  - Supported: `intro`, `title-and-columns`, `grid-catalogue`, `hub-and-spoke`, `zoom-into`, `rail-detail`.
  - Listed but not supported (at the time): `regroup-circle`, `boxes-side-by-side` and `text-to-containers` were named for KS4; the checker said so and suggested the closest supported pattern. All three are supported since KS4b and KS4c.
  - `patternCatalogueText()` fills `{{PATTERNS}}` in the [spec guide](./storyboard-spec-guide.md).
- `compileStoryboardSpec` (`verbs/from-spec.ts`) compiles a spec to a script:
  - Every issue is named by key snapshot (`1.2 (title-and-columns): …`), including verb errors, mapped back to the key snapshot behind them.
  - Each spec key snapshot gives exactly one key snapshot. Steps leading to it carry the new script flag `interim: true`.
  - Items are new in the key snapshot that lists them; only `main` may name an element shown before.
- New `explain` layout `columns` (with `split`): the main item on top and one or two columns under it, used by `title-and-columns`.
- `generateStoryboardSpec` (`verbs/generate-spec.ts`): brief → JSON draft → spec text. A draft is accepted only when it compiles. Route: `POST /api/spec-agent`.
- Lab:
  - *1 · Describe* drafts a **Storyboard spec** (default) or an **Outline (v1)**.
  - *2 · Storyboard spec* is a text editor with live issues and *Show storyboard*, which compiles in the browser with no model call.
  - Spec runs are logged with `kind: 'spec'` and a `compile` attempt.
  - Saved scripts keep their spec as `<name>.spec.md`.
- **Not done, on purpose:**
  - v1 outlines are not converted to specs; the outline path stays beside the spec as *Outline (v1)*, so old runs open unchanged.
  - "Polish with AI" is not added; the script stays editable in *3 · Script*.

**Trial (qwen3.5:9b, local), example briefs 1–4:**
- First round: 1 of 4 valid. The model wrote a build-up as one key snapshot per added item, repeating earlier items.
- After the "one key snapshot per picture" rule in the guide and a checker message that names the fix: 3 of 4 valid, in 1–2 attempts, 12–20 s.
- Example 2 asks for a regroup into a circle and stays invalid until `regroup-circle` (KS4b).

**Findings for KS4a:**
- A `hero` main makes `hub-and-spoke` zoom out, so its items look small.
- A `grid-catalogue` that opens a later scene grows into the free space of the last picture: leftover cards stay in view, and the cards come out large, with long labels cut off.

### KS4 — Engine capabilities (one increment per example)

Each increment includes:
- the engine change and its tests;
- a lab script in `apps/story/scripts/`;
- the pattern it unlocks.

| # | Capability | Engine work |
|---|---|---|
| 4a | Stable layout regions: named columns and grid membership; size tokens; size and position kept once shown; balanced, centred placement; make room by move/resize rather than camera zoom-out (a per-pattern choice) | `explain.ts` (`sides` splits by order today), `arrange.ts`, `free-space.ts`, camera |
| 4b | Look changes: labels fade on many elements at once while icons stay; regroup into a circle; a hub enters the centre | `decompose` (one composite today, needs many), `reshape` `cycle`, a hub entrance |
| 4c | Boxes: a titled box gains children one by one; it shrinks and moves to make room for a sibling box; text boxes transform into titled containers | `group`, `reshape area` (only shrinkable groups today), a new text → container transform |
| 4d | Focus → detail: zoom in while the others leave; then a big icon without its label in the left rail, with lines added on the right | combine `focus as:'rail'` or `decompose into:'rail'` with `explain layout:'right' connect:false` |
| 4e | Text typed in while it is spoken (first tried word by word) | `ElementState.typing`, hold sampling in `stateAt`, `typing` on `start` and `travel`, player |

**Built in 4a and 4d** (status `Done`; example 1 waits for the author's review):
- **No zoom-out to make room.** A ring around a hub is an ellipse sized by width and height separately, so wide cards around a wide main fit a 16:9 view. `explain` shrinks entering children (down to 60 %) before the camera has to widen. The hero hub-and-spoke of the platform spec now stays at frame scale.
- **Scene openers start clear.** `grow` takes `clear: true`: in its first beat everything else in view fades and the view returns to frame scale, so the group gets the whole stage. `grid-catalogue` sets it when it opens a later scene.
- **Rail detail.** `rail-detail` now decomposes the main card: its icon flies to the left rail and grows, the label and the rest leave; items come in on the right, with no lines by default. Items with `look: text` read as lines of text. Example 1's spec (`MEDIA_LIBRARY_SPEC`, and `apps/story/scripts/media-library.spec.md`) uses it.

**Built in 4b** (status `Done`; example 2 approved):
- **New verb `regroup`.** Many cards at once keep one part (the icon, by default); the rest of each card fades, and the kept parts gather into a shape, a ring by default, with an optional `hub` that enters the centre. Other elements stay (the question on top); `drop` sends some away. The ring and its hub fit the free space: the icons shrink (to 45 % at most) rather than the camera zooming out.
- **Pattern `regroup-circle`** (supported): items must be shown before, the main element is the new hub, one say line. The repeated-items check skips it.
- Example 2's spec: `MEDIA_QUESTION_SPEC`, and `apps/story/scripts/media-question.spec.md`. The question appears whole; since 4e it is typed in, letter by letter, while it is spoken.
- After review: a statement's box fits its words on one line (it wrapped and was clipped before), and the hub shows as its icon above its label with no card (`surface: 'none'`).
- Second review: **fade first**. The labels and cards fade in place as an interim snapshot, then the icons gather (labels used to drift to the top-left: their card-relative boxes were read as frame positions). The same step is on `zoom`, `focus` and `decompose`, and on by default in `zoom-into` and `rail-detail`. The circle's icons and hub are larger (`size: large`, hub icon 1.3 times a ring icon). In Play, interim snapshot ticks on the storyline are clickable.

**Built in 4c** (status `Done`; examples 3 and 4 wait for the author's review):
- **New verb `boxes`.** A row of titled boxes (groups) side by side in the free space, sharing one scale. New boxes enter; one box gains its children, one per beat. Each box has a **room** kept on the draft (`StoryDraft.rooms`): `shown` sizes it to its title and the children shown so far, so it grows as they arrive (with none it reads as a text box); `all` keeps room for every child (a container). Its children are laid out by its room in every new still (`withChildren`), so later verbs keep them in place. When a box grows or another joins, the row shrinks to fit instead of the camera pulling back. `header` moves the snapshot's title to the top first.
- **Patterns:** `boxes-side-by-side` (a box enters, or fills; one say line per item, or one when it has none; a box entering with items first shows alone in a silent interim snapshot), `text-boxes` (two to four words as large boxes, centred) and `text-to-containers` (those boxes become containers, title at the top, room kept for their items). Items of `boxes-side-by-side` are children of its main box.
- `zoom` into a large element (a box) uses tight padding, so the camera never pulls back.
- Examples 3 and 4: `APP_BOXES_SPEC` and `APP_CONTAINERS_SPEC`, and `apps/story/scripts/app-boxes.spec.md`, `app-containers.spec.md`. In example 3 the two boxes fit side by side at full size, so the first box does not need to shrink; the row shrinks when it runs out of room (a third box, or taller ones).

**Built in 4e** (status `Done`; reworked after the author's review):
- **Typing.** `ElementState.typing` marks a `text` typed in, letter by letter, while its still's line is spoken. `stateAt` samples it during the hold (the speech) and gives `letters`, the share shown; the text is complete at 85% of the hold, before the line ends. It stays empty during the move into the still; later stills show it whole (`commitStill` drops a carried `typing`). The player keeps the letters still to come in place (hidden), and the newest letter fades in, so the line never reflows. Step mode and the storyboard show the whole text.
- `typing` on `start` and `travel`; spec `reveal: typing` on an `intro` with `look: text`. Example 2's question uses it.
- First tried word by word before the line, which did not feel smooth; that effect moves to the roadmap as key-word flashes ([text effects](./roadmap.md#text-effects)).
- **Settle first.** `explain` `settleFirst`: when `mainAt` moves the main item, it moves there alone in a short silent interim snapshot before the items come. `title-and-columns` sets it, so the title of examples 1 and 2 moves centre → top first.

**Acceptance.** [Examples](#examples) 1–4, each as a spec plus an approved storyboard:
1. media library → face-detection detail;
2. question → capabilities → circle;
3. two boxes growing;
4. text boxes → containers.

### KS5 — Revision loop

> **Changed by KL2.** The loop works as described, on spec v2: the model sees layouts, not patterns, `notApplied` entries carry `partly`, and each failed attempt keeps its issues. The rules are in [vocabulary §13](./plans/key-snapshot-layouts/vocabulary.md#13-revisions-from-notes). The text below is the KS5 history.

**Input to the model:**
- the current spec;
- `changeRequests(review)` (`apps/story/src/components/lab/review.ts`: scene, key snapshot, line, note);
- the run's general feedback.

**Output and checks:**
- The model returns a revised spec.
- Code checks that scenes without requests are unchanged and that approved key snapshots keep their pattern and parameters. If a check fails, it retries with the issue.

**Lab:**
- a "Revise with notes (N)" button;
- each revision is logged as a new attempt (`trigger: 'revision'`);
- changed key snapshots return to "needs review", and approved ones stay approved.

**Built (KS5):**
- `reviseStoryboardSpec` (`verbs/revise-spec.ts`): the model gets the spec guide, the current spec as JSON (the shape it answers in), the notes named by key snapshot (`1.2`, `1.2b` for an interim step, with the line spoken), the run's general feedback, and what to keep: the approved key snapshots and the scenes without notes. A reply is accepted only when it compiles, every scene without a note is unchanged, and every approved key snapshot is unchanged (found by its name in its scene, so it may move when a key snapshot is added before it); otherwise the issues go back to the model, naming the fields that changed, up to 3 attempts. A field that only restates its pattern's default (an intro written out as `size: hero`) is not a change. Notes that name a key snapshot the spec does not have are refused before any call.
- First trial (local `qwen3.5:9b`, example 1, 1.1 and 2.1 approved): "size normal instead of large" on 1.2 was revised in 1 attempt and kept both approvals. "Show all four together" failed after 3 attempts: the model set `reveal: together` but kept 4 say lines. KS6 measures this per model.
- `POST /api/revise-agent` (`devOnly`, the run's model).
- Lab: *Revise with notes (N)* in *2 · Storyboard spec* (`revision.ts`, `use-spec-revision.ts`). N counts the notes sent back on key and interim snapshots. On success the revised spec replaces the old one and its storyboard shows. Approvals of unchanged key snapshots carry over (at their new number); changed ones, and every note, return to "not reviewed". A failed revision leaves the spec as it was. Each revision is logged on the run as an attempt with `trigger: 'revision'`, the spec it revised, its notes and approvals.

### KS6 — Test batch and tuning

**Round 1 (done):** 12 everyday briefs ([test plan](./test-plans/storyboard-briefs.md)) on OpenAI `gpt-6-luna`, run with `apps/story/scripts/run-briefs.ts` and judged per case. All drafts compiled; most revision failures come from requests the spec can't express, which the loop never reports. Two engine bugs (a box with 4+ items crashes; leftovers overlap new layouts). Ranked adjustments: [round 1 report](./test-plans/ks6-openai-round1.md#recommended-adjustments-ranked). Fixes 1–5 are done: the box crash, `notApplied` in revisions, revision rules and limits in the guide, looks `icon-top` and `icon-bare`, and the checker refusing ignored fields and line breaks.

Adjustments 6–10 of the round 1 report (leftovers and overlap, caption and stat, title size, the intro rule, new layouts) move to the [key-snapshot layouts plan](./plans/key-snapshot-layouts/master-plan.md).

- Run the four example briefs plus 5–10 new ones on every provider that has a key, with notes.
- Analyse the runs and tune the pattern rules, defaults and guide. Fix guide wording that only one model gets right: the goal is behaviour that holds across models.
- Commit a small replay set (brief plus expected checks) so guide edits can't silently regress. "Rerun on…" makes it cheap to replay the set on each model.

**Model advice (deliverable of KS6).** A short report, `docs/product-modules/story/model-comparison.md`, that recommends which model to use for each agent task, balancing quality, cost and speed. It is built from the run logs, not from vendor claims. Per model:

| Measure | Where it comes from |
|---|---|
| Valid first try (%) | Attempts in the run files |
| Fallbacks and retries | Attempts in the run files |
| Approved key snapshots without notes (%) | Storyboard reviews |
| Revision success: did one round fix the note? | KS5 attempts |
| Seconds per draft | Attempt duration |
| Cost per draft | Token usage × the price table in `models/catalog.ts` |

The report gives a recommendation per task (brief → spec, revision, script polish), because a small, cheap model may be enough for one task and not another. Expected shape, to be confirmed by the numbers:
- the top tier of each vendor for the spec and revisions, where layout judgement matters;
- a fast, cheap tier for checks or bulk replays;
- Ollama for free offline iteration on guide wording.

Model ids and prices change often, so the report records the date and the model versions tested, and the price table is updated at test time rather than written from memory.

### KS7 — Roadmap entries (no code now)

- **Alternatives instead of typing:**
  - the model proposes 2–3 patterns or parameter sets for one key snapshot;
  - code renders each one, which is cheap because compiling is deterministic;
  - the user picks one, and the pick is logged as feedback.
- **Multi-scene Describe:** a Plan step turns the brief into a scene list with a description for each. The user edits the list; each scene is then drafted and revised on its own.
- **Element-level comments:**
  - click an element in a snapshot;
  - the note carries its `elementId`;
  - the left panel becomes a comments list;
  - the comments feed KS5.
- **Promote an interim snapshot to key** by flipping `kind`.
- **Motion during speech:** a transition that overlaps its hold (see the answer above).
- **Catalogue as a tool:**
  - Start with the whole catalogue in one cached prompt; that scales to a few dozen patterns.
  - When the patterns or their examples outgrow it, move to a `get_pattern(name)` tool or retrieval. This is mechanical, because the prompt is already generated from the registry.
- **Motion review per scene.** Today only stills are reviewed.
- **Text effects** ([roadmap, TX](./roadmap.md#text-effects)): key words that flash up during speech and may stay (the better use of the word-by-word reveal KS4e dropped), and the usual text effects.
- Layouts the spec can't say yet: [roadmap, Layouts, later](./roadmap.md#layouts-later).

## Critical files

- **Engine:**
  - `packages/story-core/src/verbs/`: `explain.ts`, `grow.ts`, `reshape.ts`, `focus.ts`, `decompose.ts`, `arrange.ts`, `free-space.ts`, `builder.ts`, `from-outline.ts` (reused by the v1 conversion), `generate-outline.ts` (loop pattern);
  - new: `storyboard-spec.ts`, `patterns/`, `verbs/generate-storyboard-spec.ts`;
  - `timeline.ts`, only for the later speech overlap;
  - `src/index.ts`.
- **Lab:**
  - `apps/story/src/components/lab/`: `ScriptLab.tsx`, `Storyboard.tsx`, `StoryboardSection.tsx`, `StoryboardFrame.tsx`, `review.ts`, `test-runs.ts`, `GeneratePanel.tsx`;
  - `apps/story/src/lib/server/models/` (new): `ollama.ts` (moved), `anthropic.ts`, `openai.ts`, `google.ts`, `catalog.ts`;
  - `apps/story/.env.example`;
  - `apps/story/src/app/api/`: `outline-agent`, `story-agent`, and a new `revise-agent`.
- **Docs:**
  - the plan doc and `storyboard-spec-guide.md` (both new);
  - `authoring-experience.md`, `motion-verbs.md`, `roadmap.md`;
  - the AGENTS.md Feature map.

## Verification (every step)

- `pnpm check` passes. Story-core has tests for each engine change and no Node or DOM APIs.
- Each pattern and capability has a lab script, checked in the browser pane with screenshots.
- For the AI steps: live drafts on each provider that has a key, for the four example briefs, saved as a test set.

## Notes

- **API keys, added one at a time.** Put each key in `apps/story/.env.local` and restart the story app; the provider then shows up in the lab's model picker.
  - **Claude:** a Claude Code subscription does not include API usage. The API needs a Claude Console account, billed separately. Sign in with `ant auth login`, or set `ANTHROPIC_API_KEY`.
  - **OpenAI:** `OPENAI_API_KEY` from the OpenAI platform (API billing is separate from a ChatGPT subscription).
  - **Google:** `GEMINI_API_KEY` from Google AI Studio.
  - With no key at all, the lab uses Ollama.
- **Pacing:**
  - Each phase ends with a short trial by the user before the next one starts.
  - The plan doc's status table is updated in each step's commit.

## Examples

The acceptance cases for KS3–KS4, taken from the author's briefs (broad audience, informal style).

1. **AI Media Library, two scenes (about 45 s).**
   - Scene 1:
     - The icon-label "AI Media Library" appears in the centre, larger than the later items.
     - It moves to the top middle and keeps its size for the rest of the scene.
     - Large icons with the label below appear one by one in two named columns: left Face detection and Search, right Analysis and Data extraction.
     - Items keep their size once shown. No lines.
   - Scene 2:
     - Zoom into Face detection until it is centred, while the others leave.
     - Its icon moves to the left, grows and drops its label.
     - Three text lines are added on the right, one by one.
2. **Question → capabilities → circle (30–60 s).**
   - A big question appears word by word in one or two lines, then moves to the top.
   - Five icon-labels appear one by one in columns or a grid.
   - The labels fade, the icons regroup in a circle, and a "Media library" hub appears in the centre.
3. **Two boxes growing.**
   - Start: a snapshot title and a first box with only its title.
   - The first box gains its children one by one, then shrinks to make room.
   - A second box appears beside it and gains its children one by one.
   - Elements appear inside each box, showing its structure.
   - Zoom into one box; everything else leaves.
4. **Text boxes → containers.**
   - Start: a snapshot title and two big text boxes in the middle (for example Frontend and Backend).
   - The boxes grow into two columns, and their text becomes each box's title at the top.
   - The first box's children appear one by one, then the second box's.
