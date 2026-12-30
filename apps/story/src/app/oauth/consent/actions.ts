'use server';

import { redirect } from 'next/navigation';
import { decideConsent, type ConsentDecision, type ConsentProblem } from '@/lib/server/oauth-consent';

/** Anybody can call an action with anything: `decideConsent` checks the id, the session and the address. */
async function decide(id: string, decision: ConsentDecision): Promise<ConsentProblem> {
  const answer = await decideConsent(id, decision);
  if (answer.kind === 'go-on') redirect(answer.address);
  return answer;
}

/** Lets the app in and goes back to it. It returns only when that did not work. */
export async function allow(id: string): Promise<ConsentProblem> {
  return decide(id, 'allow');
}

/** Tells the app no. */
export async function deny(id: string): Promise<ConsentProblem> {
  return decide(id, 'deny');
}
