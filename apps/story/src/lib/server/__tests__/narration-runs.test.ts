import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileStoryboardSpec, parseStoryboardSpec } from '@visual-flow/story-core';
import { scriptProblem } from '@/lib/narration';
import { revisionAttempt, specAttempt, type ScriptAttempt, type TestRun } from '@/components/lab/test-runs';
import { narrationRows, reportTable } from '../narration-runs';

const SCRIPT = 'The lantern hangs outside.\nIt shines at night.\nMoths come.';
const AT = new Date(0);
const MODEL = { provider: 'openai' as const, model: 'gpt-6.2-sol' };
const usage = { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 };

/** Two key snapshots; the first one stays for the second segment. */
const DRAFT = `# Lantern

## Light
### Key snapshot: lantern
- layout: center
- items: Lantern (lamp)
- say: The lantern hangs outside.
+ It shines at night.
### Key snapshot: moths
- layout: center
- items: Moths (bug)
- say: Moths come.
`;

function attemptOf(spec: string): ScriptAttempt {
  const parsed = parseStoryboardSpec(spec);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  const compiled = compileStoryboardSpec(parsed.spec, { id: 'spec' });
  if (!compiled.ok) throw new Error(compiled.issues.join('\n'));
  return specAttempt(AT, spec, spec, compiled.script);
}

/** A run of the lab: on the times of a voice. */
const run = (overrides: Partial<TestRun> = {}): TestRun => ({
  id: 'run-1-abc',
  set: 'set-1',
  createdAt: AT.toISOString(),
  updatedAt: AT.toISOString(),
  brief: SCRIPT,
  model: MODEL,
  kind: 'spec',
  narration: { name: 'lantern', seconds: [2, 3.5, 1.2] },
  outline: { at: AT.toISOString(), ok: true, text: DRAFT, issues: [], attempts: 2, costUsd: 0.05, ...MODEL, usage },
  scripts: [attemptOf(DRAFT)],
  review: { frames: {}, sections: {} },
  feedback: '',
  ...overrides,
});

/** The only row of these runs. */
function rowOf(...runs: TestRun[]) {
  const rows = narrationRows(runs);
  expect(rows).toHaveLength(1);
  return rows[0]!;
}

describe('narrationRows', () => {
  it('reads a run of the lab, on the seconds of its voice', () => {
    expect(rowOf(run())).toMatchObject({
      runId: 'run-1-abc',
      script: 'lantern',
      model: 'gpt-6.2-sol',
      times: 'voice',
      attempts: 2,
      report: { hasAllWords: true, scenes: 1, keyFrames: 2, interimFrames: 0, longestStill: { where: '1.1', segments: [1, 2], seconds: 5.5 }, shortestStep: { where: '1.2', seconds: 1.2 } },
      faults: [],
      costUsd: 0.05,
    });
  });

  it('reads a run of the runner, on estimated times', () => {
    const row = rowOf(run({ narration: { name: 'lantern', seconds: null } }));
    expect(row.times).toBe('estimated');
    expect(row.report?.shortestStep?.seconds).toBeGreaterThan(0);
  });

  it('gives a segment that was not heard an estimate', () => {
    expect(rowOf(run({ narration: { name: 'lantern', seconds: [2, 3.5, 0] } })).report?.shortestStep?.seconds).toBeGreaterThan(0);
  });

  it('keeps a draft that failed, with its issues or the error', () => {
    const failed = rowOf(run({ scripts: [], outline: { at: AT.toISOString(), ok: false, text: null, issues: ['segment 2 is in no key snapshot'], attempts: 3, costUsd: 0.1 } }));
    expect(failed).toMatchObject({ report: null, attempts: 3, faults: ['segment 2 is in no key snapshot'], costUsd: 0.1 });
    const unreached = rowOf(run({ scripts: [], outline: { at: AT.toISOString(), ok: false, text: null, issues: [], error: 'No key' } }));
    expect(unreached).toMatchObject({ report: null, attempts: null, faults: ['No key'], costUsd: null });
  });

  it('leaves out a run from a brief', () => {
    const { narration: _none, ...fromBrief } = run();
    expect(narrationRows([fromBrief])).toEqual([]);
  });

  it('leaves out the version that was kept before a revision: it is no draft', () => {
    expect(narrationRows([run({ archived: true }), run({ id: 'run-2-abc' })]).map(({ runId }) => runId)).toEqual(['run-2-abc']);
  });

  it('counts the latest revision, and not one that failed after it', () => {
    const oneEach = DRAFT.replace('+ It shines at night.\n', '### Key snapshot: night\n- layout: center\n- items: Night (moon)\n- say: It shines at night.\n');
    const request = { spec: DRAFT, notes: [], approved: [] };
    const response = { ok: true, attempts: 1, issues: [], outline: oneEach, guideVersion: 'abc', notApplied: [], removed: [], moved: [], unchanged: false, seconds: 3, usage, costUsd: 0.02, ...MODEL };
    const revised = revisionAttempt(AT, request, response, attemptOf(oneEach).script);
    const failed = revisionAttempt(AT, request, new Error('No connection'), null);
    const row = rowOf(run({ scripts: [attemptOf(DRAFT), revised, failed] }));
    expect(row.report).toMatchObject({ keyFrames: 3, longestStill: { segments: [2] } });
    expect(row.costUsd).toBe(0.07);
  });

  it('tells of words that are not those of the script, without quoting them', () => {
    const row = rowOf(run({ scripts: [attemptOf(DRAFT.replace('Moths come.', 'Bats come.'))] }));
    expect(row.faults).toEqual(['The words are not those of the script.']);
  });

  it('keeps a run whose story can no longer be read', () => {
    const faults = ['The saved version no longer compiles.'];
    expect(rowOf(run({ scripts: [{ ...attemptOf(DRAFT), script: { title: 'x' } }] }))).toMatchObject({ report: null, faults });
    expect(rowOf(run({ scripts: [{ ...attemptOf(DRAFT), outline: 'no spec' }] }))).toMatchObject({ report: null, faults });
  });
});

