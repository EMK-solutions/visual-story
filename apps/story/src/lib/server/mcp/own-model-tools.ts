import { z } from 'zod';
import { MAX_ROUNDS } from '@/lib/server/agent-rounds';
import type { EditionView } from '@/lib/server/storyboards';
import { createQueue } from '@/lib/server/queue';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { agentPrompt, checkOwnAnswers, type AgentRequest, type RunOutcome } from './agent-call';
import { linkEdition, studioLink } from './answers';
import { RUN_FIELDS, runInput, runMode } from './fields';
import { outcomeAnswer } from './generation-answers';
import { openForTool } from './open-storyboard';
import { requestParts, requestText, textHash } from './own-request';
import { ownRoundStore, roundsKey, type HeldRounds, type OpenRounds, type OwnRoundKey, type OwnRounds, type OwnRoundStore } from './own-rounds';
import { runTarget, type RunAsk } from './run-target';
import { scriptBehindOf } from './script-behind';
import { studioTool, TextAnswer, ToolError, type StudioTool } from './tool';

/** Pictures by the harness's own model: our server gives the request and calls no model (ADR-027). */

const CHANGED = 'The storyboard has changed since you read the request. Call get_own_model_request again from part 1, with the same fields, and write a new answer.';
const OVERTAKEN = 'Another call with the same fields was just being handled. Send it again.';

const ANSWER_CHARS = { min: 2, max: 400_000 } as const;
const MODEL_NAME_CHARS = 80;

/** The changes of one key, one after the other. Not the name of the store: both keep a map on `globalThis`. */
const queue = createQueue('visualstory.own-model-round-queues');

interface OwnRequest {
  view: EditionView;
  request: AgentRequest;
  text: string;
  hash: string;
}

/** The request as the storyboard is now. */
async function ownRequest(ask: RunAsk): Promise<OwnRequest> {
  const { view, request } = await runTarget(ask);
  const text = requestText(await agentPrompt(request));
  return { view, request, text, hash: textHash(text) };
}

/** The ask on the base its request was made for, whatever version is current by now. */
const pinned = (ask: RunAsk, rounds: OpenRounds | null): RunAsk => (rounds?.basedOn === undefined ? ask : { ...ask, baseVersionId: rounds.basedOn });

/** The rounds that still take answers: a run that has ended is no part of the next one. */
const openRounds = (rounds: OwnRounds | null): OpenRounds | null => (rounds?.state === 'open' ? rounds : null);

/** Whether a request on this base can still be made: a first run only without versions, any other while its base is there. */
function isBaseThere({ versions }: Pick<StoryboardDoc, 'versions'>, basedOn: OpenRounds['basedOn']): boolean {
  if (basedOn === undefined) return true;
  return basedOn === null ? versions.length === 0 : versions.some(({ id }) => id === basedOn);
}

/**
 * The request of a run that may have begun before. Throws `CHANGED` when it is not the one the model read. The caller keeps
 * the entry then: without it the same call, sent again, would count as the first one and pass.
 */
async function requestOfRun(ask: RunAsk, editionId: string, before: OpenRounds | null): Promise<OwnRequest> {
  if (before === null) return ownRequest(ask);
  const { doc } = await openForTool(ask.storyboardId, editionId);
  if (!isBaseThere(doc, before.basedOn)) throw new ToolError(CHANGED);
  const made = await ownRequest(pinned(ask, before));
  if (made.hash !== before.requestHash) throw new ToolError(CHANGED);
  return made;
}

/** Writes rounds that go on. Throws when another server was faster: its entry may hold an answer that this call has not seen. */
async function writeOpen(store: OwnRoundStore, key: OwnRoundKey, rounds: OpenRounds, held: HeldRounds | null): Promise<void> {
  if (!(await store.write(key, rounds, held))) throw new ToolError(OVERTAKEN);
}

/**
 * Keeps the entry of a request that is being read. A harness may ask for the later parts all at once, on several servers:
 * then only one of the writes counts, which is no fault as long as the entry still holds the same request.
 */
async function keepOpen(store: OwnRoundStore, key: OwnRoundKey, rounds: OpenRounds, held: HeldRounds | null, part: number): Promise<void> {
  if (await store.write(key, rounds, held)) return;
  const now = part === 1 ? null : openRounds((await store.read(key))?.rounds ?? null);
  if (now?.requestHash !== rounds.requestHash) throw new ToolError(OVERTAKEN);
}

/** Writes the end of a run. Never throws: a version may be kept by now, and after an error the harness would send the answer again. */
async function writeEnd(store: OwnRoundStore, key: OwnRoundKey, reply: object, answerHash: string, held: HeldRounds | null): Promise<void> {
  try {
    const isWritten = await store.write(key, { state: 'ended', answerHash, reply, usedAt: Date.now() }, held);
    if (!isWritten) console.error('mcp: the end of the rounds was not written, another server was faster');
  } catch (error) {
    console.error('mcp: the end of the rounds was not written', error);
  }
}

function partAnswer(parts: readonly string[], part: number): TextAnswer {
  const place = `part ${part} of ${parts.length}`;
  return new TextAnswer(
    [
      `Part ${part} of ${parts.length} of the request. Read all parts, in order, before you write. They join without anything in between.`,
      '',
      `----- ${place} -----`,
      parts[part - 1],
      `----- end of ${place} -----`,
      part < parts.length ? `Next: call get_own_model_request again with part ${part + 1} and the same fields.` : 'This was the last part. Now write the answer.',
    ].join('\n'),
  );
}

