import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../verbs/generate';
import { checkSpecDraft, generateStoryboardSpec } from '../verbs/generate-spec';

const item = (label: string, icon: string | null = null) => ({ label, icon, tone: null });
const none = { title: [], titleLayout: null, main: null, mainLook: null, items: [], columns: null, rows: null, gridColumns: null, widths: null, heights: null, at: null, others: null, look: null, size: null, reveal: null, lines: null };

function draft(capabilityLines: string[], capabilities: Record<string, unknown> = {}) {
  return {
    title: 'AI Media Library',
    style: 'informal',
    lengthSeconds: 30,
    scenes: [
      {
        title: 'Overview',
        snapshots: [
          { ...none, name: 'opening', layout: 'center', items: [item('AI Media Library', 'layers')], say: ['Meet the library.'] },
          {
            ...none,
            name: 'capabilities',
            layout: 'columns',
            title: [item('AI Media Library')],
            columns: [[item('Faces', 'scan-face')], [item('Search', 'search')]],
            say: capabilityLines,
            ...capabilities,
          },
        ],
      },
    ],
  };
}

const check = (reply: unknown) => checkSpecDraft(JSON.stringify(reply));

describe('checkSpecDraft', () => {
  it('accepts a draft that compiles and shows it as spec text', () => {
    const result = check(draft(['It spots faces.', 'It finds anything.']));
    expect(result.issues).toEqual([]);
    expect(result.text).toContain('- columns: Faces (scan-face) | Search (search)');
    expect(result.spec?.scenes[0]?.snapshots).toHaveLength(2);
  });

  it('takes commas and brackets in titles and labels', () => {
    const reply = { ...draft(['One.', 'Two.'], { columns: [[item('1,500 seats (EU)', 'armchair')], [item('A | B', 'split')]] }), title: 'Library, v2 (beta)' };
    const result = check(reply);
    expect(result.issues).toEqual([]);
    expect(result.spec?.title).toBe('Library, v2 (beta)');
    expect(result.spec?.scenes[0]?.snapshots[1]?.columns?.flat().map((each) => each.label)).toEqual(['1,500 seats (EU)', 'A | B']);
  });

  it('refuses a double quote in a label', () => {
    const issues = check(draft(['One.', 'Two.'], { columns: [[item('The "big" one', 'star')], [item('Search', 'search')]] })).issues;
    expect(issues).toEqual(['1.2: The "big" one has a double quote; leave it out']);
  });

  it('refuses a label or say line with a line break', () => {
    const issues = check(draft(['One.\nAnd more.', 'Two.'], { columns: [[item('24%\nRevenue', 'trending-up')], [item('Search', 'search')]] })).issues;
    expect(issues).toEqual([
      '1.2: "24% Revenue" has a line break; write it as one line (an element has no second line of text)',
      '1.2: say line 1 has a line break; write it as one line',
    ]);
  });

  it('refuses a field the layout does not read, but lets "lines: no" pass', () => {
    const grid = { layout: 'grid', title: [], columns: null, items: [item('Faces', 'scan-face'), item('Search', 'search')] };
    expect(check(draft(['One.', 'Two.'], { ...grid, lines: true })).issues).toEqual(['1.2 (grid): "lines" does nothing in layout grid; leave it out, or use sidebar or ring']);
    expect(check(draft(['One.', 'Two.'], { ...grid, lines: false })).issues).toEqual([]);
  });

  it('names the key snapshot of a wrong shape', () => {
    expect(check(draft(['One.', 'Two.'], { layout: 'spiral' })).issues.join()).toMatch(/^1\.2 layout: /);
  });
});

describe('generateStoryboardSpec', () => {
  it('retries with the compile issues and accepts the corrected draft', async () => {
    const replies = [JSON.stringify(draft(['Only one line.'])), JSON.stringify(draft(['It spots faces.', 'It finds anything.']))];
    const seen: ChatMessage[][] = [];
    const result = await generateStoryboardSpec({
      brief: 'Introduce the AI Media Library and two of its capabilities.',
      guide: 'guide',
      chat: async (messages) => {
        seen.push(messages);
        return replies.shift() ?? '';
      },
    });
    expect(result.ok).toBe(true);
    expect(result.attempts).toBe(2);
    expect(seen[1]?.at(-1)?.content).toContain('1.2 (columns): 1 say line for 2 new items; write one each, in this order: "Faces", "Search"');
  });

  it('keeps the issues of each failed attempt', async () => {
    const replies = ['no JSON', JSON.stringify(draft(['Only one line.'])), JSON.stringify(draft(['It spots faces.', 'It finds anything.']))];
    const answer = (list: string[]) => async () => list.shift() ?? '';
    const result = await generateStoryboardSpec({ brief: 'b', guide: 'g', chat: answer([...replies]) });
    expect(result).toMatchObject({ ok: true, attempts: 3, issues: [] });
    expect(result.attemptIssues).toEqual([[expect.stringContaining('not valid JSON')], [expect.stringContaining('1 say line for 2 new items')]]);
    const failed = await generateStoryboardSpec({ brief: 'b', guide: 'g', chat: answer(replies.slice(0, 2)), maxAttempts: 2 });
    expect(failed.attemptIssues).toHaveLength(2);
    expect(failed.attemptIssues[1]).toEqual(failed.issues);
  });
});
