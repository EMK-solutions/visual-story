import { withNext } from '@emk/auth/core/auth-urls';
import type { BillingFailure } from '@emk/billing/server/billing-client';
import { readUsageSummary } from '@emk/billing/server/read-summary';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { WorkspaceFailed } from '@/components/auth/WorkspaceFailed';
import { UsageView } from '@/components/usage/UsageView';
import { currentWorkspace } from '@/lib/accounts/current-workspace';
import { createServerAuthClient } from '@/lib/auth/server';
import { LOGIN_PATH } from '@/lib/auth/site-config';
import { withinWait } from '@/lib/auth/within-wait';

export const metadata: Metadata = { title: 'Credits', robots: { index: false } };

const NO_ANSWER: BillingFailure = { kind: 'failed', code: null };

/** What the person sees of the credits of the organization: its rules in the database decide, not this page. */
async function Credits({ organizationId }: { organizationId: string }): Promise<React.JSX.Element> {
  // Outside `withinWait`, because Next.js reads from its error that a page needs the request.
  const client = await createServerAuthClient();
  const answer = client === null ? NO_ANSWER : await withinWait(() => readUsageSummary(client, organizationId), NO_ANSWER);
  if (answer.kind === 'failed') {
    console.error('usage: the credits were not read', { code: answer.code });
    return (
      <>
        <p role="alert">The credits could not be loaded. Try again in a moment.</p>
        {/* An empty address is this page. A full load, so the server asks again. */}
        <a href="" className="mt-4 inline-block underline underline-offset-4">
          Try again
        </a>
      </>
    );
  }
  if (answer.summary === null) return <p>Only members of the organization see its credits.</p>;
  return <UsageView summary={answer.summary} now={new Date()} />;
}

export default async function UsagePage(): Promise<React.JSX.Element> {
  const answer = await currentWorkspace();
  if (answer.kind === 'signed-out') redirect(withNext(LOGIN_PATH, '/usage'));
  if (answer.kind === 'failed') return <WorkspaceFailed />;
  return (
    <main className="flex justify-center px-4 py-10 sm:py-20">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-2xl font-semibold">Credits</h1>
        {await Credits({ organizationId: answer.workspace.organizationId })}
      </div>
    </main>
  );
}
