import { withNext } from '@emk/auth/core/auth-urls';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { WorkspaceFailed } from '@/components/auth/WorkspaceFailed';
import { StoryboardStudio } from '@/components/create/StoryboardStudio';
import { parseStudioParams, studioUrl } from '@/components/create/studio-steps';
import { currentWorkspace } from '@/lib/accounts/current-workspace';
import { loginRequired } from '@/lib/auth/access';
import { LOGIN_PATH } from '@/lib/auth/site-config';

export const metadata: Metadata = { title: 'Storyboard studio' };

export default async function CreatePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id, editionId, step } = parseStudioParams(await searchParams);
  if (loginRequired()) {
    const answer = await currentWorkspace();
    if (answer.kind === 'signed-out') redirect(withNext(LOGIN_PATH, studioUrl(id, step, editionId)));
    if (answer.kind === 'failed') return <WorkspaceFailed />;
  }
  return <StoryboardStudio initialId={id} initialEditionId={editionId} initialStep={step} />;
}
