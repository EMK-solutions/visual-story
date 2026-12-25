import { isOnThisComputer } from './ollama';
import { isProviderId, type ModelChoice, type ProviderId } from './types';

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

// Writing to the cache costs 1.25 times the input price (`CACHE_WRITE_FACTOR` in model-cost.ts).
const ANTHROPIC_PRICES = 'platform.claude.com/docs/en/about-claude/pricing, read 2026-12-24';
const OPENAI_PRICES = 'developers.openai.com/api/docs/pricing, read 2026-12-24';
const HAIKU_LONG_ABOVE = 100_000;
const OPENAI_LONG_ABOVE = 272_000;

/**
 * Known models per provider. The first is the default. Only the `top` and `mid` ones are offered (`isOffered`):
 * smaller models cannot make a usable animation. Add a newer model here; `OPENAI_MODEL` / `ANTHROPIC_MODEL` /
 * `GEMINI_MODEL` change the default to another offered one.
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

/** A small model of the catalog. It stays there for the price of older runs, and is never asked. */
export const isSmall = ({ provider, model }: ModelChoice): boolean => CATALOG[provider].models.some(({ id, tier }) => id === model && tier === 'fast');

/** Ollama runs small local models: for offline development only, on only with `STORY_MODEL_PROVIDER=ollama`. */
const isLocalOn = (env: Env): boolean => env.STORY_MODEL_PROVIDER === 'ollama';

/** Whether a model is offered: a `top` or `mid` model of the catalog, or any local one when local models are on. */
export function isOffered({ provider, model }: ModelChoice, env: Env): boolean {
  if (provider === 'ollama') return isLocalOn(env);
  return CATALOG[provider].models.some(({ id, tier }) => id === model && (tier === 'top' || tier === 'mid'));
}

/**
 * A provider is usable when one of its keys is set. A stopped Ollama server fails at call time.
 * Anthropic is also usable when chosen with `STORY_MODEL_PROVIDER`, for a sign-in with `ant auth login`, which sets no env var.
 */
export function isConfigured(provider: ProviderId, env: Env): boolean {
  const keys = CATALOG[provider].keyEnv;
  if (keys.length === 0) return isLocalOn(env);
  if (provider === 'anthropic' && env.STORY_MODEL_PROVIDER === 'anthropic') return true;
  return keys.some((name) => has(env, name));
}

export function defaultModel(provider: ProviderId, env: Env): string {
  const entry = CATALOG[provider];
  const fromEnv = env[entry.modelEnv]?.trim();
  const story = env.STORY_MODEL_PROVIDER === provider ? env.STORY_MODEL?.trim() : undefined;
  return [story, fromEnv].find((model) => model && isOffered({ provider, model }, env)) ?? entry.models[0].id;
}

/** Which provider answers when none is chosen: GPT-6.2 Sol first, the model the storyboards were tested with. */
const DEFAULT_ORDER = ['openai', 'anthropic', 'google'] as const satisfies readonly ProviderId[];

/** `STORY_MODEL_PROVIDER` when it is usable, else the first provider of `DEFAULT_ORDER` with a key. Without any: OpenAI, whose call then asks for a key. */
export function defaultChoice(env: Env): ModelChoice {
  const preferred = env.STORY_MODEL_PROVIDER;
  const provider: ProviderId =
    isProviderId(preferred) && isConfigured(preferred, env)
      ? preferred
      : (DEFAULT_ORDER.find((id) => isConfigured(id, env)) ?? DEFAULT_ORDER[0]);
  return { provider, model: defaultModel(provider, env) };
}

/** The requested model, a small one (an older document may name it) replaced by the provider's default. An unlisted one stays: it has no price, so it is refused where requests are counted. Null when the request names a provider with no key. */
export function resolveChoice(requested: Partial<ModelChoice> | undefined, env: Env): ModelChoice | null {
  if (!requested?.provider) return defaultChoice(env);
  if (!isConfigured(requested.provider, env)) return null;
  const { provider } = requested;
  const model = requested.model?.trim();
  return { provider, model: model && !isSmall({ provider, model }) ? model : defaultModel(provider, env) };
}

const NO_COST: ModelPrice = { input: 0, output: 0, source: 'local' };

/** The price in the catalog. A model of Ollama costs nothing when it runs on this computer; anywhere else its price is not known, also when it is listed. */
export function priceOf({ provider, model }: ModelChoice): ModelPrice | null {
  if (provider === 'ollama') return isOnThisComputer(model) ? NO_COST : null;
  return CATALOG[provider].models.find(({ id }) => id === model)?.price ?? null;
}
