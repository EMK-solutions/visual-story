import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { EMPTY_GOAL } from '@/lib/guide-presets';
import { proposalAnswerSchema, proposalEstimateSchema, type ProposalEstimate } from '@/lib/scene-proposal';
import { ModelError } from '@/lib/server/models/types';
import { proposalJsonSchema } from '@/lib/server/scene-proposal';
import { FREE_METER, UsageError } from '@/lib/server/usage/usage-meter';
import { GET, POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn() }));
vi.mock('@/lib/server/models', async (original) => ({ ...(await original<typeof import('@/lib/server/models')>()), createChat: mocks.createChat }));

const URL = 'http://localhost/api/scene-proposal';
const NOT_READ = 'The sentences could not be read.';
const NO_KEY = 'OpenAI has no key. Add it to apps/story/.env.local and restart the app.';
const SCENES = [{ title: 'The lantern', first: 1 }, { title: 'At night', first: 3 }];
const GOOD = JSON.stringify({ scenes: SCENES });
const FAULTY = JSON.stringify({ scenes: [{ title: 'Late', first: 3 }] });

const sentence = (text: string) => ({ text, pauseSeconds: 0, startsRecording: false });
const many = (count: number, text = 'It shines.') => Array.from({ length: count }, () => sentence(text));
const REQUEST = { sentences: ['The lantern hangs outside.', 'It is old.', 'It shines at night.'].map(sentence), goal: EMPTY_GOAL, maxScenes: 12 };

const post = (body: unknown) => POST(new NextRequest(URL, { method: 'POST', body: JSON.stringify(body) }));
const get = (query: string) => GET(new NextRequest(`${URL}?${query}`));
const estimateOf = async (query: string): Promise<ProposalEstimate> => {
  const response = await get(query);
  expect(response.status).toBe(200);
  return proposalEstimateSchema.parse(await response.json());
};

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  for (const name of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_PROFILE', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'STORY_MODEL_PROVIDER', 'STORY_MODEL', 'OPENAI_MODEL', 'STORY_AGENT_MODEL']) vi.stubEnv(name, '');
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  for (const name of ['OLLAMA_URL', 'STORY_AGENT_BASE_URL']) vi.stubEnv(name, undefined);
  mocks.chat.mockReset().mockResolvedValue(GOOD);
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1000, outputTokens: 100, cachedInputTokens: 0 } });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/scene-proposal', () => {
  it('needs an account outside development and asks no model', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect([(await post(REQUEST)).status, (await get('chars=1&sentences=2')).status]).toEqual([401, 401]);
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('answers with the scenes, the model and the cost', async () => {
    const response = await post(REQUEST);
    expect(response.status).toBe(200);
    const answer = proposalAnswerSchema.parse(await response.json());
    expect(answer).toMatchObject({ scenes: SCENES, answers: 1, provider: 'openai', model: 'gpt-6.2-sol', costUsd: 0.003 });
    expect(mocks.createChat).toHaveBeenCalledExactlyOnceWith({ provider: 'openai', model: 'gpt-6.2-sol' }, proposalJsonSchema(), FREE_METER);
    const [messages] = mocks.chat.mock.calls[0] as [ChatMessage[]];
    expect(messages[1].content).toContain('2. It is old.');
  });

  it('asks the model that is named', async () => {
    vi.stubEnv('STORY_MODEL_PROVIDER', 'ollama');
    await post({ ...REQUEST, model: { provider: 'ollama', model: 'small' } });
    expect(mocks.createChat.mock.calls[0][0]).toEqual({ provider: 'ollama', model: 'small' });
  });

  it('asks the default for a storyboard that names a small model', async () => {
    await post({ ...REQUEST, model: { provider: 'openai', model: 'gpt-6-luna' } });
    expect(mocks.createChat.mock.calls[0][0]).toEqual({ provider: 'openai', model: 'gpt-6.2-sol' });
    expect(await estimateOf('chars=400&sentences=5&provider=openai&model=gpt-6-luna')).toMatchObject({ model: 'OpenAI · GPT-6.2 Sol' });
  });

  it('has no scenes after two answers that cannot be used', async () => {
    mocks.chat.mockResolvedValue(FAULTY);
    const response = await post(REQUEST);
    expect(response.status).toBe(200);
    expect(proposalAnswerSchema.parse(await response.json())).toMatchObject({ scenes: null, answers: 2 });
    expect(mocks.chat).toHaveBeenCalledTimes(2);
  });

  const TOO_LONG = 'This is too long for one proposal: at most 1,000 sentences and 100,000 characters.';
  it.each<[string, unknown, string]>([
    ['no object', null, NOT_READ],
    ['no goal', { sentences: REQUEST.sentences, maxScenes: 12 }, NOT_READ],
    ['one sentence', { ...REQUEST, sentences: many(1) }, NOT_READ],
    ['a blank sentence', { ...REQUEST, sentences: [...many(2), sentence(' ')] }, NOT_READ],
    ['a field it does not know', { ...REQUEST, storyboardId: 'plan' }, NOT_READ],
    ['a provider it does not know', { ...REQUEST, model: { provider: 'other' } }, NOT_READ],
    ['too many sentences', { ...REQUEST, sentences: many(1001), maxScenes: 40 }, TOO_LONG],
    ['too many characters', { ...REQUEST, sentences: many(2, 'x'.repeat(50_001)) }, TOO_LONG],
    ['more than the scenes can hold', { ...REQUEST, sentences: many(81), maxScenes: 1 }, 'This needs more scenes than the storyboard has room for.'],
    ['no room', { ...REQUEST, maxScenes: 0 }, 'A storyboard holds at most 40 scenes, and there are 40.'],
  ])('answers 400 for %s', async (_case, body, error) => {
    const response = await post(body);
    expect([response.status, await response.json()]).toEqual([400, { error }]);
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('says that a provider has no key', async () => {
    vi.stubEnv('OPENAI_API_KEY', '');
    const response = await post({ ...REQUEST, model: { provider: 'openai' } });
    expect([response.status, await response.json()]).toEqual([400, { error: NO_KEY }]);
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it.each([
    ['a model that is not reached', new ModelError('unreachable', 'Ollama is not running.'), { error: 'Ollama is not running.', kind: 'unreachable' }],
    ['any other failure', new Error('Bad request: The lantern hangs outside.'), { error: 'The call to "gpt-6.2-sol" failed.', kind: 'failed' }],
  ])('answers 502 for %s, without the words', async (_case, failure, body) => {
    mocks.createChat.mockReturnValue({ chat: mocks.chat, usage: { calls: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 } });
    mocks.chat.mockRejectedValue(failure);
    const response = await post(REQUEST);
    expect([response.status, await response.json()]).toEqual([502, body]);
  });

  it('says what the run cost when a second answer fails after a faulty one', async () => {
    mocks.createChat.mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1000, outputTokens: 2000, cachedInputTokens: 0 } });
    mocks.chat.mockResolvedValueOnce(FAULTY).mockRejectedValueOnce(new ModelError('rate-limit', 'OpenAI is busy'));
    const response = await post(REQUEST);
    expect([response.status, await response.json()]).toEqual([429, { error: 'OpenAI is busy. This run cost $0.02.', kind: 'rate-limit' }]);
  });

  it('says what the run cost when the credits do not allow a second answer', async () => {
    mocks.createChat.mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1000, outputTokens: 2000, cachedInputTokens: 0 } });
    mocks.chat.mockResolvedValueOnce(FAULTY).mockRejectedValueOnce(new UsageError('limit', 'You have 5 left.'));
    const response = await post(REQUEST);
    expect([response.status, await response.json()]).toEqual([402, { error: 'You have 5 left. This run cost $0.02.', kind: 'limit' }]);
  });
});

