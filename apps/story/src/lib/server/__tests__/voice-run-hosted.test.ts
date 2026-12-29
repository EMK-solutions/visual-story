import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceRunState } from '@/lib/voice-run';
import { FREE_METER } from '../usage/usage-meter';
import { startHostedVoiceRun } from '../voice-run-hosted';

const mocks = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn(), update: vi.fn() }));
vi.mock('../voice-run', () => ({ startVoiceRun: mocks.start, stopVoiceRun: mocks.stop }));
vi.mock('../story-store', () => ({
  failOn: (error: unknown) => {
    if (error) throw new Error('fault');
  },
  storyOwner: async () => ({
    client: { from: () => ({ insert: async () => ({ error: null }), update: () => ({ eq: () => ({ select: () => ({ returns: mocks.update }) }) }) }) },
  }),
  storyRowId: async () => 'row-1',
  withStoryOwner: (_owner: unknown, work: () => unknown) => work(),
}));

const FIRST: VoiceRunState = { startedAt: 0, total: 2, done: [], failed: [], status: 'running', isWaiting: false, message: null };

/** Starts a run whose first sign of life gets this answer of the database, and ends it. */
async function runWith(answer: unknown): Promise<void> {
  mocks.update.mockResolvedValue(answer);
  let tell = (_state: VoiceRunState): void => undefined;
  mocks.start.mockImplementation((...given: unknown[]) => {
    tell = given[4] as typeof tell;
    return FIRST;
  });
  const run = await startHostedVoiceRun('parcel-000001', [], 'Kore' as never, FREE_METER);
  await vi.advanceTimersByTimeAsync(0);
  tell({ ...FIRST, status: 'done' });
  await run?.ended;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('a voice run on a hosted site', () => {
  it('goes on while its place is there', async () => {
    await runWith({ data: [{ stop_requested: false }], error: null });
    expect(mocks.stop).not.toHaveBeenCalled();
  });

  it('goes on when a sign of life was not written', async () => {
    await runWith({ data: null, error: { code: '57014' } });
    expect(mocks.stop).not.toHaveBeenCalled();
  });

  it('stops when somebody asked for it', async () => {
    await runWith({ data: [{ stop_requested: true }], error: null });
    expect(mocks.stop).toHaveBeenCalledWith('parcel-000001');
  });

  it('stops when it can no longer save, because the person logged out', async () => {
    await runWith({ data: [], error: null });
    expect(mocks.stop).toHaveBeenCalledWith('parcel-000001');
  });
});
