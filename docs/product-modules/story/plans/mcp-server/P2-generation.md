# P2 — Generation

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

After this phase a harness can make key frames and animated drafts, for the whole script or for chosen scenes, and read the result in words. There are two ways:

- **The harness's own model writes the answer** (the default, decided by the user). Our server gives the request in parts, checks the answer, returns the faults, and keeps the version. No credits.
- **Our server's model writes it**, only when the person asks. The run is started, then asked about.

Follow these:

- [ADR-027](../../../../technical-architecture/adr-027-mcp-server.md) and the spec [mcp-server.md](../../mcp-server.md): names, fields and error sentences come from the spec. Every difference is under *Deviations*.
- [P1-brief-and-script.md](./P1-brief-and-script.md) and the code it left in `lib/server/mcp/`: the form of a tool (`studioTool`, `runStudioTool`, `ToolError`), `openForTool`, `fields.ts`, `answers.ts`, the test helper `connectMcp` and `useTempStudio`.
- `AGENTS.md` of the repository, and `apps/web/src/app/api/AGENTS.md` for API routes.
- ADR-021: a paid request is made only by the routes of `app/api/__tests__/paid-routes.ts`. `usage/__tests__/paid-calls.test.ts` stays as it is. It reads the source, so no file of this phase may hold the words `createChat`, `visionFor`, `speakText`, `transcribeWav`, `startVoiceRun` or `FREE_METER`, also not in a comment. Tests in `__tests__/` may.
- ADR-010, ADR-013, ADR-014, ADR-022: what a run of key frames, an update, a run of scenes and an animated draft are. The code that decides it is behind `/api/storyboard-agent` and is not copied.

P3 adds mode `update`, notes and approvals. P4 opens the endpoint on the hosted site. Neither is built here. Where a type below names `update`, it is ready for P3, and no tool of this phase offers it.

All paths below are relative to `apps/story/src/` unless they start with `docs/`, `apps/` or `packages/`.

## Design

### How the route behaves (`app/api/storyboard-agent/route.ts`)

- `POST` takes `{ mode, run, storyboardId, editionId, basedOn, sceneIds, answers, source, stream }`. A strict schema: send only the fields that count.
- Run `prompt`: plans the run and answers with the texts. Calls no model and keeps nothing.
- Run `answers`: takes **all** answers of the run so far, plans again on the storyboard as it is now, checks each, and answers `{ ok, done, attempts, projectAttempt, next?, notApplied?, saved, … }`. `next` is the note for the next round. A version is saved only when `done`. It keeps no state and asks for no model key.
- Run `model` with `stream`: a refusal before the first question is plain JSON with an error status. Else lines (`lib/run-lines.ts`), and the work goes on whether or not somebody reads them.
- `sceneIds` always goes with `basedOn` (null: a first run). `basedOn` without `sceneIds` is allowed only for an update.

### 1. The base answer in the `prompt` response

The `prompt` response gets one more field in all three runs: `messages: ChatMessage[]`, the turns as our own model gets them. For an update and for chosen scenes the third turn is the base storyboard.

- `runCreate`: a small function `createMessages(prompt): ChatMessage[]` gives the two turns; the spec of the run uses it too.
- `runUpdate`: `updateMessages(plan, prompt)`. `runScenes`: `scenesMessages(plan, prompt)`.

Nothing else in the route changes. This was chosen over rebuilding the base in the MCP layer, because the base is not the stored answer: kept scenes are cut out, layouts and `notApplied` are taken out, and the ids are the new ones. Copying that would be a second code path. Merging this change with `origin/feat/freestyle` was tried: no conflict. That branch also needs nothing new here: its corrections get the earlier answers through run `answers`, and `next` says in its own words whether to send everything or only changes. So the tools of this phase never say that themselves; they pass `next` on.

### 2. Calling the route (`agent-call.ts`)

```ts
/** A run on a stored storyboard, as the route takes it. */
export interface AgentRequest {
  mode: AgentMode;
  storyboardId: string;
  /** Always named: the variant was found before. */
  editionId: string;
  /** With `sceneIds`: null for a first run. Without them: only for an update. */
  basedOn?: string | null;
  sceneIds?: readonly string[];
}
/** What a run came to. Small and plain, so it can be stored. */
export type RunOutcome = z.output<typeof runOutcomeSchema>;
/** One round of answers of another model, checked. */
export type OwnRound = { isDone: false; number: number; faults: number; next: string } | { isDone: true; outcome: RunOutcome };

export function agentPrompt(request: AgentRequest): Promise<readonly ChatMessage[]>;
export function checkOwnAnswers(request: AgentRequest, answers: readonly string[], source: string): Promise<OwnRound>;
/** Starts a run of our server's model. Throws a `ToolError` when it is refused before the first question. */
export function beginModelRun(request: AgentRequest): Promise<AsyncGenerator<RunLine, void, undefined>>;
/** The outcome of the last line of a run: its result or its error. */
export function outcomeOfLine(line: Extract<RunLine, { type: 'result' | 'error' }>): RunOutcome;
```

`runOutcomeSchema` is a discriminated union over `kind`:

| `kind` | Fields |
|---|---|
| `kept` | `versionId`, `answers` (count), `faultsLeft` (count), `faults` (at most 10), `warnings` (at most 20), `notApplied` (`{ noteId, partly, reason }[]`), `costUsd` (nullable), `seconds` |
| `not-kept` | `answers`, `faultsLeft`, `faults`, `notApplied`, `costUsd`, `seconds` |
| `failed` | `error`, `costUsd` (nullable) |

- The call is `POST(new NextRequest('http://localhost/api/storyboard-agent', { method: 'POST', body }))`, with `POST` imported from the route. It runs in the async context of the request, so the log-in of P4 reaches it.
- A response that is not `ok`: `ToolError(harnessWords(error))`. Every error of the route is a sentence without internals.
- The response is read with a `z.object` that names only the fields used (`ok`, `done`, `attempts[].faults`, `projectAttempt`, `next`, `costUsd`, `seconds`, `notApplied`, `saved.version.id`, `saved.version.input.run.warnings`). The project and the prompt are dropped. A response that does not read throws a plain `Error`.
- Faults of a kept version are those of the answer that was built, `attempts[projectAttempt - 1]`; of one that was not kept, those of the last answer. `notApplied` is `[]` when the response has none.
- Lines are read by a new export of `components/create/read-run.ts`: `runLines(body): AsyncGenerator<RunLine, void, undefined>` (the reading that is inside `readRun` today, with the cancel in its `finally`). `readRun` uses it and behaves as before.

