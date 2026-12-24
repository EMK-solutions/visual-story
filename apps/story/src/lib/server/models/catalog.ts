import { isOnThisComputer } from './ollama';
import { isProviderId, PROVIDERS, type ModelChoice, type ProviderId } from './types';

/** US dollars per million tokens. */
export interface ModelPrice {
  input: number;
  /** Input read from a prompt cache; `input` when none is known. */
  cachedInput?: number;
  output: number;
  /** The prices of the whole request when its input, the cached part included, is above `above` tokens. */
  long?: { above: number; input: number; cachedInput: number; output: number };
  /** Where and when the price was read. Prices change: update them when a comparison is run. */
  source: string;
}

export interface CatalogModel {
  id: string;
  label: string;
  tier: 'top' | 'mid' | 'fast' | 'local';
  price: ModelPrice | null;
}

export interface ProviderEntry {
  id: ProviderId;
  label: string;
  /** Env vars any one of which makes the provider usable. Ollama needs none. */
  keyEnv: readonly string[];
  /** Env var that overrides the provider's default model. */
  modelEnv: string;
  models: readonly CatalogModel[];
}

// Left out: the surcharge for writing to the cache (1.25 times the input price). `mostMicrosOf` counts it.
const ANTHROPIC_PRICES = 'platform.claude.com/docs/en/about-claude/pricing, read 2026-12-24';
const OPENAI_PRICES = 'developers.openai.com/api/docs/pricing, read 2026-12-24';
const HAIKU_LONG_ABOVE = 100_000;
const OPENAI_LONG_ABOVE = 272_000;

/**
 * Known models per provider. The first is the default. OpenAI and Google list
 * their live models too (see `listModels`), so a newer id can be picked
 * without editing this table; set `OPENAI_MODEL` / `GEMINI_MODEL` to change the default.
 */
export const CATALOG: Record<ProviderId, ProviderEntry> = {
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    keyEnv: ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_PROFILE'],
    modelEnv: 'ANTHROPIC_MODEL',
    models: [
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', tier: 'top', price: { input: 4, cachedInput: 0.2, output: 20, source: ANTHROPIC_PRICES } },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', tier: 'mid', price: { input: 2, cachedInput: 0.1, output: 10, source: ANTHROPIC_PRICES } },
      {
        id: 'claude-haiku-5-5',
        label: 'Claude Haiku 5.5',
        tier: 'fast',
        price: { input: 0.1, cachedInput: 0.01, output: 0.5, long: { above: HAIKU_LONG_ABOVE, input: 0.5, cachedInput: 0.05, output: 2.5 }, source: ANTHROPIC_PRICES },
      },
    ],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    keyEnv: ['OPENAI_API_KEY'],
    modelEnv: 'OPENAI_MODEL',
    models: [
      {
        id: 'gpt-6.2-sol',
        label: 'GPT-6.2 Sol',
        tier: 'top',
        price: { input: 2, cachedInput: 0.1, output: 10, long: { above: OPENAI_LONG_ABOVE, input: 4, cachedInput: 0.2, output: 15 }, source: OPENAI_PRICES },
      },
      {
        id: 'gpt-6.1-terra',
        label: 'GPT-6.1 Terra',
        tier: 'mid',
        price: { input: 1, cachedInput: 0.05, output: 5, long: { above: OPENAI_LONG_ABOVE, input: 2, cachedInput: 0.1, output: 7.5 }, source: OPENAI_PRICES },
      },
      {
        id: 'gpt-6-luna',
        label: 'GPT-6 Luna',
        tier: 'fast',
        price: { input: 0.1, cachedInput: 0.01, output: 0.5, long: { above: OPENAI_LONG_ABOVE, input: 0.2, cachedInput: 0.02, output: 0.75 }, source: OPENAI_PRICES },
      },
    ],
  },
  google: {
    id: 'google',
    label: 'Google',
    keyEnv: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    modelEnv: 'GEMINI_MODEL',
    models: [
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', tier: 'top', price: null },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', tier: 'fast', price: null },
    ],
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (local)',
    keyEnv: [],
    modelEnv: 'STORY_AGENT_MODEL',
    models: [{ id: 'qwen3.5:9b', label: 'Qwen 3.5 9B', tier: 'local', price: { input: 0, output: 0, source: 'local' } }],
  },
};

type Env = Record<string, string | undefined>;

function has(env: Env, name: string): boolean {
  return (env[name] ?? '').trim() !== '';
}

/**
 * A provider is usable when one of its keys is set. Ollama is always offered; a stopped server fails at call time.
 * Anthropic is also usable when chosen with `STORY_MODEL_PROVIDER`, for a sign-in with `ant auth login`, which sets no env var.
 */
export function isConfigured(provider: ProviderId, env: Env): boolean {
  const keys = CATALOG[provider].keyEnv;
  if (keys.length === 0) return true;
  if (provider === 'anthropic' && env.STORY_MODEL_PROVIDER === 'anthropic') return true;
  return keys.some((name) => has(env, name));
}

export function defaultModel(provider: ProviderId, env: Env): string {
  const entry = CATALOG[provider];
  const fromEnv = env[entry.modelEnv]?.trim();
  const story = env.STORY_MODEL_PROVIDER === provider ? env.STORY_MODEL?.trim() : undefined;
  return story || fromEnv || entry.models[0].id;
}

/** `STORY_MODEL_PROVIDER` when set, else the first provider with a key: Anthropic, OpenAI, Google, then Ollama. */
export function defaultChoice(env: Env): ModelChoice {
  const preferred = env.STORY_MODEL_PROVIDER;
  const provider: ProviderId =
    isProviderId(preferred) && isConfigured(preferred, env)
      ? preferred
      : (PROVIDERS.find((id) => isConfigured(id, env)) ?? 'ollama');
  return { provider, model: defaultModel(provider, env) };
}

/** The requested model when its provider is usable, the default otherwise; null when the request names a provider with no key. */
export function resolveChoice(requested: Partial<ModelChoice> | undefined, env: Env): ModelChoice | null {
  if (!requested?.provider) return defaultChoice(env);
  if (!isConfigured(requested.provider, env)) return null;
  return { provider: requested.provider, model: requested.model?.trim() || defaultModel(requested.provider, env) };
}

const NO_COST: ModelPrice = { input: 0, output: 0, source: 'local' };

/** The price in the catalog. Any other model that runs on this computer costs nothing; a cloud model of Ollama has no known price. */
export function priceOf({ provider, model }: ModelChoice): ModelPrice | null {
  const listed = CATALOG[provider].models.find(({ id }) => id === model)?.price ?? null;
  return listed ?? (provider === 'ollama' && isOnThisComputer(model) ? NO_COST : null);
}
