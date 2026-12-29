import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as agentRoute from '@/app/api/storyboard-agent/route';
import { LEAST_TOKEN_SECONDS, withAppPerson } from '@/lib/auth/client-token';
import * as store from '@/lib/server/storyboards';
import { ModelError } from '@/lib/server/models/types';
import * as requestMeter from '@/lib/server/usage/request-meter';
import { UsageError } from '@/lib/server/usage/usage-meter';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { GENERATION_TOOLS } from '../generation-tools';
import { RUN_TIMES, runStore } from '../generation-runs';
import { runStudioTool } from '../tool';
import { connectMcp, useTempStudio, type McpAnswer, type McpTestClient } from './mcp-client';
import { addHallScene, HALL_ANSWER, HALL_SCENE, keepParcel, makeParcelStory, NO_HINT_ANSWER, PARCEL_ANSWER } from './parcel-story';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn(), after: vi.fn() }));
vi.mock('@/lib/server/models', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/server/models')>()), createChat: mocks.createChat }));
/** Outside of a request of Next.js the real one throws. */
vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), after: mocks.after }));

const ORIGIN = 'http://localhost:3001';
const MODEL = { provider: 'openai', model: 'gpt-6.2-sol' } as const;

useTempStudio();

let mcp: McpTestClient;
let id = '';
beforeEach(async () => {
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  mocks.chat.mockReset();
  mocks.after.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1000, outputTokens: 1000, cachedInputTokens: 0 } });
  mcp = await connectMcp();
  id = (await makeParcelStory()).id;
  await store.editStoryboard(id, ({ settings }) => ({ settings: { ...settings, model: MODEL } }));
});
afterEach(() => mcp.close());

const call = (name: string, more: Record<string, unknown> = {}) => mcp.call(name, { storyboardId: id, ...more });
const start = (more: Record<string, unknown> = {}) => call('start_generation', { mode: 'key-frames', ...more });
/** The run after its end. */
const ended = (started: McpAnswer): Promise<McpAnswer> => {
  expect(started.data).toMatchObject({ storyboardId: id, state: 'working', runId: expect.stringMatching(/^run-/) });
  return call('get_generation', { runId: started.data.runId });
};
const versions = async (): Promise<readonly StoryboardVersion[]> => (await store.readStoryboard(id))?.versions ?? [];
const setSpeech = (speech: string) => store.editStoryboard(id, ({ scenes }) => ({ scenes: scenes.map((scene) => ({ ...scene, speech })) }));

/** An answer of the model that the test lets go. */
function heldAnswer(): { reply: Promise<string>; release: () => void } {
  let release = (): void => undefined;
  const reply = new Promise<string>((resolve) => {
    release = () => resolve(PARCEL_ANSWER);
  });
  return { reply, release };
}

describe('estimate_generation', () => {
  afterEach(() => expect(mocks.createChat).not.toHaveBeenCalled());

  it('gives time and credits of both modes', async () => {
    const { data } = await call('estimate_generation');
    const line = { model: 'GPT-6.2 Sol', time: { oneAnswer: expect.stringContaining('about') }, credits: { oneAnswer: expect.any(Number), most: expect.any(Number) }, from: expect.stringContaining('From measured runs') };
    expect(data).toMatchObject({ storyboardId: id, segments: 4, estimates: { 'key-frames': line, animated: line }, ownModel: expect.stringContaining('no credits') });
    expect(data.note).toContain('This server counts no credits');
    expect(data).not.toHaveProperty('problem');
  });

  it('gives one mode for chosen scenes, by the base version', async () => {
    await keepParcel(id);
    const { data } = await call('estimate_generation', { sceneIds: ['scene-2'] });
    expect(data.segments).toBe(2);
    expect(Object.keys(data.estimates as object)).toEqual(['key-frames']);
    expect((await call('estimate_generation', { sceneIds: ['scene-2'], baseVersionId: 'v7' })).text).toBe('No such version.');
    expect((await call('estimate_generation', { baseVersionId: 'v1' })).text).toContain('baseVersionId goes with sceneIds.');
  });

  it('gives only the estimate of a named mode', async () => {
    expect(Object.keys((await call('estimate_generation', { mode: 'animated' })).data.estimates as object)).toEqual(['animated']);
    await keepParcel(id);
    expect(Object.keys((await call('estimate_generation', { mode: 'key-frames', sceneIds: ['scene-2'] })).data.estimates as object)).toEqual(['key-frames']);
    expect((await call('estimate_generation', { mode: 'animated', sceneIds: ['scene-2'] })).text).toContain('and v1 holds key frames.');
    expect((await call('estimate_generation', { mode: 'update' })).text).toContain('mode');
  });

  it('says why no run can be made', async () => {
    await setSpeech('');
    const empty = await call('estimate_generation');
    expect(empty.data).toMatchObject({ segments: 0, problem: expect.stringContaining('no words') });
    expect(empty.data).not.toHaveProperty('estimates');
    await setSpeech('We answer every customer within one hour of the first question. '.repeat(120));
    expect((await call('estimate_generation')).data.problem).toMatch(/^The storyboard is too long for one run.* Choose scenes with sceneIds\.$/);
  });

  it('names a provider without a key, with the numbers', async () => {
    vi.stubEnv('OPENAI_API_KEY', '');
    expect((await call('estimate_generation')).data).toMatchObject({ problem: expect.stringContaining('has no key'), estimates: { 'key-frames': { model: 'GPT-6.2 Sol' } } });
  });
});

