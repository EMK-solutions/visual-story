import { z } from 'zod';
import { MAX_ROUNDS } from '@/lib/server/agent-rounds';
import type { EditionView } from '@/lib/server/storyboards';
import { createQueue } from '@/lib/server/queue';
import { agentPrompt, checkOwnAnswers, type AgentRequest } from './agent-call';
import { linkEdition, studioLink } from './answers';
import { RUN_FIELDS, runMode } from './fields';
import { outcomeAnswer } from './generation-answers';
import { openForTool } from './open-storyboard';
import { requestHash, requestParts, requestText } from './own-request';
import { ownRoundStore, roundsKey, type OwnRounds } from './own-rounds';
import { runTarget, type RunAsk } from './run-target';
import { studioTool, TextAnswer, ToolError, type StudioTool } from './tool';

/** Pictures by the harness's own model: our server gives the request and calls no model (ADR-027). */

const CHANGED = 'The storyboard has changed since you read the request. Call get_own_model_request again and write a new answer.';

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
  return { view, request, text, hash: requestHash(text) };
}

/** The ask on the base its request was made for, whatever version is current by now. */
const pinned = (ask: RunAsk, rounds: OwnRounds | null): RunAsk => (rounds?.basedOn === undefined ? ask : { ...ask, baseVersionId: rounds.basedOn });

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
  return queue(key, async () => {
    const store = ownRoundStore();
    // Part 1 starts again, on the version that is current now.
    const before = part === 1 ? null : await store.read(key);
    const { request, text, hash } = await ownRequest(pinned(ask, before));
    if (before !== null && before.requestHash !== hash) {
      await store.remove(key);
      throw new ToolError(CHANGED);
    }
    const parts = requestParts(text);
    if (part > parts.length) throw new ToolError(`The request has ${parts.length} ${parts.length === 1 ? 'part' : 'parts'}.`);
    await store.write(key, { requestHash: hash, basedOn: request.basedOn, answers: before?.answers ?? [], usedAt: Date.now() });
    return partAnswer(parts, part);
  });
}

/** The answers with a new one. One that is sent twice in a row counts once: a harness repeats a call whose reply got lost. */
const withAnswer = (answers: readonly string[], answer: string): string[] => (answers.at(-1) === answer ? [...answers] : [...answers, answer]);

async function submitOwnModelAnswer(ask: RunAsk, answer: string, model: string, origin: string): Promise<object> {
  const { storyboardId } = ask;
  const { editionId } = await openForTool(storyboardId, ask.editionId, ask.baseVersionId ?? undefined);
  const key = roundsKey(ask, editionId);
  return queue(key, async () => {
    const store = ownRoundStore();
    const before = await store.read(key);
    const { view, request, hash } = await ownRequest(pinned(ask, before));
    if (before !== null && before.requestHash !== hash) {
      await store.remove(key);
      throw new ToolError(CHANGED);
    }
    const answers = withAnswer(before?.answers ?? [], answer);
    // When this throws, the entry stays as it was, so the same answer can be sent again.
    const round = await checkOwnAnswers(request, answers, model);
    if (!round.isDone) {
      await store.write(key, { requestHash: hash, basedOn: request.basedOn, answers, usedAt: Date.now() });
      return { storyboardId, state: 'correct it', answer: round.number, most: MAX_ROUNDS, faults: round.faults, next: round.next };
    }
    await store.remove(key);
    const { outcome } = round;
    const link = outcome.kind === 'kept' ? { link: studioLink(origin, storyboardId, 4, linkEdition(view, ask.editionId)) } : {};
    return { storyboardId, ...outcomeAnswer(outcome), ...link };
  });
}

export const OWN_MODEL_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'get_own_model_request',
    title: 'Get the request for your own model',
    description:
      'This is how pictures are made by default: you write them yourself, without credits. Gives the guide and the request, in parts; read every part before you write. Then send your JSON object with submit_own_model_answer. mode key-frames makes a storyboard of key frames, animated a draft with all moves. sceneIds draws only these scenes, anew: the request does not show you their earlier pictures. The other scenes of the base version are kept. One request makes at most 12 scenes.',
    access: 'read',
    input: z.strictObject({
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
    input: z.strictObject({
      ...RUN_FIELDS,
      mode: runMode,
      answer: z.string().min(ANSWER_CHARS.min).max(ANSWER_CHARS.max).describe('The JSON object you wrote, as text'),
      model: z.string().trim().min(1).max(MODEL_NAME_CHARS).describe('The name of your model; the studio shows it at the version'),
    }),
    run: ({ answer, model, ...ask }, { origin }) => submitOwnModelAnswer(ask, answer, model, origin),
  }),
];
