# P6 — Test round and status

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P6 runs the Storyboard studio on real model calls for the first time and closes the plan: six business stories, each made as a **storyboard** (*Create storyboard*), as an **animated draft** (*Create animated draft*), and **updated once with notes**, on GPT-6.2 Sol, with the storyboard and the animated draft judged by the existing judge. It measures what the studio promises (cost and time of key frames against one pass, picture quality, key visuals that recur, an update that keeps fixed frames), fills the key-frames estimate that P4 left empty, writes the report, and sets the statuses.

What it must follow:
- Product doc [storyboard-studio.md](../../storyboard-studio.md): US-SB-003 (AC-SB-003-5 "at most a third of an animated draft", AC-SB-003-6 "the hints read as a plan", eye), *Why this flow* 2 ("a storyboard costs about a fifth"), *Estimates* (Step 3).
- [ADR-010](../../../../technical-architecture/adr-010-key-frames-first.md) (Proposed): "Cost and time of both modes are measured in a test round before the studio becomes the default way to start."
- Master plan: budget about **USD 3** for all real calls (decided, 2026-12-19); results not committed except the report; merges automatic.
- Rules: root `AGENTS.md` (strict TS, no `any`, Zod at boundaries, API errors `{ error }` with fixed sentences, files ≤ 800 lines, functions < 50 lines, tests in `__tests__/`, mock external services in tests, never call real APIs in tests). `apps/story` has no nested `AGENTS.md`; its routes are `devOnly()`; component tests are `.test.ts` with `createElement`, `// @vitest-environment jsdom`, `cleanup` in `afterEach`, no jest-dom.
- **Real model calls happen only in step P6.5**, only through the runner of P6.4, only after its dry run, and never twice for one step (the ledger of the round). No other step calls a paid model, by hand or in tests.

What earlier phases left for P6 (verified in this worktree at 8a1f82d):
- P4: `ESTIMATE_BASIS['key-frames']` is `null` in `apps/story/src/lib/server/storyboard-estimate.ts` ("no real key-frames run measured yet; P6 fills it"); `ESTIMATE_BASIS.animated` holds medians of five GPT-6.2 Sol runs (534 output tokens and 7.15 s per answer and segment). The studio says "Time and cost not measured yet" for key frames until a storyboard has a version.
- P5: an update has no estimate ("P6's one update with notes measures it"); an update runs outside the UI through `POST /api/storyboard-agent` `{ mode: 'update', storyboardId, basedOn }` after the notes and approvals are written into the document (`PUT /api/storyboards/<id>`, `lib/storyboard-notes.ts`: `withNote`, `withApproval`, `noteId`). An update that still breaks fixed frames after three answers is not kept (`saved: null`); one that changed nothing and lists every note stops at once (`notApplied` returned, `saved: null`); a note ignored without a reason is kept as not applied with `NO_REASON` (`lib/server/storyboard-update.ts`).
- P3: the runner `mixed-run <fa id> --format v3 --mode key-frames` takes only frame-area stories (`FRAME_AREA_IDS`) and keeps no storyboard version, so it cannot run an update; its Risks say "P6's test round decides whether it needs a business-set path". The route keeps a version (cost, seconds, `input.run.attempts`) only with a `storyboardId`.
- The route's answer carries `attempts` (seconds, answer chars, faults per answer), `projectAttempt`, `sheet`, `project`, `usage` (`calls`, `inputTokens`, `outputTokens`, `cachedInputTokens`), `costUsd` (cached input counted as full input: an upper bound), `seconds`, `guideVersion`, `saved` (`{ doc, version } | null`) and, for an update, `basedOn`, `fixed`, `notApplied`.
- The judge (`scripts/judge-run.ts`, `lib/server/judge.ts`, `app/api/judge/route.ts`, `app/lab/gallery/still/`, `components/lab/gallery/JudgeStill.tsx`) knows only **gallery versions**: the route reads `findVersion(patternId, versionId)`, the still page loads `/api/gallery/version`. It cannot judge a storyboard version yet.
- The business set: 19 stories in `apps/story/gallery/business/`; only `monthly-planning-board` has `words.scenes.md` (two scenes with titles and *What it shows*). `GET /api/storyboard-examples/<id>` gives the scenes file when there is one, else the words (what *Start from an example* fills step 2 with). Speech segments (`splitSegments`): planning board 13, `weekly-warehouse-status` 6, `project-status-erp` 7, `roadmap-update` 7, `hiring-steps` 7, `order-to-cash` 7 (one paragraph = one segment in the five; the planning board cuts "Five are done:" on its own).

Measured prices and sizes the budget is built on (this worktree, 2026-12-19):
- GPT-6.2 Sol: USD 2 per million input tokens, 10 per million output (`models/catalog.ts`); `costOf` counts cached input in full.
- Prompt of a six-segment story: key frames 39 315 + 802 characters (about 10 000 tokens), animated 37 302 + 722 (about 9 500 tokens). **The key-frames guide is as long as the animated one**, so one storyboard answer costs about the same input as one animated answer; it saves output tokens only.
- Animated, GPT-6.2 Sol, spec v3 round of 2026-12-17: 0.048 to 0.089 USD for 4 to 5 segments in one or two answers; 0.451 USD and 381 s for the 13-segment planning board in three answers.
- Judge, GPT-6.2 Sol, same day: 0.023 USD for 3 stills to 0.077 USD for 13 stills (one call; about 0.02 + 0.0045 per still).

## Design

### The round