describe('GET /api/scene-proposal', () => {
  afterEach(() => expect(mocks.createChat).not.toHaveBeenCalled());

  it('estimates the default model: one answer to two', async () => {
    const { usd, ...rest } = await estimateOf('chars=4000&sentences=50');
    expect(rest).toEqual({ model: 'OpenAI · GPT-6.2 Sol', isLocal: false, problem: null });
    // 2,000 tokens out are $0.02; the text and the rules are some more.
    expect(usd?.from).toBeGreaterThan(0.022);
    expect(usd?.from).toBeLessThan(0.024);
    expect(usd?.to).toBeGreaterThan(2 * (usd?.from ?? 0));
    const longer = await estimateOf('chars=8000&sentences=50');
    expect((longer.usd?.from ?? 0) - (usd?.from ?? 0)).toBeCloseTo(0.002, 6);
  });

  it('estimates a named model, also one without a known price', async () => {
    expect(await estimateOf('chars=400&sentences=5&provider=openai&model=gpt-6.1-terra')).toMatchObject({ model: 'OpenAI · GPT-6.1 Terra' });
    expect(await estimateOf('chars=400&sentences=5&provider=openai&model=new-one')).toEqual({ model: 'OpenAI · new-one', isLocal: false, usd: null, problem: null });
  });

  it.each([
    ['another computer', 'http://192.168.1.20:11434', 'qwen3.5:9b'],
    ['a name that only looks local', 'http://localhost.example.com:11434', 'qwen'],
    ['no address', 'here', 'qwen'],
    ['a cloud model', 'http://localhost:11434', 'gpt-oss:120b-cloud'],
    ['a cloud tag', 'http://localhost:11434', 'glm-4.6:cloud'],
  ])('names an Ollama model that is not on this computer, without a cost: %s', async (_case, url, model) => {
    vi.stubEnv('OLLAMA_URL', url);
    vi.stubEnv('STORY_MODEL_PROVIDER', 'ollama');
    expect(await estimateOf(`chars=400&sentences=5&provider=ollama&model=${model}`)).toEqual({ model: expect.stringMatching(/^Ollama · /), isLocal: false, usd: null, problem: null });
  });

  it.each([undefined, 'http://127.0.0.1:11434', 'http://127.8.0.1:11434/', 'http://[::1]:11434'])('a model on this computer costs nothing (%s)', async (url) => {
    vi.stubEnv('OLLAMA_URL', url);
    vi.stubEnv('STORY_MODEL_PROVIDER', 'ollama');
    expect(await estimateOf('chars=400&sentences=5&provider=ollama&model=qwen')).toEqual({ model: 'Ollama · qwen', isLocal: true, usd: { from: 0, to: 0 }, problem: null });
  });

  it('says that there is no key, and still what it would cost', async () => {
    vi.stubEnv('OPENAI_API_KEY', '');
    const { problem, usd } = await estimateOf('chars=400&sentences=5&provider=openai');
    expect(problem).toBe(NO_KEY);
    expect(usd).not.toBeNull();
  });

  it.each(['', 'chars=400', 'chars=&sentences=5', 'chars=-1&sentences=5', 'chars=1.5&sentences=5', 'chars=x&sentences=5', 'chars=400&sentences=1001', 'chars=100001&sentences=5', 'chars=400&sentences=5&provider=other', 'chars=400&sentences=5&model=qwen'])(
    'answers 400 for "%s"',
    async (query) => {
      const response = await get(query);
      expect([response.status, await response.json()]).toEqual([400, { error: 'The numbers could not be read.' }]);
    },
  );
});
