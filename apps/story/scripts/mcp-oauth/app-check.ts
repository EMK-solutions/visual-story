/** The checks of `trial.ts --server <address>`: what a token opens in the running app, and what it does not. */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createAuthServerClient } from '@emk/auth/server/create-auth-server-client';
import { isOpen } from '../../src/lib/auth/access';
import { SESSION_COOKIE } from '../../src/lib/auth/settings';

export interface AppFact {
  ok: boolean;
  seen: string;
}

export interface CheckedPerson {
  /** The token that the app Claude Code got for the person. */
  token: string;
  renewalToken: string;
  browserToken: string;
  browserRenewalToken: string;
}

export interface CheckedSite {
  /** The address of the MCP endpoint. */
  serverUrl: string;
  projectUrl: string;
  publishableKey: string;
}

export interface AppCheck extends CheckedSite {
  ann: CheckedPerson;
  ben: CheckedPerson;
  /** Ann presses *Disconnect*. */
  disconnectAnn(): Promise<void>;
}

const APP = path.resolve(__dirname, '../../src/app');
const MCP_PATH = '/api/mcp';

export interface ToolReply {
  isError: boolean;
  text: string;
}

export interface ToolCaller {
  call(name: string, args?: Record<string, unknown>): Promise<ToolReply>;
  close(): Promise<void>;
}

