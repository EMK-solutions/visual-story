import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunLine } from '@/lib/run-lines';
import * as store from '@/lib/server/storyboards';
import { agentPrompt, beginModelRun, checkOwnAnswers, outcomeOfLine, runOutcomeSchema, type AgentRequest } from '../agent-call';
import { ToolError } from '../tool';
import { useTempStudio } from './mcp-client';
import { NO_HINT_ANSWER, PARCEL_ANSWER, keepParcel, makeParcelStory } from './parcel-story';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn() }));
vi.mock('@/lib/server/models', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/server/models')>()), createChat: mocks.createChat }));

const SOURCE = 'Opus 5.6';
const NOT_JSON = 'Here is your storyboard.';

useTempStudio();
beforeEach(() => {
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  mocks.chat.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 } });
});

/** A new parcel storyboard and the run that makes its key frames. */
async function parcelRun(): Promise<AgentRequest> {
  const { id } = await makeParcelStory();
  return { mode: 'key-frames', storyboardId: id, editionId: 'e1' };
}
const versionsOf = async ({ storyboardId }: AgentRequest) => (await store.readStoryboard(storyboardId))?.versions ?? [];
async function wordlessRun(): Promise<AgentRequest> {
  const { id } = await store.createStoryboard('Empty', undefined, undefined, { scenes: [{ id: 'scene-1', title: 'Start', shows: '', speech: '' }] });
  return { mode: 'key-frames', storyboardId: id, editionId: 'e1' };
}
async function linesOf(run: AsyncIterable<RunLine>): Promise<RunLine[]> {
  const lines: RunLine[] = [];
  for await (const line of run) lines.push(line);
  return lines;
}
const refusal = (run: Promise<unknown>): Promise<unknown> => run.then(() => null, (error: unknown) => error);

