import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { costOf, createChat } from '..';
import { FREE_METER, UsageError, type PaidRequest, type UsageMeter } from '../../usage/usage-meter';
import { mostMicrosOf } from '../model-cost';
import { addUsage, ModelError, type ChatRequest } from '../types';

const ask = vi.hoisted(() => vi.fn<(request: ChatRequest, messages: ChatMessage[]) => Promise<string>>());
vi.mock('../openai', () => ({ listOpenAiModels: vi.fn(), openAiChat: (request: ChatRequest) => (messages: ChatMessage[]) => ask(request, messages) }));

const SOL = { provider: 'openai', model: 'gpt-6.2-sol' } as const;
const SCHEMA = { type: 'object' };
const MESSAGES: ChatMessage[] = [{ role: 'user', content: 'Brief' }];

/** Writes down each operation and what was paid in it. */
function recordingMeter(): { meter: UsageMeter; operations: { request: PaidRequest; paid: number[] }[] } {
  const operations: { request: PaidRequest; paid: number[] }[] = [];
  return {
    operations,
    meter: {
      run: (request, work) => {
        const paid: number[] = [];
        operations.push({ request, paid });
        return work((micros) => paid.push(micros));
      },
    },
  };
}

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
