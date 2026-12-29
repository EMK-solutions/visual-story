import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANN } from '@/lib/auth/__tests__/tokens';
import { ACCOUNT_WAIT_MS } from '@/lib/auth/within-wait';
import { decideConsent, isAppAddress, readConsent } from '../oauth-consent';

const mocks = vi.hoisted(() => ({
  oauth: { getAuthorizationDetails: vi.fn(), approveAuthorization: vi.fn(), denyAuthorization: vi.fn() },
  client: vi.fn(),
  hasPerson: vi.fn(),
}));
vi.mock('@/lib/auth/server', () => ({ createServerAuthClient: mocks.client, hasPerson: mocks.hasPerson }));

const ID = 'abcd1234_-ABCD';
const BACK = 'http://localhost:21418/callback?code=c&state=s';
const REQUEST = { authorization_id: ID, client: { id: 'x', name: 'Claude Code' }, user: ANN };
const refusal = (name: string, status?: number) => ({ data: null, error: { name, status, code: 'some_code' } });
const answers = (data: unknown) => ({ data, error: null });
const log = vi.spyOn(console, 'error').mockImplementation(() => {});

beforeEach(() => {
  Object.values(mocks.oauth).forEach((call) => call.mockReset());
  mocks.client.mockReset().mockResolvedValue({ auth: { oauth: mocks.oauth } });
  mocks.hasPerson.mockReset().mockResolvedValue(true);
  log.mockClear();
});
afterEach(() => vi.useRealTimers());

const ways = [
  ['readConsent', () => readConsent(ID), mocks.oauth.getAuthorizationDetails],
  ['allow', () => decideConsent(ID, 'allow'), mocks.oauth.approveAuthorization],
  ['deny', () => decideConsent(ID, 'deny'), mocks.oauth.denyAuthorization],
] as const;

describe('a request to connect', () => {
  it('asks in the name of the app, and names the account', async () => {
    mocks.oauth.getAuthorizationDetails.mockResolvedValue(answers(REQUEST));
    expect(await readConsent(ID)).toEqual({ kind: 'ask', clientName: 'Claude Code', account: ANN.email });
  });

  it.each(ways)('%s: goes on to the app', async (_, call, asked) => {
    asked.mockResolvedValue(answers({ redirect_url: BACK }));
    expect(await call()).toEqual({ kind: 'go-on', address: BACK });
  });

  it('sends the decision of the person, and leaves the way back to the page', async () => {
    mocks.oauth.approveAuthorization.mockResolvedValue(answers({ redirect_url: BACK }));
    await decideConsent(ID, 'allow');
    expect(mocks.oauth.approveAuthorization).toHaveBeenCalledExactlyOnceWith(ID, { skipBrowserRedirect: true });
    expect(mocks.oauth.denyAuthorization).not.toHaveBeenCalled();
  });

  describe.each(ways)('%s', (_, call, asked) => {
    it.each([400, 404])('has run out after a %s', async (status) => {
      asked.mockResolvedValue(refusal('AuthApiError', status));
      expect(await call()).toEqual({ kind: 'expired' });
    });

    it.each([
      ['AuthRetryableFetchError', 0],
      ['AuthRetryableFetchError', 503],
      ['AuthApiError', 429],
      ['AuthApiError', 500],
      ['AuthApiError', 403],
      ['AuthSessionMissingError', 400],
      ['AuthUnknownError', undefined],
    ])('fails after %s %s, and the log has no id', async (name, status) => {
      asked.mockResolvedValue(refusal(name, status));
      expect(await call()).toEqual({ kind: 'failed' });
      expect(JSON.stringify(log.mock.calls)).not.toContain(ID);
    });

    it('fails without an answer in time', async () => {
      vi.useFakeTimers();
      asked.mockReturnValue(new Promise(() => {}));
      const answer = call();
      await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
      expect(await answer).toEqual({ kind: 'failed' });
    });

    it('does not follow an address on another computer', async () => {
      asked.mockResolvedValue(answers({ redirect_url: 'https://evil.example/callback?code=secret' }));
      expect(await call()).toEqual({ kind: 'failed' });
      expect(JSON.stringify(log.mock.calls)).not.toContain('secret');
    });

    it('sends nothing without a session of the person, as with the token of an app', async () => {
      mocks.hasPerson.mockResolvedValue(false);
      expect(await call()).toEqual({ kind: 'failed' });
      mocks.client.mockResolvedValue(null);
      expect(await call()).toEqual({ kind: 'failed' });
      expect(asked).not.toHaveBeenCalled();
    });
  });
});

it.each([undefined, null, '', 'short', 'a'.repeat(201), 'abcd/1234', 'abcd1234?x', 'abcd1234\n', '../../user', ['abcd1234'], { id: ID }])(
  'takes %j for a request that has run out, and asks nobody',
  async (id) => {
    expect(await readConsent(id)).toEqual({ kind: 'expired' });
    expect(await decideConsent(id, 'allow')).toEqual({ kind: 'expired' });
    expect(mocks.client).not.toHaveBeenCalled();
  },
);

describe('an address of an app', () => {
  it.each([BACK, 'http://127.0.0.1:21419/callback/2Al7EjAhuqBf?error=access_denied'])('is %s', (address) => expect(isAppAddress(address)).toBe(true));

  it.each([
    'https://localhost:21418/callback',
    'http://localhost.evil.example/callback',
    'http://localhost@evil.example/callback',
    'http://127.0.0.1.evil.example/',
    'http://192.168.0.7:21418/callback',
    'http://[::1]:21418/callback',
    '//localhost:21418/callback',
    '/create',
    'javascript:alert(1)//localhost',
    'cursor://localhost/callback',
    '',
  ])('is not %s', (address) => expect(isAppAddress(address)).toBe(false));
});
