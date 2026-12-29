import { NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appToken, browserToken } from '@/lib/auth/__tests__/tokens';
import { ACCOUNT_WAIT_MS } from '@/lib/auth/within-wait';
import { usageMeter } from '../request-meter';
import { FREE_METER, usageFailure } from '../usage-meter';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), getUser: vi.fn(), getSession: vi.fn(), createAuthClient: vi.fn(), createClient: vi.fn(), billing: vi.fn() }));
vi.mock('@emk/auth/server/create-auth-server-client', () => ({ createAuthServerClient: mocks.createAuthClient }));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }), headers: async () => new Headers() }));

const URL = 'https://project.example';
const SECRET = 'the-secret-key-of-the-test';
const USER = 'f2b9a7de-6a63-4c0f-9f0e-2f4f5f4c8a10';
const ROW = {
  workspace_id: '3f0c2f0e-7a3b-4c57-9d0e-0a4b7a1c5d11',
  tenant_id: '8b1f6f52-2c4d-4e0a-8a51-6d9c1f3e7b22',
  workspace_role: 'admin',
  organization_role: 'owner',
};
const NOT_CHECKED = { error: 'Your credits could not be checked, so nothing was started. Try again in a moment.', kind: 'not-checked' };
const log = vi.spyOn(console, 'error').mockImplementation(() => {});

const opens = (row: Partial<Record<keyof typeof ROW, string | null>> = {}) => mocks.rpc.mockResolvedValue({ data: [{ ...ROW, ...row }], error: null, status: 200 });
async function refusal(): Promise<[number, unknown]> {
  const answer = await usageMeter();
  if (!(answer instanceof NextResponse)) throw new Error('Expected a refusal');
  return [answer.status, await answer.json()];
}

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('STORY_REQUIRE_LOGIN', 'on');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
  vi.stubEnv('SUPABASE_SECRET_KEY', SECRET);
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.createAuthClient.mockReturnValue({ rpc: mocks.rpc, auth: { getUser: mocks.getUser, getSession: mocks.getSession } });
  mocks.createClient.mockReturnValue({ rpc: mocks.billing });
  mocks.getUser.mockResolvedValue({ data: { user: { id: USER, email: 'ann@example.com' } } });
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: browserToken() } } });
  opens();
  log.mockClear();
});
afterEach(() => {
  expect(JSON.stringify(log.mock.calls)).not.toContain(SECRET);
  vi.unstubAllEnvs();
});

describe('usageMeter', () => {
  it('counts nothing on a dev server without the log-in, and makes no client', async () => {
    vi.stubEnv('STORY_REQUIRE_LOGIN', '');
    expect(await usageMeter()).toBe(FREE_METER);
    expect(mocks.createAuthClient).not.toHaveBeenCalled();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it('always counts in a production build', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('STORY_REQUIRE_LOGIN', '');
    expect(await usageMeter()).not.toBe(FREE_METER);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
  });

  it('counts on the organization of the current workspace, with the secret key', async () => {
    mocks.billing.mockImplementation(async (name: string) => ({ data: name === 'reserve_usage' ? [{ is_reserved: true, credits_left: 10 }] : 5, error: null }));
    const meter = await usageMeter();
    if (meter instanceof NextResponse) throw new Error('Expected a meter');
    await meter.run({ feature: 'model', mostMicros: 5000, details: { provider: 'openai', model: 'test-model' } }, async (paid) => paid(3000));
    expect(mocks.createClient).toHaveBeenCalledExactlyOnceWith(URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false } });
    expect(mocks.billing.mock.calls.map(([name]) => name)).toEqual(['reserve_usage', 'settle_usage']);
    expect(mocks.billing.mock.calls[0][1]).toMatchObject({ p_tenant_id: ROW.tenant_id, p_workspace_id: ROW.workspace_id, p_user_id: USER });
    // The person has no right to count, and the server never asks as the person.
    expect(mocks.rpc.mock.calls).toEqual([['ensure_personal_access']]);
  });

  it('lets a member of the workspace start, also one who is not in the organization', async () => {
    opens({ workspace_role: 'member', organization_role: null });
    expect(await usageMeter()).not.toBeInstanceOf(NextResponse);
  });
});

describe('usageMeter refuses', () => {
  afterEach(() => expect(mocks.billing).not.toHaveBeenCalled());

  it('a request without a person', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '42501' }, status: 401 });
    expect(await refusal()).toEqual([401, { error: 'Log in to do this.' }]);
  });

  it('the token of an app in the cookie, which is no session', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { access_token: appToken() } } });
    expect(await refusal()).toEqual([401, { error: 'Log in to do this.' }]);
  });

  it.each([null, { name: 'AuthSessionMissingError', status: 400 }, { name: 'AuthApiError', status: 403 }])('a person who is not known (%j)', async (error) => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error });
    expect(await refusal()).toEqual([401, { error: 'Log in to do this.' }]);
  });

  it.each([
    ['does not reach the project', () => mocks.getUser.mockResolvedValue({ data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 0 } })],
    ['is limited', () => mocks.getUser.mockResolvedValue({ data: { user: null }, error: { name: 'AuthApiError', status: 429 } })],
    ['fails', () => mocks.getUser.mockRejectedValue(new Error('no network'))],
  ])('as not checked when the question who asks %s', async (_name, arrange) => {
    arrange();
    expect(await refusal()).toEqual([503, NOT_CHECKED]);
  });

  it('as not checked when the sign-in service is slow', async () => {
    vi.useFakeTimers();
    mocks.getUser.mockReturnValue(new Promise(() => {}));
    const answer = refusal();
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect(await answer).toEqual([503, NOT_CHECKED]);
    vi.useRealTimers();
  });

  it('when the workspace cannot be opened', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' }, status: 404 });
    expect(await refusal()).toEqual([503, NOT_CHECKED]);
  });

  it('when the server has no secret key, and says so in the log', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    expect(await refusal()).toEqual([503, NOT_CHECKED]);
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledExactlyOnceWith('usage: the server has no secret key, so no paid request can start');
  });

  it.each(['guest', 'king'])('a person with the role %s', async (role) => {
    opens({ workspace_role: role, organization_role: null });
    expect(await refusal()).toEqual([403, { error: 'Guests cannot make anything here.' }]);
  });
});

it('gives no answer for another error', () => {
  expect(usageFailure(new Error('The model stopped.'))).toBeNull();
  expect(usageFailure(null)).toBeNull();
});
