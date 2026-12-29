import type { AuthServerClientOptions } from '@emk/auth/server/create-auth-server-client';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshSession } from '../refresh-session';
import { refusedWithoutAccount } from '../server';
import { ACCOUNT_WAIT_MS } from '../within-wait';
import { browserToken } from './tokens';

const auth = vi.hoisted(() => ({ getClaims: vi.fn(), getUser: vi.fn(), getSession: vi.fn(), options: null as unknown }));
vi.mock('@emk/auth/server/create-auth-server-client', () => ({
  createAuthServerClient: (options: AuthServerClientOptions) => {
    auth.options = options;
    return { auth };
  },
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }), headers: async () => new Headers() }));

const SETTINGS = { url: 'https://project.example', publishableKey: 'public-key' };
const PRIVATE = 'private, no-store';
const refresh = () => refreshSession(new NextRequest('https://story.example/lab', { headers: { cookie: 'visual-story-auth=old' } }), SETTINGS);
const never = () => new Promise<never>(() => {});

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SETTINGS.url);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', SETTINGS.publishableKey);
  auth.getClaims.mockReset();
  auth.getUser.mockReset();
  auth.getSession.mockReset().mockResolvedValue({ data: { session: { access_token: browserToken() } } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('refreshSession', () => {
  it.each([
    ['a person', { data: { claims: { sub: 'user-1' } } }, true],
    ['nobody', { data: null }, false],
    ['a session without a person', { data: { claims: {} } }, false],
    ['nobody in the token of an app', { data: { claims: { sub: 'user-1', client_id: 'app-1' } } }, false],
    ['nobody at the level of a second factor', { data: { claims: { sub: 'user-1', aal: 'aal2' } } }, false],
    ['nobody with a second factor', { data: { claims: { sub: 'user-1', aal: 'aal1', amr: [{ method: 'totp', timestamp: 1 }] } } }, false],
    ['a person with a code by email', { data: { claims: { sub: 'user-1', aal: 'aal1', amr: [{ method: 'otp', timestamp: 1 }] } } }, true],
  ])('finds %s', async (_name, answer, expected) => {
    auth.getClaims.mockResolvedValue(answer);
    expect((await refresh()).signedIn).toBe(expected);
  });

  it('puts a renewed session on the answer, with the headers that keep it out of shared caches', async () => {
    auth.getClaims.mockImplementation(async () => {
      const { cookies } = auth.options as AuthServerClientOptions;
      await cookies.setAll?.([{ name: 'visual-story-auth', value: 'new', options: { path: '/', maxAge: 100 } }], { 'Cache-Control': PRIVATE });
      return { data: { claims: { sub: 'user-1' } } };
    });
    const { response } = await refresh();
    expect(response.cookies.get('visual-story-auth')).toMatchObject({ value: 'new', maxAge: 100 });
    expect(response.headers.get('Cache-Control')).toBe(PRIVATE);
  });

  it('counts a failure as nobody, and keeps the cookies', async () => {
    auth.getClaims.mockRejectedValue(new Error('no network'));
    const { signedIn, response } = await refresh();
    expect(signedIn).toBe(false);
    expect(response.cookies.getAll()).toEqual([]);
  });

  it('does not wait for a project that never answers', async () => {
    vi.useFakeTimers();
    auth.getClaims.mockImplementation(never);
    const refreshed = refresh();
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect((await refreshed).signedIn).toBe(false);
  });
});

describe('refusedWithoutAccount', () => {
  it('lets a person through', async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    expect(await refusedWithoutAccount()).toBeNull();
  });

  it('answers 401 without a person, after a failure, and without a project', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } });
    expect((await refusedWithoutAccount())?.status).toBe(401);
    auth.getUser.mockRejectedValue(new Error('no network'));
    expect((await refusedWithoutAccount())?.status).toBe(401);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    expect((await refusedWithoutAccount())?.status).toBe(401);
  });

  it('asks nobody on the dev server', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(await refusedWithoutAccount()).toBeNull();
    expect(auth.getUser).not.toHaveBeenCalled();
  });
});
