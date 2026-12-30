import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANN, APP_ID, appToken, browserToken } from '@/lib/auth/__tests__/tokens';
import { withAppPerson } from '@/lib/auth/client-token';
import { ACCOUNT_WAIT_MS } from '@/lib/auth/within-wait';
import { currentWorkspace } from '../current-workspace';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), createClient: vi.fn(), getSession: vi.fn() }));
vi.mock('@emk/auth/server/create-auth-server-client', () => ({ createAuthServerClient: mocks.createClient }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }), headers: async () => new Headers() }));

const ROW = {
  workspace_id: '3f0c2f0e-7a3b-4c57-9d0e-0a4b7a1c5d11',
  tenant_id: '8b1f6f52-2c4d-4e0a-8a51-6d9c1f3e7b22',
  workspace_role: 'admin',
  organization_role: 'owner',
};
const log = vi.spyOn(console, 'error').mockImplementation(() => {});

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
  mocks.rpc.mockReset();
  mocks.createClient.mockReset().mockReturnValue({ rpc: mocks.rpc, auth: { getSession: mocks.getSession } });
  mocks.getSession.mockReset().mockResolvedValue({ data: { session: { access_token: browserToken() } } });
  log.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('currentWorkspace', () => {
  it('passes the workspace on', async () => {
    mocks.rpc.mockResolvedValue({ data: [ROW], error: null, status: 200 });
    expect(await currentWorkspace()).toMatchObject({ kind: 'ready', workspace: { workspaceId: ROW.workspace_id } });
    expect(mocks.rpc).toHaveBeenCalledWith('ensure_personal_access');
    expect(log).not.toHaveBeenCalled();
  });

  it('does not log that nobody is signed in', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '42501' }, status: 401 });
    expect(await currentWorkspace()).toEqual({ kind: 'signed-out' });
    expect(log).not.toHaveBeenCalled();
  });

  it('is signed out for the token of an app in the cookie, and opens nothing', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { access_token: appToken() } } });
    mocks.rpc.mockResolvedValue({ data: [ROW], error: null, status: 200 });
    expect(await currentWorkspace()).toEqual({ kind: 'signed-out' });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('is that of the person of the app in a request of the app', async () => {
    const send = vi.fn<typeof fetch>(async () => Response.json([ROW]));
    vi.stubGlobal('fetch', send);
    const token = appToken();
    const answer = await withAppPerson({ token, clientId: APP_ID, userId: ANN.id, account: ANN.email, endsAt: 1_800_000_000_000 }, currentWorkspace);
    expect(answer).toMatchObject({ kind: 'ready', workspace: { workspaceId: ROW.workspace_id } });
    expect(new Headers(send.mock.calls[0]?.[1]?.headers).get('authorization')).toBe(`Bearer ${token}`);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it('is signed out without a project, and makes no client', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    expect(await currentWorkspace()).toEqual({ kind: 'signed-out' });
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it('logs a failure with its reason', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' }, status: 404 });
    expect(await currentWorkspace()).toEqual({ kind: 'failed', reason: 'PGRST202' });
    expect(log).toHaveBeenCalledWith('accounts: the workspace was not opened', 'PGRST202');
  });

  it('fails when there is no answer in time', async () => {
    vi.useFakeTimers();
    mocks.rpc.mockImplementation(() => new Promise(() => {}));
    const answer = currentWorkspace();
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect(await answer).toEqual({ kind: 'failed', reason: 'no answer' });
    expect(log).toHaveBeenCalledWith('accounts: the workspace was not opened', 'no answer');
  });
});
