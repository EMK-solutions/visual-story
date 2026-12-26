// @vitest-environment node
import { NextRequest, NextResponse } from 'next/server';
import { expect, it, vi } from 'vitest';
import proxy, { config } from '../proxy';

vi.mock('@/lib/supabase/middleware', () => ({
  updateSession: async () => {
    const response = NextResponse.next();
    response.cookies.set('visual-story-auth', 'renewed', { maxAge: 100, sameSite: 'lax', path: '/' });
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  },
}));

it('keeps the options of a renewed session, and the header that keeps it out of shared caches', async () => {
  const response = await proxy(new NextRequest('https://deck.example/en'));
  expect(response.cookies.get('visual-story-auth')).toMatchObject({ value: 'renewed', maxAge: 100, sameSite: 'lax' });
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
});

it('sees the pages and their data files, and no other files', () => {
  const seen = (address: string): boolean => config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(address));
  for (const address of ['/en/dashboard', '/en/dashboard.rsc', '/en/projects.rsc', '/en/dashboard.segments/_tree.segment.rsc']) {
    expect(seen(address), address).toBe(true);
  }
  for (const address of ['/logo.svg', '/_next/static/a.js', '/_next/a.rsc', '/api/ai']) expect(seen(address), address).toBe(false);
});
