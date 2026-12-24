import { NextRequest } from 'next/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { GET } from '../callback/route';

const auth = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn() }));
vi.mock('@/lib/auth/server', () => ({ createServerAuthClient: async () => ({ auth }) }));

const targetOf = async (query: string) => (await GET(new NextRequest(`http://internal:3000/auth/callback?${query}`))).headers.get('location');

beforeEach(() => {
  auth.exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
});

it('answers with a path, never with the internal address of the server', async () => {
  expect(await targetOf('code=one-time&next=/create?id=1')).toBe('/create?id=1');
  expect(await targetOf('code=one-time&next=https://evil.example/')).toBe('/');
  expect(await targetOf('error=access_denied')).toBe('/auth/error?reason=signInCancelled');
});
