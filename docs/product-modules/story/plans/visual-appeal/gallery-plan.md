# Pattern gallery: plan

> **Status:** `ToDo` (plan, 2026-12-15; waiting for the author's go-ahead). Part of [visual appeal](./next-rounds.md). Answers the question of [authoring levels](./authoring-levels.md) on the way.

## Goal

A set of short example stories, each showing one typical **picture pattern** in a few versions. The author marks each version, so we learn from facts:

- what looks good;
- what to fix, and what to rebuild;
- which level of authoring a pattern needs;
- which versions become the examples for the model's guide, per motion style.

Later, the same marks are the test set for the judge models.

## What one entry is

| Part | What |
|---|---|
| **Pattern** | One situation, for example "a number that changes". It is tied to a use case of the [catalogue](../../use-cases/README.md) where one exists |
| **Words** | A mini script of 2 to 5 sentences, 8 to 20 seconds, the same for every version |
| **Versions** | Up to four, all with the same words (see below) |
| **Style** | Each version is labelled *Calm*, *Guided* or *Cinematic* |
| **Marks** | Per version: **good**, **fix** or **bad**, and a note; per pattern, the best version |

### The four versions

| Version | Made by | Level | Cost |
|---|---|---|---|
| **A** Sol's draft | `gpt-6.2-sol`, through the spec, as a user would get it | 1 | a few cents |
| **B** Best possible today | Claude Code, by hand, through the spec or a story script | 1 or 2 | – |
| **C** Free | Claude Code, by hand, as a project, like the gold warehouse | 3 | – |
| **D** Free by a model | A model writes the project, with the fix loop. Only in G1, for 4 patterns | 3 | some cents to $1 each |

Only one version where the pattern makes no difference between them. For example, one big number needs no free version.

## Categories and patterns

**30 patterns in 12 groups.** The groups follow the use-case catalogue, plus one for the strong effects of the films.

| Group | Patterns | Phase |
|---|---|---|
| **Numbers and data** | One big number · A number that changes (400 → 40) · Two numbers compared · A total and its parts · Amounts as units (1 icon = 10) | G1: first two; G2: the rest |
| **Lists** | Three points one at a time, with icons · A checklist with status | G1: first; G2 |
| **Process and flow** | Steps in order · A loop · A branch (yes / no) | G1: first; G2: loop; G3: branch |
| **Comparison** | Before and after · Two options side by side | G1: first; G2 |
| **Structure** | A whole and its parts (a card opens) · Hub and spokes · Layers | G1: first; G2: hub; G3: layers |
| **Emphasis** | One among many (spotlight) · Takeaway at the end | G1: first; G2 |
| **Overview and details** | Overview, one detail, back | G1 |
| **Timelines** | Milestones · Now, next, later | G2: first; G3 |
| **Relationships** | Cause and effect, in a chain · Inputs, system, outputs | G2: first; G3 |
| **Openings and navigation** | Title and goal · Agenda, then a chapter change | G2: agenda; G3: title |
| **Maps** | Where we are · Countries by value | G3 |
| **Cinematic** | A place with a route · One thing becomes another · Small next to huge (scale) · One world the camera travels through | G1: route (the gold warehouse, already done); G3: the rest |

## Phases

Each phase ends at the author's gate: the author marks the versions, and the next phase starts only after that.

| Phase | Content | Claude Code active | Author's time | Paid model calls |
|---|---|---|---|---|
| **G0** Gallery page | A page in the lab (`/lab/gallery`): patterns by group; the versions side by side as stills; each playable; marks and notes saved. Entries are data files, so adding one needs no code | 1 to 1.5 h | 5 min to try it | – |
| **G1** Core and the level test | **8 patterns:** one big number, a number that changes, three points, steps, before and after, a whole and its parts, spotlight, overview and back. Versions A, B and C for each (about 20 stories), plus D for 4 of them | 3 to 4 h | 30 to 40 min | about $2 to $5 (A and D) |
| **G2** The rest of the common patterns | 11 patterns, versions A, B, and C where it matters (about 30 stories) | 3 to 4 h | 30 to 40 min | about $1 |
| **G3** Rarer and Cinematic | 10 patterns (the route is done already: the gold warehouse), mostly versions B and C (about 20 stories) | 3 to 5 h | 30 min | under $1 |

**In total:** 30 patterns and about 70 short stories. About 10 to 15 hours of Claude Code work in four sessions, and about 2 hours of the author's time.

The dollars are paid model calls only. Claude Code's own use comes on top and counts against the plan's limit.

**After G1 we decide:**

1. **Level 3 or not** (versions D against C), recorded in an ADR.
2. **What to fix and what to rebuild:** the to-fix list is sorted again by the marks.
3. **Whether G2 and G3 are needed in full.** If G1 already shows the main lessons, G2 can be smaller.

## Where things go

| What | Where |
|---|---|
| Words and description of each pattern | `apps/story/gallery/<group>/<pattern>/pattern.md` |
| Versions | Beside them: `a.spec.md`, `b.spec.md` or `b.script.json`, `c.project.json` or a fixture in `packages/story-core/src/fixtures/gallery/` when it is written as code |
| Sol's runs | `apps/story/test-runs/` as today (git-ignored); the chosen version is copied into the gallery |
| The author's marks | `apps/story/gallery/marks.json`, **committed**: they are the ground truth for the judges |
| Page | `apps/story/src/app/lab/gallery/`, `apps/story/src/components/lab/gallery/` |
| Tests | Every entry compiles, speaks its words, has no overlaps; marks parse |

## Rules for the versions

- **Same words, same segments.** Every version speaks the pattern's script unchanged, and a test checks this.
- **No sound needed.** Times are estimated, as in the gold version. A generated voice can come later.
- **Faults are counted, not hidden.** Each version shows its counts from `variety` and lint beside its stills.
- **B is the best possible through today's layers,** with today's look. So the gap between B and C shows what the layers cost.

## Not in this plan

- Fixing the items of the [to-fix list](./to-fix.md); they wait for the G1 marks.
- The judge models (round 3 of [next rounds](./next-rounds.md)).
- Building level 3; this plan only tests it.
