import type { ChatMessage } from '@visual-flow/story-core';
import { priceOf } from './catalog';
import { MAX_ANSWER_TOKENS, type ModelChoice, type ModelUsage, type ProviderId } from './types';

/** What model calls cost, in micros: millionths of a US dollar. Dollars per million tokens are micros per token. */

/** Low, so that the estimate of the input is not too small: English text has about 4 characters in a token. */
const CHARACTERS_PER_TOKEN = 3;
/** Anthropic takes a quarter more for input that it writes to its cache. */
const CACHE_WRITE_FACTOR = 1.25;
/** OpenAI is asked again when its answer is empty, and both answers cost (`EMPTY_REPLY_TRIES`). */
const CALLS_PER_ANSWER: Record<ProviderId, number> = { anthropic: 1, openai: 2, google: 1, ollama: 1 };

/** The cost with its fraction, or null when the model has no price in the catalog. */
export function exactMicrosOf(choice: ModelChoice, usage: ModelUsage): number | null {
  const price = priceOf(choice);
  if (!price) return null;
  const { inputTokens, outputTokens, cachedInputTokens } = usage;
  const inputCost = (inputTokens - cachedInputTokens) * price.input + cachedInputTokens * (price.cachedInput ?? price.input);
  return inputCost + outputTokens * price.output;
}

/** The cost in whole micros, rounded up, or null when the model has no price in the catalog. */
export function costMicrosOf(choice: ModelChoice, usage: ModelUsage): number | null {
  const micros = exactMicrosOf(choice, usage);
  return micros === null ? null : Math.ceil(micros);
}

/** The most that one answer to these messages can cost. 0 for a local model, null when the model has no price. */
export function mostMicrosOf(choice: ModelChoice, messages: readonly ChatMessage[], schema: Record<string, unknown>): number | null {
  const price = priceOf(choice);
  if (!price) return null;
  const characters = messages.reduce((sum, { content }) => sum + content.length, JSON.stringify(schema).length);
  const inputCost = (characters / CHARACTERS_PER_TOKEN) * price.input * CACHE_WRITE_FACTOR;
  return Math.ceil(CALLS_PER_ANSWER[choice.provider] * (inputCost + MAX_ANSWER_TOKENS * price.output));
}
