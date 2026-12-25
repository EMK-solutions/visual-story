import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { costMicrosOf, countAnswer, mostMicrosOf, mostVisionMicrosOf } from '../model-cost';
import { emptyUsage, MAX_ANSWER_TOKENS, type ModelChoice, type ModelUsage } from '../types';

const OPUS: ModelChoice = { provider: 'anthropic', model: 'claude-opus-5-5' };
const HAIKU: ModelChoice = { provider: 'anthropic', model: 'claude-haiku-5-5' };
const SOL: ModelChoice = { provider: 'openai', model: 'gpt-6.2-sol' };
const TERRA: ModelChoice = { provider: 'openai', model: 'gpt-6.1-terra' };
const LUNA: ModelChoice = { provider: 'openai', model: 'gpt-6-luna' };
const GEMINI: ModelChoice = { provider: 'google', model: 'gemini-2.5-pro' };
const LOCAL: ModelChoice = { provider: 'ollama', model: 'qwen3.5:9b' };

const usage = (inputTokens: number, outputTokens: number, cachedInputTokens = 0): ModelUsage => ({ calls: 1, inputTokens, outputTokens, cachedInputTokens });
/** 3,000 characters together with the schema `{}`. */
const MESSAGES: ChatMessage[] = [
  { role: 'system', content: 'a'.repeat(1998) },
  { role: 'user', content: 'b'.repeat(1000) },
];

describe('costMicrosOf', () => {
  it.each([
    ['Anthropic', OPUS, usage(10_000, 2000), 80_000],
    ['Anthropic with a cached part', OPUS, usage(10_000, 2000, 9000), 45_800],
    ['OpenAI', SOL, usage(15_515, 3514), 66_170],
    ['OpenAI with a cached part', SOL, usage(15_515, 3514, 11_848), 43_659],
    ['a part of a micro, rounded up', LUNA, usage(1, 1), 1],
    ['no tokens', SOL, usage(0, 0), 0],
    ['a local model', LOCAL, usage(10_000, 2000), 0],
  ])('counts %s', (_name, choice, tokens, micros) => {
    expect(costMicrosOf(choice, tokens)).toBe(micros);
  });

  it('gives null without a known price', () => {
    expect(costMicrosOf(GEMINI, usage(1, 1))).toBeNull();
    expect(costMicrosOf({ provider: 'openai', model: 'new-one' }, usage(1, 1))).toBeNull();
  });
});

describe('long prompts', () => {
  /** The cost of one answer. */
  const cost = (choice: ModelChoice, inputTokens: number, outputTokens: number, cachedInputTokens = 0): number | null => {
    const total = emptyUsage();
    countAnswer(total, choice, { inputTokens, outputTokens, cachedInputTokens });
    return costMicrosOf(choice, total);
  };

  it.each([
    ['Haiku at the limit', HAIKU, 100_000, 10_000, 15_000],
    ['Haiku above it', HAIKU, 164_000, 10_000, 107_000],
    ['Sol at the limit', SOL, 272_000, 1000, 554_000],
    ['Sol above it', SOL, 300_000, 1000, 1_215_000],
    ['Terra above it', TERRA, 300_000, 1000, 607_500],
    ['Luna above it', LUNA, 300_000, 1000, 60_750],
    ['Opus, which has one price', OPUS, 900_000, 1000, 3_620_000],
  ])('costs the prices of its length: %s', (_name, choice, inputTokens, outputTokens, micros) => {
    expect(cost(choice, inputTokens, outputTokens)).toBe(micros);
  });

  it('counts the cached part for the length, at its own long price', () => {
    // 50,000 × 0.5 + 60,000 × 0.05
    expect(cost(HAIKU, 110_000, 0, 60_000)).toBe(28_000);
  });

  it('counts what was written to the cache at 1.25 times the input price of its length', () => {
    const write = (choice: ModelChoice, inputTokens: number): number | null => {
      const total = emptyUsage();
      countAnswer(total, choice, { inputTokens, outputTokens: 0, cachedInputTokens: 1000, cacheWriteTokens: 8000 });
      return costMicrosOf(choice, total);
    };
    // 1,000 × 4 + 8,000 × 5 + 1,000 × 0.2, then 101,000 × 0.5 + 8,000 × 0.625 + 1,000 × 0.05
    expect([write(OPUS, 10_000), write(HAIKU, 110_000)]).toEqual([44_200, 55_550]);
  });

  it('never takes several short answers for a long one', () => {
    const total = emptyUsage();
    for (let answer = 0; answer < 3; answer += 1) countAnswer(total, HAIKU, { inputTokens: 40_000, outputTokens: 0 });
    expect(costMicrosOf(HAIKU, total)).toBe(12_000);
  });
});

