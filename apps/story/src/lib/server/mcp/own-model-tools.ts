import { z } from 'zod';
import type { EditionView } from '@/lib/server/storyboards';
import { createQueue } from '@/lib/server/queue';
import { agentPrompt, type AgentRequest } from './agent-call';
import { RUN_FIELDS, runMode } from './fields';
import { openForTool } from './open-storyboard';
import { requestHash, requestParts, requestText } from './own-request';
import { ownRoundStore, roundsKey, type OwnRounds } from './own-rounds';
import { runTarget, type RunAsk } from './run-target';
import { studioTool, TextAnswer, ToolError, type StudioTool } from './tool';

/** Pictures by the harness's own model: our server gives the request and calls no model (ADR-027). */

const CHANGED = 'The storyboard has changed since you read the request. Call get_own_model_request again and write a new answer.';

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

export const OWN_MODEL_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'get_own_model_request',
    title: 'Get the request for your own model',
    description:
      'This is how pictures are made by default: you write them yourself, without credits. Gives the guide and the request, in parts; read every part before you write. Then send your JSON object with submit_own_model_answer. mode key-frames makes a storyboard of key frames, animated a draft with all moves. sceneIds makes only these scenes and keeps the others of the base version. One request makes at most 12 scenes.',
    access: 'read',
    input: z.strictObject({
      ...RUN_FIELDS,
      mode: runMode,
      part: z.number().int().min(1).optional().describe('Which part to read. Left out: the first, which starts again without earlier answers'),
    }),
    run: ({ part = 1, ...ask }) => getOwnModelRequest(ask, part),
  }),
];
