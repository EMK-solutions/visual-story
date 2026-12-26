import { describe, expect, it } from 'vitest';
import { plainRequestsText } from './plain-requests';

describe('the requests and records of a 16:9 story without a speaker', () => {
  it('stay as they were before layouts', async () => {
    const text = await plainRequestsText();
    expect(text.match(/^===== .+ =====$/gm)).toHaveLength(5);
    expect(await plainRequestsText()).toBe(text);
    await expect(text).toMatchFileSnapshot('./__snapshots__/plain-requests.txt');
  });
});
