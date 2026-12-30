import { NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseModel, storedModel } from '../agent-model';
import { createChat, providerStatus } from '../models';
import { runSettings } from '../storyboard-run';
import { FREE_METER } from '../usage/usage-meter';
import { newStoryboard } from '@/lib/storyboard-doc';

const LUNA = { provider: 'openai', model: 'gpt-6-luna' } as const;
const TERRA = { provider: 'openai', model: 'gpt-6.1-terra' } as const;

beforeEach(() => {
  for (const name of ['STORY_MODEL_PROVIDER', 'STORY_MODEL', 'OPENAI_MODEL']) vi.stubEnv(name, '');
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
});
afterEach(() => vi.unstubAllEnvs());

describe('chooseModel', () => {
  it('refuses a small model that a request names, instead of asking a dearer one', async () => {
    const refused = chooseModel(LUNA);
    expect(refused).toBeInstanceOf(NextResponse);
    expect((refused as NextResponse).status).toBe(400);
    expect(await (refused as NextResponse).json()).toEqual({ error: '"gpt-6-luna" is too small to make a usable animation. Choose a larger model.' });
  });

  it('takes a larger one, and the default without one', () => {
    expect(chooseModel(TERRA)).toEqual(TERRA);
    expect(chooseModel(undefined)).toEqual({ provider: 'openai', model: 'gpt-6.2-sol' });
  });
});

it('says in words that the default has no key', () => {
  vi.stubEnv('OPENAI_API_KEY', undefined);
  expect(() => createChat({ provider: 'openai', model: 'gpt-6.2-sol' }, {}, FREE_METER)).toThrow('OpenAI has no key. Set OPENAI_API_KEY and restart the app.');
});

it('reads a stored small model as none', () => {
  expect(storedModel(LUNA)).toBeUndefined();
  expect(storedModel(TERRA)).toEqual(TERRA);
});

it('runs a storyboard that names a model no longer offered with the default', () => {
  const { settings } = newStoryboard('a', 'A', new Date(0));
  const modelOf = (model: { provider: string; model: string }) => {
    const made = runSettings({ settings: { ...settings, model } });
    return made.ok ? made.settings.model : made.error;
  };
  expect(modelOf(LUNA)).toBeUndefined();
  expect(modelOf({ provider: 'openai', model: 'unlisted' })).toBeUndefined();
  expect(modelOf(TERRA)).toEqual(TERRA);
});

describe('providerStatus', () => {
  it('lists large and middle models only, and no local ones', async () => {
    const { providers, defaultChoice } = await providerStatus({ OPENAI_API_KEY: 'o' });
    expect(providers.map(({ id }) => id)).toEqual(['anthropic', 'openai', 'google']);
    expect(providers.flatMap(({ models }) => models.map(({ id }) => id))).toEqual(['claude-opus-5-5', 'claude-sonnet-5-5', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gemini-2.5-pro']);
    expect(defaultChoice).toEqual({ provider: 'openai', model: 'gpt-6.2-sol' });
  });
});
