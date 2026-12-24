import { createAuthBrowserClient, type AuthBrowserClient } from '@emk/auth/browser/create-auth-browser-client';
import { SESSION_COOKIE } from '@/lib/auth/site-config';
import { supabaseSettings } from './settings';

/** The one Supabase client of the page: every call returns the same. */
export function createClient(): AuthBrowserClient {
  return createAuthBrowserClient({ ...supabaseSettings(), cookieName: SESSION_COOKIE });
}
