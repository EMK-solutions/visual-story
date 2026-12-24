// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_WAIT_MS } from '../../auth/within-wait';
import { updateSession } from '../middleware';

const auth = vi.hoisted(() => ({ getClaims: vi.fn() }));
vi.mock('@emk/auth/server/create-auth-server-client', () => ({ createAuthServerClient: () => ({ auth }) }));
vi.mock('../../utils', () => ({ hasEnvVars: true }));
vi.mock('../settings', () => ({ supabaseSettings: () => ({ url: 'https://project.example', publishableKey: 'public-key' }) }));

const ORIGIN = 'https://deck.example';
const targetOf = async (address: string): Promise<string | null> =>
  (await updateSession(new NextRequest(`${ORIGIN}${address}`))).headers.get('location');

beforeEach(() => {
  auth.getClaims.mockReset().mockResolvedValue({ data: null });
});

describe('the pages that need an account', () => {
  it('lead to the log-in page in the same language, and name the way back', async () => {
    expect(await targetOf('/fr/projects?view=list')).toBe(
      `${ORIGIN}/fr/auth/login?next=${encodeURIComponent('/fr/projects?view=list')}`,
    );
    expect(await targetOf('/dashboard')).toBe(`${ORIGIN}/auth/login?next=%2Fdashboard`);
  });

  it.each(['/en/%64ashboard', '/en/%70rojects', '/%65n/dashboard'])('are found behind %s', async (address) => {
    expect(await targetOf(address)).toContain('/auth/login?next=');
  });

  it('stay locked when the project does not answer', async () => {
    vi.useFakeTimers();
    auth.getClaims.mockImplementation(() => new Promise(() => {}));
    const target = targetOf('/en/dashboard');
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect(await target).toContain('/en/auth/login');
    vi.useRealTimers();
  });

  it('open with an account', async () => {
    auth.getClaims.mockResolvedValue({ data: { claims: { sub: 'user-1' } } });
    expect(await targetOf('/en/dashboard')).toBeNull();
  });

  it.each(['/en', '/en/slide-editor', '/en/auth/login'])('are not %s', async (address) => {
    expect(await targetOf(address)).toBeNull();
  });
});
