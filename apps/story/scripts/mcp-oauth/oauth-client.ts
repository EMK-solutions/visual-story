/**
 * An OAuth client for the terminal without a browser: it does what Claude Code and Codex do, up to the page where the
 * person says yes. For the trial and the checks by hand of the MCP sign-in (P4). It never prints a token or a code.
 */
import { createHash, randomBytes } from 'node:crypto';

const METADATA = '/.well-known/oauth-authorization-server';

export interface AuthServer {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  /** The value for the parameter `resource`. Null when a project was asked, which names none. */
  resource: string | null;
}

export interface AuthorizationInput {
  server: AuthServer;
  clientId: string;
  redirectUri: string;
  scope: string;
  resource?: string;
}

export interface StartedAuthorization {
  authorizationId: string;
  verifier: string;
  state: string;
}

export interface CodeInput {
  server: AuthServer;
  clientId: string;
  redirectUri: string;
  code: string;
  verifier: string;
  resource?: string;
}

export interface RenewalInput {
  server: AuthServer;
  clientId: string;
  refreshToken: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number;
  hasIdToken: boolean;
}

/** The server said no. The message holds its reason, never a token. */
export class OAuthRefusal extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(`${status} ${reason}`);
    this.name = 'OAuthRefusal';
  }
}

type Json = Record<string, unknown>;

async function jsonOf(response: Response): Promise<Json> {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === 'object' && body !== null ? (body as Json) : {};
}

function textIn(body: Json, key: string): string {
  const value = body[key];
  if (typeof value !== 'string' || value === '') throw new Error(`The answer has no ${key}.`);
  return value;
}

function refusalOf(status: number, body: Json): OAuthRefusal {
  const parts = ['error', 'error_code', 'error_description', 'msg', 'message'].flatMap((key) =>
    typeof body[key] === 'string' ? [body[key]] : [],
  );
  return new OAuthRefusal(status, parts.join(': ') || 'no reason');
}

async function readJson(address: string): Promise<Json> {
  const response = await fetch(address);
  const body = await jsonOf(response);
  if (!response.ok) throw refusalOf(response.status, body);
  return body;
}

/** The address of the metadata that a 401 of an MCP server names, or null. */
async function challengeOf(address: string): Promise<string | null> {
  const response = await fetch(address, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  await response.body?.cancel();
  if (response.status !== 401) return null;
  return /resource_metadata="([^"]+)"/.exec(response.headers.get('www-authenticate') ?? '')?.[1] ?? null;
}

/** Finds the log-in of an MCP server (from its 401) or of a Supabase project. */
export async function discover(serverOrProjectUrl: string): Promise<AuthServer> {
  const metadataAddress = await challengeOf(serverOrProjectUrl);
  let issuer = `${serverOrProjectUrl.replace(/\/$/, '')}/auth/v1`;
  let resource: string | null = null;
  if (metadataAddress !== null) {
    const metadata = await readJson(metadataAddress);
    const servers = metadata.authorization_servers;
    if (!Array.isArray(servers) || typeof servers[0] !== 'string') throw new Error('The metadata names no log-in.');
    issuer = servers[0];
    resource = textIn(metadata, 'resource');
  }
  const body = await readJson(`${issuer}${METADATA}`);
  return {
    issuer: textIn(body, 'issuer'),
    authorizationEndpoint: textIn(body, 'authorization_endpoint'),
    tokenEndpoint: textIn(body, 'token_endpoint'),
    resource,
  };
}

/** The address that an app opens in the browser, and what it keeps for itself. */
export function authorizationRequest(input: AuthorizationInput): { address: URL; verifier: string; state: string } {
  const verifier = randomBytes(32).toString('base64url');
  const state = randomBytes(16).toString('base64url');
  const address = new URL(input.server.authorizationEndpoint);
  address.search = new URLSearchParams({
    response_type: 'code',
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    scope: input.scope,
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    ...(input.resource === undefined ? {} : { resource: input.resource }),
  }).toString();
  return { address, verifier, state };
}

/** Asks for a log-in, and stops where a browser would show the consent page. */
export async function startAuthorization(input: AuthorizationInput): Promise<StartedAuthorization> {
  const { address, verifier, state } = authorizationRequest(input);
  const response = await fetch(address, { redirect: 'manual' });
  const location = response.headers.get('location');
  if (location === null) throw refusalOf(response.status, await jsonOf(response));
  const target = new URL(location);
  const authorizationId = target.searchParams.get('authorization_id');
  if (authorizationId === null) {
    throw refusalOf(response.status, Object.fromEntries(target.searchParams));
  }
  return { authorizationId, verifier, state };
}

async function askForTokens(server: AuthServer, fields: Record<string, string>): Promise<Tokens> {
  const response = await fetch(server.tokenEndpoint, { method: 'POST', body: new URLSearchParams(fields) });
  const body = await jsonOf(response);
  if (!response.ok) throw refusalOf(response.status, body);
  return {
    accessToken: textIn(body, 'access_token'),
    refreshToken: typeof body.refresh_token === 'string' ? body.refresh_token : null,
    expiresIn: Number(body.expires_in),
    hasIdToken: typeof body.id_token === 'string',
  };
}

export function exchangeCode(input: CodeInput): Promise<Tokens> {
  return askForTokens(input.server, {
    grant_type: 'authorization_code',
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    code: input.code,
    code_verifier: input.verifier,
    ...(input.resource === undefined ? {} : { resource: input.resource }),
  });
}

export function renew(input: RenewalInput): Promise<Tokens> {
  return askForTokens(input.server, {
    grant_type: 'refresh_token',
    client_id: input.clientId,
    refresh_token: input.refreshToken,
  });
}

/** What a token says about itself, not verified. */
export function claimsOf(token: string): Json {
  const claims: unknown = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
  if (typeof claims !== 'object' || claims === null) throw new Error('This is no token.');
  return claims as Json;
}
