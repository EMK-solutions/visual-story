import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withAppPerson, type AppPerson } from '../client-token';
import { createServerAuthClient, currentAccount, currentPerson, refusedWithoutAccount } from '../server';
import { ANN, APP_ID, appToken, browserToken, PROJECT_URL, secondFactorToken } from './tokens';

const auth = vi.hoisted(() => ({ getUser: vi.fn(), getSession: vi.fn() }));
const site = vi.hoisted(() => ({ createAuthServerClient: vi.fn(), cookies: vi.fn() }));
vi.mock('@emk/auth/server/create-auth-server-client', () => ({ createAuthServerClient: site.createAuthServerClient }));
vi.mock('next/headers', () => ({ cookies: site.cookies, headers: async () => new Headers() }));

const holds = (token: string): void => void auth.getSession.mockResolvedValue({ data: { session: { access_token: token } }, error: null });

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', PROJECT_URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
  site.cookies.mockReset().mockResolvedValue({ getAll: () => [], set: vi.fn() });
  site.createAuthServerClient.mockReset().mockReturnValue({ auth });
  auth.getUser.mockReset().mockResolvedValue({ data: { user: ANN }, error: null });
  auth.getSession.mockReset();
  holds(browserToken());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('a session in the cookie', () => {
  it('is the person, as before', async () => {
    expect(await currentPerson()).toEqual({ kind: 'person', id: ANN.id });
    expect(await currentAccount()).toBe(ANN.email);
    expect(await refusedWithoutAccount()).toBeNull();
  });

  it.each([['of an app', appToken()], ['with a second factor, which this site does not have', secondFactorToken()]])('is nobody when it holds a token %s, although the auth server takes it', async (_name, token) => {
    holds(token);
    expect(await currentPerson()).toEqual({ kind: 'signed-out' });
    expect(await currentAccount()).toBeNull();
    expect((await refusedWithoutAccount())?.status).toBe(401);
  });

  it('is nobody when its token cannot be read', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await currentPerson()).toEqual({ kind: 'signed-out' });
    expect(await currentAccount()).toBeNull();
  });

  it('is not known without an answer', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: new AuthRetryableFetchError('fetch failed', 0) });
    expect(await currentPerson()).toEqual({ kind: 'failed' });
  });
});

describe('a request of an app', () => {
  const app: AppPerson = { token: appToken(), clientId: APP_ID, userId: ANN.id, account: ANN.email, endsAt: 1_800_000_000_000 };

  it('is its person, without a cookie and without a question', async () => {
    const seen = await withAppPerson(app, async () => [await currentPerson(), await currentAccount()]);
    expect(seen).toEqual([{ kind: 'person', id: ANN.id }, ANN.email]);
    expect(site.cookies).not.toHaveBeenCalled();
    expect(auth.getUser).not.toHaveBeenCalled();
  });

  it('asks the database with the token of the app, and cannot reach the account', async () => {
    const send = vi.fn<typeof fetch>(async () => Response.json([]));
    vi.stubGlobal('fetch', send);
    const client = await withAppPerson(app, createServerAuthClient);
    await client?.from('stories').select('id');
    expect(new Headers(send.mock.calls[0]?.[1]?.headers).get('authorization')).toBe(`Bearer ${app.token}`);
    expect(() => client?.auth.getUser()).toThrow();
    expect(site.cookies).not.toHaveBeenCalled();
    expect(site.createAuthServerClient).not.toHaveBeenCalled();
  });

  it('has no client without a project', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    expect(await withAppPerson(app, createServerAuthClient)).toBeNull();
  });
});
