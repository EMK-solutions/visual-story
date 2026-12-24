// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_WAIT_MS } from '../../auth/within-wait';
import { currentWorkspace } from '../current-workspace';

const client = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }));

const ROW = {
  workspace_id: '3f0c2f0e-7a3b-4c57-9d0e-0a4b7a1c5d11',
  tenant_id: '8b1f6f52-2c4d-4e0a-8a51-6d9c1f3e7b22',
  workspace_role: 'admin',
  organization_role: 'owner',
};
const log = vi.spyOn(console, 'error').mockImplementation(() => {});

beforeEach(() => {
  client.rpc.mockReset();
  log.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('currentWorkspace', () => {
  it('passes the workspace on', async () => {
    client.rpc.mockResolvedValue({ data: [ROW], error: null, status: 200 });
    expect(await currentWorkspace()).toMatchObject({ kind: 'ready', workspace: { workspaceId: ROW.workspace_id } });
    expect(client.rpc).toHaveBeenCalledWith('ensure_personal_access');
    expect(log).not.toHaveBeenCalled();
  });

  it('does not log that nobody is signed in', async () => {
    client.rpc.mockResolvedValue({ data: null, error: { code: '42501' }, status: 401 });
    expect(await currentWorkspace()).toEqual({ kind: 'signed-out' });
    expect(log).not.toHaveBeenCalled();
  });

  it('logs a failure with its reason', async () => {
    client.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' }, status: 404 });
    expect(await currentWorkspace()).toEqual({ kind: 'failed', reason: 'PGRST202' });
    expect(log).toHaveBeenCalledWith('accounts: the workspace was not opened', 'PGRST202');
  });

  it('fails when there is no answer in time', async () => {
    vi.useFakeTimers();
    client.rpc.mockImplementation(() => new Promise(() => {}));
    const answer = currentWorkspace();
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect(await answer).toEqual({ kind: 'failed', reason: 'no answer' });
    expect(log).toHaveBeenCalledWith('accounts: the workspace was not opened', 'no answer');
  });
});
