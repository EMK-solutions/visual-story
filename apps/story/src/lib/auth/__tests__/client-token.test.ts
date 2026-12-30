import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError, AuthUnknownError } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appPerson, checkClientToken, clientIdIn, isBrowserToken, withAppPerson, type AppPerson } from '../client-token';
import { ACCOUNT_WAIT_MS } from '../within-wait';
import { ANN, APP_ID, appToken, browserToken, PROJECT_URL, secondFactorToken, sessionValue, tokenWith } from './tokens';

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createClient: vi.fn() }));
vi.mock('@supabase/supabase-js', async (importOriginal) => ({ ...(await importOriginal<typeof import('@supabase/supabase-js')>()), createClient: mocks.createClient }));

const NOW = 1_800_000_000_000;
const REFUSED = { kind: 'refused' };
const FAILED = { kind: 'failed' };

const withHeader = (authorization?: string, more: Record<string, string> = {}): Request =>
  new Request('https://story.example/api/mcp', { method: 'POST', headers: { ...(authorization === undefined ? {} : { authorization }), ...more } });
const check = (token: string) => checkClientToken(withHeader(`Bearer ${token}`));
const endingIn = (seconds: number, claims: object = {}): string => tokenWith({ sub: ANN.id, client_id: APP_ID, exp: NOW / 1000 + seconds, ...claims });
const person = (name: string): AppPerson => ({ token: `token-${name}`, clientId: APP_ID, userId: name, account: name, endsAt: NOW });

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', PROJECT_URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
  mocks.getUser.mockReset().mockResolvedValue({ data: { user: ANN }, error: null });
  mocks.createClient.mockReset().mockReturnValue({ auth: { getUser: mocks.getUser } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('a request that is refused before anybody is asked', () => {
  afterEach(() => expect(mocks.getUser).not.toHaveBeenCalled());

  it.each([
    ['has no header', undefined],
    ['has another kind of header', `Basic ${appToken()}`],
    ['has the token without its kind', appToken()],
    ['has no token', 'Bearer '],
    ['has two tokens', `Bearer ${appToken()} ${appToken()}`],
    ['has a text', 'Bearer abc'],
    ['has three parts that are not JSON', 'Bearer a.b.c'],
    ['has a token without fields', `Bearer ${tokenWith('null')}`],
    ['has a token with a part too many', `Bearer ${appToken()}.x`],
    ['has the token of a browser session', `Bearer ${browserToken()}`],
  ])('%s', async (_, header) => expect(await checkClientToken(withHeader(header))).toEqual(REFUSED));

  it.each([{ client_id: '' }, { client_id: 7 }, { client_id: null }, { client_id: undefined }, { exp: undefined }, { exp: 'later' }, { exp: null }])('has a token with %j', async (claims) =>
    expect(await checkClientToken(withHeader(`Bearer ${endingIn(3600, claims)}`), NOW)).toEqual(REFUSED));

  it('has the token only in the cookie', async () => {
    expect(await checkClientToken(withHeader(undefined, { cookie: `visual-story-auth=${sessionValue(appToken())}` }))).toEqual(REFUSED);
  });

  it.each([0, -1, -3600])('has a token that ended (%i seconds left)', async (seconds) => {
    expect(await checkClientToken(withHeader(`Bearer ${endingIn(seconds)}`), NOW)).toEqual(REFUSED);
  });

  it('comes to a site without a project', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    expect(await check(appToken())).toEqual(REFUSED);
  });
});

describe('the token of an app', () => {
  it.each(['Bearer', 'bearer', 'BEARER'])('is taken after "%s", and names the person', async (kind) => {
    const token = endingIn(3600);
    const person = { token, clientId: APP_ID, userId: ANN.id, account: ANN.email, endsAt: NOW + 3_600_000 };
    expect(await checkClientToken(withHeader(`${kind} ${token}`), NOW)).toEqual({ kind: 'person', person });
    expect(mocks.getUser).toHaveBeenCalledWith(token);
  });

  it.each([300, 1])('is taken until it ends (%i seconds left), and its end is known', async (seconds) => {
    expect(await checkClientToken(withHeader(`Bearer ${endingIn(seconds)}`), NOW)).toMatchObject({ kind: 'person', person: { endsAt: NOW + seconds * 1000 } });
  });

  it('is checked by a client that keeps no session', async () => {
    await check(appToken());
    expect(mocks.createClient).toHaveBeenCalledWith(PROJECT_URL, 'public-key', { auth: { persistSession: false, autoRefreshToken: false } });
  });

  it('names the person by the id where there is no email', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: ANN.id } }, error: null });
    expect(await check(appToken())).toMatchObject({ person: { account: ANN.id } });
  });

  it.each([
    // What supabase-js makes of the 403 `session_not_found` after *Disconnect*.
    ['after Disconnect', new AuthSessionMissingError()],
    ['with a wrong signature', new AuthApiError('invalid JWT', 403, 'bad_jwt')],
    ['of a person who is gone', new AuthApiError('no user', 403, 'user_not_found')],
  ])('is refused %s', async (_, error) => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error });
    expect(await check(appToken())).toEqual(REFUSED);
  });

  it.each([
    ['has too many requests', new AuthApiError('slow down', 429, 'over_request_rate_limit')],
    ['has a fault', new AuthApiError('broken', 500, 'unexpected_failure')],
    ['is not there', new AuthRetryableFetchError('fetch failed', 0)],
    ['answers with a page', new AuthUnknownError('no JSON', null)],
  ])('is not known when the auth server %s', async (_, error) => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error });
    expect(await check(appToken())).toEqual(FAILED);
  });

  it('is not known when the question fails or takes too long', async () => {
    mocks.getUser.mockRejectedValue(new Error('no network'));
    expect(await check(appToken())).toEqual(FAILED);
    vi.useFakeTimers();
    mocks.getUser.mockImplementation(() => new Promise(() => {}));
    const answer = check(appToken());
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect(await answer).toEqual(FAILED);
  });
});

