import { AsyncLocalStorage } from 'node:async_hooks';
import { createClient } from '@supabase/supabase-js';
import { authSettings, type AuthSettings } from './settings';
import { withinWait } from './within-wait';

/**
 * The token that an outside app, like Claude Code, sends for a person who allowed it (ADR-027). It opens `/api/mcp` and
 * nothing else, so no other file reads an `Authorization` header. Never log a token.
 */

/** A person whose request came from an app they allowed. */
export interface AppPerson {
  token: string;
  clientId: string;
  userId: string;
  /** The email, else the id. */
  account: string;
  /** When the token ends, in milliseconds. */
  endsAt: number;
}

/** `failed`: the Supabase project did not answer, so nobody knows. */
export type TokenAnswer = { kind: 'person'; person: AppPerson } | { kind: 'refused' } | { kind: 'failed' };

const REFUSED: TokenAnswer = { kind: 'refused' };
const FAILED: TokenAnswer = { kind: 'failed' };

/**
 * What work needs that goes on after the answer: a run takes up to 300 seconds and saves with the token at its end. Only
 * such work asks for it. The endpoint takes a token until it ends, because Codex renews it only then and not after a 401.
 */
export const LEAST_TOKEN_SECONDS = 360;

const BEARER = /^bearer +(\S+)$/i;
const TOO_MANY_REQUESTS = 429;
const SERVER_FAULT = 500;

/** The token in the `Authorization` header, or null. */
export const bearerToken = (request: Request): string | null => BEARER.exec(request.headers.get('authorization') ?? '')?.[1] ?? null;

/** What a token says about itself, not verified. Null when it is not a token. */
function claimsIn(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const claims: unknown = JSON.parse(Buffer.from(parts[1] ?? '', 'base64url').toString('utf8'));
    return typeof claims === 'object' && claims !== null ? { ...claims } : null;
  } catch {
    return null;
  }
}

/** The claim `client_id` of a token, not verified. Null: a session of the browser, or no token. */
export function clientIdIn(token: string): string | null {
  const clientId = claimsIn(token)?.client_id;
  return typeof clientId === 'string' && clientId !== '' ? clientId : null;
}

/** Whether an entry of the claim `amr` names a second factor: `totp`, `mfa/phone`, `mfa/webauthn`, `mfa/recovery_code`. */
function isSecondFactor(entry: unknown): boolean {
  const method: unknown = typeof entry === 'object' && entry !== null && 'method' in entry ? entry.method : entry;
  return typeof method === 'string' && (method === 'totp' || method.startsWith('mfa/'));
}

/**
 * Whether these claims are those of a log-in in the browser. Those of an app are not. Those with a second factor are not
 * either: this site offers none, so no page of it made them, and such a token can come from the session of an app without
 * naming the app. Before the site offers a second factor, this rule needs another answer (ADR-027).
 */
export function isBrowserSession({ client_id, aal, amr }: { client_id?: unknown; aal?: unknown; amr?: unknown }): boolean {
  return !client_id && aal !== 'aal2' && !(Array.isArray(amr) && amr.some(isSecondFactor));
}

/** The same for a token, not verified. False when it is none. */
export function isBrowserToken(token: string): boolean {
  const claims = claimsIn(token);
  return claims !== null && isBrowserSession(claims);
}

/** Whether the auth server gave no answer about the token. An answer that cannot be read is none: a 500 can be a page of a proxy. */
const hasNoAnswer = ({ name, status = 0 }: { name: string; status?: number }): boolean =>
  name === 'AuthRetryableFetchError' || name === 'AuthUnknownError' || status === TOO_MANY_REQUESTS || status >= SERVER_FAULT;

/** Asks the auth server, which checks the signature, the end and the session of the token: *Disconnect* counts at once. */
async function askAuthServer({ url, publishableKey }: AuthSettings, token: string, clientId: string, endsAt: number): Promise<TokenAnswer> {
  const { auth } = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.getUser(token);
  if (error) return hasNoAnswer(error) ? FAILED : REFUSED;
  const { id, email } = data.user;
  return { kind: 'person', person: { token, clientId, userId: id, account: email || id, endsAt } };
}

/** Who sent the request, by the token in its header. A cookie is never read here. `now` in milliseconds. */
export async function checkClientToken(request: Request, now: number = Date.now()): Promise<TokenAnswer> {
  const settings = authSettings();
  const token = bearerToken(request);
  if (settings === null || token === null) return REFUSED;
  const clientId = clientIdIn(token);
  const end = claimsIn(token)?.exp;
  if (clientId === null || typeof end !== 'number' || end * 1000 <= now) return REFUSED;
  return withinWait(() => askAuthServer(settings, token, clientId, end * 1000), FAILED);
}

const current = new AsyncLocalStorage<AppPerson>();

/** Runs work as this person, also what goes on after the answer. Only the route of `/api/mcp` may call it. */
export const withAppPerson = <T>(person: AppPerson, work: () => T): T => current.run(person, work);

/** The person of a request that came from an app. Null: the session in the cookie counts. */
export const appPerson = (): AppPerson | null => current.getStore() ?? null;
