import { describe, expect, it } from 'vitest';
import quarterlyReview from '../fixtures/projects/quarterly-review.script.json';
import { generateScript, type ChatMessage } from '../verbs/generate';

function scripted(replies: string[]) {
  const calls: ChatMessage[][] = [];
  const chat = async (messages: ChatMessage[]) => {
    calls.push([...messages]);
    return replies[Math.min(calls.length - 1, replies.length - 1)] ?? '';
  };
  return { chat, calls };
}

const good = JSON.stringify(quarterlyReview);
const badId = good.replace('"group":["eng","sales","ops"]', '"group":["eng","nobody"]');

describe('generateScript', () => {
  it('returns on the first attempt when the script plays', async () => {
    const { chat, calls } = scripted([good]);
    const result = await generateScript({ intent: 'Quarterly review', guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 1, issues: [] });
    expect(result.project?.story.snapshots.length).toBeGreaterThan(0);
    expect(calls[0]?.[0]).toEqual({ role: 'system', content: 'GUIDE' });
  });

  it('sends the failing step back and accepts the fix', async () => {
    const { chat, calls } = scripted([badId, good]);
    const result = await generateScript({ intent: 'Quarterly review', guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
    const feedback = calls[1]?.[calls[1].length - 1]?.content ?? '';
    expect(feedback).toContain('scenes.0.steps.1 (reshape)');
    expect(feedback).toContain('nobody');
  });

  it('stops after the attempt limit with the last issues', async () => {
    const { chat, calls } = scripted(['not json']);
    const result = await generateScript({ intent: 'x', guide: 'GUIDE', chat, maxAttempts: 2 });
    expect(result).toMatchObject({ ok: false, attempts: 2 });
    expect(result.issues[0]).toMatch(/not valid JSON/);
    expect(calls).toHaveLength(2);
  });

  it('accepts JSON wrapped in a Markdown fence', async () => {
    const { chat } = scripted(['```json\n' + good + '\n```']);
    expect((await generateScript({ intent: 'x', guide: 'G', chat })).ok).toBe(true);
  });

  it('asks for another icon when one does not exist', async () => {
    const { chat } = scripted([good.replace('lucide:code', 'lucide:not-an-icon'), good]);
    const result = await generateScript({
      intent: 'x',
      guide: 'G',
      chat,
      isKnownIcon: (icon) => icon !== 'lucide:not-an-icon',
    });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
  });
});
