import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refusedMcpRequest } from '../request-guard';

const request = (headers: Record<string, string> = { host: 'localhost:3001' }) => new Request('http://localhost:3001/api/mcp', { method: 'POST', headers });

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('STORY_REQUIRE_LOGIN', '');
});
afterEach(() => vi.unstubAllEnvs());

describe('who may ask the MCP endpoint', () => {
  it.each([
    ['outside development', 'production', ''],
    ['in development with the lock on', 'development', 'on'],
  ])('is nobody %s', async (_, nodeEnv, requireLogin) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    vi.stubEnv('STORY_REQUIRE_LOGIN', requireLogin);
    const refused = refusedMcpRequest(request({ host: 'localhost:3001', cookie: 'sb-session=abc' }));
    expect(refused?.status).toBe(401);
    expect(refused?.headers.get('www-authenticate')).toBeNull();
    expect(await refused?.json()).toEqual({ error: 'Log in to do this.' });
  });

  it.each(['evil.example', 'localhost.evil.example', ''])('is not a request for the host "%s"', (host) => {
    expect(refusedMcpRequest(request(host === '' ? {} : { host }))?.status).toBe(403);
  });

  it.each(['https://evil.example', 'null'])('is not a page of the origin %s', (origin) => {
    expect(refusedMcpRequest(request({ host: 'localhost:3001', origin }))?.status).toBe(403);
  });

  it.each(['localhost:3001', '127.0.0.1:3001', '[::1]:3001'])('is a harness on %s, which sends no origin', (host) => {
    expect(refusedMcpRequest(request({ host }))).toBeNull();
  });

  it('is a page of the machine itself', () => {
    expect(refusedMcpRequest(request({ host: 'localhost:3001', origin: 'http://localhost:3001' }))).toBeNull();
  });
});
