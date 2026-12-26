import type { ChatMessage } from '@visual-flow/story-core';
import { priceOf, type ModelPrice } from './catalog';
import { addUsage, MAX_ANSWER_TOKENS, type ModelChoice, type ModelUsage, type ProviderId, type TokenCounts } from './types';

/** What model calls cost, in micros: millionths of a US dollar. Dollars per million tokens are micros per token. */

/** Low, so that the estimate of the input is not too small: English text has 3 to 4 characters in a token, JSON fewer. */
const ASCII_PER_TOKEN = 2.5;
const FIRST_NON_ASCII = 0x80;
/** The most tokens of one picture: 4,784 for Claude, 3,000 for the OpenAI models with a published limit (both guides read 2026-12-24). */
const MOST_PICTURE_TOKENS = 5000;
/** Anthropic takes a quarter more for input that it writes to its cache. */
const CACHE_WRITE_FACTOR = 1.25;
/** OpenAI is asked again when its answer is empty, and both answers cost (`EMPTY_REPLY_TRIES`). */
const CALLS_PER_ANSWER: Record<ProviderId, number> = { anthropic: 1, openai: 2, google: 1, ollama: 1 };

type TokenPrices = Pick<ModelPrice, 'input' | 'cachedInput' | 'output'>;

const pricesFor = (price: ModelPrice, inputTokens: number): TokenPrices => (price.long && inputTokens > price.long.above ? price.long : price);

function plus(a: TokenCounts, b: TokenCounts, factor = 1): TokenCounts {
  const cacheWriteTokens = (a.cacheWriteTokens ?? 0) + factor * (b.cacheWriteTokens ?? 0);
  return {
    inputTokens: a.inputTokens + factor * b.inputTokens,
    outputTokens: a.outputTokens + factor * b.outputTokens,
    cachedInputTokens: a.cachedInputTokens + factor * b.cachedInputTokens,
    ...(cacheWriteTokens === 0 ? {} : { cacheWriteTokens }),
  };
}

const NO_TOKENS: TokenCounts = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };

/** Adds the counts of one answer, and notes whether it costs the prices for a long prompt or came without counts. */
export function countAnswer(usage: ModelUsage, choice: ModelChoice, call: Partial<TokenCounts>): void {
  addUsage(usage, call);
  const { inputTokens, outputTokens, cachedInputTokens = 0, cacheWriteTokens } = call;
  if (inputTokens === undefined || outputTokens === undefined) {
    usage.uncounted = (usage.uncounted ?? 0) + 1;
    return;
  }
  const above = priceOf(choice)?.long?.above ?? Infinity;
  if (inputTokens > above) usage.long = plus(usage.long ?? NO_TOKENS, { inputTokens, outputTokens, cachedInputTokens, cacheWriteTokens });
}

/** What was added to `before` until `now`. */
export function usageSince(before: ModelUsage, now: ModelUsage): ModelUsage {
  return {
    calls: now.calls - before.calls,
    ...plus(now, before, -1),
    long: plus(now.long ?? NO_TOKENS, before.long ?? NO_TOKENS, -1),
    uncounted: (now.uncounted ?? 0) - (before.uncounted ?? 0),
  };
}

function microsAt({ input, cachedInput, output }: TokenPrices, { inputTokens, outputTokens, cachedInputTokens, cacheWriteTokens = 0 }: TokenCounts): number {
  const cacheWriteMicros = cacheWriteTokens * input * (CACHE_WRITE_FACTOR - 1);
  return (inputTokens - cachedInputTokens) * input + cachedInputTokens * (cachedInput ?? input) + cacheWriteMicros + outputTokens * output;
}

/** The cost with its fraction, or null when the model has no price in the catalog. */
export function exactMicrosOf(choice: ModelChoice, usage: ModelUsage): number | null {
  const price = priceOf(choice);
  if (!price) return null;
  const long = usage.long ?? NO_TOKENS;
  return microsAt(price, plus(usage, long, -1)) + microsAt(price.long ?? price, long);
}

/** The cost in whole micros, rounded up, or null when the model has no price in the catalog. */
export function costMicrosOf(choice: ModelChoice, usage: ModelUsage): number | null {
  const micros = exactMicrosOf(choice, usage);
  return micros === null ? null : Math.ceil(micros);
}

/** `inputTokens` and `outputTokens`: the most of each of the calls. */
function mostMicros(choice: ModelChoice, inputTokens: number, outputTokens: number, calls = 1): number | null {
  const price = priceOf(choice);
  if (!price) return null;
  const { input, output } = pricesFor(price, inputTokens);
  return Math.ceil(calls * (inputTokens * input * CACHE_WRITE_FACTOR + outputTokens * output));
}

/** The most tokens of a text. Outside ASCII a token can be as small as one byte of UTF-8. */
function mostTokensOf(text: string): number {
  let ascii = 0;
  for (let index = 0; index < text.length; index += 1) if (text.charCodeAt(index) < FIRST_NON_ASCII) ascii += 1;
  return ascii / ASCII_PER_TOKEN + Buffer.byteLength(text, 'utf8') - ascii;
}

/** The most that one answer to this text and these pictures can cost, asked once. 0 for a local model, null when the model has no price. */
export function mostVisionMicrosOf(choice: ModelChoice, text: string, pictures: number, outputTokens: number): number | null {
  return mostMicros(choice, mostTokensOf(text) + pictures * MOST_PICTURE_TOKENS, outputTokens);
}

/** The most that one answer to these messages can cost. 0 for a local model, null when the model has no price. */
export function mostMicrosOf(choice: ModelChoice, messages: readonly ChatMessage[], schema: Record<string, unknown>): number | null {
  const inputTokens = messages.reduce((sum, { content }) => sum + mostTokensOf(content), mostTokensOf(JSON.stringify(schema)));
  return mostMicros(choice, inputTokens, MAX_ANSWER_TOKENS, CALLS_PER_ANSWER[choice.provider]);
}