| | |
|---|---|
| Stories, in this order | `monthly-planning-board` (its own scenes file), `weekly-warehouse-status`, `project-status-erp`, `roadmap-update`, `hiring-steps`, `order-to-cash` (the business set's `round-1` sub-set without `monthly-support-review`, plus the one story with author scenes) |
| Per story | 1 *Create storyboard* (`key-frames`) → 2 *Create animated draft* (`animated`) → 3 notes on the storyboard and *Update storyboard* (`update`) → 4 judge the storyboard → 5 judge the animated draft |
| Model | GPT-6.2 Sol (`{ provider: 'openai', model: 'gpt-6.2-sol' }`) written into each storyboard's settings, so the versions and the estimate name it |
| Settings | the studio's defaults otherwise: style *Business*, pace *Balanced (by content)*, theme *Midnight*, font Inter, no goal |
| Judge | `gpt-6.2-sol` through `/api/judge`, rubric `gallery/judge-rubric.md`, **no expected style** for either mode (a storyboard has no pattern style; both modes are judged alike) |
| Cap | USD 3.00, counted after every paid call (see *The spending guard*) |
| Where | `apps/story/test-runs/storyboard-round/<stamp>/` (git-ignored) and six storyboards in `apps/story/storyboards/` (git-ignored); only the report is committed |

**Scenes.** The studio is about scenes, so every story is run with scenes. The planning board uses its `words.scenes.md` as it is. The other five have no author scenes; the brief cuts their words into titled scenes by paragraph (the words stay exactly the same; no *What it shows*), as an author would in step 2:

| Story | Scenes (title, first paragraph) |
|---|---|
| `weekly-warehouse-status` | *This week* (1), *Twelve weeks* (4), *Next week* (6) |
| `project-status-erp` | *The four workstreams* (1), *Progress and go-live* (6) |
| `roadmap-update` | *Now, next, later* (1), *What changed* (5) |
| `hiring-steps` | *Five steps* (1), *How long it takes* (7) |
| `order-to-cash` | *From order to cash* (1), *Where orders wait* (7) |

**The notes of the update** (fixed, written in the brief). Each story gets one frame note, one key-visual note and one approval, on version v1 (the storyboard). The model chooses frame and key-visual ids, so the brief names the frame by the words it covers and code picks the targets from v1's sheet (`chooseUpdateTargets`, deterministic):
1. **Frame note**: on the key frame whose segments include the segment that starts with `segmentStartsWith`.
2. **Approval**: the first key frame in sheet order that is not the noted frame; none when there is no other frame.
3. **Key-visual note**: among the key visuals not seen in the approved frame, the one in the most frames (ties: sheet order) → case `applicable`. When every key visual is in the approved frame, the one in the most frames → case `blocked` (the note cannot be carried out; the right answer lists it in `notApplied` with a reason). No key visual → no note, case `none`.

| Story | Frame note: the frame covering the segment that starts with | Frame note text |
|---|---|---|
| `monthly-planning-board` | `The customer portal is only half done` | Show the portal tile split in two halves, the done half green and the open half amber, so "half done" is seen at a glance. |
| `weekly-warehouse-status` | `On Tuesday the main conveyor stopped` | Mark Tuesday on a strip of the five weekdays and show the three-hour stop there, instead of a sentence. |
| `project-status-erp` | `The warehouse stream is at risk` | Give the warehouse stream an amber status colour and show the two late scanner interfaces as two small items under it. |
| `roadmap-update` | `The phone view moved up from Later to Next` | Show the phone view tile in the Next column with an arrow from Later, instead of a new list. |
| `hiring-steps` | `After that comes a half day with the team` | Show the half day as a small group of three people around one task, not as a text card. |
| `order-to-cash` | `The step that holds orders up the longest` | Mark the credit check in red with "2 days" beside it, and dim the other steps. |

Key-visual note, the same text for all six: `Make this stand out more in every frame it is in: a stronger colour and a little larger.`

### The spending guard

- Every paid call is one **ledger entry** in `round.json`, written to disk right after the call returns (before the next one starts): story, step, outcome, `costUsd`, `seconds`, the file of the answer.
- **Before** each paid call the runner checks `spent + reserve(step) ≤ cap`; when not, it writes an entry `skipped-budget` (cost 0) and goes on to the next step (a cheaper step may still fit). So the cap is never passed unless one call costs more than its reserve.
- Reserves (USD, the most one call of the step is expected to cost, from the measured runs above with margin): `key-frames` 0.30, `animated` 0.60, `update` 0.35, `judge-key-frames` 0.12, `judge-animated` 0.12.
- Spent = the sum of the entries' `costUsd`; an entry with `costUsd: null` (outcome `error`, or a paid answer without a cost) counts its step's reserve; skipped entries count 0.
- **Any non-200 answer of a paid call** (route or judge) writes an `error` entry and **stops the whole run** (exit 1). It is not resumed without the lead's word.
- One run at a time: the runner creates `round.lock` with `wx` and removes it at the end (also after an error); an existing lock stops it with `Another run of <stamp> is going (round.lock). Remove the file by hand if none is.`
- A step already in the ledger as `kept`, `not-kept` or `skipped-missing` is never run again; `--run <stamp>` continues where the ledger ends.
- The dry run (`--dry-run`) makes no paid call: it creates the storyboards, writes their scenes and model, reads each estimate and asks both prompts with `run: 'prompt'`.

### Expected cost (before the round)

Per answer: key frames ≈ 10 000 input tokens (0.020) + about 300 output tokens per segment (unknown until measured); animated ≈ 9 500 input (0.019) + 534 output tokens per segment (0.0053 per segment); update ≈ 14 000 input (prompt, the base answer, the notes) + a whole answer again; a retry re-sends the chat.

| Item | Per story, typical | Six stories, typical | Six, if retries are common |
|---|---|---|---|
| Storyboard | 0.04 to 0.07 (planning board 0.06 to 0.15) | 0.40 | 1.00 |
| Animated draft | 0.06 to 0.12 (planning board 0.15 to 0.45) | 0.75 | 1.40 |
| Update | 0.05 to 0.10 (planning board 0.08 to 0.25) | 0.55 | 1.10 |
| Judge storyboard (about 4 to 8 stills) | 0.03 to 0.05 | 0.22 | 0.30 |
| Judge animated draft (about 5 to 13 stills) | 0.04 to 0.08 | 0.30 | 0.45 |
| **Total** | | **≈ 2.2** | **≈ 4.3 → the guard cuts** |

If the guard cuts, it cuts the last story's later steps first (order: story by story, step by step). The report says what was not run.

**AC-SB-003-5 is likely to fail.** Since the two guides are about the same length, input costs about the same in both modes, and the storyboard saves only output tokens: the expected ratio of storyboard to animated draft is 0.5 to 0.8, not at most 0.33 (and not the "about a fifth" of *Why this flow* 2). P6 measures it and reports it; it changes no criterion and no guide (see *What happens on a fail*).

### Pass criteria of the round

Evaluated on the stories whose five steps all ran; at least four complete stories are needed for a verdict, else the report says "no verdict" and every criterion is a finding.

| ID | Criterion | Pass when | Gates |
|---|---|---|---|
| R1 | AC-SB-003-1 to 4 on real answers | every story's *Create storyboard* kept a version, and at least 5 of 6 kept ones have no faults left in the round that built them | US-SB-003 |
| R2 | AC-SB-003-5: cost | the storyboards' total cost ≤ a third of the animated drafts' total, and at least 5 of 6 stories have storyboard cost ≤ a third of their animated draft's | US-SB-003 |
| R3 | "a reviewable storyboard in about a minute" (master plan outcome) | the median time of a *Create storyboard* run ≤ 90 s | reported; gates ADR-010 only |
| R4 | AC-SB-003-6 (eye): the hints read as a plan | for at least 5 of 6 stories, the hints say what moves and what stays, in line with the words of the two frames (the implementer proposes a verdict per story; the lead confirms or changes it in the review of P6.6) | US-SB-003 |
| R5 | The update on real answers | at least 4 of 6 updates are kept with the frame note applied; a key-visual note of case `blocked` is listed in `notApplied` with a reason; no kept update shows a fixed-frame fault in its kept round (code guarantees it; the check confirms) | ADR-010 |
| R6 | Picture quality of key frames | for each of *meaning*, *clarity*, *layout*, *accuracy*, the storyboards' mean judge score ≥ the animated drafts' mean − 0.5 (*style* and *flow* reported only: a still storyboard and a draft with interim stills are not alike there) | ADR-010 |

Outcomes:
- **US-SB-003 `Done`** when R1, R2 and R4 pass; then the product doc, the README row and the roadmap row SB become `Done` (all six user stories done).
- **ADR-010 `Accepted`** when R1 to R6 all pass; else it stays `Proposed` with a line that links the report and names the failed criteria.

### What happens on a fail

- The report states each failed criterion with its numbers and the likely cause; **nothing is fixed in P6** (no guide, check, criterion or code change for a finding). The findings go to the lead in the report's *Findings for the lead* section and in the implementer's step report.
- US-SB-003 stays `InProgress`; the product doc, README and roadmap rows stay `InProgress`; P6.7 then only links the report, fills the estimate text and the Feature map. The lead decides with the product owner (a new phase, a change of the criterion, or a new plan).
- A run stopped by an error (non-200) is not resumed by the implementer: it reports the ledger and the error to the lead.

### Code: the judge on a storyboard version (P6.1)

`apps/story/src/lib/judge-types.ts` (change):

```ts
const providerField = z.enum(['openai', 'anthropic']);
const modelIdField = z.string().trim().max(120).optional();
const imagesField = z.array(judgeImageSchema).min(1).max(40);
/** A gallery version (as before). */
const galleryJudgeSchema = z.object({ patternId: z.string().regex(/^GAL-[A-Z]+-\d{2}$/), versionId: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/), provider: providerField, model: modelIdField, images: imagesField }).strict();
/** A version of a storyboard of the studio (SB P6). */
const storyboardJudgeSchema = z.object({ storyboardId: z.string().regex(STORYBOARD_ID), versionId: z.string().regex(VERSION_ID), provider: providerField, model: modelIdField, images: imagesField }).strict();
export const judgeRequestSchema = z.union([galleryJudgeSchema, storyboardJudgeSchema]);
export type JudgeRequest = z.infer<typeof judgeRequestSchema>;
```

`STORYBOARD_ID`, `VERSION_ID` from `@/lib/storyboard-doc`. A body with both `patternId` and `storyboardId` fails both strict branches (400).

`apps/story/src/app/api/judge/route.ts` (change): after parsing, the project and style come from one helper:

```ts
type Judged = { ok: true; project: Project; style?: string } | { ok: false; response: NextResponse };
/** Gallery: `findVersion` + `compileVersion` (404 / 422 as today, style = the pattern's). Storyboard: `readVersion(storyboardId, versionId)` from `@/lib/server/storyboards`: null → 404 `No such storyboard or version.`; `project: null` → 422 `This version has no project.`; throws → 500 `The version could not be read.`; no style. */
async function judgedProject(data: JudgeRequest): Promise<Judged>;
```

The 400 sentence becomes `Send patternId or storyboardId, versionId, provider, model and the images`. Everything after (labels against `judgeStills`, prompt, `askJudge`, response) is unchanged.

`apps/story/src/components/lab/gallery/JudgeStill.tsx` (change): the prop `source` replaces `patternId` and `versionId`:

```ts
export type StillSource = { kind: 'gallery'; patternId: string; versionId: string } | { kind: 'storyboard'; storyboardId: string; versionId: string };
interface Props { source: StillSource; timeSeconds: number }
```

Gallery: `fetchVersion(patternId, versionId)` → `answer.project` (as today). Storyboard: `readVersion(storyboardId, versionId)` from `@/components/create/studio-api` → its `project`; `null` → problem `This version has no project.`; a rejected promise → its message (as today). The effect depends on the source's fields (not the object), so a re-render does not refetch.

`apps/story/src/app/lab/gallery/still/page.tsx` (change): search params `pattern`, `storyboard`, `version`, `t`; `storyboard` present (non-empty) → storyboard source, else gallery source. The page's doc comment names both forms: `?pattern=&version=&t=` and `?storyboard=&version=&t=`.

### Code: the round plan and its guard (P6.2)

Brief file `apps/story/scripts/briefs/storyboard-round1.json`:

```json
{
  "about": "SB P6 test round 1 (docs/product-modules/story/plans/storyboard-studio/P6-test-round.md): six business stories, storyboard, animated draft, one update with notes, judged; storyboard-round --dry-run, then --run <stamp>.",
  "cap": 3,
  "model": { "provider": "openai", "model": "gpt-6.2-sol" },
  "judge": { "provider": "openai", "model": "gpt-6.2-sol" },
  "stories": [
    { "id": "monthly-planning-board", "scenes": null, "frameNote": { "segmentStartsWith": "The customer portal is only half done", "text": "…" }, "keyVisualNote": "…" },
    { "id": "weekly-warehouse-status", "scenes": [{ "title": "This week", "from": 1 }, { "title": "Twelve weeks", "from": 4 }, { "title": "Next week", "from": 6 }], "frameNote": { … }, "keyVisualNote": "…" }
  ]
}
```

All six stories with the scenes, segment starts and texts of *The round* above, word for word.

`apps/story/src/lib/server/storyboard-round.ts` (create; pure, no file or network access):

```ts
export const ROUND_STEPS = ['key-frames', 'animated', 'update', 'judge-key-frames', 'judge-animated'] as const;
export type RoundStep = (typeof ROUND_STEPS)[number];
/** The most one call of the step is expected to cost (USD), counted before the call. */
export const STEP_RESERVE_USD: Readonly<Record<RoundStep, number>> = { 'key-frames': 0.3, animated: 0.6, update: 0.35, 'judge-key-frames': 0.12, 'judge-animated': 0.12 };
export const LEDGER_OUTCOMES = ['kept', 'not-kept', 'error', 'skipped-budget', 'skipped-missing'] as const;
export type LedgerOutcome = (typeof LEDGER_OUTCOMES)[number];

export const roundBriefSchema;   // z.strictObject at every level: about (string), cap (number > 0, ≤ 10), model and judge ({ provider: 'openai' | 'anthropic', model: 1..120 }), stories (1..12, ids unique, each matching EXAMPLE_ID):
                                 // { id, scenes: SceneSplit[] (1..12) | null, frameNote: { segmentStartsWith: 3..200, text: 1..NOTE_TEXT_LIMIT }, keyVisualNote: 1..NOTE_TEXT_LIMIT }; SceneSplit { title: 1..200 trimmed, from: int ≥ 1 }
export type RoundBrief; export type RoundStory; export type SceneSplit;

/**
 * The script text of a story. `scenes` null: `text` as it is. Else the paragraphs of `text` (CRLF read as LF; blocks
 * apart by one or more blank lines, each trimmed, empty ones dropped) as `# <title>\n<paragraphs joined by '\n\n'>`
 * per scene, scenes joined by '\n\n', '\n' at the end; scene i takes the paragraphs from its `from` to the next
 * scene's `from` - 1. Throws Error with: `The first scene must start at paragraph 1.`,
 * `Scene "<title>" must start after the scene before.`, `Scene "<title>" starts at paragraph <n>, but the words have <m>.`
 */
export function roundScript(text: string, scenes: readonly SceneSplit[] | null): string;

/** 1-based index of the one segment that starts with `start` (after trim); 0 when none or more than one does. */
export function segmentIndex(segments: readonly string[], start: string): number;

export interface LedgerEntry { story: string; step: RoundStep; at: string; outcome: LedgerOutcome; costUsd: number | null; seconds: number; file?: string; detail?: string }
export interface UpdateTargets {
  basedOn: string;
  frameId: string;
  approvedFrameId: string | null;
  keyVisualId: string | null;
  keyVisualCase: 'applicable' | 'blocked' | 'none';
}
export interface RoundStoryState {
  storyboardId: string;
  segments: string[];
  scenes: number;
  /** 1-based: the segment of the frame note. */
  frameNoteSegment: number;
  /** The estimate route's answer at the dry run (kept as given). */
  estimate: unknown;
  /** Version ids by step, once kept. */
  versions: { 'key-frames'?: string; animated?: string; update?: string };
  targets?: UpdateTargets;
}
export interface RoundState { schema: 1; stamp: string; briefFile: string; cap: number; host: string; createdAt: string; stories: Record<string, RoundStoryState>; ledger: LedgerEntry[] }
export const roundStateSchema;   // strict, as the interfaces

/** Dollars counted: `costUsd` of each entry; an `error` entry, or a `kept`/`not-kept` one without a cost, counts its step's reserve; skipped entries 0. */
export function spentOf(ledger: readonly LedgerEntry[]): number;
/** `spentOf(ledger) + STEP_RESERVE_USD[step] <= cap` (to the cent: compare in whole cents, `Math.round(x * 100)`). */
export function mayRun(ledger: readonly LedgerEntry[], step: RoundStep, cap: number): boolean;
/** A `kept`, `not-kept` or `skipped-missing` entry exists for the story and step. */
export function isDone(ledger: readonly LedgerEntry[], story: string, step: RoundStep): boolean;
/** Design § The round, rules 1 to 3; `{ problem: 'No key frame covers segment s<n>.' }` when no row has `s<n>`. */
export function chooseUpdateTargets(sheet: KeyFramesSheet, basedOn: string, frameNoteSegment: number): UpdateTargets | { problem: string };
/** The notes and approvals with the round's note on the frame, on the key visual (when one) and the approval (when one), on `targets.basedOn`; through `withNote` / `withApproval`; never changes the input. */
export function roundNotes(doc: { notes: readonly StoryboardNote[]; approvals: readonly StoryboardApproval[] }, targets: UpdateTargets, story: RoundStory, now: Date): { notes: StoryboardNote[]; approvals: StoryboardApproval[] };
/** The doc note ids of the round's two notes: `noteId(basedOn, { scope: 'frame', target: frameId })` and, with a key visual, `{ scope: 'key-visual', target }`. */
export function roundNoteIds(targets: UpdateTargets): { frame: string; keyVisual: string | null };
```

### Code: the round's tables (P6.3)

`apps/story/src/lib/server/storyboard-round-report.ts` (create; pure):

```ts
/** The fields of a route answer the report reads (`<story>/<step>.json`); loose objects (`z.object(...).passthrough()`), so the whole answer may be kept. */
export const agentAnswerSchema;   // ok, done, guideVersion, attempts [{ seconds, answerChars, faults: string[] }], projectAttempt (number | null), project (unknown), sheet (unknown),
                                  // usage ({ calls, inputTokens, outputTokens, cachedInputTokens } | null), costUsd (number | null), seconds,
                                  // saved ({ doc: { approvals: [{ versionId, frameId }] }, version: { id } } | null), notApplied? ([{ noteId, partly, reason }])
export type AgentAnswer;
/** A loose read of a sheet (rows: snapshotId, sceneId, title, segmentIds, hint {moves, text, keeps} | null; keyVisuals: id, name, role, elementId, frames). Null when it does not read. */
export function sheetOf(value: unknown): KeyFramesSheet | null;

/** A fault of the fixed input: starts `Key frame "<id>" (<label>) is fixed (` or `Key visual "<id>" is fixed (`. */
export function isFixedFault(fault: string): boolean;

export interface RunRow { answers: number; faultsPerAnswer: number[]; faultsLeft: number | null; kept: boolean; costUsd: number | null; seconds: number; inputTokens: number | null; outputTokens: number | null }
/** `faultsLeft`: the faults of the round that built the project (`projectAttempt`), null when none built. `kept`: `saved !== null`. */
export function runRow(answer: AgentAnswer): RunRow;

export type UpdateKind = 'kept' | 'stopped' | 'refused' | 'not-built';
/** `ignored`: not applied with the reason `NO_REASON` (the model neither carried it out nor listed it). */
export type NoteResult = 'applied' | 'not-applied' | 'partly' | 'ignored';
export interface UpdateRow extends RunRow {
  kind: UpdateKind;
  fixedFaultsPerAnswer: number[];
  frameNote: NoteResult | null;
  keyVisualNote: NoteResult | null;
  keyVisualCase: UpdateTargets['keyVisualCase'];
  /** The approval was carried to the new version (`saved.doc.approvals` has the new version id and the approved frame); null with no approval or nothing kept. */
  approvalCarried: boolean | null;
}
/**
 * kind: `kept` (saved); `stopped` (not saved, `notApplied` lists every note sent, the last answer has no faults);
 * `refused` (not saved, every answer has a fixed fault); else `not-built`. Note results from `notApplied` by doc
 * note id (`roundNoteIds`): kept → listed ? (partly ? 'partly' : reason === NO_REASON ? 'ignored' : 'not-applied') : 'applied';
 * stopped → as listed; refused and not-built → null.
 */
export function updateRow(answer: AgentAnswer, targets: UpdateTargets): UpdateRow;

export interface Recurrence { keyStills: number; recurring: number; carried: number }
/**
 * The key stills in beat order (each snapshot once, kind key); the elements the model wrote (ids without `--`; the
 * engine's own are `<area>--area`, `<id>--text-<n>`, …) seen (opacity > `SEEN_OPACITY`) in a still. `recurring`: such
 * elements seen in two or more key stills; `carried`: key stills after the first that show one of the still before.
 */
export function recurrence(project: Project): Recurrence;

export interface KeyVisualRow { keyFrames: number; keyVisuals: number; medianFrames: number | null; sizeSpread: number | null }
/** `sizeSpread`: over the key visuals, the largest ratio of the biggest to the smallest box area (width × height of its element in the frames it is seen in), 2 decimals; null with no key visual. */
export function keyVisualRow(project: Project, sheet: KeyFramesSheet): KeyVisualRow;

export function median(values: readonly number[]): number | null;   // even count: mean of the middle two
/** Medians over the runs with usage (calls ≥ 1, segments ≥ 1) of outputTokens / calls / segments (whole number) and seconds / calls / segments (2 decimals); null when none. */
export function keyFramesBasis(runs: readonly { usage: { calls: number; outputTokens: number } | null; seconds: number; segments: number }[]): { outputTokensPerSegment: number; secondsPerSegment: number; runs: number } | null;

export interface JudgeRow { verdict: string; scores: Record<JudgeCriterion, number> | null; issues: number; stills: number; costUsd: number | null; seconds: number }
/** From the `judge.json` the runner writes (`{ answer, costUsd, seconds, stills: string[] }`); null when it does not read. */
export function judgeRow(record: unknown): JudgeRow | null;

/** One row per key frame: label (`keyFrameLabels`), moves joined by ', ' ('—' for none), sentence, keeps joined by ', '. */
export function hintRows(sheet: KeyFramesSheet): Array<{ label: string; moves: string; text: string; keeps: string }>;

/** Faults of many answers grouped: quoted text → "…", digits → "#"; the ten most frequent, most first, ties by text. */
export function faultCounts(faults: readonly string[]): Array<{ text: string; count: number }>;

export interface StoryRows {
  id: string; segments: number; scenes: number;
  keyFrames: (RunRow & KeyVisualRow & { recurrence: Recurrence | null }) | null;
  animated: (RunRow & { recurrence: Recurrence | null }) | null;
  update: UpdateRow | null;
  judgeKeyFrames: JudgeRow | null; judgeAnimated: JudgeRow | null;
  hints: ReturnType<typeof hintRows>;
}
/** The markdown of `summary.md`: the tables below, '—' for anything missing. */
export function roundTables(state: RoundState, rows: readonly StoryRows[], faults: readonly { text: string; count: number }[]): string;
```

`roundTables` writes, in this order (headings exactly):
1. `### Runs`: `| Story | Segments | Scenes | Storyboard: answers · faults per answer · left | Storyboard: USD · s | Animated: answers · faults per answer · left | Animated: USD · s | Storyboard / animated cost |`, then `Total: storyboard $<a>, animated $<b>, ratio <a/b, 2 decimals>; stories at or under a third: <n> of <m>.` (over stories with both) and `Median time of a storyboard run: <s> s.`
2. `### Updates`: `| Story | Answers · faults per answer (fixed) | Outcome | Frame note | Key-visual note (case) | Approval carried | USD · s |`, then `Kept with the frame note applied: <n> of <m>.`
3. `### Judge`: `| Story | Version | Verdict | meaning | clarity | style | layout | flow | accuracy | Stills | USD |`, two rows per story (`storyboard`, `animated`), then two rows `Mean` (storyboard, animated) with the means of each criterion (1 decimal).
4. `### Key visuals and recurrence`: `| Story | Key frames | Key visuals | Median frames per key visual | Largest size spread | Recurring elements (storyboard / animated) | Stills carrying an element (storyboard / animated) |`.
5. `### Hints`: `| Story | Frame | Moves | Sentence | Keeps |`, every key frame of every storyboard.
6. `### Faults`: `| Fault | Count |` from `faultCounts` over every answer of the round.
7. `### Spend`: `| Step | Calls | USD | Median s |` per step, then `Total: $<spent> of $<cap>.` and `Key-frames basis: <t> output tokens and <s> s per answer and segment (median of <k> runs).`

### Code: the runner (P6.4)

`apps/story/scripts/storyboard-round.ts` (create), package script `"storyboard-round": "tsx scripts/storyboard-round.ts"`:

```
pnpm --filter @visual-flow/story storyboard-round --dry-run [--brief scripts/briefs/storyboard-round1.json] [--host http://localhost:3001]
pnpm --filter @visual-flow/story storyboard-round --run <stamp> [--host …]
pnpm --filter @visual-flow/story storyboard-round --summary <stamp>
```

Exactly one of `--dry-run`, `--run`, `--summary` (else an error before any request). `<stamp>` = `new Date().toISOString().replace(/:/g, '-')` at the dry run; the folder is `apps/story/test-runs/storyboard-round/<stamp>/`. Requests: `postJson` from `run-http.ts` for POST (no header timeout); `fetch` for GET and PUT (short calls) through one local helper `sendJson(host, method, path, body?)` that returns `{ status, data }`.

`--dry-run` (no paid call), per story in brief order:
1. `GET /api/storyboard-examples/<id>` → `example.text`; `roundScript(text, story.scenes)`; `scenesFromScript(script)` (`@/lib/storyboard-scenes`); `storyboardPlan(scenes)`: problems → stop with them; its `segments`; the words check: `segments` equal `splitSegments` of the example's words without scene lines (the planning board: the scenes file's speech) — else stop `The scenes of <id> change its words.`; `frameNoteSegment = segmentIndex(segments, story.frameNote.segmentStartsWith)`, 0 → stop `The frame note of <id> names no single segment.`.
2. `POST /api/storyboards { name: 'SB round 1 · <id>' }` → `doc`; `PUT /api/storyboards/<doc.id>` with `{ name, settings: { ...doc.settings, model: brief.model }, scenes, notes: [], approvals: [] }`.
3. `GET /api/storyboards/<id>/estimate` → kept in the state; `problem` not null → stop with it (a missing key shows here).
4. `POST /api/storyboard-agent { mode: 'key-frames', run: 'prompt', storyboardId }` and the same with `animated` → `<story>/prompts.json` `{ 'key-frames': { guideVersion, systemChars, userChars, user }, animated: { … } }`.
5. After all stories: `round.json` (`RoundState`, empty ledger); a table on the console: story, scenes, segments, frame-note segment (`s<n>`), prompt chars of both modes, the animated estimate (one / most); then `Dry run done. Read <folder>/<story>/prompts.json, then: storyboard-round --run <stamp>`.