describe('reportTable', () => {
  it('is a Markdown table with the faults and hints below it', () => {
    const slow = run({ id: 'run-2-abc', narration: { name: 'lantern', seconds: [9, 9, 1] } });
    const failed = run({ id: 'run-3-abc', narration: { name: null, seconds: null }, scripts: [], outline: { at: AT.toISOString(), ok: false, text: null, issues: ['1.1: too many items'], attempts: 3 } });
    expect(reportTable(narrationRows([run(), slow, failed])).split('\n')).toEqual([
      '| Script | Model | Times | Attempts | Scenes | Key frames | Interim frames | Longest still picture | Shortest step | Faults | Cost |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
      '| lantern | gpt-6.2-sol | voice | 2 | 1 | 2 | 0 | 5.5 s (1.1, segments 1 to 2) | 1.2 s (1.2, segment 3) | 0 | $0.0500 |',
      '| lantern | gpt-6.2-sol | voice | 2 | 1 | 2 | 0 | 18.0 s (1.1, segments 1 to 2) | 1.0 s (1.2, segment 3) | 0 | $0.0500 |',
      '| (no name) | gpt-6.2-sol | estimated | 3 | - | - | - | - | - | no story | - |',
      '',
      '2 of 3 drafts speak the words of their script, every segment once and in order.',
      '',
      '**lantern** (run-2-abc)',
      '',
      '- Time: 1.1: the picture stands still for 18 s (segments 1 to 2); show something new in between, such as another key snapshot or a highlight',
      '',
      '**(no name)** (run-3-abc)',
      '',
      '- 1.1: too many items',
    ]);
  });

  it('says so when no run was drafted from a script', () => {
    expect(reportTable([])).toBe('No run of this set was drafted from a script.');
  });
});

describe('the four cases for the runner', () => {
  it('name scripts that exist and that can be drafted from', async () => {
    const dir = path.resolve(process.cwd(), 'scripts');
    const cases = JSON.parse(await readFile(path.join(dir, 'briefs', 'narrations.json'), 'utf8')) as Array<{ id: string; title: string; narration: string }>;
    expect(cases.map(({ id }) => id)).toEqual(['script-media-library', 'script-quarter-review', 'script-first-weeks', 'script-warehouse']);
    for (const { id, title, narration } of cases) {
      expect(narration).toBe(id);
      expect(title).not.toBe('');
      expect(scriptProblem(await readFile(path.join(dir, `${narration}.narration.md`), 'utf8'))).toBeNull();
    }
  });
});
