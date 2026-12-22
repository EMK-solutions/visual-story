# P3 — Progress

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

A run takes one to five minutes, and the page shows only one clock. After this phase it shows each finished answer, the correction under way and the time, for *Create storyboard*, *Create animated draft* and *Update storyboard*.

- Criteria: AC-SB-003-7 and AC-SB-005-7 in [storyboard-studio.md](../../storyboard-studio.md); section 6 of [storyboard-review.md](../../storyboard-review.md); AC-SR-001-1 (the frame's size) must still hold.
- Rules: root `AGENTS.md`.
- From P1: `RoundOptions { retry? }` in `agent-rounds.ts`, and the route passes `{ retry: spec.retry }`. From P2: nothing.
- Not touched: `scripts/storyboard-round.ts`, `scripts/v3-run.ts`, `/api/v3-agent`, `/api/mixed-agent`, the result shown after a run (`Result`, `attemptLines`).

Facts checked:

- Next 16.1.6 sends the headers of a streamed response only with its first bytes (`pipe-readable.js`). Tried with `next dev --webpack`: without a first line `fetch` stays pending until the first answer; with one it returns after about 10 ms, and each later line arrives at once. The response is not compressed.
- When the page closes, Next calls `cancel` of the stream. The run went on to its end, `fetch` calls included, with no unhandled rejection.
- Both scripts send no `stream`, so they keep today's response.
- Measured on the review page at 1280 × 720: the top bar has 29 px left with the longest usual line ("Fixing 12 problems · pass 2 of 2", clock, fold button: 324 px). At 1440 × 900 it has 189 px. The frame does not move.

## Design

### The lines (`apps/story/src/lib/run-lines.ts`, new, client-safe)

The response is NDJSON: one JSON object per line, each ended by `\n`. In this order:

```
{"type":"start"}                                             at once
{"type":"answer","number":1,"most":3,"faults":3}             after each checked answer
{"type":"result","result":{ …today's response body… }}       last, or
{"type":"error","status":502,"error":"…"}                    last
```

```ts
export const RUN_LINES_TYPE = 'application/x-ndjson';
/** One checked answer of a run: `faults` is the number of faults, `most` how many answers a run may take. */
export interface RunAnswer { number: number; most: number; faults: number }
export const runLineSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('answer'), number: z.number().int().min(1), most: z.number().int().min(1), faults: z.number().int().min(0) }),
  z.object({ type: z.literal('result'), result: z.unknown() }),
  z.object({ type: z.literal('error'), status: z.number().int(), error: z.string() }),
]);
export type RunLine = z.infer<typeof runLineSchema>;
```

- `start` makes the headers go out, so the page can tell "the app is not there" from "the connection broke during the run".
- The HTTP status is 200 once the stream has started. `status` in an `error` line is the one the plain response would have had.
- Headers: `content-type: application/x-ndjson; charset=utf-8`, `cache-control: no-store, no-transform`.

### Server

```ts
// agent-rounds.ts
/** Told of each checked answer, `round` from 1. Must not throw. */
export type OnRound = (report: RoundReport, round: number) => void;
export interface ChatRoundOptions extends RoundOptions { onRound?: OnRound }   // chatRoundsFrom only

// lib/server/run-stream.ts (new)
/** The run as lines. It is not stopped when the page goes away. */
export function streamRun(run: (onRound: OnRound) => Promise<Response>): Response;
```

`streamRun` builds a `ReadableStream`: `start` sends the `start` line and starts the run without waiting for it; `cancel` marks the stream closed. One `send(line)` writes: it does nothing once closed, and a throwing `enqueue` marks it closed. When `run` resolves, its body is read: `ok` → `result`, else → `error` with its status and `error` text. When `run` rejects → `error`, 500, `The storyboard could not be made.` Then the stream is closed, with the same guard.

Route: the body schema gets `stream: z.boolean().default(false)`. `shapeError`: `stream` with a run other than `model` → 400 `Only run "model" takes "stream".` `askModel(spec, isStreamed)`:

1. `chooseModel` and `createChat`, with today's error responses. Everything up to here answers as plain JSON with its status, also with `stream: true`.
2. The rest (the rounds, the report, `respond`) moves into one function `(onRound?) => Promise<Response>`. Without `stream` it is called and returned as it is; with it, it goes to `streamRun`.

`started` is taken before `createChat`, as today.

### Client

```ts
// components/create/read-run.ts (new)
export const RUN_LOST = 'The connection to the app was lost during the run. A new version may still come. Wait a few minutes, then reload the page to see it, before you change anything or start again.';
/** The result of a run's lines, unchecked. Throws the text of an `error` line, RUN_LOST when the lines stop before the result. */
export function readRun(body: ReadableStream<Uint8Array>, onAnswer: (answer: RunAnswer) => void): Promise<unknown>;

// studio-api.ts
createVersion(id, mode, onAnswer?: (answer: RunAnswer) => void)
updateVersion(id, basedOn, onAnswer?: (answer: RunAnswer) => void)
```

- `readRun` decodes with one `TextDecoder` and `{ stream: true }` (a character may be split over two chunks), splits at `\n`, keeps the rest for the next chunk, and skips empty lines. It returns at the `result` line and cancels the reader, ignoring its error. Only errors of `reader.read()` and an end without a result (also with half a line left) are `RUN_LOST`.
- A complete line that is no JSON or does not fit `runLineSchema` → `The answer of the run could not be read.` (today's text).
- `askAgent` always sends `stream: true`. A response whose `content-type` starts with `RUN_LINES_TYPE` goes to `readRun`; any other goes through `json()` as today, which throws the route's sentence. Both results are checked with `createResponseSchema`.
- A rejected `fetch` stays `No connection to the app. Nothing was made.`

Why "reload … before you change anything": the open page does not know the new version, and its next save would drop the approvals the server gave to it.

State in `use-create-run.ts`:

```ts
/** `endedAt`: when it reached the page (`Date.now()`). */
export interface FinishedAnswer extends RunAnswer { endedAt: number }
| { kind: 'asking'; mode: AgentMode; startedAt: number; answers: readonly FinishedAnswer[] }
```

A new answer makes a new state object, and only while the state is `asking`.

### Clocks

All times come from the page's one clock, `useElapsed(startedAt)`, in whole seconds since the start. A step ends at `floor((endedAt - startedAt) / 1000)`; its time is that minus the end of the step before; the current step has `total` minus the last end. So the steps always add up to the total, and a finished step keeps the number it last showed. `total` is never below the last end (the tick can be up to a second behind). The server's seconds are not sent; *Kept as version v3 · 53 s* after the run is still the server's and may differ by a second or two.

### Words (`components/create/run-view.ts`, new, pure)

```ts
export type AskingState = Extract<CreateRunState, { kind: 'asking' }>;
export interface RunStep { words: string; seconds: number }
export interface RunView { finished: readonly RunStep[]; now: RunStep; total: number }
/** `elapsed`: whole seconds since the start. */
export function runView(state: AskingState, elapsed: number): RunView;
```

| Moment | `key-frames` | `animated` | `update` |
|---|---|---|---|
| First answer being written | `Writing the storyboard` | `Writing the animated draft` | `Writing the changes` |
| First answer finished | `Storyboard written` | `Animated draft written` | `Changes written` |

| Moment, all three (`passes` = `most` - 1) | Words |
|---|---|
| Answer *k* had faults and is not the last | `Fixing 1 problem · pass 1 of 2`, `Fixing 3 problems · pass 1 of 2` |
| Pass finished, nothing left | `Problems fixed` |
| Pass finished, some left (also the last pass) | `Pass 1 of 2 done · 1 problem left`, `Pass 2 of 2 done · 4 problems left` |
| After an answer without faults, or the last one | `Finishing` (a moment, while the version is saved) |
| Saving before the run | `Saving your changes…` (as today) |

A stopped update is an answer without faults: `Changes written`, `Finishing`, then today's box with each note and its reason. When the run ends the steps go, and what shows today shows.

### What the author sees

Step 3, in place of today's text and its list of scenes:

```
✓ Storyboard written                        0:41
⟳ Fixing 3 problems · pass 1 of 2           0:12 (about 0:30)
Total 0:53
```

- The estimate of one answer stands behind the clock of the current step, in today's words. An update, and a create seen from step 4, has none, as today. `Finishing` has none.
- `Total` shows from the first finished answer on; before that it would repeat the clock.

Step 4:

```
… Compare  [⟳ Fixing 3 problems · pass 1 of 2  0:12 ▴]
           ┌──────────────────────────────────────────┐
           │ ✓ Changes written                   0:41 │
           │ Total                               0:53 │
           └──────────────────────────────────────────┘
```

- The current step is in the bar, the finished ones and the total in the box below. The box and its fold button come with the first finished answer, so a run with one answer covers nothing.
- The box lies over the page (`absolute`, like `TopBarMenu`, below open menus), so nothing moves. It covers the tabs of the panel, about 65 to 90 px, until it is folded or the run ends. It is open at each new run, and stays folded for the rest of the run once folded.
- The fold button is a plain button in the tab order: `aria-expanded`, `aria-controls`, name `Steps of the run`. *Esc* and the page's keys do nothing new.

Both:

- Only the words of the current step are in a live region (`role="status"`), one element that stays in place while its words change, from saving to the end. Clocks, estimate, finished steps and total are outside.
- The spinner is a ring, `aria-hidden`, `animate-spin motion-reduce:animate-none`.

## Steps

P3.1 and P3.2 share only `lib/run-lines.ts`. To run them in parallel, commit that file first, as designed above (it belongs to P3.1); then each works in its own worktree. One after the other is as good. P3.3 needs P3.2.

### [x] P3.1 The route sends the steps

- Files:
  - `apps/story/src/lib/run-lines.ts` (create): as designed
  - `apps/story/src/lib/server/agent-rounds.ts` (change): `OnRound`, `ChatRoundOptions`; `chatRoundsFrom` calls it after each checked answer, the last one too. `answerRounds` keeps `RoundOptions`
  - `apps/story/src/lib/server/run-stream.ts` (create): `streamRun`; `most` is `MAX_ROUNDS`
  - `apps/story/src/app/api/storyboard-agent/route.ts` (change): `stream`, its shape error, `askModel` in two parts; the header comment names it
- Tests:
  - `lib/server/__tests__/agent-rounds.test.ts`: `onRound` gets each report and its number, in order, before the next question is asked
  - `lib/server/__tests__/run-stream.test.ts` (create): the lines of a run with two rounds and an `ok` response; a 409 response → `error` with 409; a rejected run → 500 and the fixed sentence, not the reason; `cancel` after the first line, then the run goes on: it ends, nothing throws, `onRound` can still be called; headers and status
  - `app/api/storyboard-agent/__tests__/stream.test.ts` (create; mocks as in `update.test.ts`):
    - a create with a faulty then a good answer: `start`, `answer` 1, `answer` 2, `result`, in this order; `start` and `answer` 1 can be read while the second answer is still held back
    - the same run without `stream` gives `application/json` and a body equal to `result` (without `seconds`)
    - an update: the `result` has `basedOn` and `notApplied`; a stopped update has one `answer` line with 0 faults and `saved: null`
    - a `ModelError` on the second question: last line `error`, 502, its message; HTTP status 200
    - the store is full only when saving: last line `error`, 409
    - the page closes after the first answer (cancel the reader, then let the second answer come): `addVersion` is called once with the version
    - plain JSON with its status in spite of `stream: true`: 400 no notes, 404 no storyboard, 409 full before the run, 500 guide, a missing key (`resolveChoice` gives null), a `createChat` that throws a `ModelError`
    - `stream: true` with run `prompt` or `answers` → 400
- Docs: in P3.3
- Acceptance: `pnpm --filter @visual-flow/story test`, `typecheck` and `lint` pass; the existing cases of `route.test.ts` and `update.test.ts` are unchanged
- Parallel: yes, with P3.2 (see above)

### [x] P3.2 The page reads the steps

- Files:
  - `apps/story/src/components/create/read-run.ts` (create): as designed
  - `apps/story/src/components/create/studio-api.ts` (change): `askAgent`, `createVersion`, `updateVersion`
  - `apps/story/src/components/create/use-create-run.ts` (change): `FinishedAnswer`, `answers`, starting as `[]`
- Tests:
  - `components/create/__tests__/read-run.test.ts` (create): all lines in one chunk; a line split over two chunks; every byte its own chunk, with `ü`, `–` and `✓` in the result; an empty line; the stream ends after an `answer` line, and in the middle of a line → `RUN_LOST`; the stream errors → `RUN_LOST`; an `error` line → its text; a line that is no JSON, and one of an unknown type → the text above; it returns at `result` though the stream stays open, and cancels it
  - `fake-api.ts`: `runResponse(lines, status?)`, a response with these lines and the right `content-type`, and one whose lines the test sends one by one
  - `studio-api.test.ts`: the sent bodies now have `stream: true`; a run in lines gives the parsed response and calls `onAnswer` for each answer; a 409 as plain JSON throws the route's sentence; a `result` that does not fit throws today's text
  - `use-create-run.test.ts` (create): `answers` grows with the time of each; an answer after the unmount sets nothing; a broken stream → `failed` with `RUN_LOST`, no version kept
  - Exact bodies in `create-step.test.ts` and `update-run.test.ts` get `stream: true`. The states `{ kind: 'asking', … }` in the tests get `answers: []` (`board-review`, `note-editor`, `review-notes`, `review-panel`, `run-status`, `scene-menu`, `use-open-note`). Fakes that answer with plain JSON stay
- Docs: in P3.3
- Acceptance: tests, typecheck and lint of the story app pass. The page looks as before. It needs P3.1 to run: the route of today refuses `stream`
- Parallel: yes, with P3.1 (see above)

### [x] P3.3 The steps on the page

- Files, all in `apps/story/src/components/create/`:
  - `run-view.ts` (create): as designed
  - `RunNow.tsx` (create): spinner, words (`role="status"`), clock with `(about 0:30)`; a fragment of `span`s, the parent lays them out. Props `{ words: string; seconds: number | null; estimateSeconds?: number | null }`; `null` seconds: no clock
  - `RunSteps.tsx` (create): the finished steps (`<ul aria-label="Finished steps">`, `✓` hidden from screen readers) and the total. Props `{ view: RunView; children?: ReactNode }`; `children` stands between the two. Without a finished step it shows only `children`, which stay the same elements when the first step is finished
  - `CreateProgress.tsx` (change): one part for `saving` and `asking`: `RunSteps` with `RunNow` as its child. The box is `role="group"` while saving and asking, `role="status"` after, name *Progress* both times (else each second is read out). `sceneTitles`, `Asking` and `MODE_WORDS` go
  - `CreateStep.tsx`, `RunProgress.tsx` (change): without `sceneTitles`
  - `RunStatus.tsx` (change): the chip with `RunNow`, the fold button and the box with `RunSteps`. The chip keeps taking the focus from the body. The box: `absolute top-full right-0 z-20 mt-1 w-max max-w-[calc(100vw-2rem)]`, looks as the box of `TopBarMenu`
- Tests:
  - `run-view.test.ts` (create): every row of the two word tables; one and several problems; times add up to the total, also when `elapsed` is a second behind the last answer
  - `create-progress.test.ts`: first answer with estimate and no total; one finished step with the current one and the total; no scene names; the words of the only live region change, the clock is not in it, and it is the same element before and after the first answer
  - `run-status.test.ts`: the new words per mode; no fold button before the first finished answer; then open; folding with Enter; it stays folded when the next answer comes; focus stays on the chip; the box is outside the live region
  - `create-step.test.ts`: *counts the wait, lists the scenes…* becomes the list with its estimate; a run in lines from the first answer to step 4
  - `update-run.test.ts`: the new words in place of *Updating the storyboard…*; one run in lines: two answers show in the bar and the box, notes stay locked, then the version is kept; the stream breaks → the alert has `RUN_LOST` and v1 stays
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: the route's row (`stream`, the four lines, errors before and after the start, a closed page); *During* in step 3; the sentence "Planned … (not built)" of step 4 without P3; AC-SB-003-7 and AC-SB-005-7 with their tests, without **Open**; the code table (`run-lines.ts`, `run-stream.ts`, `read-run.ts`, `run-view.ts`, `RunNow`, `RunSteps`)
  - `docs/product-modules/story/storyboard-review.md`: section 6, point 2, says what the bar and the box show, and the "Planned, not built" part of P3 goes; the row *Update* of the code table
  - The Feature map in `AGENTS.md` follows in P4.3
- Acceptance: `pnpm check` passes. Not committed yet: P3.4 comes first
- Parallel: no

### [x] P3.4 Preview, then the commit of P3.3

No paid call and no code in the repository: a small server outside it plays the local model (Ollama), so the real route, the stream and the store are used.

- Set up:
  1. Copy `apps/story/storyboards/sb-round-1-hiring-steps-24d229` to `su-preview-000001` beside it. In its `storyboard.json`: `id`, `currentVersionId: "v1"`, `settings.model: { "provider": "ollama", "model": "qwen3.5:9b" }`.
  2. In the scratch folder, a Node script of about 25 lines on port 11999. `GET /api/tags` → `{ "models": [{ "name": "qwen3.5:9b" }] }`. `POST /api/chat` answers after 12 s with `{ "message": { "content": <text> } }`. It is an update when `messages[3]` starts with "Update the storyboard of your answer above". The number of the answer is the count of `assistant` messages, for an update one less, plus 1. Texts: first `{"elements":[{},{}]}`; second `{}` for an update, `v1.answer.json` with the `hint` of its second snapshot left out for a create; third `v2.answer.json` for an update, `v1.answer.json` for a create.
  3. Start the story app from the worktree on a free port (`next dev -p 3011 --webpack`) with `OLLAMA_URL=http://localhost:11999` and `STORY_ENV_FILE=none`, and without provider keys in the shell. So no key is loaded, and no paid call can happen.
- Check at 1440 × 900 and 1280 × 720. One run takes about 40 s:
  - Step 4, *Update storyboard* on v1: the words of each step, the box after the first answer, folding and unfolding by mouse and by keys, then the new version with its *Update* tab. The top bar stays one row, and the frame has the same place and size before, during and after the box opens (measure: 880 × 495 and 720 × 405).
  - Step 3, *Create storyboard*: the list; a second run also shows the estimate, from the first one.
  - Close the tab after the first answer; a minute later the storyboard has one version more.
  - Stop the app during a run: the message `RUN_LOST`.
  - With reduced motion emulated the ring stands still.
- Screenshots to the user: step 3 and step 4 during the second pass, step 4 folded, at both sizes. Changes the user asks for go into P3.3 before its commit.
- Afterwards: delete the copy and the script, stop both servers (only these). `git status` shows only the files of P3.3; then commit it.
- Tests, docs: none
- Parallel: no

## Risks and edge cases

- **A version that is not the current one**, updated at 1280 px: its label is about 80 px longer, so the top bar may take a second row during a correction. Rare, and it goes with the run. P3.4 looks at it.
- **The app restarts during a run** (a code change in dev): the run is lost, as today. `RUN_LOST` says "may".
- **Leaving step 4 and coming back** opens a folded box again. The steps are kept: the state lives in `StudioWorkspace`.
- **"left"** in *2 problems left* counts the faults of that answer; some can be new.
- **After the run** the box still says "faults" (*Answer 1: 2 faults, asked again*). Out of scope.

## Deviations from the master plan

Small points inside the steps, for the lead to confirm:

1. A `start` line before the first answer: without it the headers wait for the first answer, and a broken connection would read "Nothing was made".
2. Step 4: the box holds the finished steps and the total, not the current step again, and comes with the first finished answer.
3. One clock for the total; the time of each step is worked out from it, so they always add up. The lines carry no seconds.
4. P3.3 is committed after the preview (P3.4), as the master plan asks; P3.4 has no commit of its own.

## Review

### Round 1 (2026-12-22)

No blocking finding. Nits:

| Finding | What was done |
|---|---|
| Between about 1200 and 1250 px of window width the longer words take the top bar to a second row, so the frame moves 19 px down during a correction | Left: the sizes of the review page (1440 and 1280) are fine. The spec says so now |
| The focus goes to the page when the run ends while the fold button has it | Left, as the chip already did |
| A test's assertion after the unmount could not fail | Test renamed to what it proves, assertion dropped |
| The studio spec said "asks again, at most three times" | "at most twice" |
| A double blank line in `CreateStep.tsx` | Removed |
