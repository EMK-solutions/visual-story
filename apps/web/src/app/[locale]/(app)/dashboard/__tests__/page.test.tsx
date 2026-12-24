import { render, screen } from '@testing-library/react';
import type { WorkspaceAnswer } from '@visual-flow/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardPage from '../page';

const mocks = vi.hoisted(() => ({
  currentWorkspace: vi.fn<() => Promise<WorkspaceAnswer>>(),
  settings: { hasEnvVars: true },
}));
vi.mock('@/lib/accounts/current-workspace', () => ({ currentWorkspace: mocks.currentWorkspace }));
vi.mock('@/lib/utils', () => ({
  get hasEnvVars() {
    return mocks.settings.hasEnvVars;
  },
}));
// The real one stops the page with an error too.
vi.mock('next/navigation', () => ({
  redirect: (address: string) => {
    throw new Error(`redirect to ${address}`);
  },
}));

const page = (locale = 'en'): Promise<React.JSX.Element> => DashboardPage({ params: Promise.resolve({ locale }) });
const title = (): HTMLElement | null => screen.queryByRole('heading', { name: 'My Projects' });

beforeEach(() => {
  mocks.settings.hasEnvVars = true;
  mocks.currentWorkspace.mockReset();
});

describe('DashboardPage', () => {
  it('opens without Supabase settings and asks for nothing', async () => {
    mocks.settings.hasEnvVars = false;
    render(await page());
    expect(title()).toBeInTheDocument();
    expect(mocks.currentWorkspace).not.toHaveBeenCalled();
  });

  it('opens with a workspace, and does not mention it', async () => {
    mocks.currentWorkspace.mockResolvedValue({
      kind: 'ready',
      workspace: { workspaceId: 'w', organizationId: 'o', access: { workspaceRole: 'admin', organizationRole: 'owner' } },
    });
    render(await page());
    expect(title()).toBeInTheDocument();
    expect(screen.queryByText(/workspace/i)).not.toBeInTheDocument();
  });

  it('says that the workspace did not open, without the reason, and offers another try', async () => {
    mocks.currentWorkspace.mockResolvedValue({ kind: 'failed', reason: 'PGRST202' });
    const { container } = render(await page());
    expect(screen.getByRole('alert')).toHaveTextContent('Your workspace could not be opened. Try again in a moment.');
    expect(screen.getByText('Try again')).toHaveAttribute('href', '');
    expect(title()).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent('PGRST202');
  });

  it('leads to the log-in page of the same language, with the way back', async () => {
    mocks.currentWorkspace.mockResolvedValue({ kind: 'signed-out' });
    await expect(page('fr')).rejects.toThrow(
      `redirect to /fr/auth/login?next=${encodeURIComponent('/fr/dashboard')}`,
    );
  });
});
