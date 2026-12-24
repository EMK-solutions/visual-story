import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { narrationDraftJsonSchema, parseStoryboardSpec, specDraftJsonSchema, spokenSegments, type ChatMessage } from '@visual-flow/story-core';
import { guideVersion, loadScriptSpecGuide, loadSpecGuide } from '@/lib/server/guide';
import { ModelError } from '@/lib/server/models/types';
import { FREE_METER } from '@/lib/server/usage/usage-meter';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn() }));
vi.mock('@/lib/server/models', async () => ({
  ModelError: (await import('@/lib/server/models/types')).ModelError,
  costOf: () => null,
  resolveChoice: () => ({ provider: 'openai', model: 'test-model' }),
  createChat: mocks.createChat,
}));

const SCRIPT = 'The lantern hangs outside.\nIt shines at night.';
const DESCRIBE = 'Describe the story in 10 to 6000 characters';
const usage = { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 };
const post = (body: unknown) => POST(new NextRequest('http://localhost/api/spec-agent', { method: 'POST', body: JSON.stringify(body) }));
const messages = (call = 0): ChatMessage[] => mocks.chat.mock.calls[call]![0] as ChatMessage[];
const draft = (say: unknown[]) =>
  JSON.stringify({ title: 'Lantern', scenes: [{ title: 'Light', snapshots: [{ name: 'lantern', layout: 'center', title: [], items: [{ label: 'Lantern', icon: 'lamp' }], say }] }] });

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.chat.mockReset().mockResolvedValue(draft([[1, 2]]));
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/spec-agent', () => {
  it('answers 404 outside development and asks no model', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ narration: { text: SCRIPT, seconds: null } })).status).toBe(404);
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('drafts from a brief with the guide and the schema for a brief', async () => {
    mocks.chat.mockResolvedValue(draft(['The lantern hangs outside.']));
    const response = await post({ brief: 'A short story about a lantern.' });
    const data = await response.json();
    const guide = await loadSpecGuide();
    expect(response.status).toBe(200);
    expect(data).toMatchObject({ ok: true, attempts: 1, issues: [], guideVersion: guideVersion(guide), provider: 'openai', model: 'test-model' });
    expect(data.spec).toContain('- say: The lantern hangs outside.');
    expect(mocks.createChat).toHaveBeenCalledExactlyOnceWith({ provider: 'openai', model: 'test-model' }, specDraftJsonSchema(), FREE_METER);
    expect(messages()[0]).toEqual({ role: 'system', content: guide });
  });

  it.each([
    ['its times', [3.2, 2.4], '1 (3.2 s) The lantern hangs outside.'],
    ['estimated times', null, '1 (about '],
  ])('drafts from a script with %s, with the guide and the schema for a script', async (_case, seconds, row) => {
    const response = await post({ narration: { text: SCRIPT, seconds } });
    const data = await response.json();
    const guide = await loadScriptSpecGuide();
    expect(data).toMatchObject({ ok: true, attempts: 1, issues: [], guideVersion: guideVersion(guide) });
    const parsed = parseStoryboardSpec(data.spec);
    expect(parsed.ok && spokenSegments(parsed.spec)).toEqual(SCRIPT.split('\n'));
    expect(mocks.createChat).toHaveBeenCalledExactlyOnceWith({ provider: 'openai', model: 'test-model' }, narrationDraftJsonSchema(), FREE_METER);
    expect(messages()[0]).toEqual({ role: 'system', content: guide });
    expect(messages()[1]!.content).toContain(row);
  });

  it.each<[string, unknown, string]>([
    ['both a brief and a script', { brief: 'A short story about a lantern.', narration: { text: SCRIPT, seconds: null } }, DESCRIBE],
    ['neither', {}, DESCRIBE],
    ['a short brief', { brief: 'Short' }, DESCRIBE],
    ['361 words', { narration: { text: 'word '.repeat(361), seconds: null } }, 'The script has 361 words. At most 360 (about 2 minutes) can be read at once.'],
    ['a blank script', { narration: { text: ' \n ', seconds: null } }, 'Write or paste a script first.'],
    ['times of another number', { narration: { text: SCRIPT, seconds: [3.2] } }, 'The times do not fit the script. Draft again.'],
    ['a negative time', { narration: { text: SCRIPT, seconds: [3.2, -1] } }, DESCRIBE],
    ['no times at all', { narration: { text: SCRIPT } }, DESCRIBE],
    ['a field it does not know', { narration: { text: SCRIPT, seconds: null, segments: ['Other words.'] } }, DESCRIBE],
  ])('answers 400 for %s', async (_case, body, error) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('gives no spec when the numbers are wrong three times, and names them without the words', async () => {
    mocks.chat.mockResolvedValue(draft([[1, 3]]));
    const response = await post({ narration: { text: SCRIPT, seconds: null } });
    const data = await response.json();
    expect(response.status).toBe(200);
    expect(data).toMatchObject({ ok: false, attempts: 3, spec: null });
    expect(data.issues.join('\n')).toContain('there is no segment 3');
    expect(data.issues.join('\n')).toContain('segment 2 is in no key snapshot');
    expect(JSON.stringify(data)).not.toMatch(/hangs outside|shines at night/);
  });

  it.each([
    ['a known failure', new ModelError('rate-limit', 'The limit is reached.'), 429, { error: 'The limit is reached.', kind: 'rate-limit' }],
    ['any other failure', new Error(`Bad request: ${SCRIPT}`), 502, { error: 'The call to "test-model" failed.', kind: 'failed' }],
  ])('puts no words of the script in the error of %s', async (_case, failure, status, body) => {
    mocks.chat.mockRejectedValue(failure);
    const response = await post({ narration: { text: SCRIPT, seconds: null } });
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(body);
  });
});
