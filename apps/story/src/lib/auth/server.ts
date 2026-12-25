import { createAuthServerClient } from '@emk/auth/server/create-auth-server-client';
import { isSecureRequest } from '@emk/auth/server/is-secure-request';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { loginRequired, NEEDS_ACCOUNT } from './access';
import { authSettings, SESSION_COOKIE } from './settings';
import { withinWait } from './within-wait';

/** The Supabase client of this request, or null without a project. Never keep it between requests. */
export async function createServerAuthClient(): Promise<SupabaseClient | null> {
  const settings = authSettings();
  if (settings === null) return null;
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

/** The person who is logged in, checked with the Supabase project. */
async function currentUser(): Promise<User | null> {
  const client = await createServerAuthClient();
  if (client === null) return null;
  return withinWait(async () => (await client.auth.getUser()).data.user, null);
}

/** The email or id of the person who is logged in. */
export async function currentAccount(): Promise<string | null> {
  const user = await currentUser();
  return user ? user.email || user.id : null;
}

export type PersonAnswer = { kind: 'person'; id: string } | { kind: 'signed-out' } | { kind: 'failed' };

const TOO_MANY_REQUESTS = 429;

/** The id of the person who is logged in. `failed`: the Supabase project did not answer, so nobody knows. */
export async function currentPerson(): Promise<PersonAnswer> {
  const client = await createServerAuthClient();
  if (client === null) return { kind: 'signed-out' };
  return withinWait<PersonAnswer>(async () => {
    const { data, error } = await client.auth.getUser();
    if (data.user) return { kind: 'person', id: data.user.id };
    const hasNoAnswer = error?.name === 'AuthRetryableFetchError' || error?.status === TOO_MANY_REQUESTS;
    return { kind: hasNoAnswer ? 'failed' : 'signed-out' };
  }, { kind: 'failed' });
}

/** For the one route that `proxy.ts` leaves out: the 401 answer, or null when the request may go on. */
export async function refusedWithoutAccount(): Promise<NextResponse | null> {
  if (!loginRequired() || (await currentAccount()) !== null) return null;
  return NextResponse.json(NEEDS_ACCOUNT, { status: 401 });
}