/** An MCP client that works with this token. */
export async function callTools(serverUrl: string, token: string): Promise<ToolCaller> {
  const client = new Client({ name: 'trial', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(serverUrl), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<ToolReply> => {
    const result = await client.callTool({ name, arguments: args });
    const [first] = result.content;
    return { isError: result.isError === true, text: first?.type === 'text' ? first.text : '' };
  };
  return { call, close: () => client.close() };
}

/** The cookies of a browser whose session holds these tokens. */
async function cookiesWith({ projectUrl, publishableKey }: CheckedSite, accessToken: string, refreshToken: string): Promise<string> {
  const jar = new Map<string, string>();
  const site = createAuthServerClient({
    url: projectUrl,
    publishableKey,
    cookieName: SESSION_COOKIE,
    secure: false,
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (changed) => changed.forEach(({ name, value }) => (value === '' ? jar.delete(name) : jar.set(name, value))),
    },
  });
  const { error } = await site.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
  if (error) throw new Error(`No session cookie: ${error.code ?? error.name}`);
  return [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
}

/** The addresses of all pages and routes that need an account, from the files. */
const lockedAddresses = (): string[] =>
  readdirSync(APP, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /(^|\/)(page|route)\.tsx?$/.test(file))
    .map((file) => `/${path.posix.dirname(file)}`.replace(/^\/\.$/, '/').replace(/\[[^\]]+\]/g, 'x1'))
    .filter((address) => address !== MCP_PATH && !isOpen(address, 'GET'));

/** Asks each locked address in each way and names what was not refused. */
async function openedBy(origin: string, headers: Record<string, string>): Promise<{ asked: number; opened: string[] }> {
  const wanted = lockedAddresses().flatMap((address) => ['GET', 'POST', 'PUT', 'DELETE'].map((method) => ({ address, method })));
  const opened: string[] = [];
  for (const { address, method } of wanted) {
    const response = await fetch(`${origin}${address}`, { method, headers, redirect: 'manual', body: method === 'GET' ? undefined : '{}' });
    await response.body?.cancel();
    const isRefused = response.status === 401 || (response.status === 307 && response.headers.get('location')?.includes('/auth/login') === true);
    // A method that a route does not have is refused before it, by Next.js; only where the proxy does not look.
    if (!isRefused && response.status !== 405) opened.push(`${method} ${address} (${response.status})`);
  }
  return { asked: wanted.length, opened };
}

async function toolFacts({ serverUrl, ann, ben }: AppCheck): Promise<AppFact[]> {
  const [mine, other] = [await callTools(serverUrl, ann.token), await callTools(serverUrl, ben.token)];
  const options = await mine.call('list_options');
  const scenes = [{ title: 'Waiting', shows: 'A queue', speech: 'Customers wait too long.' }];
  const created = await mine.call('create_storyboard', { name: 'Trial of the sign-in', scenes });
  const id = created.isError ? '' : (JSON.parse(created.text) as { storyboardId: string }).storyboardId;
  const listed = await mine.call('list_storyboards');
  const request = await mine.call('get_own_model_request', { storyboardId: id, mode: 'key-frames' });
  const [otherList, otherRead] = [await other.call('list_storyboards'), await other.call('get_storyboard', { storyboardId: id })];
  await Promise.all([mine.close(), other.close()]);
  return [
    { ok: !options.isError, seen: `initialize and list_options ${options.isError ? 'FAIL' : 'work'} for Ann` },
    { ok: id !== '', seen: `create_storyboard: ${id === '' ? created.text : 'made'}` },
    { ok: id !== '' && listed.text.includes(id), seen: `list_storyboards ${listed.text.includes(id) ? 'shows' : 'DOES NOT SHOW'} it` },
    { ok: !request.isError && request.text.startsWith('Part 1 of'), seen: `get_own_model_request, which calls /api/storyboard-agent in process: ${request.isError ? request.text : 'works'}` },
    { ok: !otherList.isError && !otherList.text.includes(id) && otherRead.isError, seen: `Ben: ${otherList.text.includes(id) ? 'SEES IT' : 'not in the list'}; by its id: ${otherRead.isError ? otherRead.text : 'READS IT'}` },
  ];
}

/** What the endpoint answers to a plain request with these headers. */
export async function statusOfMcp(serverUrl: string, headers: Record<string, string>): Promise<{ status: number; challenge: string }> {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const accept = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  const response = await fetch(serverUrl, { method: 'POST', headers: { ...accept, ...headers }, body });
  await response.body?.cancel();
  return { status: response.status, challenge: response.headers.get('www-authenticate') ?? '' };
}

/** What a token opens in the site that an app got by adding a second factor: nothing. */
export async function checkFactorToken(site: CheckedSite, { token, renewalToken }: { token: string; renewalToken: string }): Promise<AppFact[]> {
  const { origin } = new URL(site.serverUrl);
  const cookie = await cookiesWith(site, token, renewalToken);
  const known = await fetch(`${site.projectUrl}/auth/v1/user`, { headers: { apikey: site.publishableKey, authorization: `Bearer ${token}` } });
  const { status } = await fetch(`${origin}/api/storyboards`, { headers: { cookie } });
  const { asked, opened } = await openedBy(origin, { cookie });
  const mcp = await statusOfMcp(site.serverUrl, { authorization: `Bearer ${token}` });
  return [
    { ok: known.status === 200, seen: `a token after a second factor, which the auth server takes (${known.status})` },
    { ok: status === 401 && opened.length === 0, seen: `it in the cookie: GET /api/storyboards ${status}; ${asked} locked requests, opened: ${opened.join(', ') || 'none'}` },
    { ok: mcp.status === 401, seen: `it at ${MCP_PATH}: ${mcp.status}` },
  ];
}

/** Runs all checks. The last one disconnects the app of Ann. */
export async function checkApp(check: AppCheck): Promise<AppFact[]> {
  const { serverUrl, ann } = check;
  const { origin } = new URL(serverUrl);
  const facts = await toolFacts(check);
  const appCookie = await cookiesWith(check, ann.token, ann.renewalToken);
  const browserCookie = await cookiesWith(check, ann.browserToken, ann.browserRenewalToken);
  const bearer = { authorization: `Bearer ${ann.token}` };

  for (const [what, headers] of [['header', bearer], ['cookie', { cookie: appCookie }], ['header and cookie', { ...bearer, cookie: appCookie }]] as const) {
    const { status } = await fetch(`${origin}/api/storyboards`, { headers });
    const { asked, opened } = await openedBy(origin, headers);
    facts.push({ ok: status === 401 && opened.length === 0, seen: `the token in the ${what}: GET /api/storyboards ${status}; ${asked} locked requests, opened: ${opened.join(', ') || 'none'}` });
  }
  const control = await fetch(`${origin}/api/storyboards`, { headers: { cookie: browserCookie } });
  facts.push({ ok: control.status === 200, seen: `a browser session there: ${control.status}` });

  for (const [what, headers] of [['a browser session in the cookie', { cookie: browserCookie }], ['the app token in the cookie', { cookie: appCookie }], ['a browser token in the header', { authorization: `Bearer ${ann.browserToken}` }]] as const) {
    const { status } = await statusOfMcp(serverUrl, headers);
    facts.push({ ok: status === 401, seen: `${MCP_PATH} with ${what}: ${status}` });
  }
  const page = await statusOfMcp(serverUrl, { ...bearer, origin: 'https://evil.example' });
  facts.push({ ok: page.status === 403, seen: `from a page of another site: ${page.status}` });

  const before = await statusOfMcp(serverUrl, bearer);
  await check.disconnectAnn();
  const after = await statusOfMcp(serverUrl, bearer);
  facts.push({ ok: before.status === 200 && after.status === 401 && after.challenge.includes('error="invalid_token"'), seen: `before Disconnect ${before.status}, the next call after it ${after.status}` });
  return facts;
}
