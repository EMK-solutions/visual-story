import { callbackRedirect } from '@emk/auth/server/callback-redirect';
import { NextResponse, type NextRequest } from 'next/server';
import { webAuthConfig } from '@/lib/auth/site-config';
import { createClient } from '@/lib/supabase/server';

/** Where Google and GitHub send the browser back to: their code becomes a session. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = request.nextUrl;
  // This page has no language of its own. The page to return to has one.
  const locale = searchParams.get('next')?.split('/')[1] ?? '';
  const target = await callbackRedirect({
    query: searchParams,
    config: webAuthConfig({ siteUrl: '', locale }),
    exchangeCode: async (code) => (await createClient()).auth.exchangeCodeForSession(code),
    onFailure: (failure) => console.error('auth/callback: the code was not exchanged', failure),
  });
  // A path without the site: behind a proxy, the address of the request can be an internal one.
  return new NextResponse(null, { status: 307, headers: { Location: target } });
}