describe('a run of our model', () => {
  it('goes from the start to a version', async () => {
    mocks.chat.mockResolvedValueOnce(NO_HINT_ANSWER).mockResolvedValueOnce(PARCEL_ANSWER);
    const { data } = await ended(await start());
    expect(data).toMatchObject({ storyboardId: id, state: 'done', versionId: 'v1', answers: 2, faultsLeft: 0, credits: expect.any(Number), link: `${ORIGIN}/create?id=${id}&step=4` });
    expect(await versions()).toMatchObject([{ id: 'v1', mode: 'storyboard', input: { made: 'model' } }]);
  });

  it('answers before the model does, and runs one at a time', async () => {
    const held = heldAnswer();
    mocks.chat.mockReturnValueOnce(held.reply).mockResolvedValueOnce(PARCEL_ANSWER);
    const first = await start();
    expect(first.data.state).toBe('working');
    expect(await start()).toMatchObject({ isError: true, text: `A run works on this storyboard already: ${String(first.data.runId)}. Ask get_generation how far it is.` });
    held.release();
    expect((await ended(first)).data).toMatchObject({ state: 'done', versionId: 'v1' });
    expect((await ended(await start())).data).toMatchObject({ state: 'done', versionId: 'v2' });
  });

  it('keeps the server alive until the outcome is written', async () => {
    const held = heldAnswer();
    mocks.chat.mockReturnValueOnce(held.reply);
    const { data } = await start();
    expect(mocks.after).toHaveBeenCalledTimes(1);
    const write = vi.spyOn(runStore(), 'write');
    held.release();
    await expect(mocks.after.mock.calls[0]?.[0]).resolves.toBeUndefined();
    expect(write.mock.lastCall?.[0]).toMatchObject({ id: data.runId, outcome: { kind: 'kept', versionId: 'v1' } });
    expect(await runStore().read(id)).toMatchObject({ id: data.runId, outcome: { kind: 'kept' } });
  });

  it('makes a chosen scene and keeps the others', async () => {
    await keepParcel(id);
    await addHallScene(id);
    mocks.chat.mockResolvedValueOnce(HALL_ANSWER);
    expect((await ended(await start({ sceneIds: [HALL_SCENE] }))).data).toMatchObject({ state: 'done', versionId: 'v2', faultsLeft: 0 });
    expect((await versions())[1]).toMatchObject({ mode: 'scenes', basedOn: 'v1', kept: { scenes: ['warehouse', 'delivery'] } });
  });

  it('names the variant in the link when there are several', async () => {
    await store.createEdition(id, { name: 'Short', from: 'e1', shape: '16:9', start: 'empty', look: 'shared' });
    mocks.chat.mockResolvedValueOnce(PARCEL_ANSWER);
    expect((await ended(await start({ editionId: 'e2' }))).data.link).toBe(`${ORIGIN}/create?id=${id}&edition=e2&step=4`);
  });

  it('keeps nothing when no answer builds', async () => {
    mocks.chat.mockResolvedValue('Here is your storyboard.');
    const { data } = await ended(await start());
    expect(data).toMatchObject({ state: 'nothing kept', answers: 3, faultsLeft: 1 });
    expect(data).not.toHaveProperty('link');
  });

  it('says what a failed run cost', async () => {
    mocks.chat.mockResolvedValueOnce(NO_HINT_ANSWER).mockRejectedValueOnce(new ModelError('failed', 'The model did not answer.'));
    const { data } = await ended(await start());
    expect(data).toMatchObject({ state: 'failed', error: 'The model did not answer.', credits: expect.any(Number), ownModel: expect.stringContaining('no credits') });
    expect(data.credits).toBeGreaterThan(0);
    expect(await versions()).toEqual([]);
  });

  it('says that the credits do not allow an answer', async () => {
    const sentence = 'This can take up to 90 credits, and you have 5 left.';
    mocks.createChat.mockReturnValue({ chat: mocks.chat, usage: { calls: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 } });
    mocks.chat.mockRejectedValueOnce(new UsageError('limit', sentence));
    expect((await ended(await start())).data).toMatchObject({ state: 'failed', error: sentence, credits: 0 });
  });
});

