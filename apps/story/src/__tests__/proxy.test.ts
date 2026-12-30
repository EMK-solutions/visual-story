import { NextRequest, NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RefreshedSession } from '@/lib/auth/refresh-session';
import { config, proxy } from '../proxy';

const session = vi.hoisted(() => ({ refreshSession: vi.fn() }));
vi.mock('@/lib/auth/refresh-session', () => session);

const ORIGIN = 'https://story.example';

function answer(signedIn: boolean): RefreshedSession {
  const response = NextResponse.next();
  response.cookies.set('visual-story-auth', signedIn ? 'renewed' : '', { maxAge: signedIn ? 100 : 0 });
  return { signedIn, response };
}

const send = (address: string, method = 'GET', headers: Record<string, string> = {}) => proxy(new NextRequest(`${ORIGIN}${address}`, { method, headers }));
const goesOn = (response: NextResponse): boolean => response.headers.get('x-middleware-next') === '1';

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
  session.refreshSession.mockReset().mockResolvedValue(answer(false));
});
afterEach(() => vi.unstubAllEnvs());

describe('the proxy without an account', () => {
  it('sends a locked page to the log-in page, and names the way back', async () => {
    const response = await send('/create?id=a&step=2');
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(`${ORIGIN}/auth/login?next=${encodeURIComponent('/create?id=a&step=2')}`);
    expect(response.cookies.get('visual-story-auth')?.maxAge).toBe(0);
  });

  it('answers a locked route with 401 and a sentence', async () => {
    const response = await send('/api/storyboards', 'POST');
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Log in to do this.' });
  });

  it('lets watching through', async () => {
    expect(goesOn(await send('/'))).toBe(true);
    expect(goesOn(await send('/api/use-cases/v2'))).toBe(true);
  });

  it('locks a production build that has no project', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    expect((await send('/create')).status).toBe(307);
    expect((await send('/api/models')).status).toBe(401);
    expect(goesOn(await send('/'))).toBe(true);
    expect(session.refreshSession).not.toHaveBeenCalled();
  });

  it('locks nothing on the dev server, unless a setting says so', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(goesOn(await send('/api/storyboards', 'POST'))).toBe(true);
    vi.stubEnv('STORY_REQUIRE_LOGIN', 'on');
    expect((await send('/api/storyboards', 'POST')).status).toBe(401);
  });
});

describe('the proxy and the token of an app', () => {
  const authorization = 'Bearer a.b.c';

  it.each(['GET', 'POST'])('lets a %s of the MCP endpoint go on, and neither reads nor renews a session there', async (method) => {
    const sent: Record<string, string>[] = [{}, { authorization }, { cookie: 'visual-story-auth=old' }];
    for (const headers of sent) {
      const response = await send('/api/mcp', method, headers);
      expect(goesOn(response)).toBe(true);
      expect(response.cookies.getAll()).toEqual([]);
    }
    expect(session.refreshSession).not.toHaveBeenCalled();
  });

  it.each(['/api/storyboards', '/api/mcp/', '/api/mcp/x'])('refuses it at %s', async (address) => {
    expect((await send(address, 'POST', { authorization })).status).toBe(401);
  });
});

it('lets a person with an account through, with the renewed cookie', async () => {
  session.refreshSession.mockResolvedValue(answer(true));
  const response = await send('/api/storyboards', 'POST');
  expect(goesOn(response)).toBe(true);
  expect(response.cookies.get('visual-story-auth')?.value).toBe('renewed');
});

it('keeps what needs an account out of shared caches, with and without an account', async () => {
  expect((await send('/lab/measure')).headers.get('Cache-Control')).toContain('no-store');
  session.refreshSession.mockResolvedValue(answer(true));
  expect((await send('/lab/measure')).headers.get('Cache-Control')).toContain('no-store');
});

describe('the addresses that the proxy sees', () => {
  const seen = (address: string): boolean => new RegExp(`^${config.matcher[0]}$`).test(address);

  it('are all, also with a dot', () => {
    for (const address of ['/', '/create', '/lab/gallery/still', '/api/storyboards/a.b', '/api/storyboards/x/voice/recordings', '/api/storyboards/x/voice/recordings/y/original/z']) {
      expect(seen(address), address).toBe(true);
    }
  });

  it('leave out the build files and the one large upload', () => {
    expect(seen('/_next/static/a.js')).toBe(false);
    expect(seen('/api/storyboards/x/voice/recordings/y/original')).toBe(false);
  });
});
