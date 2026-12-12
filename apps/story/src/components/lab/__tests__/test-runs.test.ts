import { describe, expect, it } from 'vitest';
import type { RevisedSpecResponse } from '../lab-api';
import { outlineAttempt, revisionAttempt, sheetRows, spokenLines, type TestRun } from '../test-runs';

describe('spokenLines', () => {
  it('lists the line of every still of a key snapshot, without the silent ones', () => {
    const group = { interim: [{ beatId: 'settle' }, { beatId: 'first' }], key: { beatId: 'last' } };
    expect(spokenLines(group, { settle: '', first: 'One.', last: 'Two.' })).toEqual(['One.', 'Two.']);
  });
});

const report = {
  provider: 'openai' as const,
  model: 'gpt-6-luna',
  seconds: 3,
  usage: { calls: 2, inputTokens: 10, outputTokens: 5, cachedInputTokens: 0 },
  costUsd: null,
};

const revised: RevisedSpecResponse = {
  ok: true,
  attempts: 2,
  issues: [],
  attemptIssues: [['1.1: too many items']],
  outline: '# Spec v2',
  guideVersion: 'abc',
  notApplied: [],
  unchanged: false,
  ...report,
};

const run = (overrides: Partial<TestRun> = {}): TestRun => ({
  id: 'run-1-kl2-01',
  set: 'kl2',
  createdAt: '2026-12-12T10:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z',
  brief: 'A brief.',
  outline: outlineAttempt(new Date(0), { ...revised, outline: '# Spec v2' }),
  scripts: [],
  review: { frames: {}, sections: {} },
  feedback: '',
  ...overrides,
});

describe('attempt issues in the test log', () => {
  it('logs the issues of every attempt on a draft and on a revision', () => {
    expect(outlineAttempt(new Date(0), revised).attemptIssues).toEqual([['1.1: too many items']]);
    const attempt = revisionAttempt(new Date(0), { spec: '# Spec', notes: [], approved: [] }, revised, { title: 'x' });
    expect(attempt.attemptIssues).toEqual([['1.1: too many items']]);
  });

  it('leaves attemptIssues out when the response has none, so older runs load the same', () => {
    const { attemptIssues: _omitted, ...plain } = revised;
    expect(outlineAttempt(new Date(0), plain)).not.toHaveProperty('attemptIssues');
    const old = run({ outline: { at: 'x', ok: true, text: '# Spec', issues: [] } });
    expect(old.outline.attemptIssues).toBeUndefined();
  });
});

describe('sheetRows', () => {
  it('gives the draft one row and each revision a row with its notes', () => {
    const notes = [{ scene: 1, snapshot: 1, note: 'Bigger.' }];
    const draft = { at: 'a', trigger: 'compile' as const, outline: '# Spec', outlineEdited: false, ok: true, fallback: null, issues: [], script: { title: 'draft' } };
    const revision = revisionAttempt(new Date(0), { spec: '# Spec', notes, approved: [] }, revised, { title: 'rev' });
    const rows = sheetRows(run({ scripts: [draft, revision] }));
    expect(rows.map((row) => row.label)).toEqual(['Draft', 'Revision 1']);
    expect(rows[0]?.script).toEqual({ title: 'draft' });
    expect(rows[1]?.script).toEqual({ title: 'rev' });
    expect(rows[1]?.notes).toEqual(notes);
  });

  it('says so for a run without a stored script, and for a revision that did not compile', () => {
    const [draft] = sheetRows(run({ outline: { at: 'a', ok: false, text: null, issues: ['bad'] } }));
    expect(draft?.script).toBeNull();
    expect(draft?.issues).toEqual(['This run stored no script.', 'bad']);
    const failed = revisionAttempt(new Date(0), { spec: '# Spec', notes: [], approved: [] }, { ...revised, ok: false, issues: ['no'] }, null);
    const rows = sheetRows(run({ scripts: [failed] }));
    expect(rows[1]?.issues).toEqual(['This run stored no script.', 'no']);
  });
});
