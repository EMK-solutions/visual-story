import type { AuthSiteConfig } from '@emk/auth/core/auth-site-config';
import { authProviders, botCheck } from './settings';

/** Everybody may create an account. "Allow new users to sign up" of the Supabase project must say the same. */
export const SIGN_UP_ENABLED = true;

export const LOGIN_PATH = '/auth/login';
export const CALLBACK_PATH = '/auth/callback';
export const ERROR_PATH = '/auth/error';

/** `siteUrl` is the origin of this site. A page that needs only paths may pass ''. */
export function storyAuthConfig(siteUrl: string): AuthSiteConfig {
  return {
    siteUrl,
    allowedReturnOrigins: [],
    providers: authProviders(),
    emailSignIn: true,
    signUpEnabled: SIGN_UP_ENABLED,
    botCheck: botCheck(),
    landingUrl: '/',
    paths: {
      login: LOGIN_PATH,
      callback: CALLBACK_PATH,
      error: ERROR_PATH,
      // The emails of this site hold only codes, no links, so no page confirms a link. These two are never opened.
      confirm: LOGIN_PATH,
      updatePassword: LOGIN_PATH,
    },
  };
}
