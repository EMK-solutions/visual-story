import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GET as getAtRoot } from '@/app/.well-known/oauth-protected-resource/route';
import { GET as getForMcp } from '@/app/.well-known/oauth-protected-resource/api/mcp/route';
import { mcpAddress, publicOrigin } from '../resource-metadata';

const METADATA = 'https://story.example/.well-known/oauth-protected-resource';
const ways: [string, typeof getAtRoot, string][] = [
  ['the root', getAtRoot, METADATA],
  ['the endpoint', getForMcp, `${METADATA}/api/mcp`],
];

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
});
afterEach(() => vi.unstubAllEnvs());

it.each(ways)('names the log-in at the address of %s', async (_, get, address) => {
  const response = get(new Request(address));
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, max-age=3600');
  expect(await response.json()).toEqual({
    resource: 'https://story.example/api/mcp',
    authorization_servers: ['https://project.example/auth/v1'],
    scopes_supported: ['email'],
    bearer_methods_supported: ['header'],
    resource_name: 'Animastory',
  });
});

it.each(ways)('names the outside address behind a proxy, at %s', async (_, get) => {
  const headers = { 'x-forwarded-host': 'app.animastory.app', 'x-forwarded-proto': 'https' };
  expect(await get(new Request('http://10.0.0.1:3000/x', { headers })).json()).toMatchObject({ resource: 'https://app.animastory.app/api/mcp' });
});

it.each(ways)('is not there where nobody logs in, at %s', (_, get, address) => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
  expect(get(new Request(address)).status).toBe(404);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example');
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('STORY_REQUIRE_LOGIN', '');
  expect(get(new Request(address)).status).toBe(404);
});

it.each<Record<string, string>>([
  { 'x-forwarded-host': 'a b"c' },
  { 'x-forwarded-host': 'app.animastory.app', 'x-forwarded-proto': 'foo' },
  { 'x-forwarded-host': 'app.animastory.app', 'x-forwarded-proto': 'ftp' },
  { 'x-forwarded-host': 'app.animastory.app', 'x-forwarded-proto': 'https://other.example/' },
  { forwarded: 'host=app.animastory.app;proto=foo' },
])('takes the address of the request when the forwarded one is broken: %j', async (headers) => {
  const request = new Request('https://story.example/x', { headers });
  expect(publicOrigin(request)).toBe('https://story.example');
  expect(await getForMcp(request).json()).toMatchObject({ resource: 'https://story.example/api/mcp' });
});

it.each([
  [{ host: 'localhost:3101' }, 'http://localhost:3101/api/mcp'],
  [{ host: 'localhost:3101', 'x-forwarded-host': 'localhost:3101', 'x-forwarded-proto': 'http' }, 'http://localhost:3101/api/mcp'],
  [{ host: '10.0.0.1:3000', 'x-forwarded-host': 'app.animastory.app', 'x-forwarded-proto': 'https' }, 'https://app.animastory.app/api/mcp'],
])('gives a page the address of the endpoint, from %j', (headers, address) => {
  expect(mcpAddress(new Headers(headers))).toBe(address);
});