describe('a run that is refused before the first question', () => {
  it('leaves no run behind', async () => {
    const speech = (await store.readStoryboard(id))?.scenes ?? [];
    const unknown = await start({ sceneIds: ['scene-9'] });
    expect(unknown).toMatchObject({ isError: true, text: 'One of the scenes is not in the script any more.' });
    await setSpeech('');
    expect(await start()).toMatchObject({ isError: true, text: expect.stringContaining('no words') });
    await store.editStoryboard(id, () => ({ scenes: speech }));
    vi.stubEnv('OPENAI_API_KEY', '');
    expect(await start()).toMatchObject({ isError: true, text: expect.stringContaining('has no key') });
    expect(mocks.chat).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();

    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    mocks.chat.mockResolvedValueOnce(PARCEL_ANSWER);
    expect((await ended(await start())).data).toMatchObject({ state: 'done' });
  });

  it('names baseVersionId to a caller that gives versionId', async () => {
    const meant = expect.stringContaining('the version a run starts from is baseVersionId');
    expect(await start({ versionId: 'v1' })).toMatchObject({ isError: true, text: meant });
    expect(await call('estimate_generation', { versionId: 'v1' })).toMatchObject({ isError: true, text: meant });
    for (const name of ['get_own_model_request', 'submit_own_model_answer']) {
      const more = name === 'submit_own_model_answer' ? { answer: PARCEL_ANSWER, model: 'x' } : {};
      expect(await call(name, { mode: 'update', versionId: 'v1', ...more })).toMatchObject({ isError: true, text: meant });
    }
    expect((await start({ colour: 'red' })).text).not.toContain('baseVersionId');
  });

  it('says in its texts that a draft does not start from the key frames', async () => {
    const { tools } = await mcp.client.listTools();
    for (const name of ['start_generation', 'get_own_model_request']) {
      expect(tools.find((tool) => tool.name === name)?.description).toContain('not from the key frames of a version');
    }
    expect((await start({ mode: 'animated', baseVersionId: 'v1' })).isError).toBe(true);
  });

  it('needs a version for an update', async () => {
    expect(await start({ mode: 'update' })).toMatchObject({ isError: true, text: 'The storyboard has no version to update yet. Make key frames first.' });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });
});

