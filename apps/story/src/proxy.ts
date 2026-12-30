import { withNext } from '@emk/auth/core/auth-urls';
import { NextResponse, type NextRequest } from 'next/server';
import { checksItself, isApiPath, isOpen, loginRequired, NEEDS_ACCOUNT } from '@/lib/auth/access';
import { refreshSession } from '@/lib/auth/refresh-session';
import { authSettings } from '@/lib/auth/settings';
import { LOGIN_PATH } from '@/lib/auth/site-config';

const PRIVATE = 'private, no-cache, no-store, must-revalidate, max-age=0';

function refuse(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  if (isApiPath(pathname)) return NextResponse.json(NEEDS_ACCOUNT, { status: 401 });
  return NextResponse.redirect(new URL(withNext(LOGIN_PATH, `${pathname}${search}`), request.nextUrl));
}

/** Keeps a session alive, and locks what needs an account (`lib/auth/access.ts`). Without a Supabase project nobody has one. */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  // Before the session: a cookie neither opens this route nor is renewed there.
  if (checksItself(request.nextUrl.pathname)) return NextResponse.next();
  const locked = loginRequired() && !isOpen(request.nextUrl.pathname, request.method);
  const settings = authSettings();
  if (settings === null) return locked ? refuse(request) : NextResponse.next();

  const { signedIn, response } = await refreshSession(request, settings);
  // What needs an account never goes into a shared cache, which would give it to everybody.
  if (locked) response.headers.set('Cache-Control', PRIVATE);
  if (!locked || signedIn) return response;
  const refusal = refuse(request);
  refusal.headers.set('Cache-Control', PRIVATE);
  // An ended session is also removed from the browser.
  for (const cookie of response.cookies.getAll()) refusal.cookies.set(cookie);
  return refusal;
}

export const config = {
  /**
   * Everything except the files of the build, and the upload of an original recording. Next.js keeps the body of a
   * request in memory for a proxy, and that file has up to 4 GB. Its route checks the account itself.
   * Never leave out paths with a dot: a name in an address may hold one.
   */
  matcher: ['/((?!_next/|api/storyboards/[^/]+/voice/recordings/[^/]+/original$).*)'],
};
