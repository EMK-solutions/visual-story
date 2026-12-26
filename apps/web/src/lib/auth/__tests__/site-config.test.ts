import { returnAddress } from '@emk/auth/core/auth-urls';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { webAuthConfig } from '../site-config';

afterEach(() => vi.unstubAllEnvs());

describe('webAuthConfig', () => {
  it('uses the language of the page, and the default one for a language it does not know', () => {
    expect(webAuthConfig({ siteUrl: '', locale: 'fr' }).paths.login).toBe('/fr/auth/login');
    expect(webAuthConfig({ siteUrl: '', locale: '../x' }).paths.login).toBe('/en/auth/login');
  });

  it('offers only providers that a setting names', () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_PROVIDERS', '');
    expect(webAuthConfig({ siteUrl: '', locale: 'en' }).providers).toEqual([]);
    vi.stubEnv('NEXT_PUBLIC_AUTH_PROVIDERS', 'github, other');
    expect(webAuthConfig({ siteUrl: '', locale: 'en' }).providers).toEqual(['github']);
  });

  it('returns to no other site', () => {
    const config = webAuthConfig({ siteUrl: '', locale: 'en' });
    expect(returnAddress('https://evil.example/', config)).toBe('/en/dashboard');
    expect(returnAddress('/en/projects', config)).toBe('/en/projects');
  });
});
