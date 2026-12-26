import type { UsageSummary } from '@emk/billing/core/usage-summary';
import type { readUsageSummary } from '@emk/billing/server/read-summary';
import type { WorkspaceAnswer } from '@visual-flow/db';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_WAIT_MS } from '@/lib/auth/within-wait';
import UsagePage, { metadata } from '../page';

const mocks = vi.hoisted(() => ({ currentWorkspace: vi.fn<() => Promise<WorkspaceAnswer>>(), read: vi.fn<typeof readUsageSummary>(), client: { rpc: vi.fn() } }));
vi.mock('@/lib/accounts/current-workspace', () => ({ currentWorkspace: mocks.currentWorkspace }));
vi.mock('@/lib/auth/server', () => ({ createServerAuthClient: async () => mocks.client }));
vi.mock('@emk/billing/server/read-summary', () => ({ readUsageSummary: mocks.read }));
// The real one stops the page with an error too.
vi.mock('next/navigation', () => ({
  redirect: (address: string) => {
    throw new Error(`redirect to ${address}`);
  },
}));

const SUMMARY: UsageSummary = {
  onLimit: 'stop',
  monthlyCredits: 3000,
  usedCredits: 500,
  usedPrepaidCredits: 0,
  reservedCredits: 0,
  prepaidCreditsLeft: 0,
  creditsLeft: 2500,
  resetsAt: '2027-01-01T00:00:00.000Z',
  prepaidExpiresAt: null,
};
const log = vi.spyOn(console, 'error').mockImplementation(() => {});
const page = async (): Promise<string> => renderToStaticMarkup(await UsagePage());

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T12:00:00.000Z') });
  mocks.read.mockReset();
  log.mockClear();
  mocks.currentWorkspace.mockResolvedValue({
    kind: 'ready',
    workspace: { workspaceId: 'w', organizationId: 'o', access: { workspaceRole: 'admin', organizationRole: 'owner' } },
  });
});
afterEach(() => vi.useRealTimers());

describe('UsagePage', () => {
  it('shows the credits of the organization, read as the person', async () => {
    mocks.read.mockResolvedValue({ kind: 'ready', summary: SUMMARY });
    const html = await page();
    expect(html).toMatch(/<h2[^>]*>Credits<\/h2>/);
    expect(html).toContain('3,000');
    expect(html).toContain('2,500');
    expect(html).toContain('January 1');
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith(mocks.client, 'o');
  });

  it('says that only members see them', async () => {
    mocks.read.mockResolvedValue({ kind: 'ready', summary: null });
    expect(await page()).toContain('<p>Only members of the organization see its credits.</p>');
  });

  it('says that they could not be loaded, without the reason, and offers another try', async () => {
    mocks.read.mockResolvedValue({ kind: 'failed', code: '42501' });
    const html = await page();
    expect(html).toContain('<p role="alert">The credits could not be loaded. Try again in a moment.</p>');
    expect(html).toMatch(/<a href=""[^>]*>Try again<\/a>/);
    expect(html).not.toContain('42501');
    expect(log).toHaveBeenCalledExactlyOnceWith('usage: the credits were not read', { code: '42501' });
  });

  it('says the same when there is no answer in time', async () => {
    mocks.read.mockReturnValue(new Promise(() => {}));
    const html = page();
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect(await html).toContain('The credits could not be loaded.');
  });

  it('leads to the log-in page and back', async () => {
    mocks.currentWorkspace.mockResolvedValue({ kind: 'signed-out' });
    await expect(page()).rejects.toThrow('redirect to /auth/login?next=%2Fusage');
  });

  it('says that the workspace did not open', async () => {
    mocks.currentWorkspace.mockResolvedValue({ kind: 'failed', reason: 'PGRST202' });
    expect(await page()).toContain('Your workspace could not be opened.');
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it('is not for search engines', () => expect(metadata.robots).toEqual({ index: false }));
});
