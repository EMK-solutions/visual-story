import type { ChatFn } from '@visual-flow/story-core';
import { anthropicChat } from './anthropic';
import type { UsageMeter } from '../usage/usage-meter';
import { CATALOG, defaultChoice, defaultModel, isConfigured, isOffered } from './catalog';
import { googleChat } from './google';
import { meteredCall } from './metered-call';
import { exactMicrosOf, mostMicrosOf } from './model-cost';
import { listOllamaModels, ollamaChat } from './ollama';
import { openAiChat } from './openai';
import { emptyUsage, PROVIDERS, type ChatFactory, type ModelChoice, type ModelUsage, type ProviderId } from './types';

export { resolveChoice, defaultChoice } from './catalog';
export { ModelError, isProviderId, type ModelChoice, type ModelUsage, type ProviderId } from './types';

const FACTORIES: Record<ProviderId, ChatFactory> = {
  anthropic: anthropicChat,
  openai: openAiChat,
  google: googleChat,
  ollama: ollamaChat,
};

/**
 * A chat for one agent request, and the token counts its calls add to. `meter` counts each answer by itself, also one
 * that cannot be used (ADR-021). Ask one question at a time.
 */
export function createChat(choice: ModelChoice, schema: Record<string, unknown>, meter: UsageMeter): { chat: ChatFn; usage: ModelUsage } {
  const usage = emptyUsage();
  const ask = FACTORIES[choice.provider]({ model: choice.model, schema, usage });
  const chat: ChatFn = (messages) => meteredCall(meter, choice, usage, mostMicrosOf(choice, messages, schema), () => ask(messages));
  return { chat, usage };
}

/** Estimated US dollars for the usage, or null when the model has no price in the catalog. */
export function costOf(choice: ModelChoice, usage: ModelUsage): number | null {
  const micros = exactMicrosOf(choice, usage);
  return micros === null ? null : Math.round((micros / 1_000_000) * 10_000) / 10_000;
}

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  hasKey: boolean;
  defaultModel: string;
  /** The models that may be used: see `isOffered`. */
  models: { id: string; label: string }[];
}

async function localIds(): Promise<string[]> {
  try {
    return await listOllamaModels();
  } catch {
    return [];
  }
}

/** Every provider with models to offer, whether it has a key, and those models. Never includes the keys themselves. */
export async function providerStatus(env: Record<string, string | undefined> = process.env): Promise<{
  providers: ProviderStatus[];
  defaultChoice: ModelChoice;
}> {
  const providers = await Promise.all(
    PROVIDERS.map(async (id): Promise<ProviderStatus> => {
      const entry = CATALOG[id];
      const hasKey = isConfigured(id, env);
      const known = entry.models.filter((model) => isOffered({ provider: id, model: model.id }, env)).map((model) => ({ id: model.id, label: model.label }));
      const live = id === 'ollama' && hasKey ? await localIds() : [];
      const models = live.length > 0 ? live.map((model) => ({ id: model, label: model })) : known;
      return { id, label: entry.label, hasKey, defaultModel: defaultModel(id, env), models };
    }),
  );
  return { providers: providers.filter((provider) => provider.models.length > 0), defaultChoice: defaultChoice(env) };
}
