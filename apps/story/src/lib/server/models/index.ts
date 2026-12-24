import type { ChatFn } from '@visual-flow/story-core';
import { anthropicChat, listAnthropicModels } from './anthropic';
import type { UsageMeter } from '../usage/usage-meter';
import { CATALOG, defaultChoice, defaultModel, isConfigured } from './catalog';
import { googleChat, listGoogleModels } from './google';
import { costMicrosOf, exactMicrosOf, mostMicrosOf } from './model-cost';
import { listOllamaModels, ollamaChat } from './ollama';
import { listOpenAiModels, openAiChat } from './openai';
import { emptyUsage, PROVIDERS, type ChatFactory, type ModelChoice, type ModelUsage, type ProviderId } from './types';

export { resolveChoice, defaultChoice } from './catalog';
export { ModelError, isProviderId, type ModelChoice, type ModelUsage, type ProviderId } from './types';

const FACTORIES: Record<ProviderId, ChatFactory> = {
  anthropic: anthropicChat,
  openai: openAiChat,
  google: googleChat,
  ollama: ollamaChat,
};

const usageSince = (before: ModelUsage, now: ModelUsage): ModelUsage => ({
  calls: now.calls - before.calls,
  inputTokens: now.inputTokens - before.inputTokens,
  outputTokens: now.outputTokens - before.outputTokens,
  cachedInputTokens: now.cachedInputTokens - before.cachedInputTokens,
});

/**
 * A chat for one agent request, and the token counts its calls add to. `meter` counts each answer by itself, also one
 * that cannot be used (ADR-021). Ask one question at a time.
 */
export function createChat(choice: ModelChoice, schema: Record<string, unknown>, meter: UsageMeter): { chat: ChatFn; usage: ModelUsage } {
  const usage = emptyUsage();
  const ask = FACTORIES[choice.provider]({ model: choice.model, schema, usage });
  const { provider, model } = choice;
  const chat: ChatFn = (messages) =>
    meter.run({ feature: 'model', mostMicros: mostMicrosOf(choice, messages, schema), details: { provider, model } }, async (paid) => {
      const before = { ...usage };
      try {
        return await ask(messages);
      } finally {
        paid(costMicrosOf(choice, usageSince(before, usage)) ?? 0);
      }
    });
  return { chat, usage };
}

/** Estimated US dollars for the usage, or null when the model has no price in the catalog. */
export function costOf(choice: ModelChoice, usage: ModelUsage): number | null {
  const micros = exactMicrosOf(choice, usage);
  return micros === null ? null : Math.round((micros / 1_000_000) * 10_000) / 10_000;
}

const LISTERS: Record<ProviderId, () => Promise<string[]>> = {
  anthropic: listAnthropicModels,
  openai: listOpenAiModels,
  google: listGoogleModels,
  ollama: listOllamaModels,
};

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  hasKey: boolean;
  defaultModel: string;
  /** Catalog models first, then live ids the provider reports that the catalog lacks. */
  models: { id: string; label: string }[];
}

async function liveIds(provider: ProviderId): Promise<string[]> {
  try {
    return await LISTERS[provider]();
  } catch {
    return [];
  }
}

/** Every provider, whether it has a key, and its models. Never includes the keys themselves. */
export async function providerStatus(env: Record<string, string | undefined> = process.env): Promise<{
  providers: ProviderStatus[];
  defaultChoice: ModelChoice;
}> {
  const providers = await Promise.all(
    PROVIDERS.map(async (id): Promise<ProviderStatus> => {
      const entry = CATALOG[id];
      const hasKey = isConfigured(id, env);
      const known = entry.models.map((model) => ({ id: model.id, label: model.label }));
      const live = hasKey ? await liveIds(id) : [];
      const extra = live.filter((model) => !known.some((item) => item.id === model)).map((model) => ({ id: model, label: model }));
      const models = id === 'ollama' && live.length > 0 ? live.map((model) => ({ id: model, label: model })) : [...known, ...extra];
      return { id, label: entry.label, hasKey, defaultModel: defaultModel(id, env), models };
    }),
  );
  return { providers, defaultChoice: defaultChoice(env) };
}