describe('the person of a request', () => {
  it('is another one in each of two requests at the same time, and nobody after them', async () => {
    const slowly = (name: string, ms: number) =>
      withAppPerson(person(name), async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
        return appPerson()?.userId;
      });
    expect(await Promise.all([slowly('ann', 10), slowly('ben', 1)])).toEqual(['ann', 'ben']);
    expect(appPerson()).toBeNull();
  });

  it('stays for work that goes on after the answer', async () => {
    let ended: Promise<unknown> = Promise.resolve();
    withAppPerson(person('ann'), () => {
      ended = new Promise((resolve) => setTimeout(() => resolve(appPerson()?.userId), 5));
    });
    expect(appPerson()).toBeNull();
    expect(await ended).toBe('ann');
  });
});

it('finds the app in a token, and none in a browser session or a text', () => {
  expect([clientIdIn(appToken()), clientIdIn(browserToken()), clientIdIn('abc'), clientIdIn('')]).toEqual([APP_ID, null, null, null]);
});

describe('the token of a log-in in the browser', () => {
  it('is one without an app and without a second factor', () => {
    expect(isBrowserToken(browserToken())).toBe(true);
    expect(isBrowserToken(secondFactorToken({ aal: 'aal1', amr: [{ method: 'otp', timestamp: 1 }] }))).toBe(true);
    expect([appToken(), 'abc', ''].map(isBrowserToken)).toEqual([false, false, false]);
  });

  it.each<[string, object]>([
    ['the level of a second factor', { aal: 'aal2' }],
    ...['totp', 'mfa/phone', 'mfa/webauthn', 'mfa/recovery_code'].map((method) => [method, { aal: 'aal1', amr: [{ method: 'otp' }, { method }] }] as [string, object]),
    ['a second factor as a plain word', { amr: ['totp'] }],
  ])('is not one with %s', (_name, claims) => expect(isBrowserToken(secondFactorToken(claims))).toBe(false));
});
