import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn() }));
vi.mock('@/lib/server/models', async () => ({
  ModelError: (await import('@/lib/server/models/types')).ModelError,
  costOf: () => 0.01,
  resolveChoice: () => ({ provider: 'openai', model: 'test-model' }),
  createChat: mocks.createChat,
}));

const usage = { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 };
const camera = { x: 0, y: 0, width: 1920, height: 1080 };
const STORY = JSON.stringify({
  title: 'Seats',
  scenes: [
    {
      title: 'Seats',
      mode: 'free',
      elements: [{ id: 'note', content: { kind: 'text', text: 'Twenty seats', style: 'title', align: 'center' } }],
      snapshots: [{ id: 'p1', title: 'Seats', kind: 'key', camera, states: { note: { x: 160, y: 340, width: 1600, height: 400, opacity: 1 } } }],
      beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }],
      transitions: [],
    },
  ],
});
const QUESTION = 'If you did not use fill, open or move, explain why.';
const post = (body: unknown) => POST(new NextRequest('http://localhost/api/mixed-agent', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.chat.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/mixed-agent with a question', () => {
  it('asks the question after the answer, in the same chat, and returns the reply with its cost', async () => {
    mocks.chat.mockResolvedValueOnce(STORY).mockResolvedValueOnce(JSON.stringify({ answer: 'Fill did not fit: no container.' }));
    const data = await (await post({ segments: ['The room has twenty seats.'], variant: 'l0', ask: { question: QUESTION } })).json();
    expect(data.ok).toBe(true);
    expect(data.asked).toEqual({ question: QUESTION, reply: 'Fill did not fit: no container.', costUsd: 0.01 });
    const turns = mocks.chat.mock.calls[1]?.[0] as ChatMessage[];
    expect(turns.map((turn) => turn.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(turns[2]?.content).toBe(STORY);
    expect(turns[3]?.content).toContain(QUESTION);
  });

  it('asks about an earlier answer without writing a story', async () => {
    mocks.chat.mockResolvedValueOnce('{"answer":"I preferred my own timing."}');
    const data = await (await post({ segments: ['The room has twenty seats.'], variant: 'l0', ask: { question: QUESTION, previous: STORY } })).json();
    expect(data).toEqual({ ok: true, asked: { question: QUESTION, reply: 'I preferred my own timing.', costUsd: 0.01 } });
    expect(mocks.chat).toHaveBeenCalledTimes(1);
  });
});
