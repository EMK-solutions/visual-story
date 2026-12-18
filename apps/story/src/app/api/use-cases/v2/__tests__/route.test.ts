import { describe, expect, it } from 'vitest';
import { GET } from '../route';

describe('GET /api/use-cases/v2', () => {
  it('answers the ids that have a v2 and the best version of each use case from the gallery marks', async () => {
    const data = (await (await GET()).json()) as { ids: string[]; best: Record<string, string> };
    expect(data.ids).toContain('uc-voice-005');
    expect(data.best).toEqual({ 'kl5-02-timeline-history': 'v1', 'uc-voice-005': 'v2' });
  });
});
