import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn() }));
vi.mock('@/lib/server/models', async () => ({
  ModelError: (await import('@/lib/server/models/types')).ModelError,
  costOf: () => null,
  resolveChoice: () => ({ provider: 'openai', model: 'test-model' }),
  createChat: mocks.createChat,
}));

const WORDS = 'We sold 40 units last year.\nThis year we sold 90.';
const usage = { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 };
const camera = { x: 0, y: 0, width: 1920, height: 1080 };
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height, opacity: 1 });
const reply = (beats: unknown[]) =>
  JSON.stringify({
    elements: [{ id: 'note', content: { kind: 'text', text: 'Sales', style: 'caption', align: 'center' } }],
    snapshots: [
      { id: 'p1', title: 'One', kind: 'key', camera, states: { note: box(160, 300, 1600, 480) } },
      { id: 'p2', title: 'Two', kind: 'key', camera, states: { note: box(160, 320, 1600, 480) } },
    ],
    scenes: [{ id: 'main', title: 'Sales', beats }],
    transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1.2, ease: 'settle', path: 'straight' }],
  });
const GOOD = reply([{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }]);
const BAD = reply([{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }]);
const post = (body: unknown) => POST(new NextRequest('http://localhost/api/free-agent', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.chat.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/free-agent', () => {
  it('answers 404 outside development and asks no model', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ words: WORDS })).status).toBe(404);
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('rejects words that are too short', async () => {
    expect((await post({ words: 'Short' })).status).toBe(400);
  });

  it('stops at the first answer without faults', async () => {
    mocks.chat.mockResolvedValue(GOOD);
    const data = await (await post({ words: WORDS })).json();
    expect(data).toMatchObject({ ok: true, model: 'test-model', answer: GOOD });
    expect(data.attempts).toHaveLength(1);
    expect(data.attempts[0].faults).toEqual([]);
    expect(data.project.speech.segments).toHaveLength(2);
    expect(mocks.chat).toHaveBeenCalledTimes(1);
  });

  it('drops a template link the model wrote, so a malformed one does not fail the answer (TT P3)', async () => {
    const written = JSON.parse(GOOD) as { elements: Array<Record<string, unknown>> };
    written.elements = written.elements.map((element) => ({ ...element, template: 'note' }));
    mocks.chat.mockResolvedValue(JSON.stringify(written));
    const data = await (await post({ words: WORDS })).json();
    expect(data.attempts).toHaveLength(1);
    expect(data.attempts[0].faults).toEqual([]);
    expect(data.project.story.elements[0]).not.toHaveProperty('template');
  });

  it('asks again with the faults when the first answer has some', async () => {
    mocks.chat.mockResolvedValueOnce(BAD).mockResolvedValueOnce(GOOD);
    const data = await (await post({ words: WORDS })).json();
    expect(data.ok).toBe(true);
    expect(data.attempts.map((attempt: { faults: string[] }) => attempt.faults.length > 0)).toEqual([true, false]);
    const second = mocks.chat.mock.calls[1]![0] as ChatMessage[];
    expect(second.map(({ role }) => role)).toEqual(['user', 'assistant', 'user']);
    expect(second[1]!.content).toBe(BAD);
    expect(second[2]!.content).toContain('no beat speaks: s2');
  });

  it('revises an earlier answer along a designer\'s notes', async () => {
    mocks.chat.mockResolvedValueOnce(GOOD);
    const data = await (await post({ words: WORDS, revise: { answer: BAD, notes: '- key 1 (major): the frame is empty' } })).json();
    expect(data.ok).toBe(true);
    const first = mocks.chat.mock.calls[0]![0] as ChatMessage[];
    expect(first.map(({ role }) => role)).toEqual(['user', 'assistant', 'user']);
    expect(first[1]!.content).toBe(BAD);
    expect(first[2]!.content).toContain('A designer looked at the pictures');
    expect(first[2]!.content).toContain('the frame is empty');
  });

  it('gives up after three attempts and keeps the last answer', async () => {
    mocks.chat.mockResolvedValue(BAD);
    const data = await (await post({ words: WORDS })).json();
    expect(data.ok).toBe(false);
    expect(data.attempts).toHaveLength(3);
    expect(data.answer).toBe(BAD);
  });

  it('counts an answer that is not JSON as an attempt with a fault', async () => {
    mocks.chat.mockResolvedValueOnce('not json').mockResolvedValueOnce(`\`\`\`json\n${GOOD}\n\`\`\``);
    const data = await (await post({ words: WORDS })).json();
    expect(data.attempts[0].faults).toEqual(['The answer is not valid JSON.']);
    expect(data.ok).toBe(true);
  });
});
