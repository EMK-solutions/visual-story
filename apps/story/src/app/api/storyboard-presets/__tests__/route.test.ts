import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../route';

beforeEach(() => vi.stubEnv('NODE_ENV', 'development'));
afterEach(() => vi.unstubAllEnvs());

describe('/api/storyboard-presets', () => {
  it('lists five styles and three paces with the text of their part files', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.styles.map((style: { id: string }) => style.id)).toEqual(['business', 'explainer', 'editorial', 'data-story', 'freestyle']);
    for (const style of body.styles) expect(style.text.startsWith('## Style:')).toBe(true);
    expect(body.paces.map((pace: { id: string }) => pace.id)).toEqual(['calm', 'by-content', 'lively']);
    expect(body.paces[1].title).toBe('Balanced');
    for (const pace of body.paces) expect(pace.text.startsWith('## Pace:')).toBe(true);
    for (const part of [...body.styles, ...body.paces]) expect(part.text).not.toContain('\r');
  });

  it('needs an account outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await GET()).status).toBe(401);
  });
});