`--run <stamp>`: read and parse `round.json` (`roundStateSchema`) and the brief it names; take `round.lock`; per story in brief order, per step in `ROUND_STEPS` order, skip when `isDone`; dependencies: `update` and `judge-key-frames` need `versions['key-frames']`, `judge-animated` needs `versions.animated` (missing → entry `skipped-missing`); `mayRun` false → entry `skipped-budget`; else:
- `key-frames` / `animated`: `POST /api/storyboard-agent { mode, storyboardId }` → `<story>/<step>.json` (the whole answer, pretty); entry `kept` (with `versions[step] = saved.version.id`) or `not-kept`; non-200 → `error`, stop.
- `update`: `sheetOf(<story>/key-frames.json sheet)`; `chooseUpdateTargets` (a problem → entry `skipped-missing` with the problem as `detail`, no call); `GET` the doc, `roundNotes(...)`, `PUT` the edit (its five fields); `POST … { mode: 'update', run: 'prompt', storyboardId, basedOn }` → `prompts.json` gains `update` (the update text; free); then the paid `POST … { mode: 'update', storyboardId, basedOn }` → `<story>/update.json`; `targets` and `versions.update` kept in the state.
- `judge-key-frames` / `judge-animated`: `judgeVersion` (below) on the step's version → `<story>/<step>/` with the stills and `judge.json` `{ answer, provider, model, costUsd, seconds, calls, stills }`.
- After every entry: `round.json` written again (whole file), and a console line `<story> <step>: <outcome> · <answers> answers · <seconds> s · $<cost> (total $<spent> of $<cap>)`.
- At the end (also after a stop): remove the lock; write `summary.json` (the `StoryRows`, the faults, `keyFramesBasis` over the key-frames answers with their segments) and `summary.md` (`roundTables`); print the `### Runs` table and the basis line.

