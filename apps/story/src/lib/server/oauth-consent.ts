import type { AuthError, SupabaseClient } from '@supabase/supabase-js';
import { createServerAuthClient, hasPerson } from '@/lib/auth/server';
import { withinWait } from '@/lib/auth/within-wait';

/**
 * The question whether an outside app may work for a person (ADR-027). Only the person's own session in the cookie can
 * read or answer it, never the token of an app. The id of a request is never logged.
 */

export const AUTHORIZATION_ID = /^[A-Za-z0-9_-]{8,200}$/;

/** `expired`: too old, answered already, unknown, or opened by another account first. `failed`: nobody knows. */
export type ConsentProblem = { kind: 'expired' } | { kind: 'failed' };
/** The person decided. The address is on their own computer. */
export type ConsentEnd = { kind: 'go-on'; address: string };
export type ConsentAnswer = { kind: 'ask'; clientName: string; account: string } | ConsentEnd | ConsentProblem;
export type ConsentDecision = 'allow' | 'deny';

const EXPIRED: ConsentProblem = { kind: 'expired' };
const FAILED: ConsentProblem = { kind: 'failed' };

const OWN_COMPUTER: ReadonlySet<string> = new Set(['localhost', '127.0.0.1']);
/** What the auth server answers about a request that is no longer there. */
const GONE: ReadonlySet<number | undefined> = new Set([400, 404]);

/** Whether an address leads to an app on the person's own computer. The code never goes anywhere else. */
export function isAppAddress(address: string): boolean {
  if (!URL.canParse(address)) return false;
  const { protocol, hostname } = new URL(address);
  return protocol === 'http:' && OWN_COMPUTER.has(hostname);
}

function endAt(address: string): ConsentEnd | ConsentProblem {
  if (isAppAddress(address)) return { kind: 'go-on', address };
  console.error('oauth: the address of an app is not on this computer, so it was not followed');
  return FAILED;
}

function problemOf({ name, status, code }: AuthError): ConsentProblem {
  if (name === 'AuthApiError' && GONE.has(status)) return EXPIRED;
  console.error('oauth: the request of an app was not answered', { name, status, code });
  return FAILED;
}

/** Runs `ask` with the client of the person. Without a session it fails, and a new try leads to the log-in page. */
async function asPerson<T extends { kind: string }>(id: unknown, ask: (client: SupabaseClient, id: string) => Promise<T>): Promise<T | ConsentProblem> {
  if (typeof id !== 'string' || !AUTHORIZATION_ID.test(id)) return EXPIRED;
  // Outside `withinWait`, because Next.js reads from its error that a page needs the request.
  const client = await createServerAuthClient();
  if (client === null) return FAILED;
  return withinWait<T | ConsentProblem>(async () => ((await hasPerson(client)) ? ask(client, id) : FAILED), FAILED);
}

/** What the request asks. An app that the person allowed before gets its answer at once, so read a request only once. */
export function readConsent(id: unknown): Promise<ConsentAnswer> {
  return asPerson<ConsentAnswer>(id, async ({ auth }, authorizationId) => {
    const { data, error } = await auth.oauth.getAuthorizationDetails(authorizationId);
    if (error) return problemOf(error);
    if ('redirect_url' in data) return endAt(data.redirect_url);
    return { kind: 'ask', clientName: data.client.name, account: data.user.email || data.user.id };
  });
}

export function decideConsent(id: unknown, decision: ConsentDecision): Promise<ConsentEnd | ConsentProblem> {
  return asPerson<ConsentEnd | ConsentProblem>(id, async ({ auth }, authorizationId) => {
    const options = { skipBrowserRedirect: true };
    const { data, error } = await (decision === 'allow' ? auth.oauth.approveAuthorization(authorizationId, options) : auth.oauth.denyAuthorization(authorizationId, options));
    return error ? problemOf(error) : endAt(data.redirect_url);
  });
}
