import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../verbs/generate';
import { checkSpecDraft, generateStoryboardSpec, specDraftJsonSchema } from '../verbs/generate-spec';

const item = (label: string, icon: string | null = null) => ({ label, icon, tone: null });
const none = { main: null, columns: null, look: null, size: null, reveal: null, lines: null, arrange: null };

function draft(capabilityLines: string[]) {
  return {
    title: 'AI Media Library',
    style: 'informal',
    lengthSeconds: 30,
    scenes: [
      {
        title: 'Overview',
        snapshots: [
          { ...none, name: 'intro', pattern: 'intro', main: item('AI Media Library', 'layers'), items: [], size: 'hero', say: ['Meet the library.'] },
          {
            ...none,
            name: 'capabilities',
            pattern: 'title-and-columns',
            main: item('AI Media Library'),
            items: [],
            columns: [[item('Faces', 'scan-face')], [item('Search', 'search')]],
            say: capabilityLines,
          },
        ],
      },
    ],
  };
}

describe('checkSpecDraft', () => {
  it('accepts a draft that compiles and shows it as spec text', () => {
    const result = checkSpecDraft(JSON.stringify(draft(['It spots faces.', 'It finds anything.'])));
    expect(result.issues).toEqual([]);
    expect(result.text).toContain('- columns: Faces (scan-face) | Search (search)');
    expect(result.spec?.scenes[0]?.snapshots).toHaveLength(2);
  });

  it('names labels that use spec syntax', () => {
    const bad = draft(['One.', 'Two.']);
    bad.title = 'Library, v2';
    expect(checkSpecDraft(JSON.stringify(bad)).issues.join()).toMatch(/title: "Library, v2" may not contain/);
  });

  it('refuses a label or say line with a line break', () => {
    const bad = draft(['One.', 'Two.']);
    bad.scenes[0]!.snapshots[1]!.columns = [[item('24%\nRevenue', 'trending-up')], [item('Search', 'search')]];
    bad.scenes[0]!.snapshots[1]!.say = ['One.\nAnd more.', 'Two.'];
    const issues = checkSpecDraft(JSON.stringify(bad)).issues.join(' / ');
    expect(issues).toMatch(/"24% Revenue" has a line break/);
    expect(issues).toMatch(/say\.0: a say line must be one line/);
  });

  it('refuses a field the pattern does not act on, but lets "lines: no" pass', () => {
    const withLines = draft(['One.', 'Two.']);
    withLines.scenes[0]!.snapshots[1] = { ...withLines.scenes[0]!.snapshots[1]!, pattern: 'grid-catalogue', main: null, columns: null, items: [item('Faces', 'scan-face'), item('Search', 'search')], lines: true } as never;
    expect(checkSpecDraft(JSON.stringify(withLines)).issues).toEqual(['1.2 (grid-catalogue): "lines" does nothing in grid-catalogue; leave it out (the spec cannot express that here)']);
    const noLines = draft(['One.', 'Two.']);
    noLines.scenes[0]!.snapshots[1] = { ...noLines.scenes[0]!.snapshots[1]!, pattern: 'grid-catalogue', main: null, columns: null, items: [item('Faces', 'scan-face'), item('Search', 'search')], lines: false } as never;
    expect(checkSpecDraft(JSON.stringify(noLines)).issues).toEqual([]);
  });

  it('has a JSON Schema with every field required', () => {
    const schema = specDraftJsonSchema() as { required?: string[] };
    expect(schema.required).toEqual(['title', 'style', 'lengthSeconds', 'scenes']);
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
    expect(seen[1]?.at(-1)?.content).toContain('1.2 (title-and-columns): 1 say lines; it needs 2: one line per item, or one line with reveal together');
  });
});
