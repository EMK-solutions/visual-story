import type { WorkspaceAnswer } from '@visual-flow/db';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreatePage from '../page';

const mocks = vi.hoisted(() => ({ currentWorkspace: vi.fn<() => Promise<WorkspaceAnswer>>() }));
vi.mock('@/lib/accounts/current-workspace', () => ({ currentWorkspace: mocks.currentWorkspace }));
vi.mock('@/components/create/StoryboardStudio', () => ({ StoryboardStudio: (props: object) => `studio ${Object.values(props).join(' ')}` }));
// The real one stops the page with an error too.
vi.mock('next/navigation', () => ({
  redirect: (address: string) => {
    throw new Error(`redirect to ${address}`);
  },
}));

const ID = 'q3-review-1a2b3c';
const STUDIO = `studio ${ID} e2 2`;
const page = async (): Promise<string> => renderToStaticMarkup(await CreatePage({ searchParams: Promise.resolve({ id: ID, edition: 'e2', step: '2' }) }));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  mocks.currentWorkspace.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('CreatePage', () => {
  it('opens the studio without the lock and asks for no workspace', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('STORY_REQUIRE_LOGIN', '');
    expect(await page()).toBe(STUDIO);
    expect(mocks.currentWorkspace).not.toHaveBeenCalled();
  });

  it('opens the studio of the address with a workspace', async () => {
    mocks.currentWorkspace.mockResolvedValue({
      kind: 'ready',
      workspace: { workspaceId: 'w', organizationId: 'o', access: { workspaceRole: 'admin', organizationRole: 'owner' } },
    });
    expect(await page()).toBe(STUDIO);
  });

  it('says that the workspace did not open, without the reason, and offers another try', async () => {
    mocks.currentWorkspace.mockResolvedValue({ kind: 'failed', reason: 'PGRST202' });
    const html = await page();
    expect(html).toContain('<p role="alert">Your workspace could not be opened. Try again in a moment.</p>');
    expect(html).toMatch(/<a href=""[^>]*>Try again<\/a>/);
    expect(html).not.toContain('studio');
    expect(html).not.toContain('PGRST202');
  });

  it('leads to the log-in page, with the way back to the same story and step', async () => {
    mocks.currentWorkspace.mockResolvedValue({ kind: 'signed-out' });
    await expect(page()).rejects.toThrow(`redirect to /auth/login?next=${encodeURIComponent(`/create?id=${ID}&edition=e2&step=2`)}`);
  });
});