async function getOwnModelRequest(ask: RunAsk, part: number): Promise<TextAnswer> {
  const { editionId } = await openForTool(ask.storyboardId, ask.editionId, ask.baseVersionId ?? undefined);
  const key = roundsKey(ask, editionId);
  return queue(key.text, async () => {
    const store = ownRoundStore();
    const held = await store.read(key);
    // Part 1 starts again, on the version that is current now, and replaces what is there.
    const stored = part === 1 ? null : (held?.rounds ?? null);
    const before = openRounds(stored);
    const { request, text, hash } = await requestOfRun(ask, editionId, before);
    const parts = requestParts(text);
    if (part > parts.length) throw new ToolError(`The request has ${parts.length} ${parts.length === 1 ? 'part' : 'parts'}.`);
    // After the end only part 1 starts again: the reply to the last answer is kept for a harness that lost it.
    if (stored?.state !== 'ended') {
      await keepOpen(store, key, { state: 'open', requestHash: hash, basedOn: request.basedOn, answers: before?.answers ?? [], usedAt: Date.now() }, held, part);
    }
    return partAnswer(parts, part);
  });
}

/** The answers with a new one. One that is sent twice in a row counts once: a harness repeats a call whose reply got lost. */
const withAnswer = (answers: readonly string[], answer: string): string[] => (answers.at(-1) === answer ? [...answers] : [...answers, answer]);

/** Says it when the kept version was built on another one than the current one. `view`: the storyboard before it was kept. */
function basedOnNote({ doc }: EditionView, basedOn: string | undefined): object {
  const current = doc.currentVersionId;
  if (basedOn === undefined || current === null || basedOn === current) return {};
  return { basedOn, note: `Built on ${basedOn}, not on ${current}, which was current. What only ${current} holds is not in it.` };
}

/** The reply to the last answer of a run. */
async function endReply(ask: RunAsk, { view }: OwnRequest, outcome: RunOutcome, origin: string): Promise<object> {
  const { storyboardId, editionId } = ask;
  const behind = ask.mode === 'update' && outcome.kind === 'kept' ? await scriptBehindOf(view.doc, outcome.versionId) : {};
  const more = outcome.kind === 'kept' ? { ...basedOnNote(view, outcome.basedOn), link: studioLink(origin, storyboardId, 4, linkEdition(view, editionId)) } : {};
  return { storyboardId, ...outcomeAnswer(outcome, view.doc.notes, ask.mode), ...behind, ...more };
}

async function submitOwnModelAnswer(ask: RunAsk, answer: string, model: string, origin: string): Promise<object> {
  const { storyboardId } = ask;
  const { editionId } = await openForTool(storyboardId, ask.editionId, ask.baseVersionId ?? undefined);
  const key = roundsKey(ask, editionId);
  return queue(key.text, async () => {
    const store = ownRoundStore();
    const held = await store.read(key);
    const stored = held?.rounds ?? null;
    const answerHash = textHash(answer);
    // The reply got lost: checked again, the answer would be kept twice or be faulty on the version it made.
    if (stored?.state === 'ended' && stored.answerHash === answerHash) return stored.reply;
    const before = openRounds(stored);
    const made = await requestOfRun(ask, editionId, before);
    const { request, hash } = made;
    const answers = withAnswer(before?.answers ?? [], answer);
    // When this throws, the entry stays as it was, so the same answer can be sent again.
    const round = await checkOwnAnswers(request, answers, model);
    if (!round.isDone) {
      await writeOpen(store, key, { state: 'open', requestHash: hash, basedOn: request.basedOn, answers, usedAt: Date.now() }, held);
      return { storyboardId, state: 'correct it', answer: round.number, most: MAX_ROUNDS, faults: round.faults, next: round.next };
    }
    const reply = await endReply(ask, made, round.outcome, origin);
    await writeEnd(store, key, reply, answerHash, held);
    return reply;
  });
}

export const OWN_MODEL_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'get_own_model_request',
    title: 'Get the request for your own model',
    description:
      `This is how pictures are made by default: you write them yourself, without credits. Gives the guide and the request, in parts; read every part before you write. Then send your JSON object with submit_own_model_answer. mode key-frames makes a storyboard of key frames, animated a draft with all moves, drawn anew from the script and not from the key frames of a version. sceneIds draws only these scenes, anew: the request does not show you their earlier pictures. Use it only for scenes that have no pictures yet or should be drawn anew. The other scenes of the base version are kept. One request makes at most 12 scenes. mode update carries out the notes of a version (see add_notes): the request then holds the storyboard so far. Use it to change pictures that are there, as in "draw scene 2 larger": write that with add_notes first.`,
    access: 'read',
    input: runInput({
      ...RUN_FIELDS,
      mode: runMode,
      part: z.number().int().min(1).optional().describe('Which part to read. Left out: the first, which starts again without earlier answers'),
    }),
    run: ({ part = 1, ...ask }) => getOwnModelRequest(ask, part),
  }),
  studioTool({
    name: 'submit_own_model_answer',
    title: 'Send the answer of your own model',
    description:
      'Sends the JSON object you wrote for get_own_model_request, with the same fields. The server checks it. While state is "correct it", nothing is kept: do what "next" says and send again, at most 3 answers in all. When a version was kept you get its id and the link to Review: give the person the link, and say it when faults are left.',
    access: 'change',
    input: runInput({
      ...RUN_FIELDS,
      mode: runMode,
      answer: z.string().min(ANSWER_CHARS.min).max(ANSWER_CHARS.max).describe('The JSON object you wrote, as text'),
      model: z.string().trim().min(1).max(MODEL_NAME_CHARS).describe('The name of your model; the studio shows it at the version'),
    }),
    run: ({ answer, model, ...ask }, { origin }) => submitOwnModelAnswer(ask, answer, model, origin),
  }),
];
