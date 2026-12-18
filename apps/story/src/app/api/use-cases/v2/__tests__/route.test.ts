import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../route';

afterEach(() => {
  vi.doUnmock('@/lib/server/best-versions');
  vi.resetModules();
});

describe('GET /api/use-cases/v2', () => {
  it('answers the ids that have a v2 and the best version of each use case from the gallery marks', async () => {
    const data = (await (await GET()).json()) as { ids: string[]; best: Record<string, string> };
    expect(data.ids).toContain('uc-voice-005');
    expect(data.best).toMatchObject({ 'kl5-02-timeline-history': 'v1', 'uc-voice-005': 'v2' });
  });

  it('answers no best version when the marks cannot be read', async () => {
    vi.resetModules();
    vi.doMock('@/lib/server/best-versions', () => ({ bestUseCaseVersions: async () => Promise.reject(new Error('broken')) }));
    const { GET: guarded } = await import('../route');
    const data = (await (await guarded()).json()) as { best: Record<string, string> };
    expect(data.best).toEqual({});
  });
});
