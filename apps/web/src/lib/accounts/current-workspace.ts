import { ensurePersonalAccess, type WorkspaceAnswer } from '@visual-flow/db';
import { withinWait } from '@/lib/auth/within-wait';
import { createClient } from '@/lib/supabase/server';

const NO_ANSWER: WorkspaceAnswer = { kind: 'failed', reason: 'no answer' };

/** The workspace of the person of this request. Creates it at the first use. Server only. Check `hasEnvVars` first. */
export async function currentWorkspace(): Promise<WorkspaceAnswer> {
  // Outside `withinWait`, because Next.js reads from its error that a page needs the request.
  const supabase = await createClient();
  const answer = await withinWait(() => ensurePersonalAccess(supabase), NO_ANSWER);
  if (answer.kind === 'failed') console.error('accounts: the workspace was not opened', answer.reason);
  return answer;
}
