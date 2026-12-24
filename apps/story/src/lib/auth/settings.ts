import type { AuthProvider } from '@emk/auth/core/auth-site-config';

/** The Supabase project of the accounts. Both values are public: the browser gets them. */
export interface AuthSettings {
  url: string;
  publishableKey: string;
}

/**
 * The session cookie. Cookies ignore the port, and by default the name comes from the host of the project, so the
 * local site of another product would overwrite it. `apps/web` uses the same name: one log-in for both apps.
 */
export const SESSION_COOKIE = 'visual-story-auth';

/** Null without a project: the app then runs without accounts. */
export function authSettings(): AuthSettings | null {
  // Written out, because the build replaces only the full names in the browser code.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && publishableKey ? { url, publishableKey } : null;
}

const KNOWN_PROVIDERS: readonly AuthProvider[] = ['google', 'github'];

/** `NEXT_PUBLIC_AUTH_PROVIDERS=google,github`. None by default: each one needs keys in the Supabase project first. */
export function authProviders(value: string | undefined = process.env.NEXT_PUBLIC_AUTH_PROVIDERS): AuthProvider[] {
  const named = (value ?? '').split(',').map((name) => name.trim().toLowerCase());
  return KNOWN_PROVIDERS.filter((provider) => named.includes(provider));
}