describe('a run for an app whose token ends', () => {
  const tool = GENERATION_TOOLS.find(({ name }) => name === 'start_generation');
  const spies = () => [vi.spyOn(agentRoute, 'POST'), vi.spyOn(requestMeter, 'usageMeter')];
  /** The text of the tool, called with a token that ends in so many seconds. */
  async function startWith(seconds: number): Promise<{ isError?: boolean; text: string }> {
    if (tool === undefined) throw new Error('no tool');
    const person = { token: 'token', clientId: 'app', userId: 'ann', account: 'ann@example.test', endsAt: Date.now() + seconds * 1000 };
    const { isError, content } = await withAppPerson(person, () => runStudioTool(tool, { storyboardId: id, mode: 'key-frames' }, { origin: ORIGIN }));
    return { isError, text: content[0]?.type === 'text' ? content[0].text : '' };
  }

  it.each([
    [LEAST_TOKEN_SECONDS - 1, 'in 6 minutes.'],
    [290, 'in 5 minutes.'],
    [20, 'in 1 minute.'],
    [-5, 'in 1 minute.'],
  ])('is refused in words with %i seconds left, before the route, the meter and the run', async (seconds, wait) => {
    const called = spies();
    const { isError, text } = await startWith(seconds);
    expect(isError).toBe(true);
    expect(text).toContain('No run was started and no credits were used');
    expect(text).toContain(`Call start_generation again ${wait}`);
    for (const spy of called) expect(spy).not.toHaveBeenCalled();
    expect(mocks.createChat).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
    expect(await runStore().read(id)).toBeNull();
  });

  it('starts with more', async () => {
    const called = spies();
    mocks.chat.mockResolvedValueOnce(PARCEL_ANSWER);
    const { isError, text } = await startWith(LEAST_TOKEN_SECONDS + 30);
    expect(isError).toBeUndefined();
    expect(JSON.parse(text)).toMatchObject({ state: 'working' });
    for (const spy of called) expect(spy).toHaveBeenCalledTimes(1);
    await mocks.after.mock.calls[0]?.[0];
  });
});

describe('get_generation', () => {
  /** A tool without the client, whose own waits would stand still with the clock. */
  async function run(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const tool = GENERATION_TOOLS.find((one) => one.name === name);
    if (tool === undefined) throw new Error(`no tool ${name}`);
    const [content] = (await runStudioTool(tool, { storyboardId: id, ...args }, { origin: ORIGIN })).content;
    return JSON.parse(content?.type === 'text' ? content.text : '') as Record<string, unknown>;
  }

  it('knows only the last run', async () => {
    expect(await call('get_generation', { runId: 'run-000000000000' })).toMatchObject({ isError: true, text: expect.stringMatching(/^No such run\. Only the last run/) });
    mocks.chat.mockResolvedValueOnce(PARCEL_ANSWER);
    const { runId } = (await start()).data;
    expect(await mcp.call('get_generation', { storyboardId: 'other-000000', runId })).toMatchObject({ isError: true, text: expect.stringMatching(/^No such run\./) });
    await call('get_generation', { runId });
    expect((await call('get_generation', { runId: 'seven' })).text).toContain('Not a run id. Take it from start_generation.');
  });

  it('answers "working" before the token of the app ends', async () => {
    const held = heldAnswer();
    mocks.chat.mockReturnValueOnce(held.reply);
    const { runId } = await run('start_generation', { mode: 'key-frames' });
    const person = { token: 'token', clientId: 'app', userId: 'ann', account: 'ann@example.test', endsAt: Date.now() + RUN_TIMES.beforeTokenEndMs };
    expect(await withAppPerson(person, () => run('get_generation', { runId }))).toMatchObject({ state: 'working', next: expect.stringContaining('get_generation') });
    held.release();
    expect(await run('get_generation', { runId })).toMatchObject({ state: 'done' });
  });

  it('answers after 40 seconds although the run still works', async () => {
    const held = heldAnswer();
    mocks.chat.mockReturnValueOnce(held.reply);
    // Before the start, so that the signs of life go with the same clock.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    try {
      const { runId } = await run('start_generation', { mode: 'key-frames' });
      const asked = run('get_generation', { runId });
      await vi.advanceTimersByTimeAsync(RUN_TIMES.waitMs);
      expect(await asked).toMatchObject({ state: 'working', seconds: RUN_TIMES.waitMs / 1000, answers: [], next: expect.stringContaining('get_generation') });
      // The end takes file work, which no faked clock can wait for: under load it would run past the wait of the tool.
      vi.useRealTimers();
      held.release();
      expect(await run('get_generation', { runId })).toMatchObject({ state: 'done' });
      expect(await versions()).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
