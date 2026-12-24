// @vitest-environment node
import { NextRequest, NextResponse } from 'next/server';
import { expect, it, vi } from 'vitest';
import proxy from '../proxy';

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
