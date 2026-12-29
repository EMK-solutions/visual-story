import { createAuthServerClient } from '@emk/auth/server/create-auth-server-client';
import { isSecureRequest } from '@emk/auth/server/is-secure-request';
import { createClient, type AuthError, type SupabaseClient, type User } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { loginRequired, NEEDS_ACCOUNT } from './access';
import { appPerson, isBrowserToken } from './client-token';
import { authSettings, SESSION_COOKIE } from './settings';
import { withinWait } from './within-wait';

/**
 * The Supabase client of this request, or null without a project. Never keep it between requests. In a request of an app
 * it has the token of the app, and its `auth` throws.
 */
export async function createServerAuthClient(): Promise<SupabaseClient | null> {
  const settings = authSettings();
  if (settings === null) return null;
  const app = appPerson();
  if (app !== null) return createClient(settings.url, settings.publishableKey, { accessToken: async () => app.token });
  const store = await cookies();
  return createAuthServerClient({
    ...settings,
    cookieName: SESSION_COOKIE,
    secure: isSecureRequest(await headers()),
    cookies: {
      getAll: () => store.getAll(),
      setAll: (changed) => {
        try {
          for (const { name, value, options } of changed) store.set(name, value, options);
        } catch {
          // A server component cannot write cookies. `proxy.ts` has refreshed the session already.
        }
      },
    },
  });
}

/**
 * Whether this client of `createServerAuthClient` stands for a person: the one of an app at `/api/mcp`, or a session in
 * the cookie. The token of an app in the cookie is no session (`isBrowserSession`), or a program could open the whole
 * studio with it. The token is only read here: the auth server or the database must still take it.
 */
export async function hasPerson({ auth }: SupabaseClient): Promise<boolean> {
  // The client of an app has no `auth`.
  if (appPerson() !== null) return true;
  const token = (await auth.getSession()).data.session?.access_token;
  return token !== undefined && isBrowserToken(token);
}

/** The person of the session in the cookie, checked with the Supabase project. */
async function sessionUser(client: SupabaseClient): Promise<{ user: User | null; error: AuthError | null }> {
  const { data, error } = await client.auth.getUser();
  if (!data.user) return { user: null, error };
  return { user: (await hasPerson(client)) ? data.user : null, error: null };
}

async function currentUser(): Promise<User | null> {
  const client = await createServerAuthClient();
  if (client === null) return null;
  return withinWait(async () => (await sessionUser(client)).user, null);
}

/** The email or id of the person who is logged in. */
export async function currentAccount(): Promise<string | null> {
  const app = appPerson();
  if (app !== null) return app.account;
  const user = await currentUser();
  return user ? user.email || user.id : null;
}

export type PersonAnswer = { kind: 'person'; id: string } | { kind: 'signed-out' } | { kind: 'failed' };

const TOO_MANY_REQUESTS = 429;

/** The id of the person who is logged in. `failed`: the Supabase project did not answer, so nobody knows. */
export async function currentPerson(): Promise<PersonAnswer> {
  const app = appPerson();
  if (app !== null) return { kind: 'person', id: app.userId };
  const client = await createServerAuthClient();
  if (client === null) return { kind: 'signed-out' };
  return withinWait<PersonAnswer>(async () => {
    const { user, error } = await sessionUser(client);
    if (user) return { kind: 'person', id: user.id };
    const hasNoAnswer = error?.name === 'AuthRetryableFetchError' || error?.status === TOO_MANY_REQUESTS;
    return { kind: hasNoAnswer ? 'failed' : 'signed-out' };
  }, { kind: 'failed' });
}

/** For the one route that `proxy.ts` leaves out: the 401 answer, or null when the request may go on. */
export async function refusedWithoutAccount(): Promise<NextResponse | null> {
  if (!loginRequired() || (await currentAccount()) !== null) return null;
  return NextResponse.json(NEEDS_ACCOUNT, { status: 401 });
}