`--summary <stamp>`: rebuild `summary.json` and `summary.md` from the folder (no request).

`apps/story/scripts/round-judge.ts` (create): the judge of one storyboard version, as `judge-run` does it for a gallery version.

```ts
/** Opens Chrome once (`CHROME_PATH`, else the Windows default of judge-run), 1920 × 1080; closed by the caller. */
export async function openBrowser(): Promise<Browser>;
/** GET the version (`/api/storyboards/<id>/versions/<v>`), `judgeStills(project)`, each still drawn at `/lab/gallery/still?storyboard=<id>&version=<v>&t=<time>` (wait for `[data-ready="true"]`, 90 s; hide the dev badge), saved as `<nn>-<label slug>.png` in `dir`; then POST `/api/judge` `{ storyboardId, versionId, provider, model, images }`. */
export async function judgeVersion(args: { browser: Browser; host: URL; storyboardId: string; versionId: string; provider: string; model: string; dir: string }): Promise<{ status: number; data: unknown; stills: string[] }>;
```

More than 40 stills → no request, `{ status: 0, data: { error: 'More than 40 stills: the judge takes at most 40.' } }` (the runner records it as `error` and stops).

### Changes since the approved plan (for the report, P6.6)

The product owner asked for a final summary of the scope changes and the key implementation changes since the plan was approved (2026-12-19). Sources: each phase file's *Deviations* and *Review*, the master plan's *Decisions* and progress log. P6.6 copies this list into the report (section *Changes since the approved plan*) and adds P6's own.

