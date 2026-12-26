import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultChoice, isConfigured, priceOf, resolveChoice } from '../catalog';

describe('isConfigured', () => {
  it('needs one of the provider keys, and ignores blank values', () => {
    expect(isConfigured('openai', {})).toBe(false);
    expect(isConfigured('openai', { OPENAI_API_KEY: '  ' })).toBe(false);
    expect(isConfigured('openai', { OPENAI_API_KEY: 'sk-test' })).toBe(true);
    expect(isConfigured('google', { GOOGLE_API_KEY: 'test' })).toBe(true);
  });

  it('always offers Ollama', () => {
    expect(isConfigured('ollama', {})).toBe(true);
  });

  it('treats Anthropic as usable when it is chosen explicitly (signed in with `ant auth login`)', () => {
    expect(isConfigured('anthropic', { STORY_MODEL_PROVIDER: 'anthropic' })).toBe(true);
  });
});

describe('priceOf', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is 0 for every model on this computer, also one that is not listed', () => {
    vi.stubEnv('OLLAMA_URL', 'http://localhost:11434');
    for (const model of ['qwen3.5:9b', 'unlisted:7b', 'cloudy:7b']) expect(priceOf({ provider: 'ollama', model })).toMatchObject({ input: 0, output: 0 });
  });

  it.each(['gpt-oss:120b-cloud', 'glm-4.6:cloud', 'glm-4.6:Cloud-120b', 'glm-4.6:120b-cloud-preview', 'cloud/glm:7b'])('is not known for a cloud model of Ollama (%s)', (model) => {
    vi.stubEnv('OLLAMA_URL', 'http://localhost:11434');
    expect(priceOf({ provider: 'ollama', model })).toBeNull();
  });

  it('is not known for a model of Ollama elsewhere, also a listed one, and for an unlisted one of another provider', () => {
    expect(priceOf({ provider: 'openai', model: 'unlisted:7b' })).toBeNull();
    vi.stubEnv('OLLAMA_URL', 'https://ollama.example.com');
    for (const model of ['qwen3.5:9b', 'unlisted:7b']) expect(priceOf({ provider: 'ollama', model })).toBeNull();
  });
});

describe('defaultChoice', () => {
  it('falls back to Ollama when no key is set', () => {
    expect(defaultChoice({})).toEqual({ provider: 'ollama', model: 'qwen3.5:9b' });
  });

  it('picks the first provider with a key: Anthropic, OpenAI, Google, then Ollama', () => {
    expect(defaultChoice({ GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o' }).provider).toBe('openai');
    expect(defaultChoice({ GEMINI_API_KEY: 'g', ANTHROPIC_API_KEY: 'a' }).provider).toBe('anthropic');
  });

  it('honours STORY_MODEL_PROVIDER and STORY_MODEL', () => {
    expect(
      defaultChoice({ ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g', STORY_MODEL_PROVIDER: 'google', STORY_MODEL: 'gemini-x' }),
    ).toEqual({ provider: 'google', model: 'gemini-x' });
  });

  it('ignores STORY_MODEL_PROVIDER when that provider has no key', () => {
    expect(defaultChoice({ OPENAI_API_KEY: 'o', STORY_MODEL_PROVIDER: 'google' }).provider).toBe('openai');
  });

  it('uses the per-provider model variable, and the older Ollama one', () => {
    expect(defaultChoice({ OPENAI_API_KEY: 'o', OPENAI_MODEL: 'gpt-x' }).model).toBe('gpt-x');
    expect(defaultChoice({ STORY_AGENT_MODEL: 'llama' }).model).toBe('llama');
  });
});

describe('resolveChoice', () => {
  it('uses the default when nothing is requested', () => {
    expect(resolveChoice(undefined, { OPENAI_API_KEY: 'o' })?.provider).toBe('openai');
  });

  it('refuses a requested provider with no key', () => {
    expect(resolveChoice({ provider: 'google' }, {})).toBeNull();
  });

  it('keeps the requested model, or uses the provider default', () => {
    expect(resolveChoice({ provider: 'anthropic', model: 'claude-haiku-5-5' }, { ANTHROPIC_API_KEY: 'a' })).toEqual({
      provider: 'anthropic',
      model: 'claude-haiku-5-5',
    });
    expect(resolveChoice({ provider: 'anthropic' }, { ANTHROPIC_API_KEY: 'a' })?.model).toBe('claude-opus-5-5');
  });
});
