import type { ChatFn } from '@visual-flow/story-core';
import { anthropicChat, listAnthropicModels } from './anthropic';
import { CATALOG, defaultChoice, defaultModel, isConfigured, priceOf } from './catalog';
import { googleChat, listGoogleModels } from './google';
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

/** A chat for one agent request, and the meter its calls add their token counts to. */
export function createChat(choice: ModelChoice, schema: Record<string, unknown>): { chat: ChatFn; usage: ModelUsage } {
  const usage = emptyUsage();
  return { chat: FACTORIES[choice.provider]({ model: choice.model, schema, usage }), usage };
}

/** Estimated US dollars for the usage, or null when the model has no price in the catalog. */
export function costOf(choice: ModelChoice, usage: ModelUsage): number | null {
  const price = priceOf(choice);
  if (!price) return null;
  const { inputTokens, outputTokens, cachedInputTokens } = usage;
  const inputCost = (inputTokens - cachedInputTokens) * price.input + cachedInputTokens * (price.cachedInput ?? price.input);
  const dollars = (inputCost + outputTokens * price.output) / 1_000_000;
  return Math.round(dollars * 10_000) / 10_000;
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