Scope:
1. **Steps**: P2 five steps, P3 six, P4 six, P5 seven, P6 seven (the master plan had four or three); same scope apart from the items below.
2. **Routes added**: `GET /api/storyboard-presets` (P1: *Customise* needs the preset texts), `POST /api/storyboards/<id>/restore` (P1 review, product owner: only *Restore* changes the current version; autosave never does), `GET /api/storyboard-examples` (P2), `GET /api/storyboards/<id>/estimate` (P4); the route mode is `update`, not `revise` (P5).
3. **Reorder** by *Move up* / *Move down* and Alt+arrows, not drag (P2, product owner).
4. **Long pastes** in scene fields: a counter near the limit and a note when a paste is cut (P4.5; plan finding PL1, product owner's choice).
5. **A transition hint holds one to three move words** with three combination rules, not one word (P3, product owner).
6. **The animated draft** goes through `/api/storyboard-agent` and opens in step 4's player, not `/api/v3-agent` and a separate page (P4).
7. **Step 4 has a view-only version picker** (P4); *Compare* and *Restore* came in P5 as planned. *Restore* has no confirmation (nothing is lost).
8. **Notes and approvals belong to the version they were written on**; an update carries the approvals of the frames that stayed fixed (P5).
9. **Strict fixed input** (product owner): only a frame named by a note (on the frame, its scene, a key visual seen in it, or a story note) may change; every other frame must stay exactly the same, checked by code. Stricter than AC-SB-005-2, which fixed only approved frames.
10. **An update that still breaks fixed frames after three answers is not kept**; code never patches a fixed frame back (P5).
11. **An update keeps the words of its base version; an animated draft cannot be updated** (P5).
12. **Answers that change nothing** (P5 review, product owner): when the model changes nothing and says why for every note, the run stops at once and step 4 shows the reasons; a note ignored without a reason shows as not applied.
13. **The key-visual card's warning** ("in an approved frame, so an update cannot change its look") shows only when the card has a note (product owner).
14. **No estimate for an update** (P5); P6 measures one (see the report).

Key implementation changes:
1. **Estimates** from three sources (the storyboard's last run, measured runs with the price list, else "not measured"), no model call; animated measured on five runs of 2026-12-17; key frames filled by P6 (P4).
2. **Progress per scene is shown after the answer**; the route answers once, no streaming (P4).
3. **The studio draws stills itself**, reusing the lab's still rendering but not its review components (P4).
4. **Key-frames checks leave out motion and silence faults** (fault scope `stills`): the model writes no moves (P3). Extra checks: one beat per frame in order, no `reveal` on a key frame, camera and `count` words must fit the two frames (P3).
5. **The key-frames guide is an overlay of the v3 guide** (`core.md`), not a copy (P3); P1 added the `{{STAGE}}` slot so the stage sentence follows the theme (the guide's hash changed).
6. **The fixed check covers more than ids and boxes**: the same seen elements, element records, camera, segments, the model's own icons and, with *Let the model choose*, the palette; engine-numbered elements matched by their base id; a fixed frame's hint and title may change (P5, review rounds 1 to 4).
7. **Colour by tone, not by position**: every coloured element of a storyboard gets a tone at assembly, so an element added in a noted frame no longer recolours a fixed one (P5 review round 3). Animated drafts and older stories keep their colours.
8. **Bugs fixed on the way**: a blank *What it shows* stopped versions from saving (on `dev` since P3, fixed in P5.7); the store now checks the version cap, the folder id and the project before writing (P1, P3).
9. **P6**: the judge reads storyboard versions; a runner for the business set (`storyboard-round`), since the P3 runner takes only frame-area stories and keeps no version.

## Steps

### [x] P6.1 The judge on a storyboard version
- Files:
  - `apps/story/src/lib/judge-types.ts` (change): Design § P6.1 (`judgeRequestSchema` as a union of the gallery and the storyboard body; `JudgeRequest` the union).
  - `apps/story/src/app/api/judge/route.ts` (change): `judgedProject`; the storyboard branch reads `readVersion` from `@/lib/server/storyboards`; the new 400 sentence; the doc comment names both bodies.
  - `apps/story/src/components/lab/gallery/JudgeStill.tsx` (change): `StillSource`, prop `source`.
  - `apps/story/src/app/lab/gallery/still/page.tsx` (change): the `storyboard` search param.
- Tests:
  - `apps/story/src/app/api/judge/__tests__/route.test.ts` (extend; mock `@/lib/server/storyboards` as `{ readVersion: mocks.readVersion }`, default resolved `{ version: {}, answer: null, project: inventedProject(), prompt: null }`): a storyboard body (`storyboardId: 'parcel-1a2b3c'`, `versionId: 'v1'`, the same provider, model, images) → 200, `readVersion` called with `('parcel-1a2b3c', 'v1')`, `findVersion` not called, and the prompt sent to the model has no `## Expected style`; `readVersion` null → 404 with `No such storyboard or version.`; `project: null` → 422 with `This version has no project.` and no model call; `readVersion` throws `Error('disk')` → 500 with exactly `{ error: 'The version could not be read.' }`; a body with both `patternId` and `storyboardId` → 400; a storyboard body with `versionId: 'key-1'` → 400; a storyboard body with an image label that is no still → 400 and no model call. The existing gallery cases pass unchanged.
  - `apps/story/src/components/lab/gallery/__tests__/judge-still.test.ts` (create, jsdom; `vi.mock('../gallery-api')`, `vi.mock('@/components/create/studio-api')`, `vi.mock('../../Stage', () => ({ Stage: () => createElement('div', { 'data-testid': 'stage' }) }))`): a gallery source calls `fetchVersion('GAL-TST-01', 'a')` and not `readVersion`, and the stage stub appears; a storyboard source calls `readVersion('parcel-1a2b3c', 'v1')` and not `fetchVersion`, and the stage stub appears; a storyboard version with `project: null` → the root has `data-problem="This version has no project."` and no stage; a rejected `readVersion` (`Error('No such version.')`) → `data-problem="No such version."`; a re-render with an equal new source object does not fetch again.
- Docs: none in this step (P6.7 lists the change).
- Acceptance: `pnpm --filter @visual-flow/story typecheck` and `test` pass. By hand on `pnpm dev:story` (launch configuration `story`, or `story-3011` when 3001 is taken), **no paid call**: create a scratch storyboard (`POST /api/storyboards { "name": "judge still check" }`), `PUT` it with the two parcel scenes of P5.7 (as there), seed v1 with `POST /api/storyboard-agent { "mode": "key-frames", "run": "answers", "storyboardId": "<id>", "answers": ["<KEY_FRAMES_FIXTURES.parcel.answer as a string>"], "source": "fixture" }`, then open `/lab/gallery/still?storyboard=<id>&version=v1&t=0` in the browser pane: the first frame is drawn at 1920 × 1080 and the root gets `data-ready="true"`; `/lab/gallery/still?pattern=GAL-BIZ-16&version=v3-sol&t=0` still draws. Remove the scratch storyboard folder afterwards.
- Parallel: yes (with P6.2)

### [x] P6.2 The round plan, its brief and its guard
- Files:
  - `apps/story/scripts/briefs/storyboard-round1.json` (create): Design § P6.2, the six stories of § The round, word for word.
  - `apps/story/src/lib/server/storyboard-round.ts` (create): Design § P6.2 (`ROUND_STEPS`, `STEP_RESERVE_USD`, `LEDGER_OUTCOMES`, `roundBriefSchema`, `roundScript`, `segmentIndex`, the ledger and state types and `roundStateSchema`, `spentOf`, `mayRun`, `isDone`, `chooseUpdateTargets`, `roundNotes`, `roundNoteIds`). Imports `withNote`, `withApproval`, `noteId` from `@/lib/storyboard-notes`, `EXAMPLE_ID` from `@/lib/storyboard-examples`, `NOTE_TEXT_LIMIT`, `VERSION_ID` and the note and approval types from `@/lib/storyboard-doc`, `KeyFramesSheet` from `@visual-flow/story-core`.
- Tests: `apps/story/src/lib/server/__tests__/storyboard-round.test.ts`:
  - the brief file (read from `scripts/briefs/storyboard-round1.json` relative to the app, as other tests read app files) parses; six stories in the order of § The round; every id is a folder of `gallery/business/`; a brief with a story id twice, or an unknown field, is refused.
  - for every story of the brief, with the real gallery words (`words.scenes.md` when `scenes` is null, else `words.narration.md`): `storyboardPlan(scenesFromScript(roundScript(text, scenes))).segments` has no problems and equals `splitSegments` of the words without scene lines; the scene count is 2 for the planning board and the split's length for the others; `segmentIndex` of the frame note is not 0. (This test is what keeps a typo in the brief from reaching a paid call.)
  - `roundScript`: null returns the text unchanged; four paragraphs with `[{ A, 1 }, { B, 3 }]` → `# A\np1\n\np2\n\n# B\np3\n\np4\n`; CRLF input gives the same; extra blank lines between paragraphs are one break; the three errors with their exact sentences (first `from` 2; `from` 3 then 3; `from` 5 of 4 paragraphs).
  - `segmentIndex`: 1-based match; leading spaces of the start trimmed; 0 for none; 0 when two segments start alike.
  - `spentOf`: sums costs; an `error` entry with null counts its reserve (`update` → 0.35); a `kept` entry with null counts its reserve; `skipped-budget` and `skipped-missing` count 0. `mayRun`: true when spent + reserve equals the cap exactly (2.70 + 0.30 = 3.00), false at one cent more; `isDone` true for `kept`, `not-kept`, `skipped-missing`, false for `error`, `skipped-budget` and another story's entry.
  - `chooseUpdateTargets` with hand-made sheets (rows `p1`…`p4` with `s1`…`s4`, key visuals with `frames`): note on `s2` → frame `p2`, approved `p1`, key visual with the most frames among those not in `p1` (`applicable`), ties by sheet order; note on `s1` → approved `p2`; every key visual in the approved frame → the one in the most frames, `blocked`; no key visuals → `keyVisualId` null, `none`; one row only, noted → approved null and every key visual a candidate; `s9` → `{ problem: 'No key frame covers segment s9.' }`.
  - `roundNotes`: on empty lists → one frame note and one key-visual note with the ids of `roundNoteIds`, the brief's texts, `versionId` = `basedOn`, and one approval; notes of other versions are kept; no key visual → only the frame note; no approved frame → approvals unchanged (the same array); the input arrays are not changed.
  - `roundStateSchema` reads back a state written with `JSON.stringify`, and refuses an unknown outcome.
- Docs: none.
- Acceptance: `pnpm --filter @visual-flow/story typecheck` and `test` pass.
- Parallel: yes (with P6.1)

### [x] P6.3 The round's tables
- Files: `apps/story/src/lib/server/storyboard-round-report.ts` (create): Design § P6.3. Imports `NO_REASON` from `./storyboard-update`, `roundNoteIds` and the round types from `./storyboard-round`, `JUDGE_CRITERIA` and `JudgeCriterion` from `@/lib/judge-types`, `SEEN_OPACITY`, `keyFrameLabels`, `Project`, `KeyFramesSheet` from `@visual-flow/story-core`.
- Tests: `apps/story/src/lib/server/__tests__/storyboard-round-report.test.ts`:
  - `isFixedFault`: true for `Key frame "p1" (1.1) is fixed (approved) but changed: …` and `Key visual "parcel" is fixed (no note names it) but is missing. …`; false for `Key frame "p1" overlaps …`-like still faults and for `Not carried out, and the model gave no reason.`.
  - `runRow`: two attempts with 3 and 0 faults and `projectAttempt` 2 → `answers 2`, `faultsPerAnswer [3, 0]`, `faultsLeft 0`; `projectAttempt` null → `faultsLeft` null; `kept` follows `saved`; usage null → tokens null.
  - `updateRow`: kept with `notApplied: []` → both notes `applied`, kind `kept`; kept with the key-visual note listed `partly` → `partly`; listed with `NO_REASON` → `ignored`; not saved, every note listed, last answer without faults → `stopped` with `not-applied`; not saved, every answer with a fixed fault → `refused`, note results null; not saved otherwise → `not-built`; `approvalCarried` true when `saved.doc.approvals` has the new version and the approved frame, false when not, null without an approved frame; `fixedFaultsPerAnswer` counts only fixed faults.
  - `recurrence` on `assembleKeyFrames(KEY_FRAMES_FIXTURES.parcel.answer, …)`'s project: `keyStills` 4 (its sheet rows), `recurring` ≥ 2 (the two key visuals), no counted id contains `--`; a copy where the parcel's element has opacity 0 in all but one frame has `recurring` one lower.
  - `keyVisualRow` on the same: `keyFrames` 4, `keyVisuals` 2, `medianFrames` the median of the two `frames` lengths, `sizeSpread` ≥ 1; a copy with the parcel's width doubled in one frame → `sizeSpread` ≥ 2.
  - `median`: odd, even (mean of the middle two), empty → null. `keyFramesBasis`: three runs → the medians, tokens whole, seconds to 2 decimals; runs with usage null or `calls` 0 skipped; none → null; a run of two calls is divided by 2.
  - `judgeRow`: reads scores, verdict, issue count, stills and cost; an answer without `scores` → `scores` null; not an object → null.
  - `hintRows`: labels `1.1`, `1.2`, `2.1` for a two-scene sheet; the first row `—` for moves and empty sentence and keeps.
  - `faultCounts`: `Key frame "p1" …` and `Key frame "p7" …` count as one text; ten at most; most first, ties by text.
  - `roundTables` with two hand-made `StoryRows` (one complete, one with the animated draft missing): the seven headings in order; the totals line `Total: storyboard $0.10, animated $0.30, ratio 0.33; stories at or under a third: 1 of 1.` (only the complete story counts); `—` in the missing cells; the judge `Mean` rows; the spend total and cap from the ledger.
- Docs: none.
- Acceptance: `pnpm --filter @visual-flow/story typecheck` and `test` pass.
- Parallel: no (after P6.2: it imports its types)

### [x] P6.4 The runner and its dry run
- Files:
  - `apps/story/scripts/storyboard-round.ts` (create): Design § P6.4 (`--dry-run`, `--run`, `--summary`; the lock; the ledger after every call; the stops). Keep each function under 50 lines (split by mode and by step).
  - `apps/story/scripts/round-judge.ts` (create): `openBrowser`, `judgeVersion`.
  - `apps/story/package.json` (change): script `storyboard-round`.
- Tests: none for the scripts (as the other runners); their logic is in P6.2 and P6.3.
- Docs: the header comment of `storyboard-round.ts` gives the three commands, the folder, the guard and the reserves, and links this phase file.
- Run (**no paid call**): start the dev server from this worktree (launch configuration `story`; `story-3011` when 3001 is taken, then `--host http://localhost:3011`); the model keys come from the main checkout's `apps/story/.env.local` (`shared-env.ts`). Run `storyboard-round --dry-run`. Check: six storyboards made; every `prompts.json` has both prompts with one `guideVersion` per mode for all six; the user prompt of each names its scenes in order; the console table shows each frame note's segment (the planning board `s5`, warehouse `s3`, ERP `s4`, roadmap `s6`, hiring `s5`, order-to-cash `s7`; when one differs, the brief or the plan is wrong: stop and report); every estimate has `problem: null`, key frames "not measured", animated measured. Then `storyboard-round --summary <stamp>` writes tables full of `—` without an error.
- Acceptance: `pnpm --filter @visual-flow/story typecheck` and `test` pass; the dry run as above; `git status` shows only the three files (the round folder and the storyboards are git-ignored). The step report gives the stamp and the console table of the dry run.
- Parallel: no

### [x] P6.5 The round, and the key-frames estimate
- Run (**the only paid step**; budget USD 3): on the dev server of P6.4 (same host), `storyboard-round --run <stamp of P6.4>`, in the background (expected 20 to 45 minutes; do not start a second run, do not restart the server while it runs). When it ends:
  - exit 0: read `summary.md`; the ledger's total must be ≤ the cap.
  - exit 1 (an error): **stop the step**, commit nothing, report to the lead the error line, the ledger (`round.json`) and what was spent. Do not run `--run` again without the lead's word.
  - steps skipped for the budget: go on; the report names them.
- Keep the results beyond this worktree (it is removed after the merge): copy the round folder to the main checkout's `apps/story/test-runs/storyboard-round/<stamp>/` and the six storyboard folders to the main checkout's `apps/story/storyboards/` (both git-ignored; never over an existing folder; the main checkout is `C:\EMK-Dev\VisualStory`).
- Files:
  - `apps/story/src/lib/server/storyboard-estimate.ts` (change): `ESTIMATE_BASIS['key-frames']` = `{ outputTokensPerSegment: <summary.json basis>, secondsPerSegment: <basis>, model: { provider: 'openai', model: 'gpt-6.2-sol' }, source: 'Median per answer of <k> GPT-6.2 Sol storyboard runs, SB P6 round, <date> (test-runs/storyboard-round/<stamp>/)' }`; the doc comment above `ESTIMATE_BASIS` names both bases and the six values of each key-frames median; `estimateMode(input, bases = ESTIMATE_BASIS)` (a second, optional parameter, so the not-measured branch stays testable; `estimateStoryboard` passes nothing).
- Tests: `apps/story/src/lib/server/__tests__/storyboard-estimate.test.ts` (change): "is not measured with no version" passes `{ ...ESTIMATE_BASIS, 'key-frames': null }`; a new case: key frames with no version on GPT-6.2 Sol, 8 segments, `promptChars` 40 000 → `basis 'measured'`, cost `one` = `Math.round((10000 × 2 + basis.outputTokensPerSegment × 8 × 10) / 1e6 × 10000) / 10000` with `basis` read from `ESTIMATE_BASIS['key-frames']` (a guard that throws when it is null, no `!`), seconds `one` = `Math.round(basis.secondsPerSegment × 8)`, note `From measured runs of GPT-6.2 Sol, for 8 segments; prices of GPT-6.2 Sol.`; the four "does not use a version made by …" cases now expect `measured`; `estimateStoryboard` expects key frames `measured`. Other tests unchanged (the studio's component tests stub the estimate route).
- Docs: none in this step (P6.6 and P6.7).
- Acceptance: the round ended with exit 0 and spent ≤ USD 3; `summary.md` and `summary.json` exist; `pnpm --filter @visual-flow/story typecheck` and `test` pass. By hand (free): a new storyboard in `/create` with the parcel scenes shows under *Create storyboard* "about … · From measured runs of GPT-6.2 Sol, for 4 segments; prices of GPT-6.2 Sol." (no button pressed); `GET /api/storyboards/<a round storyboard>/estimate` answers `last-version` for both modes. The step report gives the total spent, the ledger's per-step totals, and the basis.
- Parallel: no

### [x] P6.6 The report
- Files: `docs/product-modules/story/test-plans/storyboard-studio-round1.md` (create), in the form of `frame-areas-v3-drafts.md`:
  1. Title `# Storyboard studio, round 1: storyboard against animated draft`, `Status: Done (SB P6, <date>)`, plan link (this file).
  2. *Setup*: date, stamp, both guide versions, model, judge, settings, the six stories with their scenes, the notes rules and texts (§ The round), the cap and what was spent, what the guard skipped.
  3. *Results*: the seven tables of `summary.md`, as written by `roundTables` (copied, not retyped).
  4. *Criteria*: R1 to R6, each `pass` or `fail` with its numbers; R4 with the implementer's proposed verdict per story and a line `To be confirmed by the lead`; then what follows for US-SB-003 and ADR-010 (§ Pass criteria).
  5. *Storyboard against animated draft*: cost and time (with the measured ratio against the expected 0.5 to 0.8 and the doc's "about a fifth"), judge scores by criterion, key visuals and recurrence, by eye on the six storyboards in `/create` (step 4 sheet and *Rough play*, no button pressed) in a few lines each.
  6. *The update*: per story the outcome, the two notes' results, the approval carried, fixed-input faults per answer, cost and time; the update's measured cost and time per answer and segment (for a later update estimate).
  7. *Faults*: the most frequent faults (table) and what they say about the guide and the checks (P3's Risks asked to count retries from hint words and combination rules: say how many there were).
  8. *Estimates*: the key-frames basis filled in P6.5 (values and source); the estimates the studio showed at the dry run against the measured cost and time per story.
  9. *Findings for the lead*: every failed criterion and every surprise, each with the numbers and a recommendation; no fix made in P6.
  10. *Changes since the approved plan*: the list of the Design section, then P6's own deviations (this file's *Deviations*).
  11. *Files*: the round folder (in the main checkout after the copy), the storyboard ids and how to open one (`/create?id=<id>&step=4`), the brief, the runner.
- Tests: none.
- Docs: this report is the doc.
- Acceptance: every number in the report comes from `summary.md`, `summary.json` or `round.json` (no retyped table); the criteria section names pass or fail for each of R1 to R6; the lead confirms R4 in the review (verify-only) and may edit that line in this commit before it is made. `pnpm check` passes.
- Parallel: no

### [x] P6.7 Statuses, docs and Feature map
- Files (docs only; the outcomes depend on the criteria, § Pass criteria and § What happens on a fail):
  - `docs/product-modules/story/storyboard-studio.md`: US-SB-003 `Done` when R1, R2 and R4 pass (each AC-SB-003-5 and -6 line names the report as its check), else stays `InProgress` with a line under its table linking the report's failed criteria; *Why this flow* 2: "about a fifth" replaced by the measured ratio, with the report linked; Step 3 *Estimates*: key frames measured on the round (values, date) instead of "not measured until the first storyboard (or the P6 test round)"; *Code* table: rows *Judge of a storyboard version (P6)* (`lib/judge-types.ts`, `app/api/judge/`, `app/lab/gallery/still/`, `components/lab/gallery/JudgeStill.tsx`) and *Test round (P6)* (`lib/server/storyboard-round.ts`, `storyboard-round-report.ts`, `scripts/storyboard-round.ts`, `round-judge.ts`, `scripts/briefs/storyboard-round1.json`, the report); the header Status `Done` when every user story is `Done`.
  - `docs/product-modules/story/README.md`: the Storyboard studio row's Status follows the product doc.
  - `docs/product-modules/story/roadmap.md`: row SB Status as the product doc; section *Storyboard studio*: P6 row "Test round: storyboard against animated draft" links the report; the line "Decision: ADR-010 (Proposed)" follows ADR-010's status; under *Storyboard studio, later* add the row **Update estimate** ("the update bar shows time and cost from measured updates; the round measured one per story") when R5 ran, and every follow-up the report's findings recommend (one row each, `ToDo`).
  - `docs/technical-architecture/adr-010-key-frames-first.md` and `architecture-decisions.md`: `Accepted` (with the date and the report linked) when R1 to R6 all pass; else unchanged status and one line in the ADR's *Consequences* linking the report and naming the failed criteria.
  - `AGENTS.md`, Feature map row *Story storyboard studio*: the status text says "SB done" when the product doc is `Done`, else "P6 round run, report …"; the code column gains `lib/server/storyboard-round.ts`, `storyboard-round-report.ts`, `scripts/storyboard-round.ts`, `round-judge.ts`, `scripts/briefs/storyboard-round1.json` and the judge's storyboard source; the tests column gains `lib/server/__tests__/storyboard-round.test.ts`, `storyboard-round-report.test.ts`, `components/lab/gallery/__tests__/judge-still.test.ts`; the docs column gains `test-plans/storyboard-studio-round1.md`.
  - The master plan's P6 status, progress log and plan `Status: done` are the lead's (not edited in this step).
- Tests: none.
- Acceptance: `pnpm check` passes; every status changed matches § Pass criteria and the report's criteria section; no status says `Done` for something whose criterion failed.
- Parallel: no

## Risks and edge cases

- **AC-SB-003-5 will probably fail** (Design § Expected cost): the storyboard's guide is as long as the animated draft's, so the saving is output tokens only. The report says so with numbers; changing the guide's length or the criterion is a decision for after the round, not a fix in P6.
- **One call above its reserve** (e.g. a third long answer of the planning board's animated draft) can push the total past the cap by the difference. The reserves are above every measured run of the same kind; the cost counted is an upper bound (cached input counted in full), so the bill is lower than the count.
- **Real answers vary.** One round of six stories shows tendencies, not rates; the report says "n of 6", never percentages.
- **The update targets depend on the model's v1.** A key visual in every frame makes the key-visual note `blocked` (the right answer then lists it in `notApplied`); a storyboard with one frame gets no approval and no key-visual note. The report counts the cases; R5 counts a correctly listed `blocked` note as right.
- **The judge's *flow* and *style*** favour a draft with interim stills over a still storyboard; R6 leaves them out of the pass rule.
- **Judging without an expected style**: the business patterns have a `style` line; it is not sent for either mode, so both are judged alike and as the studio's author would get them (no pattern style exists for a storyboard).
- **Scenes written by the plan** for five stories are titles only (no *What it shows*); the planning board's author scenes are the only ones with *What it shows*. The report says which story had which.
- **A crash mid-run** keeps the ledger (written after every call) and the lock; the lead decides whether to resume (`--run <stamp>` skips what is done).
- **Long run**: up to about 45 minutes; the 13-segment animated draft took 381 s before. `postJson` has no header timeout; the still page waits up to 90 s per still.
- **Damaged documents elsewhere**: copying the storyboards into the main checkout (another branch) may meet an older schema there; its list then skips them. Harmless; the round folder holds every answer anyway.
- **`--dry-run` makes six storyboards** in the worktree's `apps/story/storyboards/`; they are the round's storyboards (the paid run continues on them), not to be deleted.

## Deviations from the master plan

1. **P6.1 becomes five steps** (P6.1 the judge on a storyboard version, P6.2 the round plan and guard, P6.3 the tables, P6.4 the runner and its free dry run, P6.5 the paid round and the key-frames estimate); P6.2 (report) becomes P6.6, P6.3 (statuses) becomes P6.7.
2. **New code in a phase planned as docs**: (a) `/api/judge` and the judge's still page read a storyboard version, because the judge knew only gallery versions and the round must not write into the committed gallery; (b) a business-set runner `storyboard-round` with a spending guard, because the P3 runner takes only frame-area stories and keeps no version, so it cannot run an update. The pull request title becomes "feat(story): storyboard studio test round (SB P6)"; review stays verify-only (the code is a runner, a judge source and pure helpers with tests).
3. **The set**: the planning board (the only story with author scenes) and five of the `round-1` sub-set; the five get scene titles cut by paragraph in the round's brief (the words unchanged). The gallery's own files are not changed.
4. **No `update` estimate basis in code**: nothing would read it (the update bar shows no estimate, and adding one is UI work outside a test round). The update's measured cost and time per answer and segment go into the report, and the roadmap gets a row *Update estimate*.
5. **`estimateMode` gains an optional table of bases**, so the "not measured" branch keeps a test once both bases are filled.
6. **Judged**: the storyboard (v1) and the animated draft of each story; the updates are not judged (budget).
7. **ADR-010's status follows the round** (Accepted when R1 to R6 pass); the master plan did not say.
8. **AC-SB-003-6 (eye)** is proposed by the implementer per story and confirmed by the lead in the verify-only review, as a stand-in for the product owner, who tests after the merge.
9. **P6.6 changes code** (the lead's request): `roundTables` rounds the medians of seconds to one decimal (the round's *Spend* table showed `73.05000000000001`), with a test; the round's `summary.md` and `summary.json` were rebuilt with `--summary` (no request).
10. **The budget cut the set**: at USD 3 the guard skipped `order-to-cash`, most of `hiring-steps` and the roadmap's animated draft, so only three stories are complete and the criteria have no formal verdict (report, *Criteria*).

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->