describe('mostMicrosOf', () => {
  it('takes a token for 2.5 characters, cache writing, and an answer of full length', () => {
    // 1,200 tokens × 4 × 1.25 + 16,000 × 20
    expect(mostMicrosOf(OPUS, MESSAGES, {})).toBe(326_000);
  });

  it('counts the schema', () => {
    const schema = { description: 'x'.repeat(2982) };
    expect(JSON.stringify(schema)).toHaveLength(3000);
    expect(mostMicrosOf(OPUS, [], schema)).toBe(326_000);
  });

  it('counts OpenAI twice, because an empty answer is asked again', () => {
    // 2 × (1,200 × 2 × 1.25 + 16,000 × 10)
    expect(mostMicrosOf(SOL, MESSAGES, {})).toBe(326_000);
  });

  it('is 0 for a local model and null without a known price', () => {
    expect(mostMicrosOf(LOCAL, MESSAGES, {})).toBe(0);
    expect(mostMicrosOf(GEMINI, MESSAGES, {})).toBeNull();
  });

  // The tokens are more than a tokenizer makes of such a text, written down here and not worked out from its length.
  it.each([
    ['English', 'The lamp is near the door. '.repeat(1000), 8000],
    ['JSON', '{"at":[12,40],"id":"b7"},'.repeat(1000), 10_000],
    ['Russian', 'Лампа стоит у двери. '.repeat(1000), 21_000],
    ['Chinese', '灯在门边。'.repeat(1000), 10_000],
    ['emoji', '🪔'.repeat(1000), 4000],
    ['more than 100,000 tokens', '灯在门边。'.repeat(10_000), 100_001],
  ])('is not below what the longest answer to a text costs: %s', (_name, text, tokens) => {
    for (const choice of [OPUS, HAIKU, SOL, LUNA]) {
      const calls = choice.provider === 'openai' ? 2 : 1;
      const longest = emptyUsage();
      for (let call = 0; call < calls; call += 1) countAnswer(longest, choice, { inputTokens: tokens, outputTokens: MAX_ANSWER_TOKENS });
      expect(mostMicrosOf(choice, [{ role: 'user', content: text }], {}) ?? -1).toBeGreaterThanOrEqual(costMicrosOf(choice, longest) ?? Infinity);
    }
  });

  it('takes the long prices when the estimate is above the limit', () => {
    const most = (characters: number) => mostMicrosOf(HAIKU, [{ role: 'user', content: 'a'.repeat(characters - 2) }], {});
    // 99,996 × 0.1 × 1.25 + 16,000 × 0.5, then 100,002 × 0.5 × 1.25 + 16,000 × 2.5
    expect([most(249_990), most(250_005)]).toEqual([20_500, 102_502]);
  });
});

it('mostVisionMicrosOf adds 5,000 tokens for each picture', () => {
  // (400 + 2 × 5,000) × 4 × 1.25 + 8,000 × 20
  expect(mostVisionMicrosOf(OPUS, 'a'.repeat(1000), 2, 8000)).toBe(212_000);
  expect(mostVisionMicrosOf(GEMINI, 'a', 1, 8000)).toBeNull();
});
