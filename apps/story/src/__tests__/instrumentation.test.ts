import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ loadSharedEnv: vi.fn() }));
vi.mock('@/lib/server/shared-env', () => ({ loadSharedEnv: mocks.loadSharedEnv }));

import { register } from '../instrumentation';

beforeEach(() => {
  mocks.loadSharedEnv.mockReset();
  vi.stubEnv('NEXT_RUNTIME', 'nodejs');
});
afterEach(() => vi.unstubAllEnvs());

describe('register', () => {
  it('reads the shared environment in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    await register();
    expect(mocks.loadSharedEnv).toHaveBeenCalledTimes(1);
  });

  it.each(['production', 'test'])('does nothing when NODE_ENV is %s', async (mode) => {
    vi.stubEnv('NODE_ENV', mode);
    await register();
    expect(mocks.loadSharedEnv).not.toHaveBeenCalled();
  });

  it('does nothing outside the node runtime', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_RUNTIME', 'edge');
    await register();
    expect(mocks.loadSharedEnv).not.toHaveBeenCalled();
  });
});
