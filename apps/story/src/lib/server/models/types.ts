import type { ChatFn, ChatMessage } from '@visual-flow/story-core';

export const PROVIDERS = ['anthropic', 'openai', 'google', 'ollama'] as const;
export type ProviderId = (typeof PROVIDERS)[number];

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (PROVIDERS as readonly string[]).includes(value);
}

/** Which model answers: a provider and one of its model ids. */
export interface ModelChoice {
  provider: ProviderId;
  model: string;
}

export interface TokenCounts {
  /** All input, cached or not. */
  inputTokens: number;
  outputTokens: number;
  /** The part of `inputTokens` served from a prompt cache, when the provider reports it. */
  cachedInputTokens: number;
  /** The part of `inputTokens` that was written to a prompt cache at a higher price. Only Anthropic reports it. */
  cacheWriteTokens?: number;
}

/** Token counts summed over every call of one agent request (retries included). */
export interface ModelUsage extends TokenCounts {
  calls: number;
  /** The part of the sums that costs the prices for a long prompt. */
  long?: TokenCounts;
  /** Calls that were answered without token counts. */
  uncounted?: number;
}

export function emptyUsage(): ModelUsage {
  return { calls: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
}

/** Adds one call's counts to a running total, in place on a meter owned by one request. */
export function addUsage(total: ModelUsage, call: Partial<TokenCounts>): void {
  total.calls += 1;
  total.inputTokens += call.inputTokens ?? 0;
  total.outputTokens += call.outputTokens ?? 0;
  total.cachedInputTokens += call.cachedInputTokens ?? 0;
  if (call.cacheWriteTokens) total.cacheWriteTokens = (total.cacheWriteTokens ?? 0) + call.cacheWriteTokens;
}

export type ModelErrorKind = 'no-key' | 'rate-limit' | 'refused' | 'unreachable' | 'bad-reply' | 'failed';

/** One error type for every provider, so routes can answer the same way. */
export class ModelError extends Error {
  readonly kind: ModelErrorKind;

  constructor(kind: ModelErrorKind, message: string) {
    super(message);
    this.name = 'ModelError';
    this.kind = kind;
  }
}

/** The most tokens of one answer, thinking included. What an answer can cost is counted with it (`mostMicrosOf`). */
export const MAX_ANSWER_TOKENS = 16_000;

/** What an adapter needs for one agent request. */
export interface ChatRequest {
  model: string;
  /** The JSON Schema the reply must follow, as story-core produces it. */
  schema: Record<string, unknown>;
  usage: ModelUsage;
}

export type ChatFactory = (request: ChatRequest) => ChatFn;

/** System messages joined into one instruction text, for providers that take it apart from the turns. */
export function splitSystem(messages: ChatMessage[]): { system: string; turns: ChatMessage[] } {
  const system = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n\n');
  return { system, turns: messages.filter((message) => message.role !== 'system') };
}

/** Appended to the instructions when a provider cannot hold the reply to the schema itself. */
export const JSON_ONLY = 'Reply with one JSON object only, no prose and no code fence.';
