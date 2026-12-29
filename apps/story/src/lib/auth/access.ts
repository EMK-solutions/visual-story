import { CALLBACK_PATH, ERROR_PATH, LOGIN_PATH } from './site-config';

/**
 * Who may open what: watching is open, making needs an account. The list below is everything that is open.
 * A page or route that is not in it is locked, so a new one is never open by accident.
 */

const OPEN_PAGES: ReadonlySet<string> = new Set(['/', LOGIN_PATH, CALLBACK_PATH, ERROR_PATH]);

/** The icon of the site, what the player reads, and where an app finds the log-in (`resource-metadata.ts`). Only GET: a route that also writes stays locked for that. */
const OPEN_READS: readonly RegExp[] = [
  /^\/icon\.svg$/,
  /^\/api\/frame-areas$/,
  /^\/api\/use-cases\/v2(\/[^/]+)?$/,
  /^\/photos\/[^/]+$/,
  /^\/\.well-known\/oauth-protected-resource(\/api\/mcp)?$/,
];

const READ_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD']);

export function isOpen(pathname: string, method: string): boolean {
  if (!READ_METHODS.has(method)) return false;
  return OPEN_PAGES.has(pathname) || OPEN_READS.some((pattern) => pattern.test(pathname));
}

/** The one route that takes no session: it asks for the token of an app itself (`request-guard.ts`). */
export const checksItself = (pathname: string): boolean => pathname === '/api/mcp';

/**
 * Whether the lock is on. Always in a production build. On the dev server only with `STORY_REQUIRE_LOGIN=on`, so
 * daily work and the scripts that call the app need no account.
 */
export function loginRequired(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env.NODE_ENV !== 'development' || env.STORY_REQUIRE_LOGIN === 'on';
}

export const isApiPath = (pathname: string): boolean => pathname === '/api' || pathname.startsWith('/api/');

/** What a locked API route answers. The pages show the sentence. */
export const NEEDS_ACCOUNT = { error: 'Log in to do this.' } as const;
