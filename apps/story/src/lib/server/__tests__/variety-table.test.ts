import { describe, expect, it } from 'vitest';
import { compileScript, varietyReport, type StoryScript } from '@visual-flow/story-core';
import { varietyTable, type VarietyRow } from '../variety-table';

const SCRIPT: StoryScript = {
  id: 'two',
  elements: [
    { id: 'a', content: { kind: 'icon-label', icon: 'lucide:box', label: 'A' } },
    { id: 'b', content: { kind: 'icon-label', icon: 'lucide:box', label: 'B' } },
  ],
  scenes: [
    { title: 'S', steps: [{ verb: 'place', picture: { body: { layout: 'row', items: ['a', 'b'] } }, lines: ['One.', 'Two.'] }] },
  ],
};

const report = varietyReport(compileScript(SCRIPT), { script: SCRIPT });

describe('varietyTable', () => {
  it('has one row per story, with a cell for every column', () => {
    const lines = varietyTable([{ name: 'two', report }]).split('\n');
    expect(lines[0]?.split('|')).toHaveLength(lines[2]?.split('|').length ?? -1);
    expect(lines[2]).toMatch(/^\| two \| 1 \|/);
  });

  it('names the verbs of the script, and lists every change with `detail`', () => {
    const rows: VarietyRow[] = [{ name: 'two', report, detail: true }];
    const text = varietyTable(rows);
    expect(text).toContain('verbs: place row 1');
    expect(text).toMatch(/- .* -> .*: build;/);
    expect(varietyTable([{ name: 'two', report }])).not.toContain('- changes:');
  });

  it('gives a dash row and the reason for a story that did not compile', () => {
    const text = varietyTable([{ name: 'broken', report: null, note: 'does not compile' }]);
    expect(text).toContain('| broken | - |');
    expect(text).toContain('**broken**: does not compile');
  });
});
