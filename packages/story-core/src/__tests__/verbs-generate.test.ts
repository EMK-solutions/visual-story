import { describe, expect, it } from 'vitest';
import quarterlyReview from '../fixtures/projects/quarterly-review.script.json';
import platformPillars from '../fixtures/projects/platform-pillars.script.json';
import { parseOutline } from '../authoring-outline';
import { Q4_PLATFORM_OUTLINE } from '../fixtures/outlines';
import { BASELINE_INSTRUCTIONS, OUTLINE_INSTRUCTIONS, generateScript, outlineShapeIssues, type ChatMessage } from '../verbs/generate';
import { compileScript } from '../verbs/script';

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

describe('generateScript from an outline', () => {
  const parsed = parseOutline(Q4_PLATFORM_OUTLINE);
  if (!parsed.ok) throw new Error('example outline must parse');
  const { outline } = parsed;
  const pillars = JSON.stringify(platformPillars);

  it('sends the normalised outline and accepts a script of the same shape', async () => {
    const { chat, calls } = scripted([pillars]);
    const result = await generateScript({ outline, guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 1 });
    const request = calls[0]?.[1]?.content ?? '';
    expect(request).toContain(OUTLINE_INSTRUCTIONS);
    expect(request).toContain('## Section 1: Three pillars (4 beats)');
    expect(request).toContain(BASELINE_INSTRUCTIONS);
    expect(request).toContain('"start":{"show":["platform"],"line":"Our platform rests on three pillars."}');
  });

  it('falls back to the baseline script when no model script plays', async () => {
    const { chat, calls } = scripted(['not json']);
    const result = await generateScript({ outline, guide: 'GUIDE', chat, maxAttempts: 2 });
    expect(calls).toHaveLength(2);
    expect(result).toMatchObject({ ok: true, attempts: 2, issues: [] });
    expect(result.fallback?.issues[0]).toContain('not valid JSON');
    expect(outlineShapeIssues(outline, result.project!)).toEqual([]);
  });

  it('does not fall back for an intent', async () => {
    const { chat } = scripted(['not json']);
    const result = await generateScript({ intent: 'Anything', guide: 'GUIDE', chat, maxAttempts: 1 });
    expect(result.ok).toBe(false);
    expect(result.fallback).toBeUndefined();
  });

  it('sends back a beat count that does not match the say lines', async () => {
    const short = pillars.replace('"lines":["Payments.","Search.","And mobile."]', '"together":true,"line":"Payments, search and mobile."');
    const { chat, calls } = scripted([short, pillars]);
    const result = await generateScript({ outline, guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
    const feedback = calls[1]?.[calls[1].length - 1]?.content ?? '';
    expect(feedback).toContain('scenes.0 ("Three pillars"): 2 beats, but the section has 4 say lines');
  });

  it('reports a scene count that does not match the sections', () => {
    const project = compileScript(quarterlyReview);
    const oneSection = { ...outline, sections: outline.sections.slice(0, 1) };
    expect(outlineShapeIssues(oneSection, project)[0]).toMatch(/1 sections but the script has 2 scenes/);
  });
});
