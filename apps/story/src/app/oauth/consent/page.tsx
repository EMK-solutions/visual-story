import { withNext } from '@emk/auth/core/auth-urls';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ConsentFailed } from '@/components/auth/ConsentFailed';
import { ConsentView } from '@/components/auth/ConsentView';
import { currentPerson } from '@/lib/auth/server';
import { LOGIN_PATH } from '@/lib/auth/site-config';
import { AUTHORIZATION_ID, readConsent } from '@/lib/server/oauth-consent';
import { allow, deny } from './actions';

export const metadata: Metadata = { title: 'Connect an app', robots: { index: false } };

interface ConsentPageProps {
  searchParams: Promise<{ authorization_id?: string | string[] }>;
}

/** Asks the person whether an app like Claude Code may work for them. The auth server sends the browser here. */
export default async function ConsentPage({ searchParams }: ConsentPageProps): Promise<React.JSX.Element> {
  const { authorization_id: id } = await searchParams;
  if (typeof id !== 'string' || !AUTHORIZATION_ID.test(id)) return <ConsentFailed kind="expired" />;
  const logInPage = withNext(LOGIN_PATH, `/oauth/consent?authorization_id=${id}`);
  const person = await currentPerson();
  if (person.kind === 'signed-out') redirect(logInPage);
  if (person.kind === 'failed') return <ConsentFailed kind="failed" />;
  const answer = await readConsent(id);
  if (answer.kind === 'go-on') redirect(answer.address);
  if (answer.kind !== 'ask') return <ConsentFailed kind={answer.kind} />;
  return <ConsentView id={id} clientName={answer.clientName} account={answer.account} logInPage={logInPage} allow={allow} deny={deny} />;
}
