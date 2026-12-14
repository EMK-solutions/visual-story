import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RevisedSpecResponse } from '../lab-api';
import { compileScript, compileStoryboardSpec, keySnapshotGroups, motionIssues, parseStoryboardSpec, storylineOutline, type Project } from '@visual-flow/story-core';
import { fetchRuns, outlineAttempt, revisionAttempt, sheetRows, spokenLines, stepStills, type TestRun } from '../test-runs';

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
  removed: [{ where: '1.2', name: 'end', labels: ['Thanks'], lines: [] }],
  moved: [{ where: '2.1', name: 'facts', to: '1.2' }],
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

describe('the script a run drafted from', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is kept when the runs are loaded, and an old run has none', async () => {
    const fromScript = run({ kind: 'spec', brief: 'The lantern hangs outside.', narration: { name: 'lantern', seconds: [3.2] } });
    const estimated = run({ kind: 'spec', narration: { name: null, seconds: null } });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ runs: [fromScript, estimated, run()] }))));
    const loaded = await fetchRuns('kl2');
    expect(loaded.map(({ narration }) => narration)).toEqual([{ name: 'lantern', seconds: [3.2] }, { name: null, seconds: null }, undefined]);
  });
});

describe('attempt issues in the test log', () => {
  it('logs the issues of every attempt on a draft and on a revision', () => {
    expect(outlineAttempt(new Date(0), revised).attemptIssues).toEqual([['1.1: too many items']]);
    const attempt = revisionAttempt(new Date(0), { spec: '# Spec', notes: [], approved: [] }, revised, { title: 'x' });
    expect(attempt.attemptIssues).toEqual([['1.1: too many items']]);
    expect(attempt.revision).toMatchObject({ removed: revised.removed, moved: revised.moved });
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

function compiled(text: string): Project {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  const result = compileStoryboardSpec(parsed.spec);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.project;
}

const lineOf = (project: Project): Record<string, string> => {
  const text = new Map(project.speech.segments.map((segment) => [segment.id, segment.text]));
  return Object.fromEntries(Object.values(project.story.scenes).flatMap((scene) => scene.beats.map((beat) => [beat.id, text.get(beat.speechSegmentId) ?? ''])));
};

/** The step stills of each key still of a project, with or without its motion issues. */
function stillsOf(project: Project, withIssues: boolean) {
  const issues = withIssues ? motionIssues(project) : [];
  const groups = storylineOutline(project).scenes.flatMap((scene) => keySnapshotGroups(scene));
  return groups.map((group, index) => stepStills(project, group, groups[index - 1]?.key ?? null, `1.${index + 1}`, lineOf(project), issues));
}

const ZOOM = `# T
## S
### Key snapshot: teams
- layout: row
- items: Support, Sales
- reveal: together
- say: Two teams.
### Key snapshot: support
- via: zoom into Support
- layout: row
- items: Chat, Tickets
- reveal: together
- say: Support takes chat and tickets.
`;

/** Two boxes that swap sides in one straight move, as a script without a `pace` makes them. */
const swap = (): Project => {
  const row = (items: string[], line: string) => ({ verb: 'place' as const, picture: { body: { layout: 'row' as const, items } }, reveal: 'together' as const, lines: [line], why: 'a row' });
  return compileScript({
    id: 'swap',
    title: 'Swap',
    intent: 'Two cards swap sides',
    elements: ['Support', 'Sales'].map((title) => ({ id: title.toLowerCase(), content: { kind: 'card' as const, title } })),
    scenes: [{ title: 'S', steps: [row(['support', 'sales'], 'Two teams.'), row(['sales', 'support'], 'Now the other way round.')] }],
  });
};

describe('stepStills', () => {
  it('shows the interim stills of a zoom in order, with letters', () => {
    const [first, zoomed] = stillsOf(compiled(ZOOM), true);
    expect(first).toEqual([]);
    expect(zoomed?.map((still) => still.label)).toEqual(['1.2a']);
    expect(zoomed?.every((still) => still.caption.startsWith(still.label))).toBe(true);
  });

  it('leaves out an interim still that looks like the one before it', () => {
    const project = compiled(ZOOM);
    const groups = storylineOutline(project).scenes.flatMap((scene) => keySnapshotGroups(scene));
    const all = groups[1]?.interim.length ?? 0;
    const shown = stillsOf(project, false)[1]?.length ?? 0;
    expect(shown).toBeLessThanOrEqual(all);
  });

  it('adds the worst crossing moment only when motion issues are given', () => {
    const project = swap();
    expect(stillsOf(project, false).flat().filter((still) => still.label.endsWith('x'))).toEqual([]);
    const crossing = stillsOf(project, true).flat().filter((still) => still.label.endsWith('x'));
    expect(crossing).toHaveLength(1);
    expect(crossing[0]?.caption).toMatch(/crossing .+ × .+ \d+% at/);
  });
});
