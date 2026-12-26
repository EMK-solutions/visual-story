import { callbackRedirect } from '@emk/auth/server/callback-redirect';
import { NextResponse, type NextRequest } from 'next/server';
import { createServerAuthClient } from '@/lib/auth/server';
import { ERROR_PATH, storyAuthConfig } from '@/lib/auth/site-config';

/** A path without the site: behind a proxy, the address of the request can be an internal one. */
const redirectTo = (path: string): NextResponse => new NextResponse(null, { status: 307, headers: { Location: path } });

/** Where Google and GitHub send the browser back to: their code becomes a session. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const client = await createServerAuthClient();
  if (client === null) return redirectTo(ERROR_PATH);
  const target = await callbackRedirect({
    query: request.nextUrl.searchParams,
    config: storyAuthConfig(''),
    exchangeCode: (code) => client.auth.exchangeCodeForSession(code),
    onFailure: (failure) => console.error('auth/callback: the code was not exchanged', failure),
  });
  return redirectTo(target);
}
