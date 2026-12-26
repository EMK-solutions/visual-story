import { afterEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../../../../next.config';
import { MAX_RECORDING_SECONDS, wavBytes } from '@/lib/wav';
import { authProviders, authSettings, botCheck } from '../settings';
import { storyAuthConfig } from '../site-config';

afterEach(() => vi.unstubAllEnvs());

describe('the settings of the accounts', () => {
  it('need both values of the project', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:56321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    expect(authSettings()).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
    expect(authSettings()).toEqual({ url: 'http://127.0.0.1:56321', publishableKey: 'public-key' });
  });

  it.each([
    [undefined, []],
    ['', []],
    ['google', ['google']],
    [' GitHub , google, other', ['google', 'github']],
  ])('offer the providers of %j', (value, expected) => expect(authProviders(value)).toEqual(expected));

  it.each([undefined, ''])('have no bot check for %j', (value) => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    expect(botCheck(value)).toBeUndefined();
  });

  it('have a bot check with its site key, also in the config of the forms', () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'site-key');
    expect(botCheck()).toEqual({ provider: 'turnstile', siteKey: 'site-key' });
    expect(storyAuthConfig('').botCheck).toEqual(botCheck());
  });
});

it('the proxy takes the longest recording without cutting it off', () => {
  const form = 64 * 1024;
  expect(nextConfig.experimental?.proxyClientMaxBodySize).toBeGreaterThan(wavBytes(MAX_RECORDING_SECONDS) + form);
});
