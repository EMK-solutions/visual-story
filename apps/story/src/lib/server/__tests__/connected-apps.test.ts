import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_ID } from '@/lib/auth/__tests__/tokens';
import { ACCOUNT_WAIT_MS } from '@/lib/auth/within-wait';
import { connectedApps, disconnectApp } from '../connected-apps';

const mocks = vi.hoisted(() => ({ oauth: { listGrants: vi.fn(), revokeGrant: vi.fn() }, client: vi.fn(), hasPerson: vi.fn() }));
vi.mock('@/lib/auth/server', () => ({ createServerAuthClient: mocks.client, hasPerson: mocks.hasPerson }));

const CODEX_ID = '0e9c2f0e-7a3b-4c57-9d0e-0a4b7a1c5d12';
const grant = (id: string, name: string, granted_at: string) => ({ client: { id, name, uri: '', logo_uri: '' }, scopes: ['email'], granted_at });
const refusal = (status: number) => ({ data: null, error: { name: 'AuthApiError', status, code: 'some_code' } });
const log = vi.spyOn(console, 'error').mockImplementation(() => {});

beforeEach(() => {
  mocks.oauth.listGrants.mockReset().mockResolvedValue({ data: [], error: null });
  mocks.oauth.revokeGrant.mockReset().mockResolvedValue({ data: {}, error: null });
  mocks.client.mockReset().mockResolvedValue({ auth: { oauth: mocks.oauth } });
  mocks.hasPerson.mockReset().mockResolvedValue(true);
  log.mockClear();
});
afterEach(() => vi.useRealTimers());

describe('connectedApps', () => {
  it('gives the newest first', async () => {
    // As text, the time with a fraction would come before the one without.
    mocks.oauth.listGrants.mockResolvedValue({
      data: [grant(CODEX_ID, 'Codex', '2027-01-04T10:00:00Z'), grant(APP_ID, 'Claude Code', '2027-01-04T10:00:00.5Z')],
      error: null,
    });
    expect(await connectedApps()).toEqual({
      kind: 'ready',
      apps: [
        { clientId: APP_ID, name: 'Claude Code', connectedAt: '2027-01-04T10:00:00.5Z' },
        { clientId: CODEX_ID, name: 'Codex', connectedAt: '2027-01-04T10:00:00Z' },
      ],
    });
  });

  it('is ready without any', async () => expect(await connectedApps()).toEqual({ kind: 'ready', apps: [] }));

  it('fails when the auth server refuses', async () => {
    mocks.oauth.listGrants.mockResolvedValue(refusal(500));
    expect(await connectedApps()).toEqual({ kind: 'failed' });
    expect(log).toHaveBeenCalledOnce();
  });

  it('fails when no answer comes in time', async () => {
    vi.useFakeTimers();
    mocks.oauth.listGrants.mockReturnValue(new Promise(() => {}));
    const answer = connectedApps();
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect(await answer).toEqual({ kind: 'failed' });
  });

  it('fails without a project, and does not ask with the token of an app', async () => {
    mocks.hasPerson.mockResolvedValue(false);
    expect(await connectedApps()).toEqual({ kind: 'failed' });
    mocks.client.mockResolvedValue(null);
    expect(await connectedApps()).toEqual({ kind: 'failed' });
    expect(mocks.oauth.listGrants).not.toHaveBeenCalled();
  });
});

describe('disconnectApp', () => {
  it('takes the app out', async () => {
    expect(await disconnectApp(APP_ID)).toBe(true);
    expect(mocks.oauth.revokeGrant).toHaveBeenCalledExactlyOnceWith({ clientId: APP_ID });
  });

  it.each([[undefined], [''], ['claude-code'], [`${APP_ID}/x`], [[APP_ID]]])('refuses the id %j', async (id) => {
    expect(await disconnectApp(id)).toBe(false);
    expect(mocks.client).not.toHaveBeenCalled();
  });

  it('is done when the app is out already', async () => {
    mocks.oauth.revokeGrant.mockResolvedValue(refusal(404));
    expect(await disconnectApp(APP_ID)).toBe(true);
  });

  it.each([401, 500])('says no after a %s', async (status) => {
    mocks.oauth.revokeGrant.mockResolvedValue(refusal(status));
    expect(await disconnectApp(APP_ID)).toBe(false);
    expect(log).toHaveBeenCalledOnce();
  });

  it('says no when no answer comes in time', async () => {
    vi.useFakeTimers();
    mocks.oauth.revokeGrant.mockReturnValue(new Promise(() => {}));
    const answer = disconnectApp(APP_ID);
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect(await answer).toBe(false);
  });
});
