import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appPerson, type AppPerson, type TokenAnswer } from '@/lib/auth/client-token';
import { answerMcpRequest } from '../request-guard';

const mocks = vi.hoisted(() => ({ checkClientToken: vi.fn<() => Promise<TokenAnswer>>() }));
vi.mock('@/lib/auth/client-token', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/client-token')>()), ...mocks }));

const ANN: AppPerson = { token: 'token', clientId: 'app', userId: 'ann', account: 'ann@example.test', endsAt: 1_800_000_000_000 };
const work = vi.fn(async () => Response.json({ person: appPerson()?.userId ?? null }));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('STORY_REQUIRE_LOGIN', '');
  mocks.checkClientToken.mockReset().mockResolvedValue({ kind: 'refused' });
  work.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe('on a dev server without a log-in', () => {
  const send = (headers: Record<string, string>) => answerMcpRequest(new Request('http://localhost:3001/api/mcp', { method: 'POST', headers }), work);
  afterEach(() => expect(mocks.checkClientToken).not.toHaveBeenCalled());

  it.each(['evil.example', 'localhost.evil.example', ''])('a request for the host "%s" is refused', async (host) => {
    expect((await send(host === '' ? {} : { host })).status).toBe(403);
    expect(work).not.toHaveBeenCalled();
  });

  it.each(['https://evil.example', 'null'])('a page of the origin %s is refused', async (origin) => {
    expect((await send({ host: 'localhost:3001', origin })).status).toBe(403);
    expect(work).not.toHaveBeenCalled();
  });

  it.each(['localhost:3001', '127.0.0.1:3001', '[::1]:3001'])('a harness on %s, which sends no origin, gets in as nobody', async (host) => {
    expect(await (await send({ host })).json()).toEqual({ person: null });
  });

  it('a page of the machine itself gets in', async () => {
    expect((await send({ host: 'localhost:3001', origin: 'http://localhost:3001' })).status).toBe(200);
  });
});

describe.each([
  ['a hosted site', 'production', ''],
  ['a dev server with the lock', 'development', 'on'],
])('on %s', (_, nodeEnv, requireLogin) => {
  const send = (headers: Record<string, string> = {}) => answerMcpRequest(new Request('https://story.example/api/mcp', { method: 'POST', headers: { host: 'story.example', ...headers } }), work);
  const METADATA = 'resource_metadata="https://story.example/.well-known/oauth-protected-resource/api/mcp"';

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    vi.stubEnv('STORY_REQUIRE_LOGIN', requireLogin);
  });

  it.each([
    ['without a token', {}, `Bearer scope="email", ${METADATA}`],
    ['with only a cookie', { cookie: 'visual-story-auth=abc' }, `Bearer scope="email", ${METADATA}`],
    ['with a token that is refused', { authorization: 'Bearer abc' }, `Bearer error="invalid_token", scope="email", ${METADATA}`],
  ])('a request %s is told where to log in', async (_name, headers, challenge) => {
    const response = await send(headers);
    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe(challenge);
    expect(await response.json()).toEqual({ error: 'Log in to do this.' });
    expect(work).not.toHaveBeenCalled();
  });

  it('nobody is logged out when the account cannot be checked', async () => {
    mocks.checkClientToken.mockResolvedValue({ kind: 'failed' });
    const response = await send({ authorization: 'Bearer abc' });
    expect(response.status).toBe(503);
    expect(response.headers.get('www-authenticate')).toBeNull();
    expect(await response.json()).toEqual({ error: 'Your account could not be checked. Try again in a moment.' });
    expect(work).not.toHaveBeenCalled();
  });

  it('the work runs as the person of the token, and only the work', async () => {
    mocks.checkClientToken.mockResolvedValue({ kind: 'person', person: ANN });
    expect(await (await send({ authorization: 'Bearer abc' })).json()).toEqual({ person: 'ann' });
    expect(appPerson()).toBeNull();
  });

  it.each(['https://evil.example', 'http://localhost:3001', 'null'])('a page of the origin %s is refused before its token is looked at', async (origin) => {
    mocks.checkClientToken.mockResolvedValue({ kind: 'person', person: ANN });
    expect((await send({ authorization: 'Bearer abc', origin })).status).toBe(403);
    expect(mocks.checkClientToken).not.toHaveBeenCalled();
    expect(work).not.toHaveBeenCalled();
  });

  it('the own origin counts as the proxy names it', async () => {
    mocks.checkClientToken.mockResolvedValue({ kind: 'person', person: ANN });
    expect((await send({ origin: 'https://story.example' })).status).toBe(200);
    expect((await send({ origin: 'https://app.animastory.app', 'x-forwarded-host': 'app.animastory.app' })).status).toBe(200);
  });
});