describe('agentPrompt', () => {
  it('gives the two turns of a create and asks no model', async () => {
    const messages = await agentPrompt(await parcelRun());
    expect(messages.map(({ role }) => role)).toEqual(['system', 'user']);
    expect(messages[1]?.content).toContain('Every order starts in our warehouse.');
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('gives the kept scenes, without the chosen one, as the third turn', async () => {
    const request = await parcelRun();
    await keepParcel(request.storyboardId);
    const messages = await agentPrompt({ ...request, basedOn: 'v1', sceneIds: ['scene-2'] });
    expect(messages.map(({ role }) => role)).toEqual(['system', 'user', 'assistant', 'user']);
    const base = JSON.parse(messages[2]?.content ?? '') as { scenes: Array<{ title: string }> };
    expect(base.scenes.map(({ title }) => title)).toEqual(['In the warehouse']);
  });

  it('refuses a script without words in the sentence of the route', async () => {
    const error = await refusal(agentPrompt(await wordlessRun()));
    expect(error).toBeInstanceOf(ToolError);
    expect(error).toMatchObject({ message: expect.stringContaining('The scene "Start" has no words to speak') });
  });

  it('says a refusal in the words of a harness', async () => {
    const request = { ...(await parcelRun()), basedOn: null, sceneIds: ['scene-9'] };
    expect(await refusal(agentPrompt(request))).toMatchObject({ message: 'One of the scenes is not in the script any more.' });
  });
});

describe('checkOwnAnswers', () => {
  it('asks for a correction after a faulty answer and keeps nothing', async () => {
    const request = await parcelRun();
    const round = await checkOwnAnswers(request, [NO_HINT_ANSWER], SOURCE);
    expect(round).toMatchObject({ isDone: false, number: 1, faults: 1, next: expect.stringContaining('Key frame "p2" has no "hint"') });
    expect(await versionsOf(request)).toEqual([]);
  });

  it('keeps a good answer after a faulty one', async () => {
    const request = await parcelRun();
    const round = await checkOwnAnswers(request, [NO_HINT_ANSWER, PARCEL_ANSWER], SOURCE);
    expect(round).toMatchObject({ isDone: true, outcome: { kind: 'kept', versionId: 'v1', answers: 2, faultsLeft: 0, faults: [], notApplied: [], costUsd: null } });
    expect((await versionsOf(request)).map(({ id }) => id)).toEqual(['v1']);
  });

  it('keeps the third faulty answer with its faults', async () => {
    const request = await parcelRun();
    const round = await checkOwnAnswers(request, [NO_HINT_ANSWER, NO_HINT_ANSWER, NO_HINT_ANSWER], SOURCE);
    expect(round).toMatchObject({ isDone: true, outcome: { kind: 'kept', answers: 3, faultsLeft: 1, faults: [expect.stringContaining('"p2"')] } });
  });

  it('says the faults of the answer that was built, not of the last one', async () => {
    const round = await checkOwnAnswers(await parcelRun(), [NOT_JSON, NO_HINT_ANSWER, NOT_JSON], SOURCE);
    expect(round).toMatchObject({ isDone: true, outcome: { kind: 'kept', answers: 3, faults: [expect.stringContaining('"p2"')] } });
  });

  it('takes text that is not JSON as a fault', async () => {
    const round = await checkOwnAnswers(await parcelRun(), [NOT_JSON], SOURCE);
    expect(round).toMatchObject({ isDone: false, number: 1, faults: 1 });
  });

  it('keeps nothing when three answers build nothing', async () => {
    const request = await parcelRun();
    const round = await checkOwnAnswers(request, [NOT_JSON, NOT_JSON, NOT_JSON], SOURCE);
    expect(round).toMatchObject({ isDone: true, outcome: { kind: 'not-kept', answers: 3, faultsLeft: 1 } });
    expect(await versionsOf(request)).toEqual([]);
  });
});

describe('beginModelRun', () => {
  it('gives the lines of the run, the last one with its version', async () => {
    mocks.chat.mockResolvedValueOnce(NO_HINT_ANSWER).mockResolvedValueOnce(PARCEL_ANSWER);
    const lines = await linesOf(await beginModelRun(await parcelRun()));
    expect(lines.map(({ type }) => type)).toEqual(['start', 'answer', 'answer', 'result']);
    const last = lines.at(-1);
    if (last?.type !== 'result') throw new Error('The run has no result');
    const outcome = outcomeOfLine(last);
    expect(outcome).toMatchObject({ kind: 'kept', versionId: 'v1', answers: 2, faultsLeft: 0 });
    expect(runOutcomeSchema.parse(outcome)).toEqual(outcome);
  });

  it('refuses without a key of a provider, and never asks', async () => {
    vi.stubEnv('OPENAI_API_KEY', '');
    const request = await parcelRun();
    await store.editStoryboard(request.storyboardId, ({ settings }) => ({ settings: { ...settings, model: { provider: 'openai', model: 'gpt-6.1-terra' } } }));
    const error = await refusal(beginModelRun(request));
    expect(error).toBeInstanceOf(ToolError);
    expect(error).toMatchObject({ message: expect.stringContaining('has no key') });
    expect(mocks.createChat).not.toHaveBeenCalled();
    expect(mocks.chat).not.toHaveBeenCalled();
  });
});

describe('outcomeOfLine', () => {
  const FAULTS = Array.from({ length: 12 }, (_, index) => `Fault ${index + 1}`);
  const notApplied = [{ noteId: 'n-1', partly: true, reason: 'Fixed.' }];
  const result = {
    done: true,
    attempts: [{ faults: FAULTS }, { faults: ['Not JSON'] }],
    projectAttempt: 1,
    costUsd: 0.04,
    seconds: 90,
    notApplied,
    saved: { version: { id: 'v3', input: { run: { warnings: Array.from({ length: 25 }, (_, index) => `Warning ${index + 1}`) } } } },
  };

  it('counts all faults and gives the first ones', () => {
    const outcome = outcomeOfLine({ type: 'result', result });
    expect(outcome).toMatchObject({ kind: 'kept', versionId: 'v3', answers: 2, faultsLeft: 12, faults: FAULTS.slice(0, 10), notApplied, costUsd: 0.04, seconds: 90 });
    expect(outcome).toHaveProperty('warnings.length', 20);
  });

  it('gives the faults of the last answer when nothing was kept', () => {
    expect(outcomeOfLine({ type: 'result', result: { ...result, saved: null } })).toEqual({ kind: 'not-kept', answers: 2, faultsLeft: 1, faults: ['Not JSON'], notApplied, costUsd: 0.04, seconds: 90 });
  });

  it('refuses a result that it cannot read, as no fault of the harness', () => {
    const read = () => outcomeOfLine({ type: 'result', result: { done: true } });
    expect(read).toThrow('could not be read');
    expect(read).not.toThrow(ToolError);
  });

  it.each([
    ['a cost', { costUsd: 0.02 }, 0.02],
    ['a cost that is not known', { costUsd: null }, null],
    ['no cost, as nothing was paid', {}, 0],
  ])('gives an error with %s', (_name, cost, costUsd) => {
    expect(outcomeOfLine({ type: 'error', status: 502, error: 'The model did not answer.', ...cost })).toEqual({ kind: 'failed', error: 'The model did not answer.', costUsd });
  });
});
