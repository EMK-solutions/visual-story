import { createAuthBrowserClient, type AuthBrowserClient } from '@emk/auth/browser/create-auth-browser-client';
import { SESSION_COOKIE, type AuthSettings } from '@/lib/auth/settings';

/** The one Supabase client of the page: every call returns the same. */
export function browserAuthClient(settings: AuthSettings): AuthBrowserClient {
  return createAuthBrowserClient({ ...settings, cookieName: SESSION_COOKIE });
}
