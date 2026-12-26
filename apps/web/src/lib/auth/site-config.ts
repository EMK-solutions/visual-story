import type { AuthProvider, AuthSiteConfig } from '@emk/auth/core/auth-site-config';
import { hasLocale } from 'next-intl';
import { routing } from '@/lib/i18n-routing';

/**
 * The session cookie. `apps/story` uses the same name and the same Supabase project, so on one host one log-in works
 * in both apps. Without a name of its own, the local site of another product would overwrite the session.
 */
export const SESSION_COOKIE = 'visual-story-auth';

/** Everybody may create an account. "Allow new users to sign up" of the Supabase project must say the same. */
const SIGN_UP_ENABLED = true;

const KNOWN_PROVIDERS: readonly AuthProvider[] = ['google', 'github'];

/** `NEXT_PUBLIC_AUTH_PROVIDERS=google,github`. None by default: each one needs keys in the Supabase project first. */
function authProviders(): AuthProvider[] {
  const named = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? '').split(',').map((name) => name.trim().toLowerCase());
  return KNOWN_PROVIDERS.filter((provider) => named.includes(provider));
}

/** `siteUrl` is the origin of this site. A page that needs only paths may pass ''. An unknown locale gives the default one. */
export function webAuthConfig({ siteUrl, locale: asked }: { siteUrl: string; locale: string }): AuthSiteConfig {
  const locale = hasLocale(routing.locales, asked) ? asked : routing.defaultLocale;
  const login = `/${locale}/auth/login`;
  return {
    siteUrl,
    allowedReturnOrigins: [],
    providers: authProviders(),
    emailSignIn: true,
    signUpEnabled: SIGN_UP_ENABLED,
    landingUrl: `/${locale}/dashboard`,
    paths: {
      login,
      callback: '/auth/callback',
      error: `/${locale}/auth/error`,
      // The emails of this site hold only codes, no links, so no page confirms a link. These two are never opened.
      confirm: login,
      updatePassword: login,
    },
  };
}