`run-words.ts` holds `harnessWords(error: string): string`: the sentences of the studio in the words of a harness. A list of replacements, applied in this order; every other text stays:

| In the sentence | Becomes |
|---|---|
| `Reload the page to see the approvals, then take one back.` | `Take an approval back first.` |
| ` Reload the page.` | (nothing) |
| `Tick fewer scenes.` | `Choose fewer scenes with sceneIds.` |
| `Tick it too.` / `Tick them too.` | `Add it to sceneIds.` / `Add them to sceneIds.` |
| `cannot be ticked without words` | `cannot be made without words` |
| `untick the scene before it` / `untick the scenes before them` | `leave the scene before it out` / `leave the scenes before them out` |
| `or tick one that has pictures.` | `or choose one that has pictures.` |

A sentence that starts with `The storyboard is too long for one run` gets ` Choose scenes with sceneIds.` at its end.

### 3. What a run works on (`run-target.ts`)

```ts
/** The fields that estimate, start and the own-model tools share. */
export interface RunAsk {
  storyboardId: string;
  editionId?: string;
  mode: AgentMode;
  sceneIds?: readonly string[];
  /** Null: a first run, whatever the storyboard has now. Left out: the current version. */
  baseVersionId?: string | null;
}
export interface RunTarget {
  view: EditionView;
  request: AgentRequest;
}
/** Finds the variant and the base version of a run; throws a `ToolError` when it cannot be made. The route refuses the rest. */
export function runTarget(ask: RunAsk): Promise<RunTarget>;
```

In this order:

1. `openForTool(storyboardId, editionId, baseVersionId ?? undefined)`. The variant may come from the base version, see 6.
2. `versionsFullError(view.doc)`: its sentence. The route says it for run `model` only.
3. Without `sceneIds`: a `baseVersionId` is refused with "baseVersionId goes with sceneIds.". The request has no `basedOn`.
4. With `sceneIds`: `basedOn` is `baseVersionId`, or when left out `doc.currentVersionId` (null: none).
5. With `sceneIds`, the kind of the base (`versionKind`):
   - `animated` without a base: "An animated draft of chosen scenes needs an animated draft as its base, and there is none yet.";
   - `animated` on key frames: "An animated draft of chosen scenes needs an animated draft as its base, and v1 holds key frames.";
   - `key-frames` on a draft: "Version v2 is an animated draft: use mode animated, or give the baseVersionId of a version with key frames.".

`fields.ts` gets `versionId` (regex `VERSION_ID`, "Not a version id, like v1.") and `sceneIds` (1 to `SCENE_LIMITS.scenes` ids of `sceneId`, "Each scene id once."). P1.4 has this list inside `delete_scenes`; that tool then uses the shared one.

### 4. Runs of our server's model (`generation-runs.ts`)

```ts
export const generationRunSchema: z.ZodType<GenerationRun>; // P4 stores it as JSON
export interface GenerationRun {
  /** `run-` and 12 hex digits. */
  id: string;
  storyboardId: string;
  editionId: string;
  mode: AgentMode;
  /** Milliseconds. */
  startedAt: number;
  /** The last sign of life. */
  seenAt: number;
  /** Each checked answer (`RunAnswer` of `lib/run-lines.ts`). */
  answers: RunAnswer[];
  /** Null while it works. */
  outcome: RunOutcome | null;
}

/** Where runs are kept: the last one of each storyboard. */
export interface RunStore {
  /** Takes the place of the storyboard's run. False while another one is alive there. */
  claim(run: GenerationRun): Promise<boolean>;
  /** Writes the run; nothing happens when another one has its place. */
  write(run: GenerationRun): Promise<void>;
  /** Frees the place of a run that was refused before it began. */
  drop(run: GenerationRun): Promise<void>;
  read(storyboardId: string): Promise<GenerationRun | null>;
}
export const runStore: () => RunStore; // the memory store; P4 chooses here

export type StartedRun = { kind: 'started'; run: GenerationRun; ended: Promise<void> } | { kind: 'taken'; run: GenerationRun | null };
export function startRun(request: AgentRequest, begin?: typeof beginModelRun): Promise<StartedRun>;
/** The run as soon as it has ended, or as it is after the wait. Null: no such run. */
export function waitForRun(storyboardId: string, runId: string): Promise<GenerationRun | null>;
```

- The memory store is a `Map` by storyboard id on `globalThis` under `Symbol.for('visualstory.generation-runs')`, as in `voice-run.ts`: every route can have its own copy of a module.
- `RUN_TIMES = { beatMs: 5_000, silentMs: 30_000, waitMs: 40_000, lookMs: 1_000 }`. A run without an outcome that was silent for `silentMs` counts as dead: `claim` may replace it, and `waitForRun` gives it back with the outcome `failed`, "The run stopped before its end. Look at the versions in get_storyboard. Ask the person before you start again.", cost null.
- `startRun`: `claim`, then `begin`. When `begin` throws, `drop` the run and throw on. Else a detached promise reads the lines: an `answer` line is added and written, the last line becomes the outcome. While it reads, a timer writes `seenAt` every `beatMs`; it is cleared at the end. Lines that end without a result, or reading that throws, become `failed` with "The storyboard could not be made.". Writes go one after the other, so that an old state never lands on a newer one. `ended` never rejects.
- `waitForRun` looks at the store every `lookMs`, at most `waitMs`. It asks the store and does not listen to the run, because on the hosted site another server may do the work.
- **One at a time** counts for the runs of this tool. A run that the studio page starts is not known here; both would be kept as versions, one after the other, as two pages do today.
- **The work after the answer.** On the dev server a detached promise is enough: the process lives on. `after()` is not used, because it throws outside a request of Next and tests call the route directly. `startRun` returns `ended`, so that P4 only adds `after(started.ended)` in the tool, as the voice route does.

### 5. Rounds of the harness's own model (`own-rounds.ts`)

