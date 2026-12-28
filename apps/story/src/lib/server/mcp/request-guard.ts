import { hostHeaderValidationResponse, localhostAllowedHostnames, localhostAllowedOrigins, originValidationResponse } from '@modelcontextprotocol/server';
import { loginRequired, NEEDS_ACCOUNT } from '@/lib/auth/access';

/** The answer that refuses a request to the MCP endpoint, or null. Until P4 nobody gets in where a log-in is required. */
export function refusedMcpRequest(request: Request): Response | null {
  // No `WWW-Authenticate` header: there is nothing a client could log in to yet.
  if (loginRequired()) return Response.json(NEEDS_ACCOUNT, { status: 401 });
  // A web page open in the person's browser must not reach the server of their machine (DNS rebinding).
  return hostHeaderValidationResponse(request, localhostAllowedHostnames()) ?? originValidationResponse(request, localhostAllowedOrigins()) ?? null;
}
