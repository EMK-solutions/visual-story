# Pattern gallery (GAL): master plan

Plan folder: `docs/product-modules/story/plans/pattern-gallery/` (this file is `master-plan.md`)
Status: in progress: G0 and G1 done; GR built, waiting for the author's marks (GR.8)
Tracking: [gallery.md](./gallery.md), one row per pattern with the status of each version and the author's marks
Follows: [visual appeal, Phase 1](../../test-plans/visual-appeal-phase1.md) and [next rounds](../visual-appeal/next-rounds.md)

**After each phase:**
1. Set the phase's **Status** here and tick its steps.
2. Update the rows of [gallery.md](./gallery.md).
3. Write what was learned under [Lessons](#lessons).
4. Re-sort the [to-fix list](../visual-appeal/to-fix.md) where the marks change it.

## Goal

A set of short example stories, each showing one typical **picture pattern** in a few versions. The author marks each version, so we learn from facts:

- what looks good;
- what to fix, and what to rebuild;
- which [authoring level](../visual-appeal/authoring-levels.md) a pattern needs;
- which versions become the model's examples, per [motion style](../visual-appeal/next-rounds.md#motion-style).

The marks are also the test set for the judge models later.

## What one entry is

| Part | What |
|---|---|
| **Pattern** | One situation, for example "a number that changes". It has an ID such as `GAL-DATA-02` and is tied to a [use case](../../use-cases/README.md) where one exists |
| **Words** | A mini script of 2 to 5 sentences, 8 to 20 seconds, the same for every version |
| **Versions** | Up to four, with the same words (below). Each is labelled *Calm*, *Guided* or *Cinematic* |
| **Marks** | Per version: **good**, **fix** or **bad**, and a note. Per pattern: the best version |

| Version | Made by | Level | Cost |
|---|---|---|---|
| **A** Sol's draft | `gpt-6.2-sol`, through the spec, as a user would get it | 1 | a few cents |
| **B** Best possible today | Claude Code, by hand, through the spec or a story script, with today's look | 1 or 2 | – |
| **C** Free | Claude Code, by hand, as a project, like the gold warehouse | 3 | – |
| **D** Free by a model | A model writes the project, with a loop of checks. G1 only, 4 patterns | 3 | some cents to $1 each |

A pattern gets only the versions that differ. One big number, for example, needs no free version.

**Rules for every version:**
- **Same words, same segments.** Every version speaks its pattern's words unchanged, and a test checks it.
- **No sound needed.** Times are estimated, as in the gold version.
- **Faults are shown, not hidden.** The page shows each version's counts from `variety` and lint beside its stills.

The patterns, in 12 groups, are listed in [gallery.md](./gallery.md): 30 in all, 8 in G1, 11 in G2, 10 in G3, and the warehouse that already exists.

## Where things go

| What | Where |
|---|---|
| A pattern: ID, group, optional section, use case, words, notes | `apps/story/gallery/<group>/<pattern>/pattern.json` |
| Its words, as a script the runner can read | `words.narration.md` in the same folder |
| Versions | `a.spec.md`; `b.spec.md` or `b.script.json`; `c.project.json`, or a fixture in `packages/story-core/src/fixtures/gallery/` when it is written as code; `d-<model>.project.json` |
| Sol's runs and the model runs for D | `apps/story/test-runs/` as today (git-ignored). The chosen answer is copied into the pattern's folder |
| The author's marks | `apps/story/gallery/marks.json`, **committed**: the ground truth for the judges |
| Page | `apps/story/src/app/lab/gallery/`, `apps/story/src/components/lab/gallery/`, routes in `apps/story/src/app/api/gallery/` |
| Loader | `apps/story/src/lib/server/gallery.ts` |
| Tests | Next to the code; plus one test that every entry compiles, speaks its words and has no overlaps |

Since the use-case groups plan (P3, 2026-12-18) the page lists patterns by the six sections of the player, then by group, and the folders keep their names. Sections and groups open and close as in the player ([Demo stories in the player](../../README.md#demo-stories-in-the-player)).

## Execution

- Branch: `claude/visual-appeal-phase1-cebe82`, in this worktree, as long as the author has not asked to ship. Shipping to `dev` is the author's call (`ship-to-dev` is invoked by the author only)
- Check: `pnpm check`
- Commits: `feat(story): <what> (GAL<n>.<m>)` or `docs(story): …`, one per step, made by the main agent only
- Checkpoints: the steps marked ⏸, and any paid model call beyond the budget of its step
- Docs per phase: this file, [gallery.md](./gallery.md), [to-fix](../visual-appeal/to-fix.md), the Feature map in `AGENTS.md`

## Who does what

The **main agent** (Opus) owns:
- the words of each pattern;
- versions B and C;
- the instructions for version D;
- all reading of marks, the lessons and the decisions;
- every commit.

**Sub-agents** take narrow, well-described tasks:

| Model | Fit for | Not for |
|---|---|---|
| **Sonnet** | Code from a given design: loader, routes, page parts, tests, the D runner; turning a chosen spec into files | Choosing words or designs; judging pictures |
| **Haiku** | Mechanical work: copying a chosen run into a pattern folder; running `variety` and lint and filling numbers into `gallery.md`; checking links and IDs | Anything that needs judgement; changing code |

### Rules for every sub-agent

Put these rules into every sub-agent's brief, word for word.

1. **Only the files the brief names** may be created or changed. Everything else is read-only.
2. **Never delete, move or overwrite a file you did not create in this task.** Never overwrite an earlier result: write a new file with a time in its name. A file you created yourself in this task may be replaced; delete one only if the brief says so.
3. **Never touch:**
   - `apps/story/test-runs/` (read only);
   - `apps/story/gallery/marks.json`;
   - any `c.*` or `d-*.*` file;
   - `packages/story-core/src/fixtures/gold-warehouse.ts`;
   - the author's untracked files in `apps/story/scripts/`;
   - the plan docs, except the cells of `gallery.md` that the brief names.
4. **No git commands that change anything:** no commit, reset, checkout, restore, clean, stash, rebase or branch switch. Reading with `git status`, `git diff` and `git log` is fine.
5. **No paid model calls** unless the brief gives a budget. Stop when it is reached.
6. **No servers left running:** stop what you started.
7. **Report at the end:**
   - every file created or changed;
   - every command run, and whether checks passed;
   - anything left undone.

**The main agent then:**
1. reads the diff;
2. runs the check;
3. confirms that no file outside the brief changed (`git status`);
4. commits.

A result that breaks a rule is undone by the main agent with the file list from the report, never with a broad `git checkout`.

## Phases

### G0: The gallery page

- Status: Done (2026-12-15)
- Estimate: Claude Code 1 to 1.5 h active; the author 5 min; no paid calls

Steps:
- [x] **G0.1** Data format and loader. `pattern.json` (id, group, title, use case, phase, words file, versions with a style each; types in `apps/story/src/lib/gallery-types.ts`); `gallery.ts` reads all patterns and their versions with Zod and compiles each version to a project: spec → `compileStoryboardSpec`, script → `compileScript`, project → `parseProject`, fixture → by id. Tests with two small invented patterns. *Sonnet, from this step's text; Opus checks*
- [x] **G0.2** Routes, dev only:
  - `GET /api/gallery`: the list;
  - `GET /api/gallery/<id>/<version>`: the project and its counts from `varietyReport` and lint;
  - `POST /api/gallery/marks`: Zod, writes `marks.json` atomically, changes only the one mark it receives, and keeps a dated copy of the previous file in `apps/story/test-runs/gallery-marks/`.

  Tests. *Sonnet*
- [x] **G0.3** Page `/lab/gallery`:
  - a list of groups and patterns with their status;
  - a pattern shows its words, then its versions side by side, each as a row of key stills (reusing `StoryboardFrame`), a *Play* button, its counts, and **good / fix / bad** with a note;
  - the author's earlier marks show when it opens.

  *Sonnet; Opus checks it in the browser*
- [x] **G0.4** First entry: the warehouse as `GAL-CIN-01`, with version A (Sol's run `via`, copied from the gitignored set), B (`warehouse-spec-only`) and C (`gold-warehouse`). *Haiku copies A and fills the row; Opus writes `pattern.json`*
- [x] **G0.5** One test over all entries: every version compiles, speaks its words and has no overlaps. *Sonnet*
- [x] **G0.6** ⏸ The author opens the page and marks the warehouse once, to try it.

### G1: The core, and the test of the free level

- Status: Done (2026-12-15)
- Estimate: Claude Code 3 to 4 h active; the author 30 to 40 min; paid calls about $2 to $5
- Patterns: the 8 marked G1 in [gallery.md](./gallery.md)

Steps:
- [x] **G1.1** Words for the 8 patterns, each in `pattern.json` and `words.narration.md`. *Opus*
- [x] **G1.2** Version A: a case set `apps/story/scripts/briefs/gallery-g1.json`, so `run-briefs draft` can read the words from a pattern folder. If the case loader needs it, a small change takes a path in place of a name. Sol drafts all 8 (budget $1). *Sonnet for the loader change; the main agent runs the drafts; Haiku copies each answer to `a.spec.md` and fills `gallery.md`*
- [x] **G1.3** Version B for all 8: the best through spec or story script. *Opus*
- [x] **G1.4** Version C for the patterns where free makes a difference (about 5). *Opus*
- [x] **G1.5** The runner for version D, `run-briefs free <pattern> --model <id>`. It sends three things: the words with their segment numbers, a short reference of the project format (elements, states, camera, transitions, custom icons), and one small example. It then compiles the answer, runs lint and the word check, and sends the faults back, for up to two rounds. It records answer size, time, cost and faults per round. Nothing is run from the answer: it is data only. *Opus writes the reference and the instructions; Sonnet builds the runner with tests on stored answers*
- [x] **G1.6** Version D for 4 patterns with `gpt-6.2-sol` (budget $4; another model only if the author agrees). *The main agent runs it; Haiku fills the results into `gallery.md`*
- [x] **G1.7** Counts for every version (`variety`, lint) into `gallery.md`. *Haiku*
- [x] **G1.8** ⏸ The author marks all G1 versions in the gallery.
- [x] **G1.9** Lessons and decisions. *Opus*
  - **The free level:** if D gets close to C in the author's marks, an ADR proposes to build it (ADR-007); otherwise the strong free patterns become new verbs.
  - **The to-fix list,** sorted again by the marks.
  - **The scope of G2 and G3:** whether they are still needed in full.
  - ⏸ The author agrees.

### GR: Rework before the next review

- Status: InProgress (GR.1 to GR.7 done 2026-12-15; GR.8, the author's marks, open)
- Why: the G1 marks (see [Lessons](#lessons)). The pictures a model can make are held to cards, icons and one-line text; the same engine faults come back in almost every note; and the author cannot mark every round by hand
- Estimate: Claude Code 5 to 7 h active; the author 30 to 40 min at the end; paid calls about $5 to $8
- Decision taken with the author (2026-12-15): remove the limit before the next review; a judge model checks every version before the author sees it

Steps:
- [x] **GR.1** Engine faults named in several marks. *Opus*
  - A counting number is not seen before it counts; it counts at one speed (a few presets), quickly, and then shows its final value (M1).
  - The second line of a card sits too close to the first (C1).
  - The end of an arrow shows a dot (P4).
  - Interim snapshots get their marks on the player's ruler (C6).
- [x] **GR.2** Richer looks for every element. *Opus; Sonnet for the tests*
  - Cards: a surface with shadow, soft glow or an outline, instead of flat white paper (C2).
  - A number without its card (P5).
  - Text: weight (bold), several lines, its own colour.
  - Lines and arrows: colour and width (P6).
- [x] **GR.3** The **drawing** kind: a model draws its own picture as SVG (shapes, paths, gradients, text), checked against an allow-list and drawn as React elements, never as HTML. Its parts can draw themselves and come in one after another. [ADR-007](../../../../technical-architecture/adr-007-free-pictures.md) records the decision. *Opus*
- [x] **GR.4** Picture checks that a model gets back as faults (C3 to C5): text too small; a large empty part of the frame; an element whose size jumps between neighbouring pictures; more words on screen than can be read in the time. *Opus designs; Sonnet builds with tests*
- [x] **GR.5** The judge. *Opus writes the rubric; Sonnet builds the runner*
  - Stills are drawn to PNG by the installed Chrome through `puppeteer-core`, which is already in the workspace, so nothing is downloaded. They go to `apps/story/test-runs/gallery-judge/` and are never committed.
  - A vision model gets the words, the segments and the key stills with the interim stills between them, and answers good, fix or bad with notes, along the rubric from the marks.
  - It runs over all 26 marked versions, and the agreement with the author is reported per version. Budget $3.
- [x] **GR.6** The free guide again: the new kinds, the lessons from the marks, and one example cut from a C version the author marked good. *Opus*
- [x] **GR.7** Version D again for all 8 G1 patterns, made with the new guide, the checks and one judge round (budget $4). The gallery shows the judge's notes beside each version. *The main agent runs it*
- [ ] **GR.8** ⏸ The author marks the new D versions.

### G2: The rest of the common patterns

- Status: ToDo, after GR
- Estimate: Claude Code 3 to 4 h active; the author 30 to 40 min; paid calls about $1
- Patterns: the 11 marked G2
- Change after G1.9: version A is made only where a spec still makes sense (*Calm*); D is made for every pattern, with the judge, before the author marks

Steps:
- [ ] **G2.1** Words. *Opus*
- [ ] **G2.2** Version A (budget $1). *As G1.2*
- [ ] **G2.3** Version B. *Opus*
- [ ] **G2.4** Version C where it matters; version D only if G1.9 decided to build the free level. *Opus*
- [ ] **G2.5** Counts. *Haiku*
- [ ] **G2.6** ⏸ The author marks.
- [ ] **G2.7** Lessons; a first set of examples for the guide, per motion style, from the versions marked best. *Opus*

### G3: Rarer patterns and Cinematic

- Status: ToDo
- Estimate: Claude Code 3 to 5 h active; the author 30 min; paid calls under $1
- Patterns: the 10 marked G3

Steps:
- [ ] **G3.1** Words. *Opus*
- [ ] **G3.2** Version A where a spec can try it at all (budget $1). *As G1.2*
- [ ] **G3.3** Versions B and C. *Opus*
- [ ] **G3.4** Counts. *Haiku*
- [ ] **G3.5** ⏸ The author marks.
- [ ] **G3.6** Final lessons; the example set per motion style; the pairs for calibrating the judges (round 3 of [next rounds](../visual-appeal/next-rounds.md)). *Opus*

## Lessons

Filled after each phase: what the marks showed, and what changed in the plan or the to-fix list because of it.

**G0 (2026-12-15)**
- Two Sonnet sub-agents built the server side and the page in parallel, against a contract written first (`apps/story/src/lib/gallery-types.ts`). Both kept to their files; the page agent used `fireEvent`, as `user-event` is not installed in `apps/story`.
- G0.4: copying Sol's answer was one command, so the main agent did it instead of a Haiku agent. Your verdict of 2026-12-15 is in `marks.json` as the first three marks.
- After a look in the browser: five stills per row instead of three, and the player kept to a readable width.
- Time: about 25 minutes active, of which about 2 minutes for each of the two sub-agents running in parallel.

**G1 (2026-12-15)**
- G1.2: no loader change was needed; a case's `narration` takes a path (`../gallery/<group>/<pattern>/words`). Sol drafted all 8 on the first try.
- G1.5: the runner is `pnpm --filter @visual-flow/story free-run <group>/<pattern> --provider openai --model gpt-6.2-sol [--save]` with the route `/api/free-agent`, not a `run-briefs` command. The reference is [`free-scene-guide.md`](../../../../../apps/story/gallery/free-scene-guide.md). It sends no example story yet. It allows up to 3 attempts. Built by a Sonnet sub-agent (about 2 minutes, 15 tests on invented answers).
- G1.6: all 4 D runs ended without faults, 3 in one round and 1 in two, for **$0.20 in all** (budget $4). The answers are 5k to 19k characters and took 22 to 83 seconds.
- **Found while making C:** the letters of a `text` are only about half as high as its box (`STATEMENT_FONT` 0.52). The first guide said a heading needs 70 units, which gives letters of 36 px: too small. The guide now asks for at least 140 for a heading and 90 for a label. **The 4 D versions were made with the old guide**, so some of their labels are small.
- C versions are written as `c.project.json`. The small scripts that wrote them were not kept in the repository.
- Haiku was not used: copying the answers and filling the counts took one command each.
- The file names of D versions contain the model's name, `d-gpt-6.2-sol.project.json`, so the gallery now accepts a "." in a version's file name.
- Time: about 1 h 15 min active.

**G1 marks (G1.8 and G1.9, 2026-12-15)**
- **26 marks.** Best version per pattern: C three times (warehouse, one among many, steps in order), D twice (number that changes, whole and its parts). Version A was never best and was **bad** three times out of eight (one among many, three points, whole and its parts).
- **The author's main finding:** through the spec, the model can only use a few plain parts: cards, icons with labels and short lines of text. The pictures look forced into them. The free versions, C and D, are better even where they still need fixes.
- **Faults that come back in many notes** (new items in the [to-fix list](../visual-appeal/to-fix.md)):

  | Fault | Marks |
  |---|---|
  | A counting number shows 0 too long; its speed changes | 4 |
  | A large empty part of the frame | 6 |
  | Text or icons too small | 5 |
  | The picture does not match the words, or shows more text than can be read | 5 |
  | An element changes size between neighbouring pictures without reason | 4 |
  | Colour without meaning (red reads as a problem, green as a success) | 3 |
  | Card paper looks flat | 3 |
  | The second line of a card is too close to the first | 3 |
  | Things appear all at once while the words name them one by one | 3 |
  | An icon in the title above icons in the picture | 2 |
  | Arrows: a dot at the end; not centred on the row | 2 |
  | Interim snapshots have no mark on the player's ruler | 2 |

- **Decisions:**
  - Build the free level: [ADR-007](../../../../technical-architecture/adr-007-free-pictures.md), proposed. A model writes the whole picture, including its own drawings. The spec stays for *Calm* stories.
  - Insert the phase **GR** before G2: engine faults, richer looks, the drawing kind, checks and a judge. The author's next review is of D versions that the judge has already seen.
  - G2 and G3 stay in scope. D is made for every pattern; A only where it makes sense.
- Time: G1.9 about 30 minutes.

**GR (2026-12-15)**
- **Engine:**
  - A counting number is hidden until it counts, then counts in about a second.
  - More room under a number.
  - Arrow heads without a dot.
  - Ruler marks for interim snapshots that a move passes through.
- **Looks:** card paper with depth by default (`raised`); `flat`, `glow`, `outline` and `none` to choose; bold text; lines in their tone and width.
- **The `drawing` kind** ([ADR-007](../../../../technical-architecture/adr-007-free-pictures.md)): SVG nodes as JSON with an allow-list, gradients and theme colours, parts that come in one after another. Drawings lie behind cards, numbers and words.
- **Design checks** in the free loop: text, icons and numbers too small as seen, also words inside a drawing; a mostly empty frame or an empty band; a card that changes its shape; too many new words at once.
  - Over the G1 versions they find what the author's notes found: small labels in the D versions, empty bottoms, cards that change shape.
- **The judge** (`gpt-6.2-sol`, rubric in `apps/story/gallery/judge-rubric.md`) over the 29 versions: **$0.97**, about 10 to 20 s each.
  - **Its verdicts don't separate yet:** 28 times *fix* and once *bad*, and that *bad* went to a version the author marked good. Agreement with the author is about half, only because *fix* is the most common mark.
  - **Its notes are good and close to the author's.** For *one among many*, version A, it asked on its own for six equal units with one lit, and called the green of "made little difference" a fault: the author's two notes.
  - Next: a score or a ranking in place of the three verdicts, calibrated on the marks.
- **Version E** (free by `gpt-6.2-sol`, with drawings, the checks and one judge round), for all 8 G1 patterns:
  - The first drafts went almost entirely to drawings: scenes with people, shelves, browsers, charts.
  - The judge's notes went back to the model for one revision.
  - Cost: drafts $0.63, revisions $0.80, judging $0.40: **about $1.85** (budget $4). Every answer passed the checks, 7 of 8 in one round.
- **Found while looking at the stills:**
  - A text with `tone: ink` is drawn light on the dark stage, the same as before. Earlier versions rely on this.
  - So the guide now asks for the text's own `"tone": "dark"` for words on light paper.
  - Claude Code set that by hand on 7 texts of two E versions, which lie on a light drawing. Their `pattern.json` records it.
- **Not fixed yet** (for the author's review and later rounds):
  - Text inside a drawing can't be checked against what lies behind it.
  - A drawing is checked only as one box: words in it may be cut or crowded.
  - The first draft (`e0`) is not in the gallery. Its answer and the judge's notes on it are in `test-runs/`.
- Time: GR about 2 h 15 min active, with three Sonnet sub-agents: the judge runner, about 4 min; the judge notes in the gallery, about 1 min.

## Not in this plan

- Fixing items of the [to-fix list](../visual-appeal/to-fix.md); they wait for the G1 marks.
- A second judge model and its calibration over all phases (round 3); GR builds the first judge.
- The free level as a product feature in the lab; GR builds its parts and tests them in the gallery.
- The *Motion style* setting itself; the gallery labels versions with a style, so its guide can later draw on them.
