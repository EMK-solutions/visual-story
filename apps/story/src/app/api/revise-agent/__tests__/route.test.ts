import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { narrationRevisionJsonSchema, parseStoryboardSpec, revisionDraftJsonSchema, spokenSegments, type ChatMessage } from '@visual-flow/story-core';
import { guideVersion, loadScriptSpecGuide, loadSpecGuide } from '@/lib/server/guide';
import { FREE_METER } from '@/lib/server/usage/usage-meter';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn() }));
vi.mock('@/lib/server/models', async () => ({
  ModelError: (await import('@/lib/server/models/types')).ModelError,
  costOf: () => null,
  resolveChoice: () => ({ provider: 'openai', model: 'test-model' }),
  createChat: mocks.createChat,
}));

const WORDS = ['The lantern hangs outside.', 'It shines at night.'];
const SPEC = `# Lantern

## Light
### Key snapshot: lantern
- layout: center
- items: Lantern (lamp)
- say:
  - ${WORDS[0]}
  + ${WORDS[1]}
`;
const NOTE = { scene: 1, snapshot: 1, note: 'Larger' };
const post = (body: unknown) => POST(new NextRequest('http://localhost/api/revise-agent', { method: 'POST', body: JSON.stringify(body) }));
const messages = (): ChatMessage[] => mocks.chat.mock.calls[0]![0] as ChatMessage[];
const reply = (say: unknown[]) =>
  JSON.stringify({
    title: 'Lantern',
    scenes: [{ title: 'Light', snapshots: [{ name: 'lantern', layout: 'center', size: 'large', title: [], items: [{ label: 'Lantern', icon: 'lamp' }], say }] }],
    notApplied: [],
  });

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.chat.mockReset().mockResolvedValue(reply([[1, 2]]));
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 } });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/revise-agent', () => {
  it('answers 404 outside development and asks no model', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ spec: SPEC, notes: [NOTE] })).status).toBe(404);
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it.each([{}, { keepWords: false }])('revises with the guide and the schema for a brief: %j', async (more) => {
    mocks.chat.mockResolvedValue(reply([WORDS.join('\n')]));
    const data = await (await post({ spec: SPEC, notes: [NOTE], ...more })).json();
    const guide = await loadSpecGuide();
    expect(data).toMatchObject({ ok: true, attempts: 1, guideVersion: guideVersion(guide) });
    expect(mocks.createChat).toHaveBeenCalledExactlyOnceWith(expect.anything(), revisionDraftJsonSchema(), FREE_METER);
    expect(messages()[0]).toEqual({ role: 'system', content: guide });
    expect(messages()[1]!.content).toContain('Keep the say lines word for word');
  });

  it('keeps the words with the guide and the schema for a script', async () => {
    const data = await (await post({ spec: SPEC, notes: [NOTE], keepWords: true })).json();
    const guide = await loadScriptSpecGuide();
    expect(data).toMatchObject({ ok: true, attempts: 1, unchanged: false, guideVersion: guideVersion(guide) });
    const parsed = parseStoryboardSpec(data.spec);
    expect(parsed.ok && spokenSegments(parsed.spec)).toEqual(WORDS);
    expect(mocks.createChat).toHaveBeenCalledExactlyOnceWith(expect.anything(), narrationRevisionJsonSchema(), FREE_METER);
    expect(messages()[0]).toEqual({ role: 'system', content: guide });
    expect(messages()[1]!.content).toContain('say holds segment numbers');
  });

  it('takes a note whose line has several segments, up to 4,000 letters', async () => {
    const withLine = (length: number) => post({ spec: SPEC, notes: [{ ...NOTE, line: 'a'.repeat(length) }], keepWords: true });
    expect((await withLine(1000)).status).toBe(200);
    expect((await withLine(4001)).status).toBe(400);
  });
});