```ts
export type OwnRounds = OpenRounds | EndedRounds;
/** A run that waits for an answer. */
export interface OpenRounds {
  state: 'open';
  /** SHA-256 of the whole request text the model read. */
  requestHash: string;
  /** The base the request was made for: also when another version is current by now. */
  basedOn: string | null | undefined;
  /** The answers so far, at most 2. */
  answers: string[];
  usedAt: number;
}
/** A run that has ended, for a harness that repeats the last call because its reply got lost. */
export interface EndedRounds {
  state: 'ended';
  /** SHA-256 of the last answer. */
  answerHash: string;
  reply: object;
  usedAt: number;
}
export interface OwnRoundStore {
  read(key: string): Promise<OwnRounds | null>;
  write(key: string, rounds: OwnRounds): Promise<void>;
}
export const ownRoundStore: () => OwnRoundStore;
/** The fields a request and its answer share, the scene ids sorted. */
export const roundsKey: (ask: RunAsk, editionId: string) => string;
```

- **Where:** in memory, as the runs, under `Symbol.for('visualstory.own-model-rounds')`.
- **Keyed by** storyboard, variant, mode, scene ids and `baseVersionId` as given. So the fields of the spec stay, and no id has to be carried along.
- **How long:** 6 hours after the last use, and at most 100 entries, the oldest go first. Both are checked on `write`, the time on `read` too.
- **The base is pinned.** Without `baseVersionId` a request uses the current version of that moment. The answer is checked on that base, also when another version is current by then. The reply then has `basedOn` and a `note` that names both versions.
- **When the pinned base cannot be used any more** (it was deleted, or there was none and the variant has a version by now), the tool answers as for a changed storyboard. This is seen from the document, before the route is asked. A `baseVersionId` that the call names itself and that is gone stays "No such version.".
- **When the storyboard changed meanwhile:** at every later part and at every answer the request text is made again and its hash compared. Another hash means that the script, the brief, the notes, the voice or the guide changed. Then the tool says: "The storyboard has changed since you read the request. Call get_own_model_request again from part 1, with the same fields, and write a new answer." The entry stays, so the same call is refused however often it is sent; only part 1 replaces it. Without this check pictures for old words could be kept as pictures for the new ones, and no page would show it.
- **When the run has ended**, the entry holds the hash of the last answer and the reply. The same answer gets the same reply. Another answer starts a new run, and so does part 1.
- **When nothing is stored** (the server started again, or it is too long ago), or the run has ended: nothing is compared, and the answer counts as the first one.
- **An answer sent twice** in a row counts once: a harness repeats a call whose answer got lost.
- Changes of one key go through `createQueue('visualstory.own-model-round-queues')`.

**The request text** (`own-request.ts`, pure):

```ts
/** The most characters of one part. */
export const REQUEST_PART_CHARS = 30_000;
/** All turns under headings, and at the end how to answer. */
export function requestText(messages: readonly ChatMessage[]): string;
/** Cut after a line where one ends in the last 2,000 characters of a part, else at the limit, never inside a character. Joined they are the text. */
export function requestParts(text: string): string[];
export const textHash: (text: string) => string;
```

`requestText` writes each turn as a heading line, a blank line and its content, apart by blank lines. Headings: `===== GUIDE =====` (system), `===== REQUEST =====` (user), `===== THE STORYBOARD SO FAR, AS YOUR OWN EARLIER ANSWER =====` (assistant). It ends with:

> ===== HOW TO SEND YOUR ANSWER =====
>
> Write the JSON object that the guide asks for. Do not print it for the person: send it as "answer" to submit_own_model_answer, with the same storyboardId, editionId, mode, sceneIds and baseVersionId as in this request, and the name of your model as "model". The server checks it and says what to correct. You have at most 3 answers.

**The size of a part: 30,000 characters.** Stored prompts have 35,000 to 89,000 characters, the longest line 27,000 (the base answer is one line of JSON). With 3 characters per token at worst, 30,000 characters are 10,000 tokens. That is under the 25,000 tokens and 50,000 characters of Claude Code, and it fits the 10,000 tokens that Codex keeps of a tool answer by default. 40,000 characters would be 13,300 tokens and Codex would cut the middle out. A request has 2 to 4 parts, with a large base up to 6.

A part is answered as plain text and not as JSON, because escaping would make it 7 to 10% longer and harder to read. For this `tool.ts` gets:

```ts
/** An answer that is sent as it is, not as JSON. */
export class TextAnswer { constructor(readonly text: string) {} }
```

`runStudioTool` sends `result instanceof TextAnswer ? result.text : JSON.stringify(result)`.

### 6. The variant of a version

`openForTool(storyboardId, editionId?, versionId?)`: with a `versionId` and no `editionId` the variant is the one that holds the version (`readEdition(id, { versionId })`; its `EditionError` "No such version." comes out). With both, a version that is not in `view.doc.versions` is `ToolError('No such version.')`. Without a `versionId` as before.

A new helper in `answers.ts`, `linkEdition(view: EditionView, named?: string): string | undefined`, gives `named`, else the id of the variant when the storyboard has several, else undefined. The links of this phase use it, so a link never opens another variant.

### 7. Numbers

- Costs are US dollars in the code and in stored runs, and credits in answers. These are "about": the sum of a run is rounded up once, and the bill rounds each answer up by itself. `creditsOf(usd: number | null): number | null` in `credits.ts` is `creditsForCost(microsFromUsd(usd), MICROS_PER_CREDIT)` from `@emk/billing/core/credits`. `MICROS_PER_CREDIT` becomes an export of `lib/server/usage/billing-meter.ts`.
- `creditNote(): string` says "1 credit is 0.001 US dollars of model cost." with `loginRequired()`, else "This server counts no credits, but the provider of the model is paid: 1 credit stands for 0.001 US dollars.".

### Files

```
lib/server/mcp/agent-call.ts          the route in process: request text, answers, runs
lib/server/mcp/run-words.ts           errors of the studio in the words of a harness (pure)
lib/server/mcp/run-target.ts          variant and base version of a run
lib/server/mcp/generation-runs.ts     the runs of our server's model
lib/server/mcp/generation-answers.ts  estimate and run as answers (pure)
lib/server/mcp/credits.ts             US dollars as credits
lib/server/mcp/generation-tools.ts    estimate_generation, start_generation, get_generation
lib/server/mcp/version-page.ts        a version in words, in pages (pure)
lib/server/mcp/version-tools.ts       get_version
lib/server/mcp/own-request.ts         request text and its parts (pure)
lib/server/mcp/own-rounds.ts          earlier answers of the harness's model
lib/server/mcp/own-model-tools.ts     get_own_model_request, submit_own_model_answer
```

