import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refusedStudio, storiesInDatabase, storyOwner, withStoryOwner } from '../access';
import type { StoryOwner } from '../database-store';
import { retryStale, StaleStoryError } from '../types';

const mocks = vi.hoisted(() => ({ currentWorkspace: vi.fn(), currentPerson: vi.fn(), createServerAuthClient: vi.fn() }));
vi.mock('@/lib/accounts/current-workspace', () => ({ currentWorkspace: mocks.currentWorkspace }));
vi.mock('@/lib/auth/server', () => ({ currentPerson: mocks.currentPerson, createServerAuthClient: mocks.createServerAuthClient }));

const opens = (workspaceRole: string) =>
  mocks.currentWorkspace.mockResolvedValue({ kind: 'ready', workspace: { workspaceId: 'w', organizationId: 'o', access: { workspaceRole, organizationRole: null } } });
const statusOf = async (access: 'read' | 'change'): Promise<number | null> => (await refusedStudio(access))?.status ?? null;

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'key');
});
afterEach(() => vi.unstubAllEnvs());

describe('refusedStudio', () => {
  it('lets a member change, and a guest only read', async () => {
    opens('member');
    expect([await statusOf('read'), await statusOf('change')]).toEqual([null, null]);
    opens('guest');
    expect([await statusOf('read'), await statusOf('change')]).toEqual([null, 403]);
  });

  it('refuses without an account, and when the workspace does not open', async () => {
    mocks.currentWorkspace.mockResolvedValue({ kind: 'signed-out' });
    expect(await statusOf('read')).toBe(401);
    mocks.currentWorkspace.mockResolvedValue({ kind: 'failed', reason: 'x' });
    expect(await statusOf('read')).toBe(503);
  });

  it('asks nobody on a dev server without the lock, where stories are files', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('STORY_REQUIRE_LOGIN', '');
    expect(await statusOf('change')).toBeNull();
    expect(storiesInDatabase()).toBe(false);
    expect(mocks.currentWorkspace).not.toHaveBeenCalled();
  });
});

describe('storyOwner', () => {
  it('is the person of the session, and throws without one', async () => {
    const client = {};
    opens('member');
    mocks.currentPerson.mockResolvedValue({ kind: 'person', id: 'ann' });
    mocks.createServerAuthClient.mockResolvedValue(client);
    expect(await storyOwner()).toEqual({ client, workspaceId: 'w', userId: 'ann' });
    mocks.currentPerson.mockResolvedValue({ kind: 'signed-out' });
    await expect(storyOwner()).rejects.toThrow();
  });

  it('stays the same for work that goes on after the answer', async () => {
    const owner = { workspaceId: 'w', userId: 'ann' } as StoryOwner;
    expect(await withStoryOwner(owner, async () => { await Promise.resolve(); return storyOwner(); })).toBe(owner);
    expect(mocks.currentWorkspace).not.toHaveBeenCalled();
  });
});

describe('retryStale', () => {
  it('starts a change again that another server overtook, but not for ever, and no other failure', async () => {
    const change = vi.fn().mockRejectedValueOnce(new StaleStoryError()).mockResolvedValue('saved');
    expect(await retryStale(change)).toBe('saved');
    const always = vi.fn().mockRejectedValue(new StaleStoryError());
    await expect(retryStale(always)).rejects.toThrow(StaleStoryError);
    expect(always).toHaveBeenCalledTimes(5);
    const broken = vi.fn().mockRejectedValue(new Error('no'));
    await expect(retryStale(broken)).rejects.toThrow('no');
    expect(broken).toHaveBeenCalledTimes(1);
  });
});
