import { createAuthServerClient } from '@emk/auth/server/create-auth-server-client';
import { isSecureRequest } from '@emk/auth/server/is-secure-request';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';
import { SESSION_COOKIE } from '@/lib/auth/site-config';
import { withinWait } from '@/lib/auth/within-wait';
import { supabaseSettings } from './settings';

/** The Supabase client of this request. Never keep it in a global variable. */
export async function createClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();
  return createAuthServerClient({
    ...supabaseSettings(),
    cookieName: SESSION_COOKIE,
    secure: isSecureRequest(await headers()),
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // A Server Component cannot write cookies. `middleware.ts` has refreshed the session already.
        }
      },
    },
  });
}

/** The current user, checked with Supabase, or null. */
export async function getUser(): Promise<User | null> {
  const supabase = await createClient();
  return withinWait(async () => (await supabase.auth.getUser()).data.user, null);
}
