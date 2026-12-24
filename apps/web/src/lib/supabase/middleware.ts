import { createAuthServerClient } from "@emk/auth/server/create-auth-server-client";
import { isSecureRequest } from "@emk/auth/server/is-secure-request";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "../auth/site-config";
import { withinWait } from "../auth/within-wait";
import { hasEnvVars } from "../utils";
import { supabaseSettings } from "./settings";

// TODO: add more protected prefixes as needed
const protectedPrefixes = ["/dashboard", "/projects"];

/** The path as the router reads it: `/en/%64ashboard` is `/en/dashboard`. */
function decodedPath(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

// checks if the user is authenticated.
// If not and the path is protected, redirects to the login page
// (with redirect back to the protected path after login).
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  // If the env vars are not set, skip middleware check.
  if (!hasEnvVars) {
    return supabaseResponse;
  }

  // With Fluid compute, don't put this client in a global environment
  // variable. Always create a new one on each request.
  const supabase = createAuthServerClient({
    ...supabaseSettings(),
    cookieName: SESSION_COOKIE,
    secure: isSecureRequest(request.headers, request.nextUrl.protocol),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
        // They keep the session out of shared caches.
        Object.entries(headers).forEach(([name, value]) => supabaseResponse.headers.set(name, value));
      },
    },
  });

  // Do not run code between createAuthServerClient and
  // supabase.auth.getClaims(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  // IMPORTANT: If you remove getClaims() and you use server-side rendering
  // with the Supabase client, your users may be randomly logged out.
  // note: supabase.auth.getUser() always gets data from DB - slower. getClaims() gets data from JWT.
  const user = await withinWait(async () => (await supabase.auth.getClaims()).data?.claims, undefined);

  const pathname = request.nextUrl.pathname;
  const segments = decodedPath(pathname).split("/").filter(Boolean);
  const withoutLocale = segments.length > 0 && segments[0].length <= 5
    ? "/" + segments.slice(1).join("/")
    : "/" + segments.join("/");
  const isAuthOrLogin =
    withoutLocale.startsWith("/auth") || withoutLocale.startsWith("/login");

  // Only gate specific paths
  const isProtected = protectedPrefixes.some((p) => withoutLocale.startsWith(p));

  if (isProtected && !user && !isAuthOrLogin) {
    // no user, redirect to the localized login page with original path as query param
    const url = request.nextUrl.clone();
    url.pathname = segments.length > 0 && segments[0].length <= 5
      ? `/${segments[0]}/auth/login`
      : "/auth/login";
    // Preserve the original full pathname (including locale) as 'next' parameter
    url.search = '';
    url.searchParams.set('next', `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is.
  return supabaseResponse;
}
