import { canReadWorkspace, isWorkspaceMember } from '@emk/accounts/core/account-access';
import { describe, expect, it } from 'vitest';

import { ensurePersonalAccess, type AccountsClient, type WorkspaceAnswer } from './personal-access';

const ROW = {
  workspace_id: '3f0c2f0e-7a3b-4c57-9d0e-0a4b7a1c5d11',
  tenant_id: '8b1f6f52-2c4d-4e0a-8a51-6d9c1f3e7b22',
  workspace_role: 'admin',
  organization_role: 'owner',
};

function answerFor(answer: { data?: unknown; code?: string; status?: number }): Promise<WorkspaceAnswer> {
  const client: AccountsClient = {
    rpc: async () => ({
      data: answer.data ?? null,
      error: answer.code === undefined ? null : { code: answer.code },
      status: answer.status ?? 200,
    }),
  };
  return ensurePersonalAccess(client);
}

describe('ensurePersonalAccess', () => {
  it('gives the workspace, the organization and the roles', async () => {
    expect(await answerFor({ data: [ROW] })).toEqual({
      kind: 'ready',
      workspace: {
        workspaceId: ROW.workspace_id,
        organizationId: ROW.tenant_id,
        access: { workspaceRole: 'admin', organizationRole: 'owner' },
      },
    });
  });

  it('lets a guest without an organization role read, and no more', async () => {
    const answer = await answerFor({ data: [{ ...ROW, workspace_role: 'guest', organization_role: null }] });
    if (answer.kind !== 'ready') throw new Error('Expected a workspace');
    expect(canReadWorkspace(answer.workspace.access)).toBe(true);
    expect(isWorkspaceMember(answer.workspace.access)).toBe(false);
  });

  it('gives no right for a role that it does not know', async () => {
    const answer = await answerFor({ data: [{ ...ROW, workspace_role: 'king', organization_role: 'queen' }] });
    expect(answer).toMatchObject({ kind: 'ready', workspace: { access: { workspaceRole: null, organizationRole: null } } });
  });

  it.each([
    ['nobody is signed in', { status: 401, code: '42501' }],
    ['the token is bad', { status: 401, code: 'PGRST301' }],
    ['the person was deleted', { status: 409, code: '23503' }],
  ])('is signed out when %s', async (_name, answer) => {
    expect(await answerFor(answer)).toEqual({ kind: 'signed-out' });
  });

  it.each([
    ['the code of another error', { status: 404, code: 'PGRST202' }, 'PGRST202'],
    ['the status of an error without a code', { status: 502, code: '' }, '502'],
    ['0 without a network', { status: 0, code: '' }, '0'],
    ['no row', { data: [] }, 'unexpected answer'],
    ['several rows', { data: [ROW, ROW] }, 'unexpected answer'],
    ['nothing', { data: null }, 'unexpected answer'],
    ['a row of another shape', { data: [{ ...ROW, tenant_id: 7 }] }, 'unexpected answer'],
  ])('fails with %s', async (_name, answer, reason) => {
    expect(await answerFor(answer)).toEqual({ kind: 'failed', reason });
  });
});
