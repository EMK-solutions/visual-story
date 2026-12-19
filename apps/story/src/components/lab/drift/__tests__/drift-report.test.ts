import { describe, expect, it } from 'vitest';
import type { TextDrift } from '@/lib/measure/drift';
import { markdownDriftReport, storySummary } from '../drift-report';
import type { StillDrift, StoryDrift } from '../drift-report';

function drift(elementId: string, fields: Partial<TextDrift> = {}): TextDrift {
  return {
    elementId,
    kind: 'title',
    text: `Words of ${elementId}`,
    box: { width: 400, height: 60 },
    room: { width: 400, height: 60 },
    lines: 1,
    wordsWidth: 300,
    wordsHeight: 40,
    overflowX: 0,
    overflowY: 0,
    slack: 100,
    fit: 'fits',
    ...fields,
  };
}

const over = (elementId: string, overflowX: number): TextDrift => drift(elementId, { overflowX, slack: 0, fit: 'overflow' });

function story(fields: Partial<StoryDrift> & Pick<StoryDrift, 'stills'>): StoryDrift {
  return { id: 'fa-agenda', label: 'Agenda', layout: 'ready', ms: 3.14, checks: 0, boxes: { texts: 19, changed: 4, ids: [] }, faults: [], ...fields };
}

const tableRows = (report: string): string[] => report.split('\n').filter((line) => line.startsWith('| ') && !line.startsWith('| Story'));
/** The rows of the table by kind, without its header. */
const kindRows = (report: string): string[] =>
  tableRows(report.slice(report.indexOf('### By kind'), report.indexOf('### Overflowing texts'))).filter((line) => !line.startsWith('| Kind'));

describe('storySummary', () => {
  const first: StillDrift = { label: '1.1 One', stored: [over('a', 12), drift('b', { slack: 20 })], measured: null };
  const second: StillDrift = { label: '1.2 Two', stored: [drift('c', { slack: 40 })], measured: null };

  it('sums the stored drifts of every still; no measured check gives null', () => {
    const summary = storySummary(story({ stills: [first, second] }));
    expect(summary.stored).toEqual({ texts: 3, overflowing: 1, maxOverflow: 12, meanSlack: 30 });
    expect(summary.measured).toBeNull();
  });

  it('sums the measured drifts over the stills that have them', () => {
    const summary = storySummary(story({ stills: [first, { ...second, measured: [drift('c', { slack: 10 })] }] }));
    expect(summary.measured).toEqual({ texts: 1, overflowing: 0, maxOverflow: 0, meanSlack: 10 });
  });
});

describe('markdownDriftReport', () => {
  const agenda = story({
    stills: [
      { label: '1.1 Agenda', stored: [over('title', 12), drift('point', { slack: 20 })], measured: [over('title', 5), drift('point', { slack: 30 })] },
      { label: '1.2 Close', stored: [drift('end', { slack: 40 })], measured: [drift('end', { slack: 50 })] },
    ],
  });
  const quarterly = story({
    id: 'fa-quarterly-results',
    label: 'Quarterly results',
    layout: 'none',
    ms: null,
    boxes: null,
    stills: [{ label: '1.1 Results', stored: [over('kpi', 3)], measured: null }],
  });
  const report = markdownDriftReport('inter', [agenda, quarterly]);
  const rows = tableRows(report);

  it('names the font and has one row per story and an All row', () => {
    expect(report.startsWith('Font: Inter\n')).toBe(true);
    expect(rows[0]).toBe('| Agenda | 2 | 3 | 4 of 19 | 3.1 | 0 | 1 | 12.0 | 1 | 5.0 | 30.0 | 40.0 |');
    expect(rows[1]).toBe('| Quarterly results | 1 | 1 | — | — | — | 1 | 3.0 | — | — | 0.0 | — |');
    expect(rows[2]).toBe('| All | 3 | 4 | 4 of 19 | 3.1 | 0 | 2 | 12.0 | 1 | 5.0 | 30.0 | 40.0 |');
  });

  it('lists the overflowing texts story by story, stored before measured', () => {
    const overflows = report.slice(report.indexOf('### Overflowing texts'));
    expect(tableRows(overflows)).toEqual([
      '| Agenda | 1.1 Agenda | stored | title | title | +12.0 / +0.0 | Words of title |',
      '| Agenda | 1.1 Agenda | measured | title | title | +5.0 / +0.0 | Words of title |',
      '| Quarterly results | 1.1 Results | stored | kpi | title | +3.0 / +0.0 | Words of kpi |',
    ]);
  });

  it('says none when no text overflows', () => {
    const calm = markdownDriftReport('lora', [story({ stills: [{ label: '1.1 Calm', stored: [drift('a')], measured: [drift('a')] }] })]);
    expect(calm.startsWith('Font: Lora\n')).toBe(true);
    expect(calm.endsWith('### Overflowing texts\n\nnone')).toBe(true);
  });

  it('has a table by kind between the summary and the overflowing texts, stored and measured', () => {
    const mixed = story({
      stills: [
        {
          label: '1.1 Results',
          stored: [over('title', 12), drift('kpi', { kind: 'stat-number', slack: 20 })],
          measured: [drift('title', { slack: 4 }), { ...over('kpi', 2), kind: 'stat-number' }],
        },
      ],
    });
    const text = markdownDriftReport('inter', [mixed]);
    expect(text.indexOf('### By kind')).toBeGreaterThan(text.indexOf('| All |'));
    expect(kindRows(text)).toEqual([
      '| title | 1 | 1 | 12.0 | 0.0 | 1 | 0 | 0.0 | 4.0 |',
      '| stat-number | 1 | 0 | 0.0 | 20.0 | 1 | 1 | 2.0 | 0.0 |',
    ]);
  });

  it('shows — for measured by kind when there is no measured check', () => {
    expect(kindRows(report)).toEqual(['| title | 4 | 2 | 12.0 | 30.0 | 3 | 1 | 5.0 | 40.0 |']);
    expect(kindRows(markdownDriftReport('inter', [quarterly]))).toEqual(['| title | 1 | 1 | 3.0 | 0.0 | — | — | — | — |']);
  });

  it('lists the faults of the measured layouts after the overflowing texts (TM P6.8)', () => {
    const faulted = story({ label: 'Long texts (fixture)', faults: ['F1', 'F2'], stills: [{ label: '1.1 Cut', stored: [drift('a')], measured: [drift('a')] }] });
    const text = markdownDriftReport('inter', [agenda, faulted]);
    expect(text.indexOf('### Faults of the measured layout')).toBeGreaterThan(text.indexOf('### Overflowing texts'));
    expect(text.endsWith('### Faults of the measured layout\n\n- Long texts (fixture): F1\n- Long texts (fixture): F2')).toBe(true);
  });

  it('has no faults section when no story has faults', () => {
    expect(report).not.toContain('### Faults of the measured layout');
  });
});
