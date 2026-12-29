import { ensurePersonalAccess, type WorkspaceAnswer } from '@visual-flow/db';
import { createServerAuthClient, hasPerson } from '@/lib/auth/server';
import { withinWait } from '@/lib/auth/within-wait';

const NO_ANSWER: WorkspaceAnswer = { kind: 'failed', reason: 'no answer' };

/**
 * The workspace of the person of this request. Creates it at the first use. Nobody has one without a Supabase project.
 * Server only. The later tables for stories take `workspaceId` from here. Never use an id from a request instead.
 */
export async function currentWorkspace(): Promise<WorkspaceAnswer> {
  // Outside `withinWait`, because Next.js reads from its error that a page needs the request.
  const client = await createServerAuthClient();
  if (client === null) return { kind: 'signed-out' };
  const answer = await withinWait<WorkspaceAnswer>(async () => ((await hasPerson(client)) ? ensurePersonalAccess(client) : { kind: 'signed-out' }), NO_ANSWER);
  if (answer.kind === 'failed') console.error('accounts: the workspace was not opened', answer.reason);
  return answer;
}
