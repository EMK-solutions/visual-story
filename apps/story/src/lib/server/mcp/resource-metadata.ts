import { getPublicOrigin } from 'mcp-handler';
import { loginRequired, NEEDS_ACCOUNT } from '@/lib/auth/access';
import { authSettings } from '@/lib/auth/settings';

/** How an app finds the log-in of the MCP endpoint: the 401 names the metadata, and the metadata names the auth server (RFC 9728). */

export const MCP_PATH = '/api/mcp';
const METADATA_PATH = '/.well-known/oauth-protected-resource';
/** Without `openid`, which fails on a project without asymmetric keys. */
const SCOPE = 'email';

/** The address of this site as the app sees it, also behind a proxy. */
export function publicOrigin(request: Request): string {
  try {
    return new URL(getPublicOrigin(request)).origin;
  } catch {
    // A broken `X-Forwarded-Host`.
    return new URL(request.url).origin;
  }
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
  return Response.json(metadata, { headers: { 'Cache-Control': 'max-age=3600' } });
}

/** The 401 after which an app logs in, or renews the token it sent. */
export function loginChallenge(request: Request, hasToken: boolean): Response {
  const parts = [...(hasToken ? ['error="invalid_token"'] : []), `scope="${SCOPE}"`, `resource_metadata="${publicOrigin(request)}${METADATA_PATH}${MCP_PATH}"`];
  return Response.json(NEEDS_ACCOUNT, { status: 401, headers: { 'WWW-Authenticate': `Bearer ${parts.join(', ')}` } });
}
