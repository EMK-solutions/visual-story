import { createAuthServerClient } from '@emk/auth/server/create-auth-server-client';
import { isSecureRequest } from '@emk/auth/server/is-secure-request';
import { NextResponse, type NextRequest } from 'next/server';
import { isBrowserSession } from './client-token';
import { SESSION_COOKIE, type AuthSettings } from './settings';
import { withinWait } from './within-wait';

export interface RefreshedSession {
  signedIn: boolean;
  /** The answer that goes on to the page, with the cookies of a refreshed session. */
  response: NextResponse;
}

/** Renews the session when it has run out, and says whether there is one. The token of an app in the cookie is none (`isBrowserSession`). It never throws: a failure, or a project that does not answer, means no session. */
export async function refreshSession(request: NextRequest, settings: AuthSettings): Promise<RefreshedSession> {
  let response = NextResponse.next({ request });
  const client = createAuthServerClient({
    ...settings,
    cookieName: SESSION_COOKIE,
    secure: isSecureRequest(request.headers, request.nextUrl.protocol),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (changed, headers) => {
        // The page reads the new cookies from the request, the browser from the answer.
        for (const { name, value } of changed) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of changed) response.cookies.set(name, value, options);
        // They keep the session out of shared caches.
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  const signedIn = await withinWait(async () => {
    const claims = (await client.auth.getClaims()).data?.claims;
    return Boolean(claims?.sub) && isBrowserSession(claims ?? {});
  }, false);
  return { signedIn, response };
}
