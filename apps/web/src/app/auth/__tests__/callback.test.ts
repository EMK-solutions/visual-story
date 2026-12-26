// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { GET } from '../callback/route';

const auth = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth }) }));

const targetOf = async (query: string) => (await GET(new NextRequest(`http://internal:3000/auth/callback?${query}`))).headers.get('location');

beforeEach(() => {
  auth.exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
});

it('answers with a path in the language of the page to return to', async () => {
  expect(await targetOf('code=one-time&next=/fr/projects')).toBe('/fr/projects');
  expect(await targetOf('error=access_denied&next=/fr/projects')).toBe('/fr/auth/error?reason=signInCancelled&next=%2Ffr%2Fprojects');
  expect(await targetOf('error=access_denied')).toBe('/en/auth/error?reason=signInCancelled');
  expect(await targetOf('code=one-time&next=https://evil.example/')).toBe('/en/dashboard');
});