### Set-up of the tests

- Tests run the real route and the real store in a temporary folder (`useTempStudio`). The guide files are found although `process.cwd()` is mocked, because their paths are fixed when the modules load: import the route or the helper statically, and never call `vi.resetModules()`.
- Our server's model: `vi.mock('@/lib/server/models', async (importOriginal) => ({ ...(await importOriginal<…>()), createChat: mocks.createChat }))` with `chat` and `usage` as in `app/api/storyboard-agent/__tests__/stream.test.ts`, and `vi.stubEnv('OPENAI_API_KEY', 'test-key')`. No test calls a real model.
- `lib/server/mcp/__tests__/parcel-story.ts` (a helper, made in P2.1): `makeParcelStory(): Promise<StoryboardDoc>` calls `createStoryboard` with two scenes whose words are the segments of `KEY_FRAMES_FIXTURES.parcel` (texts 1 and 2, texts 3 and 4), `PARCEL_ANSWER` (the fixture's answer as text), `NO_HINT_ANSWER` (without the hint of `p2`: it builds, with one fault), and `keepParcel(id)`, which keeps `PARCEL_ANSWER` as a version through run `answers` of the route.
- A test that starts a run waits for its end before it finishes, or the run writes into a folder that is gone.

## Steps

### [x] P2.1 Calling the route, and the base answer
- Files:
  - `app/api/storyboard-agent/route.ts` (change): the field `messages` in the three `prompt` responses and `createMessages`, as in *Design 1*. One line in the comment of the route says it.
  - `components/create/read-run.ts` (change): export `runLines`; `readRun` uses it.
  - `lib/server/mcp/run-words.ts`, `lib/server/mcp/agent-call.ts` (create): as in *Design 2*.
  - `lib/server/mcp/__tests__/parcel-story.ts` (create): the helper above.
- Tests:
  - `app/api/storyboard-agent/__tests__/route.test.ts`, `scenes.test.ts`, `update.test.ts` (change): `messages` of a create has two turns, equal to `system` and `user`; for chosen scenes and for an update four turns, equal to what the mocked chat gets for the same body with run `model`.
  - `components/create/__tests__/read-run.test.ts` (change only when needed): the cases that are there pass. Add one: `runLines` gives every line in order, the error line too.
  - `lib/server/mcp/__tests__/run-words.test.ts`: each row of the table; a sentence with two of them; a sentence without any stays; the sentence for a story that is too long.
  - `lib/server/mcp/__tests__/agent-call.test.ts`: `agentPrompt` for a create, and for one chosen scene on a kept version, where the third turn holds the kept scene and not the chosen one; `checkOwnAnswers` with one faulty answer (not done, number 1, `next` holds the fault, no version), with a faulty and a good one (kept, `answers` 2, `faultsLeft` 0), with three faulty ones that build (kept with its faults), with three that build nothing (`not-kept`); text that is not JSON is a fault and no exception; a script without words gives the sentence of the route; `beginModelRun` gives its lines, and throws a `ToolError` without a provider key and never asks the chat; `outcomeOfLine` for a result and for an error with and without a cost.
- Docs: none (P2.7).
- Acceptance: `pnpm check` passes, `paid-calls.test.ts` unchanged. `git diff` of the route shows only the field, `createMessages` and the comment.
- Parallel: yes (with P2.3)

### [x] P2.2 Runs that go on after the answer
- Files: `lib/server/mcp/generation-runs.ts` (create): as in *Design 4*.
- Tests: `lib/server/mcp/__tests__/generation-runs.test.ts`, with a made-up `begin` whose lines the test lets go, and fake timers:
  - a run from start to end: two answers, then `kept`; the state after each line; `generationRunSchema` reads each state;
  - a second start while it works is `taken` with the running one; after the end it starts;
  - two starts at the same moment: one of them starts;
  - `begin` throws: the error comes out, the place is free, `waitForRun` gives null;
  - an error line gives `failed` with its cost; lines that end early and a reader that throws give `failed`, and `ended` resolves;
  - the sign of life moves on while no line comes, and no timer is left after the end;
  - a run that was silent for more than 30 seconds: read as `failed`, and replaced by a new start; what the old one writes later is ignored;
  - `waitForRun`: at once for a run that has ended; as soon as it ends; after 40 seconds as it is; null for another run id and for a storyboard without a run.
- Docs: none.
- Acceptance: `pnpm check` passes.
- Parallel: no (needs P2.1)

### [x] P2.3 `get_version`
- Files:
  - `lib/server/mcp/open-storyboard.ts` (change): the third argument of `openForTool`. `lib/server/mcp/answers.ts` (change): `linkEdition`. `lib/server/mcp/fields.ts` (change): `versionId`.
  - `lib/server/mcp/scene-page.ts` (change): `SCENE_PAGE_CHARS` goes from 40,000 to 24,000, for the reason in *Design 5*: with the ids and the JSON around the texts an answer then stays near 30,000.
  - `lib/server/mcp/version-page.ts` (create), pure:
    - `VERSION_ANSWER_CHARS = 30_000`; `VERSION_LIMITS = { notes: 20, noteChars: 300, notApplied: 20, blocks: 30, places: 30, warnings: 20, wordChars: 300 }`. A text over its limit is cut and ends with `…`. A list over its limit is cut, and `total` beside it says how many there are.
    - `versionHead(read, view, doc)`: what is there once: `made` (`versionModeText`), `holds` (`key frames` or `animated draft`), `model` (`madeBy`), `createdAt`, `credits` (left out when not known), `answers` and `faultsLeft` (left out when not recorded), `keyVisuals` (`id`, `name`, `role`, `seenIn`), `blocks` (`id`, `name`, `seenIn`), `warnings` (`contrastWarnings`), `notApplied` (`noteId`, `partly`, `reason`) and `notesToCheck` (ids) of an update, `notes` (`total`, and the newest as `id`, `scope`, `target`, `text`). `seenIn` holds places like `1.2`, not ids. Lists that are empty are left out.
    - `versionScenes(view, read, doc)`: per scene `id` (the version's), `scriptSceneId` (from `version.scenes`; left out when not known), `number`, `title`, `frames`: `id`, `place` (`1.2`), `title`, `words`, `hint` (`moves` as `hintWords`, `text`, `keeps`; left out for the first frame and for a draft), `isApproved: true` only for an approved one.
    - `versionPage(head, scenes, from)`: the head only when `from` is 1; then scenes as long as `JSON.stringify` of the whole stays within `VERSION_ANSWER_CHARS`, at least one; `nextScene` when some are left.
  - `lib/server/mcp/version-tools.ts` (create): exports `VERSION_TOOLS` with `get_version`; `server.ts` (change) adds the list after the storyboard tools. Access `read`. Fields: `storyboardId`, `editionId`, `versionId` (optional), `fromScene` (integer from 1, optional, "Goes on with a long version: the nextScene of the answer before"). Without `versionId` the version is `keyFramesVersion(doc.versions, doc.currentVersionId)`. It is read with `readVersion`, the sheet with `sheetOfVersion`, the view with `storyboardView`, as the review page does. Answers `{ storyboardId, versionId, isCurrent, …page, link }`, link to step 4.
  - Errors: no version yet: "The storyboard has no version yet. Make key frames first."; a version without a project or without key frames: "Version v2 has no pictures."; `fromScene` past the end: "The version has 2 scenes.".
  - Description: `A version in words: each scene with its key frames, the words they cover and the hint into each, the key visuals, warnings, notes and approvals. There are no pictures here: the link opens them in Review. A long version comes in parts: call again with fromScene set to nextScene.`
- Tests:
  - `lib/server/mcp/__tests__/version-page.test.ts`: the parcel storyboard: scenes, places, hints, no hint on the first frame, key visuals with their places; an approved frame; notes cut and counted; an update with `notApplied` and notes to check; a draft without hints and key visuals; a break between scenes with the head only on the first page, and going on from `nextScene` gives every scene once; one scene longer than the limit stands alone; a full case (40 scenes, 200 notes, 200 `notApplied`): every page is under 40,000 characters.
  - `lib/server/mcp/__tests__/version-tools.test.ts`, through `connectMcp`, with versions made by `addVersion` (the parcel answer through `checkKeyFramesAnswer`): the current version; a named older one (`isCurrent` false); with two variants a `versionId` alone finds its variant and the link names it, no field at all asks for `editionId`, a version of the other variant with `editionId` is "No such version."; each error; an unreadable project file gives "The storyboard could not be read." without a path.
  - `lib/server/mcp/__tests__/open-storyboard.test.ts` (create, or change when P1 made it): the third argument, all four cases.
- Docs: none (P2.7).
- Acceptance: `pnpm check` passes; `scene-page.test.ts` reads the limit from the constant. The answer for the parcel storyboard is under 6,000 characters (assert it).
- Parallel: yes (with P2.1 and P2.2)

### [x] P2.4 `estimate_generation`, `start_generation`, `get_generation`
- Built already by P2.3: `credits.ts` with `creditsOf` and the export of `MICROS_PER_CREDIT` (this step only adds `creditNote()`). From here on each step that adds a tool also adds its name to `BUILT_TOOLS` in `whole-way.test.ts`.
- Files:
  - `lib/server/usage/billing-meter.ts` (change): export `MICROS_PER_CREDIT`. `lib/server/mcp/credits.ts` (create): as in *Design 7*.
  - `lib/server/mcp/run-target.ts` (create): as in *Design 3*. `lib/server/mcp/fields.ts` (change): `sceneIds`; `scene-tools.ts` (change): uses it.
  - `lib/server/mcp/generation-answers.ts` (create), pure:
    - `estimateLine(estimate: ModeEstimate)`: `model` (its label), `time` (`oneAnswer`, `most`, in the words of `aboutSeconds`), `credits` (`oneAnswer`, `most`), `from` (`basisNote`, or "Not measured yet: the first run shows it."). `time` and `credits` are left out when not known.
    - `outcomeAnswer(outcome: RunOutcome)`: shared with P2.6. Kept: `state: 'done'`, `versionId`, `answers`, `faultsLeft`, and `faults`, `warnings`, `notApplied` when not empty. Not kept: `state: 'nothing kept'` with the same and no `versionId`. Failed: `state: 'failed'`, `error` through `harnessWords`.
    - `runAnswer(run, now)`: while it works `state: 'working'`, `seconds` since the start, `answers` (`number`, `most`, `faults` each) and `next: 'Call get_generation again with the same runId.'`. Else `outcomeAnswer`, `credits` (left out when not known) and `seconds`.
  - `lib/server/mcp/generation-tools.ts` (create): exports `GENERATION_TOOLS`; `server.ts` (change) adds it at the end.
    - `estimate_generation`, access `read`: `storyboardId`, `editionId`, `sceneIds`, `baseVersionId`. Without `sceneIds`: `openForTool`, `versionsFullError`, `estimateStoryboard(doc, process.env, history)`; a `baseVersionId` is refused as in *Design 3*. With them: `estimateScenes` on the base version, or on none, with the base found as in *Design 3*, step 4; the kind of the base decides the mode, so step 5 does not count. History: `readAllVersions`. Answers `{ storyboardId, segments, problem?, estimates?, note, ownModel: 'With your own model (get_own_model_request) it costs no credits.' }`: `estimates` by mode, `problem` through `harnessWords`, `note` from `creditNote()`. A guide that cannot be loaded: `ToolError('The guide could not be loaded.')`.
      Description: `What a run of our server's model would about cost and take, or why none can be made. It calls no model. Show it to the person before start_generation.`
    - `start_generation`, access `change`: `storyboardId`, `editionId`, `mode` (`z.enum(STORYBOARD_MODES)`), `sceneIds`, `baseVersionId`. `runTarget`, then `startRun`. Answers `{ storyboardId, runId, state: 'working', next: 'Call get_generation with this runId. A run takes about 3 minutes.' }`. Taken: `ToolError('A run works on this storyboard already: run-… Ask get_generation how far it is.')`. `ended` is not awaited (`void`), with the comment that P4 gives it to `after()`.
      Description: `Asks our server's model for the pictures. It costs credits. Use it only when the person asks for our server's model; by default you write the pictures yourself, see get_own_model_request. Before you call it, show the person the numbers of estimate_generation and get a yes. mode key-frames makes a storyboard of key frames, animated a draft with all moves. sceneIds makes only these scenes and keeps the others of the base version. It answers at once with a runId.`
    - `get_generation`, access `read`: `storyboardId`, `runId` (regex, "Not a run id. Take it from start_generation."). `waitForRun`. Answers `{ storyboardId, runId, ...runAnswer, link }`, the link to step 4 only when a version was kept. For the link's variant: `readEdition(storyboardId, { editionId: run.editionId })` and `linkEdition`. No run: `ToolError('No such run. Only the last run of a storyboard is known, and none after the server started again. get_storyboard lists the versions.')`.
      Description: `How far a run is. It waits up to 40 seconds for the end, so call it again while state is "working". When it is done it gives the new version and the link to Review.`
- Tests:
  - `lib/server/mcp/__tests__/run-target.test.ts`: each rule and sentence of *Design 3*; the current version as the base; null as the base; a base of another variant; 200 versions (a document with `versions` made for it, `openEdition` mocked for this case).
  - `lib/server/mcp/__tests__/generation-answers.test.ts`: numbers known, partly known, not measured, a free local model (0 credits); 0.0421 US dollars are 43 credits; each state of a run.
  - `lib/server/mcp/__tests__/generation-tools.test.ts`, through `connectMcp` with the mocked chat:
    - estimates of both modes without a chat; of chosen scenes one mode; a script without words, one that is too long, and a provider without a key as `problem`, the last one with the numbers;
    - a whole run: started, the second answer good, `get_generation` gives v1, the credits and the link, and `readStoryboard` has the version of made `model`;
    - the start answers while the model has not answered yet (the test holds the answer); a second start is refused with the run id; after the end it works;
    - chosen scenes keep the others (`KEY_FRAMES_SCENES_FIXTURE`): mode `scenes`, `basedOn` v1;
    - refused before the first question: no words, an unknown scene ("not in the script any more" without "Reload the page"), no key; no run is left behind;
    - the model fails after a paid answer: `failed` with its credits; credits that do not allow an answer (`UsageError` from the chat): its sentence;
    - `get_generation` after 40 seconds of a run that works, with fake timers on `runStudioTool`; an unknown run.
- Docs: none (P2.7).
- Acceptance: `pnpm check` passes, `paid-calls.test.ts` and `paid-routes.ts` unchanged.
- Parallel: no

### [x] P2.5 `get_own_model_request`
- Files:
  - `lib/server/mcp/tool.ts` (change): `TextAnswer`, as in *Design 5*.
  - `lib/server/mcp/own-request.ts`, `lib/server/mcp/own-rounds.ts` (create): as in *Design 5*.
  - `lib/server/mcp/own-model-tools.ts` (create): exports `OWN_MODEL_TOOLS`; `server.ts` (change) adds the list before the generation tools, because it is the default.
    - `ownRequest(ask: RunAsk)`: shared with P2.6. Gives `{ view, request, text, hash }` from `runTarget`, `agentPrompt` and `requestText`.
    - `get_own_model_request`, access `read` (it changes nothing of the storyboard): the fields of `start_generation` and `part` (integer from 1, optional). In the queue of the key:
      - part 1, or none given: writes the entry anew, with the hash, the base and no answers;
      - a later part: with an entry, the request is made on its pinned base, and another hash is answered as in *Design 5*; without an entry, the entry is written now. A later part never removes answers.
      - A part past the end: `ToolError('The request has 3 parts.')`.
    - It answers a `TextAnswer`: `Part 1 of 3 of the request. Read all parts, in order, before you write. They join without anything in between.`, a blank line, `----- part 1 of 3 -----`, the text, `----- end of part 1 of 3 -----`, and a last line: `Next: call get_own_model_request again with part 2 and the same fields.` or `This was the last part. Now write the answer.`
    - Description: `This is how pictures are made by default: you write them yourself, without credits. Gives the guide and the request, in parts; read every part before you write. Then send your JSON object with submit_own_model_answer. mode key-frames makes a storyboard of key frames, animated a draft with all moves. sceneIds makes only these scenes and keeps the others of the base version. One request makes at most 12 scenes.`
  - `lib/server/mcp/__tests__/mcp-client.ts` (change): `data` is `{}` also for a text that is not JSON.
- Tests:
  - `lib/server/mcp/__tests__/own-request.test.ts`: headings of two and of four turns; parts joined give the text; no part over the limit; a cut after a line; one line longer than the limit is cut; an emoji on the limit stays whole; a text at exactly the limit is one part.
  - `lib/server/mcp/__tests__/own-rounds.test.ts`: the key does not depend on the order of the scene ids, and differs by variant, mode and base; 6 hours; the 101st entry; answers are not shared between keys.
  - `lib/server/mcp/__tests__/own-model-request.test.ts`, through `connectMcp`: all parts of the parcel storyboard joined hold the guide, every segment and the closing text; each answer is under 31,000 characters; chosen scenes hold the kept scenes; a changed word between part 1 and part 2 gives the sentence, and part 1 then works; a later part without an entry works; a part past the end; errors of a run (no words, too long with the advice, a base of the other kind); the chat is never asked, and it works without any provider key; with two variants the request of `e2` has its shape.
- Docs: none (P2.7).
- Acceptance: `pnpm check` passes.
- Parallel: no

### [x] P2.6 `submit_own_model_answer`, and the instructions
- Files:
  - `lib/server/mcp/own-model-tools.ts` (change): `submit_own_model_answer`, access `change`: the fields of the request without `part`, `answer` (string, 2 to 400,000 characters), `model` (string, trimmed, 1 to 80 characters). In the queue of the key:
    1. Read the entry. Make the request again, on the pinned base when there is one. Another hash: answer as in *Design 5*.
    2. The answers so far, and the new one when it is not equal to the last.
    3. `checkOwnAnswers`. When it throws, the entry stays as it was: the same answer can be sent again.
    4. Not done: write the entry with the answers and the pinned base. Answers `{ storyboardId, state: 'correct it', answer: 1, most: 3, faults: 4, next }`, `most` from `MAX_ROUNDS`, `next` as the route wrote it.
    5. Done: write the end, as in *Design 5*. Answers `{ storyboardId, ...outcomeAnswer(outcome), link }`, without credits. The link goes to step 4, and is there only when a version was kept.
    - Description: `Sends the JSON object you wrote for get_own_model_request, with the same fields. The server checks it. While state is "correct it", nothing is kept: do what "next" says and send again, at most 3 answers in all. When a version was kept you get its id and the link to Review: give the person the link, and say it when faults are left.`
  - `lib/server/mcp/server.ts` (change): `INSTRUCTIONS` becomes this text. The first paragraph has 505 characters; it may not pass 512.

    > Make storyboards for Animastory, the same ones its studio shows. Order: 1. list_options once. 2. create_storyboard with name, brief and scenes, or find one with list_storyboards. 3. Change it with set_brief, add_scenes, update_scene, delete_scenes. 4. Pictures: you write them. Read every part of get_own_model_request, then send your JSON with submit_own_model_answer. Use start_generation only when the person asks for Animastory's own model: it costs credits. 5. Give the person the link of the answer.
    >
    > A scene has a title, "shows" (what is seen, never spoken) and "speech" (the exact spoken words). A field that you leave out keeps its value. Keep the words the person gave you, and ask before you rewrite them. Start no line of "speech" with # or >.
    >
    > Key frames come first: still pictures of each scene, quick to look at. An animated draft has all moves and takes longer. Make key frames unless the person asks for the animation. get_version tells you in words what a version holds. To change some scenes only, give their sceneIds: the others stay as they are.
    >
    > A storyboard can have several variants of the same script. A tool that needs to know which one says so and names them; give editionId then.
    >
    > If the person has the studio page open, ask them to reload it after your changes, because an open page saves its own copy.

- Tests:
  - `lib/server/mcp/__tests__/own-model-answer.test.ts`, through `connectMcp`, with the parcel answers:
    - request, faulty answer, good answer: `correct it` with the fault in `next`, then v1 with the link; the version says made `agent`, the model's name and 2 answers; a new answer after that starts a new run;
    - a good first answer; three faulty ones that build (kept, faults said); three that are not JSON (`nothing kept`);
    - the same faulty answer twice in a row counts once;
    - without a request before; after a new part 1 the answers start again;
    - a word of the script changed between the request and the answer: the sentence, no version, and a new request works;
    - without `baseVersionId`, another version becomes current between the request and the answer of a chosen scene: the version is based on the first one;
    - chosen scenes (`KEY_FRAMES_SCENES_FIXTURE.changes`) and an animated draft of chosen scenes (`DRAFT_SCENES`), each kept with the others unchanged;
    - the store fails once (`addVersion` mocked): "The storyboard version could not be saved.", and the same answer sent again is kept as the same round;
    - 200 versions; an answer of 1 character and a model name of 81 characters name the field; the chat is never asked.
  - `lib/server/mcp/__tests__/server.test.ts`: passes as it is; add that `INSTRUCTIONS` does not say that pictures are made on the studio page.
- Docs: none (P2.7).
- Acceptance: `pnpm check` passes.
- Parallel: no

### [x] P2.7 The whole way, and the docs
- Files:
  - `lib/server/mcp/__tests__/generation-way.test.ts` (create), through `connectMcp`: a storyboard with the parcel words; key frames by the own model with one correction; `get_version`; a third scene added and made alone through the own model; `get_storyboard` shows no scene without key frames; an animated draft by our server's model (mocked) with estimate, start and get; the versions are v1, v2 and v3, and the last is current. Then `GET` of `app/api/storyboards/[id]/versions/[versionId]/route.ts` reads each.
  - `lib/server/mcp/__tests__/whole-way.test.ts` (change): the tool names are the eight of P1 and the six of P2 in the spec.
- Tests: the files above.
- Docs:
  - `docs/product-modules/story/mcp-server.md`: what is built now; in *get_storyboard* 24,000 instead of 40,000 characters; `estimate_generation`: credits, and the sentence for a server that counts none; `get_generation`: only the last run of a storyboard is known, and none after a restart; `get_own_model_request`: 30,000 characters, plain text, the reason for the size; `get_version`: fields `editionId` and `fromScene`, `scriptSceneId`, approved frames marked at the frame, the limits and the pages; *Errors of a run*: the sentences of `run-target.ts`; that room for notes and approvals is not checked for the own model; *Generation by the harness's own model*: the entry is kept for 6 hours, the base is pinned, a changed storyboard is refused, an answer sent twice counts once, and point 5 says that the server's note tells what to send. *Code* and *Tests* with the new files. `US-MCP-002` and `US-MCP-003` get `Done` only after the check by hand of that way.
  - `docs/technical-architecture/adr-027-mcp-server.md`: in decision 2 "That route file is not changed" becomes: "The route only got one more field in the answer of a run `prompt`: the messages as our own model gets them."
  - `AGENTS.md`: the row of the MCP server in the Feature map: the new files and tests.
  - `docs/product-modules/story/storyboard-studio.md`: in the table of routes, row `POST /api/storyboard-agent`: a run `prompt` also answers with `messages`, the turns as the model gets them.
- Acceptance: `pnpm check` and `pnpm --filter @visual-flow/story build` pass. By hand, on the dev server and with `claude -p` as in P1.6, in a scratch folder:
  1. "Make a storyboard about why our support team should answer in one hour, with three scenes, and draw the key frames." Claude Code reads all parts, sends an answer, corrects it when asked, and gives the link. It does not call `start_generation`. No part is saved to a file or cut.
  2. The link opens *Review* with the key frames, and the console has no error.
  3. "Draw only the second scene again, larger." The first and the third scene stay the same in *Compare*.
  4. `estimate_generation` for this storyboard shows the same time and cost as step 3 of the studio (1 credit is 0.001 US dollars).
  5. No run of our server's model by hand: it is paid, and the budget for it is in P5. So `US-MCP-003` stays open until P5.
  6. Stop only the server that was started here.
- Parallel: no

## What later phases take from here

- **P3, mode `update`:** the tools take `AGENT_MODES` instead of `STORYBOARD_MODES`; `runTarget` gets a branch: no `sceneIds`, and `basedOn` is `baseVersionId` or the current version. The route, `agent-call.ts`, the runs, the rounds and the answers with `notApplied` need no change. `estimate_generation` has no estimate for it.
- **P4, several servers:**
  - `runStore()` chooses a store on the table `story_generation_runs`, with the shape of `generationRunSchema`; `claim` as in `voice-run-hosted.ts`.
  - `ownRoundStore()` needs a table too, which the master plan does not name yet: key, hash, base, at most two answers of up to 400,000 characters each, or for a run that has ended the hash of the last answer and the reply, and the time of the last use. Without it an answer that lands on another server would count as the first one.
  - `start_generation` calls `after(started.ended)`, and `app/api/mcp/route.ts` gets `maxDuration = 300`.
  - The run goes on after the answer, so the token must be good to its end, and saving needs `withStoryOwner` or the token's context. Both are set around `beginModelRun` and the reading of its lines, in `startRun`.
  - The database store repeats the last write of a run when it fails: else the run reads as stopped although its version is kept.
  - The signs of life start when the lines are read. A `begin` that takes over 30 seconds would count as dead, so the hosted start is kept short or gives signs of its own.
- **P5:** whether a harness writes a long JSON object well as one text field; whether `answer` should also take an object.
- **When `feat/freestyle` comes in:** run the tests of P2.6. The texts of the tools need no change; the limit of 6 hours and the pinned base become more important, because a correction then holds changes only.

## Risks and edge cases

- **Two harness sessions work on the same storyboard with the same fields** and share the three rounds. The result is still checked, but one of them can get the note for the other's answer. Accepted.
- **A lost reply after the last answer.** When the harness sends the same answer again, it gets the same reply. Only after a restart of the server, or after 6 hours, a second equal version is kept. The reply is the one of that time, also when the versions were deleted since.
- **The dev server restarts** in a run of our server's model: the run is lost with the answers it paid for, as in the studio today.
- **The own model works while our server's run works.** Both are kept, one after the other. The queue of the store keeps them apart.
- **An error of `versionsFullError` or the kind of the base** is checked in `run-target.ts` and in the route. The sentences differ slightly; the tool's comes first.
- **Making the request again at each call** costs one more planning of the run, about as long as the estimate on the studio page. If P2.7 finds a call over 5 seconds, note it for P5.
- **Model name:** `model` is kept as the harness gives it, and the review page shows it. It is text of at most 80 characters and is not trusted.
- **Codex** counts its limit in its own way and per version. The size of a part is one constant, so P5 can change it.

## Deviations from the master plan

1. **The route file is changed, by one field.** The master plan (decision 2) and ADR-027 say that it is not. The answer of a run `prompt` gets `messages`. It is additive, and it merges with `feat/freestyle` without a conflict.
2. **A part has at most 30,000 characters, not 40,000**, because of the 10,000 tokens Codex keeps of a tool answer. For the same reason a page of `get_storyboard` (P1) goes from 40,000 to 24,000 characters of text.
3. **Steps:** `get_version` is P2.3 and the three generation tools are P2.4 (exchanged, so that `get_version` can be built beside the runs). P2.5 is split into the request (P2.5) and the answer (P2.6, with the instructions). The old P2.6 is P2.7, with the docs.
4. **P4 gets one more table** (or one table for both), for the earlier answers of the harness's own model.

Differences from the spec, written into it in P2.7:

- `get_version` also takes `editionId` (it is needed with several variants and no `versionId`) and `fromScene`; approved frames are marked at the frame.
- `submit_own_model_answer` refuses an answer when the storyboard changed since the request was read. The spec only says that the answer is checked against the storyboard as it is.
- "The kept scenes leave no room for their notes and approvals" is not refused for the own model: the route checks it only before a paid run. The first notes that fit are copied, and all stay on the base version.
- `get_generation` knows only the last run of a storyboard.

## Check by hand (2026-12-29)

An agent that knew only the address of the dev server made `answer-in-one-hour-437d92` over JSON-RPC (`claude -p` is not logged in here): three scenes, key frames by itself with one correction (v1), scene 2 drawn anew (v2), and the estimate. 18 calls, no errors, no paid run. *Review* shows all nine frames, *Compare* shows scenes 1 and 3 as the same. The real Claude Code and Codex are still to be tried (P5).

Changed after it: `baseVersionId` does not take `null` any more (it never gave another result), and five texts: what the person asked for counts, chosen scenes are drawn anew and their earlier pictures are not shown, the states of a scene, the one mode of an estimate with `sceneIds`.

Left for later:

- **P3:** "larger" is a change of a picture that is there. The way for it is a note and mode `update`; the texts must send the model there and not to `sceneIds`.
- **P5, the guide that the studio's model gets too:** the box of a connector in `states` is not explained; `countFrom` has no example; the label of a `shape` is stretched when its form changes; the sizes that are advice and the ones that are checked look alike; an element whose words change is left out of `keeps` without a word; three ids for one scene in a request for chosen scenes.
- **P5, to weigh:** the guide is sent again for each request of chosen scenes (57,000 of 69,000 characters); a picture of the result for the model; a link that names the version; dollars beside credits.

## Review

### Round 1 (2026-12-29, Opus, `origin/dev..758cc158`): one blocking, eight nits, no plan finding

| # | Finding | Decision |
|---|---|---|
| 1 | **Blocking.** The refusal "The storyboard has changed" is passed by sending the same call again: the entry is removed, so the next call counts as the first. The same for a later part. | Fix: the entry stays, only part 1 replaces it. `CHANGED` says "from part 1" |
| 2 | A pinned base that cannot be used any more (none, and there is a version by now; or deleted) gives a refusal without a way on | Fix: answer with `CHANGED` |
| 3 | An answer on a pinned base that is not the current version drops the newer scenes, and the reply does not say so | Fix: the reply names the base and says that later changes are not in it |
| 4 | After a lost reply the same good answer comes back as faulty, or is kept twice | Fix: the entry keeps the hash of the last answer with its reply; the same answer gets the same reply |
| 5 | "then start again" invites a second paid run without a question | Fix: "Ask the person before you start again." |
| 6 | `start_generation` is announced with `openWorldHint: false` | Fix: `true` for it alone |
| 7 | The 6 hours count only on `write` | Fix: on `read` too |
| 8 | Two sentences of the spec are not true (lines 371 and 470) | Fix |
| 9 | Credits are rounded once for the sum, the bill rounds each answer | Spec: "about" |

- [x] P2.fix: 1 to 9 as decided.

For P4: `get_generation` does not check that the person may open the storyboard, and the memory stores do not know the workspace. The database stores bring both.

### Round 2 (2026-12-29, Opus, `758cc158..34ff7843`): no blocking, four nits, all fixed

All nine findings of round 1 are fixed. Nits: a refused answer gets in when the call names the same run with other fields (the sentence and the spec now say "with the same fields"; accepted); the note about the base was false when the current version is older ("What only v2 holds is not in it."); the reply named a base when the kept version has none; a later part read after the end deleted the kept reply. The full run hit the 5 seconds of `generation-way.test.ts` under load: it has 20 seconds now.
