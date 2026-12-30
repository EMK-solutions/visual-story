import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { NextRequest, type NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANN, appToken, browserToken, PROJECT_URL, secondFactorToken, sessionCookies } from '@/lib/auth/__tests__/tokens';
import { isOpen } from '@/lib/auth/access';
import { config, proxy } from '../proxy';

/**
 * The token of an app opens `/api/mcp` and nothing else. The addresses come from the files, so a new page or route is
 * tried here without a change of this test. The auth server says yes to every token, as the real one does.
 */

const site = vi.hoisted(() => ({ cookies: [] as { name: string; value: string }[], saveOriginal: vi.fn(), openWorkspace: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => site.cookies, set: vi.fn() }), headers: async () => new Headers() }));
vi.mock('@/lib/server/story-voices', () => ({ saveOriginal: site.saveOriginal }));

const SRC = path.resolve(__dirname, '..');
const ORIGIN = 'https://story.example';
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] as const;
const MCP = '/api/mcp';

const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map((file) => file.replaceAll('\\', '/'));
/** Every page and route of the app, with a sample value for each parameter. */
const places = sources
  .filter((file) => /^app\/(.*\/)?(page|route)\.tsx?$/.test(file))
  .map((file) => ({ file, address: file.replace(/^app/, '').replace(/\/[^/]+$/, '').replace(/\[[^\]]+\]/g, 'x1') || '/' }));
const isSeenByProxy = (address: string): boolean => config.matcher.some((matcher) => new RegExp(`^${matcher}$`).test(address));

interface Sent {
  bearer?: string;
  cookie?: string;
}
function requestOf(address: string, method: string, { bearer, cookie }: Sent): NextRequest {
  site.cookies = cookie === undefined ? [] : sessionCookies(cookie);
  const headers = {
    ...(bearer === undefined ? {} : { authorization: `Bearer ${bearer}` }),
    ...(cookie === undefined ? {} : { cookie: site.cookies.map(({ name, value }) => `${name}=${value}`).join('; ') }),
  };
  return new NextRequest(`${ORIGIN}${address}`, { method, headers });
}
const goesOn = (response: NextResponse): boolean => response.headers.get('x-middleware-next') === '1';

/** All that needs an account, by address and method. */
const locked = places
  .filter(({ address }) => address !== MCP && isSeenByProxy(address))
  .flatMap(({ address }) => METHODS.filter((method) => !isOpen(address, method)).map((method) => ({ address, method })));

/** What of it goes past the proxy with this. */
async function opened(sent: Sent): Promise<string[]> {
  const answers = await Promise.all(locked.map(async ({ address, method }) => ({ name: `${method} ${address}`, isOpened: goesOn(await proxy(requestOf(address, method, sent))) })));
  return answers.filter(({ isOpened }) => isOpened).map(({ name }) => name);
}

beforeEach(() => {
  site.openWorkspace.mockReset();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', PROJECT_URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    if (pathname === '/auth/v1/user') return Response.json(ANN);
    if (pathname === '/rest/v1/rpc/ensure_personal_access') site.openWorkspace();
    if (pathname === '/rest/v1/rpc/ensure_personal_access') return Response.json([{ workspace_id: ANN.id, tenant_id: ANN.id, workspace_role: 'admin', organization_role: 'owner' }]);
    throw new Error(`Not expected: ${pathname}`);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('behind the proxy', () => {
  it('nothing opens for the token of an app in the header', async () => expect(await opened({ bearer: appToken() })).toEqual([]));

  it('nothing opens for the token of an app in the cookie, or in both', async () => {
    expect(await opened({ cookie: appToken() })).toEqual([]);
    expect(await opened({ bearer: appToken(), cookie: appToken() })).toEqual([]);
  });

  it('nothing opens for a token with a second factor in the cookie', async () => expect(await opened({ cookie: secondFactorToken() })).toEqual([]));

  it('everything opens for the same person with a browser session, so the refusals mean something', async () => {
    expect(locked.length).toBeGreaterThan(300);
    expect((await opened({ cookie: browserToken() })).length).toBe(locked.length);
  });
});

describe('what the proxy does not see', () => {
  const unseen = places.filter(({ address }) => !isSeenByProxy(address));

  it('is only the large upload', () => {
    expect(unseen.map(({ address }) => address)).toEqual(['/api/storyboards/x1/voice/recordings/x1/original']);
  });

  it.each(unseen)('$address refuses the token of an app itself', async ({ file, address }) => {
    const route = (await import(path.join(SRC, file))) as Record<string, unknown>;
    const handlers = METHODS.flatMap((method) => (typeof route[method] === 'function' ? [{ method, handle: route[method] as (request: NextRequest, context: object) => Promise<Response> }] : []));
    expect(handlers.length).toBeGreaterThan(0);
    const statusOf = async ({ method, handle }: (typeof handlers)[number], sent: Sent): Promise<number> =>
      (await handle(requestOf(address, method, sent), { params: Promise.resolve({ id: 'x1', recordingId: 'x1' }) })).status;
    for (const handler of handlers) {
      expect(await statusOf(handler, { bearer: appToken() })).toBe(401);
      expect(await statusOf(handler, { cookie: appToken() })).toBe(401);
      expect(await statusOf(handler, { cookie: secondFactorToken() })).toBe(401);
      expect(site.openWorkspace).not.toHaveBeenCalled();
      // Refused for another reason, like a missing extension.
      expect(await statusOf(handler, { cookie: browserToken() })).not.toBe(401);
      expect(site.openWorkspace).toHaveBeenCalled();
      site.openWorkspace.mockReset();
    }
    expect(site.saveOriginal).not.toHaveBeenCalled();
    // The first import of a route loads the whole engine.
  }, 30_000);
});

describe('in the code', () => {
  const code = sources.filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__/'));
  const filesWith = (pattern: RegExp): string[] => code.filter((file) => pattern.test(readFileSync(path.join(SRC, file), 'utf8'))).sort();

  it('one file reads the header, and one gives a request its person', () => {
    expect(filesWith(/get\(['"]authorization['"]\)/i)).toEqual(['lib/auth/client-token.ts']);
    expect(filesWith(/\bwithAppPerson\b/)).toEqual(['lib/auth/client-token.ts', 'lib/server/mcp/request-guard.ts']);
    expect(filesWith(/\banswerMcpRequest\b/)).toEqual(['app/api/mcp/route.ts', 'lib/server/mcp/request-guard.ts']);
  });
});
