import { accountAccessFromRoles, type AccountAccess } from '@emk/accounts/core/account-access';
import { z } from 'zod';

export interface CurrentWorkspace {
  workspaceId: string;
  organizationId: string;
  access: AccountAccess;
}

export type WorkspaceAnswer =
  | { kind: 'ready'; workspace: CurrentWorkspace }
  | { kind: 'signed-out' }
  /** `reason` is for the log, never for the page. */
  | { kind: 'failed'; reason: string };

/** The part of a Supabase client that is needed. A type of its own, so an app can pass the client of its own version. */
export interface AccountsClient {
  rpc(
    name: 'ensure_personal_access',
  ): PromiseLike<{ data: unknown; error: { code: string } | null; status: number }>;
}

const UNAUTHORIZED = 401;
/** The person was deleted, but the token is still valid. */
const FOREIGN_KEY_VIOLATION = '23503';

const answerSchema = z.tuple([
  z.object({
    workspace_id: z.uuid(),
    tenant_id: z.uuid(),
    workspace_role: z.string(),
    /** Null for a person who is only in the workspace. */
    organization_role: z.string().nullable(),
  }),
]);

/** The current workspace of the person of this client. Creates it at the first use. */
export async function ensurePersonalAccess(client: AccountsClient): Promise<WorkspaceAnswer> {
  const { data, error, status } = await client.rpc('ensure_personal_access');
  if (status === UNAUTHORIZED || error?.code === FOREIGN_KEY_VIOLATION) return { kind: 'signed-out' };
  if (error) return { kind: 'failed', reason: error.code || String(status) };

  const answer = answerSchema.safeParse(data);
  if (!answer.success) return { kind: 'failed', reason: 'unexpected answer' };
  const [row] = answer.data;
  return {
    kind: 'ready',
    workspace: {
      workspaceId: row.workspace_id,
      organizationId: row.tenant_id,
      access: accountAccessFromRoles({ organizationRole: row.organization_role, workspaceRole: row.workspace_role }),
    },
  };
}
