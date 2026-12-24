import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { costMicrosOf, mostMicrosOf } from '../model-cost';
import { MAX_ANSWER_TOKENS, type ModelChoice, type ModelUsage } from '../types';

const OPUS: ModelChoice = { provider: 'anthropic', model: 'claude-opus-5-5' };
const HAIKU: ModelChoice = { provider: 'anthropic', model: 'claude-haiku-5-5' };
const SOL: ModelChoice = { provider: 'openai', model: 'gpt-6.2-sol' };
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

describe('mostMicrosOf', () => {
  it('takes a token for 3 characters, cache writing, and an answer of full length', () => {
    // 1,000 tokens × 4 × 1.25 + 16,000 × 20
    expect(mostMicrosOf(OPUS, MESSAGES, {})).toBe(325_000);
  });

  it('counts the schema', () => {
    const schema = { description: 'x'.repeat(2982) };
    expect(JSON.stringify(schema)).toHaveLength(3000);
    expect(mostMicrosOf(OPUS, [], schema)).toBe(325_000);
  });

  it('counts OpenAI twice, because an empty answer is asked again', () => {
    // 2 × (1,000 × 2 × 1.25 + 16,000 × 10)
    expect(mostMicrosOf(SOL, MESSAGES, {})).toBe(325_000);
  });

  it('is 0 for a local model and null without a known price', () => {
    expect(mostMicrosOf(LOCAL, MESSAGES, {})).toBe(0);
    expect(mostMicrosOf(GEMINI, MESSAGES, {})).toBeNull();
  });

  it.each([OPUS, HAIKU, SOL, LUNA])('is never below what the longest answer costs ($model)', (choice) => {
    const calls = choice.provider === 'openai' ? 2 : 1;
    for (const characters of [0, 1, 3000, 300_000]) {
      const most = mostMicrosOf(choice, [{ role: 'user', content: 'a'.repeat(characters) }], {}) ?? -1;
      // As many tokens as English text has at the most: one for 3 characters.
      expect(most).toBeGreaterThanOrEqual(costMicrosOf(choice, usage(calls * Math.ceil(characters / 3), calls * MAX_ANSWER_TOKENS)) ?? Infinity);
    }
  });
});
