import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { costOf, createChat } from '..';
import { recordingMeter } from '../../usage/__tests__/recording-meter';
import { FREE_METER, UsageError } from '../../usage/usage-meter';
import { countAnswer, mostMicrosOf } from '../model-cost';
import { addUsage, ModelError, type ChatRequest } from '../types';

const ask = vi.hoisted(() => vi.fn<(request: ChatRequest, messages: ChatMessage[]) => Promise<string>>());
vi.mock('../openai', () => ({ listOpenAiModels: vi.fn(), openAiChat: (request: ChatRequest) => (messages: ChatMessage[]) => ask(request, messages) }));

const SOL = { provider: 'openai', model: 'gpt-6.2-sol' } as const;
const SCHEMA = { type: 'object' };
const MESSAGES: ChatMessage[] = [{ role: 'user', content: 'Brief' }];

/** The adapter answers and counts these tokens. */
const answers = (inputTokens: number, outputTokens: number): void => {
  ask.mockImplementationOnce(async ({ usage }) => {
    addUsage(usage, { inputTokens, outputTokens });
    return `${outputTokens} tokens`;
  });
};

beforeEach(() => ask.mockReset());

describe('createChat', () => {
  it('counts each answer by itself, with its own cost', async () => {
    const { meter, operations } = recordingMeter();
    const { chat, usage } = createChat(SOL, SCHEMA, meter);
    answers(1000, 100);
    answers(2000, 300);
    const longer: ChatMessage[] = [...MESSAGES, { role: 'assistant', content: '100 tokens' }, { role: 'user', content: 'Again' }];
    expect([await chat(MESSAGES), await chat(longer)]).toEqual(['100 tokens', '300 tokens']);
    const details = { provider: 'openai', model: 'gpt-6.2-sol' };
    expect(operations).toEqual([
      { request: { feature: 'model', mostMicros: mostMicrosOf(SOL, MESSAGES, SCHEMA), details }, paid: [3000] },
      { request: { feature: 'model', mostMicros: mostMicrosOf(SOL, longer, SCHEMA), details }, paid: [7000] },
    ]);
    expect(usage).toEqual({ calls: 2, inputTokens: 3000, outputTokens: 400, cachedInputTokens: 0 });
    expect(costOf(SOL, usage)).toBe(0.01);
  });

  it('counts an answer that was paid for and cannot be used', async () => {
    const { meter, operations } = recordingMeter();
    const refused = new ModelError('refused', 'The OpenAI model declined this request.');
    ask.mockImplementationOnce(async ({ usage }) => {
      addUsage(usage, { inputTokens: 1000, outputTokens: 10 });
      throw refused;
    });
    await expect(createChat(SOL, SCHEMA, meter).chat(MESSAGES)).rejects.toBe(refused);
    expect(operations.map(({ paid }) => paid)).toEqual([[2100]]);
  });

  it.each([
    ['its only answer', 1],
    ['the second of two answers', 2],
  ])('books what was reserved when %s has no token counts', async (_name, calls) => {
    const { meter, operations } = recordingMeter();
    ask.mockImplementationOnce(async ({ usage }) => {
      if (calls === 2) countAnswer(usage, SOL, { inputTokens: 1000, outputTokens: 0 });
      countAnswer(usage, SOL, {});
      return 'text';
    });
    const { chat } = createChat(SOL, SCHEMA, meter);
    await chat(MESSAGES);
    answers(1000, 100);
    await chat(MESSAGES);
    expect(operations.map(({ paid }) => paid)).toEqual([[mostMicrosOf(SOL, MESSAGES, SCHEMA)], [3000]]);
  });

  it('books each answer at the prices of its own length', async () => {
    const { meter, operations } = recordingMeter();
    const { chat, usage } = createChat(SOL, SCHEMA, meter);
    for (const inputTokens of [272_000, 272_001]) {
      ask.mockImplementationOnce(async (request) => {
        countAnswer(request.usage, SOL, { inputTokens, outputTokens: 1000 });
        return 'text';
      });
      await chat(MESSAGES);
    }
    expect(operations.map(({ paid }) => paid)).toEqual([[554_000], [1_103_004]]);
    expect(costOf(SOL, usage)).toBe(1.657);
  });

  it('books the cache that one answer wrote, and not again for the next', async () => {
    const { meter, operations } = recordingMeter();
    const { chat, usage } = createChat(SOL, SCHEMA, meter);
    for (const cacheWriteTokens of [800, 0]) {
      ask.mockImplementationOnce(async (request) => {
        countAnswer(request.usage, SOL, { inputTokens: 1000, outputTokens: 0, cacheWriteTokens });
        return 'text';
      });
      await chat(MESSAGES);
    }
    expect(operations.map(({ paid }) => paid)).toEqual([[2400], [2000]]);
    expect(costOf(SOL, usage)).toBe(0.0044);
  });

  it('pays nothing when the provider was not reached', async () => {
    const { meter, operations } = recordingMeter();
    ask.mockRejectedValueOnce(new ModelError('unreachable', 'Could not reach the OpenAI API.'));
    await expect(createChat(SOL, SCHEMA, meter).chat(MESSAGES)).rejects.toMatchObject({ kind: 'unreachable' });
    expect(operations.map(({ paid }) => paid)).toEqual([[0]]);
  });

  it('never asks the model when the meter refuses', async () => {
    const limit = new UsageError('limit', 'You have 5 left.');
    await expect(createChat(SOL, SCHEMA, { run: () => Promise.reject(limit) }).chat(MESSAGES)).rejects.toBe(limit);
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks a model without a known price while nothing is counted', async () => {
    answers(1000, 100);
    expect(await createChat({ provider: 'openai', model: 'new-one' }, SCHEMA, FREE_METER).chat(MESSAGES)).toBe('100 tokens');
  });
});
