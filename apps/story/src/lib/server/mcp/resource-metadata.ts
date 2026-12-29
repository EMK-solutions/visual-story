import { getPublicOrigin } from 'mcp-handler';
import { loginRequired, NEEDS_ACCOUNT } from '@/lib/auth/access';
import { authSettings } from '@/lib/auth/settings';

/** How an app finds the log-in of the MCP endpoint: the 401 names the metadata, and the metadata names the auth server (RFC 9728). */

export const MCP_PATH = '/api/mcp';
const METADATA_PATH = '/.well-known/oauth-protected-resource';
/** Without `openid`, which fails on a project without asymmetric keys. */
const SCOPE = 'email';

const WEB_ORIGIN = /^https?:\/\/[^/]+$/i;

/** The address of this site as the app sees it, also behind a proxy. The request's own one when the forwarded one is broken. */
export function publicOrigin(request: Request): string {
  const forwarded = getPublicOrigin(request);
  const isWeb = WEB_ORIGIN.test(forwarded) && URL.canParse(forwarded);
  return new URL(isWeb ? forwarded : request.url).origin;
}

/** The address of the MCP endpoint, for a page, which has the headers of its request and no `Request`. */
export function mcpAddress(headers: Headers): string {
  return `${publicOrigin(new Request(`http://${headers.get('host') ?? 'localhost'}`, { headers }))}${MCP_PATH}`;
}

export function resourceMetadata(request: Request): Response {
  const settings = authSettings();
  if (!loginRequired() || settings === null) return Response.json({ error: 'There is no log-in here.' }, { status: 404 });
  const metadata = {
    resource: `${publicOrigin(request)}${MCP_PATH}`,
    authorization_servers: [`${settings.url}/auth/v1`],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ['header'],
    resource_name: 'Animastory',
  };
  // Not for a shared cache: the address comes from the headers of this request.
  return Response.json(metadata, { headers: { 'Cache-Control': 'private, max-age=3600' } });
}

/** The 401 after which an app logs in, or renews the token it sent. */
export function loginChallenge(request: Request, hasToken: boolean): Response {
  const parts = [...(hasToken ? ['error="invalid_token"'] : []), `scope="${SCOPE}"`, `resource_metadata="${publicOrigin(request)}${METADATA_PATH}${MCP_PATH}"`];
  return Response.json(NEEDS_ACCOUNT, { status: 401, headers: { 'WWW-Authenticate': `Bearer ${parts.join(', ')}` } });
}
