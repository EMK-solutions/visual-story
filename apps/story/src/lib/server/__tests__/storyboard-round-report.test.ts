import { describe, expect, it } from 'vitest';
import { assembleKeyFrames, KEY_FRAMES_FIXTURES, type KeyFramesSheet, type Project } from '@visual-flow/story-core';
import {
  faultCounts,
  hintRows,
  isFixedFault,
  judgeRow,
  keyFramesBasis,
  keyVisualRow,
  median,
  recurrence,
  roundTables,
  runRow,
  sheetOf,
  updateRow,
  type AgentAnswer,
  type JudgeRow,
  type Recurrence,
  type RunRow,
  type StoryRows,
} from '../storyboard-round-report';
import { earlierEntry, roundNoteIds, withReserved, type RoundState, type UpdateTargets } from '../storyboard-round';
import { NO_REASON } from '../storyboard-update';

const parcel = KEY_FRAMES_FIXTURES.parcel;
const assembled = (): { project: Project; sheet: KeyFramesSheet } => {
  const result = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel');
  if (result.project === null || result.sheet === null) throw new Error('The parcel fixture did not assemble.');
  return { project: JSON.parse(JSON.stringify(result.project)) as Project, sheet: result.sheet };
};

const FIXED_FRAME = 'Key frame "p1" (1.1) is fixed (approved) but changed: the parcel moved.';
const FIXED_VISUAL = 'Key visual "parcel" is fixed (no note names it) but is missing. Keep it in "keyVisuals" with the same element.';
const STILL_FAULT = 'Key frame "p1" overlaps the title with the parcel.';

const answerOf = (fields: Partial<AgentAnswer> = {}): AgentAnswer => ({
  ok: true,
  done: true,
  guideVersion: 'g1',
  attempts: [{ seconds: 10, answerChars: 1000, faults: [] }],
  projectAttempt: 1,
  project: null,
  sheet: null,
  usage: { calls: 1, inputTokens: 10000, outputTokens: 1200, cachedInputTokens: 0 },
  costUsd: 0.05,
  seconds: 10,
  saved: null,
  ...fields,
});

const attempt = (faults: string[]): AgentAnswer['attempts'][number] => ({ seconds: 5, answerChars: 500, faults });

const TARGETS: UpdateTargets = { basedOn: 'v1', frameId: 'p2', approvedFrameId: 'p1', keyVisualId: 'parcel', keyVisualCase: 'applicable' };
const IDS = roundNoteIds(TARGETS);
const savedWith = (approvals: Array<{ versionId: string; frameId: string }>): AgentAnswer['saved'] => ({ doc: { approvals }, version: { id: 'v3' } });

describe('isFixedFault', () => {
  it('knows the faults of the fixed input', () => {
    expect(isFixedFault(FIXED_FRAME)).toBe(true);
    expect(isFixedFault(FIXED_VISUAL)).toBe(true);
  });

  it('leaves out still faults and the reason of an ignored note', () => {
    expect(isFixedFault(STILL_FAULT)).toBe(false);
    expect(isFixedFault(NO_REASON)).toBe(false);
  });
});

describe('runRow', () => {
  it('counts the answers and the faults left in the round that built the project', () => {
    const row = runRow(answerOf({ attempts: [attempt(['a', 'b', 'c']), attempt([])], projectAttempt: 2 }));
    expect(row).toMatchObject({ answers: 2, faultsPerAnswer: [3, 0], faultsLeft: 0, kept: false, inputTokens: 10000, outputTokens: 1200 });
  });

  it('has no faults left when nothing was built, follows saved, and has no tokens without usage', () => {
    const row = runRow(answerOf({ projectAttempt: null, usage: null, saved: savedWith([]) }));
    expect(row.faultsLeft).toBeNull();
    expect(row.kept).toBe(true);
    expect(row.inputTokens).toBeNull();
    expect(row.outputTokens).toBeNull();
  });
});

describe('updateRow', () => {
  it('counts both notes applied when kept with none listed', () => {
    const row = updateRow(answerOf({ saved: savedWith([]), notApplied: [] }), TARGETS);
    expect(row).toMatchObject({ kind: 'kept', frameNote: 'applied', keyVisualNote: 'applied', keyVisualCase: 'applicable' });
  });

  it('reads partly and ignored notes of a kept update', () => {
    const partly = updateRow(answerOf({ saved: savedWith([]), notApplied: [{ noteId: IDS.keyVisual ?? '', partly: true, reason: 'Only larger.' }] }), TARGETS);
    expect(partly.keyVisualNote).toBe('partly');
    expect(partly.frameNote).toBe('applied');
    const ignored = updateRow(answerOf({ saved: savedWith([]), notApplied: [{ noteId: IDS.keyVisual ?? '', partly: false, reason: NO_REASON }] }), TARGETS);
    expect(ignored.keyVisualNote).toBe('ignored');
  });

  it('is stopped when nothing is kept, every note is listed and the last answer has no faults', () => {
    const notApplied = [
      { noteId: IDS.frame, partly: false, reason: 'The frame shows it already.' },
      { noteId: IDS.keyVisual ?? '', partly: false, reason: 'It is in the approved frame 1.1.' },
    ];
    const row = updateRow(answerOf({ projectAttempt: null, notApplied }), TARGETS);
    expect(row).toMatchObject({ kind: 'stopped', frameNote: 'not-applied', keyVisualNote: 'not-applied' });
  });

  it('is refused when every answer has a fixed fault', () => {
    const row = updateRow(answerOf({ attempts: [attempt([FIXED_FRAME, STILL_FAULT]), attempt([FIXED_VISUAL]), attempt([FIXED_FRAME])], projectAttempt: 3 }), TARGETS);
    expect(row).toMatchObject({ kind: 'refused', frameNote: null, keyVisualNote: null, fixedFaultsPerAnswer: [1, 1, 1] });
  });

  it('is not built otherwise', () => {
    const row = updateRow(answerOf({ attempts: [attempt([STILL_FAULT]), attempt([FIXED_FRAME])], projectAttempt: null }), TARGETS);
    expect(row).toMatchObject({ kind: 'not-built', frameNote: null, keyVisualNote: null, fixedFaultsPerAnswer: [0, 1] });
  });

  it('says whether the approval was carried to the new version', () => {
    expect(updateRow(answerOf({ saved: savedWith([{ versionId: 'v3', frameId: 'p1' }]) }), TARGETS).approvalCarried).toBe(true);
    expect(updateRow(answerOf({ saved: savedWith([{ versionId: 'v1', frameId: 'p1' }]) }), TARGETS).approvalCarried).toBe(false);
    expect(updateRow(answerOf({ saved: savedWith([]) }), { ...TARGETS, approvedFrameId: null }).approvalCarried).toBeNull();
    expect(updateRow(answerOf({ saved: null, projectAttempt: null }), TARGETS).approvalCarried).toBeNull();
  });

  it('has no key-visual note result without a key visual', () => {
    const targets: UpdateTargets = { ...TARGETS, keyVisualId: null, keyVisualCase: 'none' };
    const row = updateRow(answerOf({ saved: savedWith([]) }), targets);
    expect(row.keyVisualNote).toBeNull();
    expect(row.frameNote).toBe('applied');
  });
});

describe('recurrence', () => {
  it('counts the key stills and the elements the model wrote that recur', () => {
    const { project, sheet } = assembled();
    const counted = recurrence(project);
    expect(counted.keyStills).toBe(sheet.rows.length);
    expect(counted.keyStills).toBe(4);
    expect(counted.recurring).toBeGreaterThanOrEqual(2);
    expect(counted.carried).toBeGreaterThanOrEqual(1);
  });

  it('leaves out the elements of the engine (ids with --)', () => {
    const { project } = assembled();
    const before = recurrence(project).recurring;
    const snapshots = project.story.snapshots.map((still) => ({ ...still, states: { ...still.states, 'main--area': { x: 0, y: 0, width: 10, height: 10, opacity: 1 } } }));
    expect(recurrence({ ...project, story: { ...project.story, snapshots } }).recurring).toBe(before);
  });

  it('counts one fewer when the parcel is seen in one frame only', () => {
    const { project } = assembled();
    const before = recurrence(project).recurring;
    const snapshots = project.story.snapshots.map((still) => {
      const parcelState = still.states.parcel;
      if (still.id === 'p2' || parcelState === undefined) return still;
      return { ...still, states: { ...still.states, parcel: { ...parcelState, opacity: 0 } } };
    });
    expect(recurrence({ ...project, story: { ...project.story, snapshots } }).recurring).toBe(before - 1);
  });
});

describe('keyVisualRow', () => {
  it('counts the frames and key visuals and the median frames per key visual', () => {
    const { project, sheet } = assembled();
    const row = keyVisualRow(project, sheet);
    expect(row.keyFrames).toBe(4);
    expect(row.keyVisuals).toBe(2);
    expect(row.medianFrames).toBe(median(sheet.keyVisuals.map((visual) => visual.frames.length)));
    expect(row.sizeSpread).toBeGreaterThanOrEqual(1);
  });

  it('sees a parcel twice as wide in one frame', () => {
    const { project, sheet } = assembled();
    const snapshots = project.story.snapshots.map((still) => {
      const parcelState = still.states.parcel;
      if (still.id !== 'p3' || parcelState === undefined) return still;
      return { ...still, states: { ...still.states, parcel: { ...parcelState, width: parcelState.width * 2 } } };
    });
    expect(keyVisualRow({ ...project, story: { ...project.story, snapshots } }, sheet).sizeSpread).toBeGreaterThanOrEqual(2);
  });

  it('has no spread without key visuals', () => {
    const { project, sheet } = assembled();
    expect(keyVisualRow(project, { ...sheet, keyVisuals: [] })).toMatchObject({ keyVisuals: 0, medianFrames: null, sizeSpread: null });
  });
});

describe('sheetOf', () => {
  it('reads a sheet and refuses what is not one', () => {
    const { sheet } = assembled();
    expect(sheetOf(JSON.parse(JSON.stringify(sheet)))).toEqual({ ...sheet, blocks: [] });
    expect(sheetOf({ rows: 'no' })).toBeNull();
    expect(sheetOf(null)).toBeNull();
  });
});

describe('median and keyFramesBasis', () => {
  it('takes the middle value, the mean of the middle two, or null', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('gives the medians per answer and segment', () => {
    const basis = keyFramesBasis([
      { usage: { calls: 1, outputTokens: 1000 }, seconds: 30, segments: 4 },
      { usage: { calls: 2, outputTokens: 2400 }, seconds: 70, segments: 4 },
      { usage: { calls: 1, outputTokens: 2001 }, seconds: 41, segments: 6 },
      { usage: null, seconds: 99, segments: 4 },
      { usage: { calls: 0, outputTokens: 0 }, seconds: 1, segments: 4 },
    ]);
    // Per run: 250 / 7.5, 300 / 8.75, 333.5 / 6.8333…
    expect(basis).toEqual({ outputTokensPerSegment: 300, secondsPerSegment: 7.5, runs: 3 });
  });

  it('is null with no run that counts', () => {
    expect(keyFramesBasis([{ usage: null, seconds: 10, segments: 4 }])).toBeNull();
  });
});

const judgeAnswer = (withScores: boolean): Record<string, unknown> => ({
  ...(withScores
    ? { scores: Object.fromEntries(['meaning', 'clarity', 'style', 'layout', 'flow', 'accuracy'].map((name, index) => [name, { score: index % 5 + 1, reason: 'r' }])) }
    : {}),
  verdict: 'fix',
  summary: 'Good start.',
  issues: [{ still: '1.1', point: 2, severity: 'minor', note: 'Small text.' }],
});

describe('judgeRow', () => {
  it('reads scores, verdict, issues, stills and cost', () => {
    const row = judgeRow({ answer: judgeAnswer(true), provider: 'openai', model: 'm', costUsd: 0.04, seconds: 20, calls: 1, stills: ['a.png', 'b.png'] });
    expect(row).toEqual({ verdict: 'fix', scores: { meaning: 1, clarity: 2, style: 3, layout: 4, flow: 5, accuracy: 1 }, issues: 1, stills: 2, costUsd: 0.04, seconds: 20 });
  });

  it('has no scores for an answer without them, and is null for what is not a record', () => {
    expect(judgeRow({ answer: judgeAnswer(false), costUsd: null, seconds: 5, stills: [] })?.scores).toBeNull();
    expect(judgeRow('no')).toBeNull();
  });
});

describe('hintRows', () => {
  it('labels the frames by scene and gives the first frame no hint', () => {
    const { sheet } = assembled();
    const rows = hintRows(sheet);
    expect(rows.map((row) => row.label)).toEqual(['1.1', '1.2', '2.1', '2.2']);
    expect(rows[0]).toEqual({ label: '1.1', moves: '—', text: '', keeps: '' });
    expect(rows[1]?.moves).toBe('build');
    expect(rows[1]?.keeps).toBe('title, warehouse');
  });
});

describe('faultCounts', () => {
  it('groups faults by their text without ids and numbers', () => {
    const counts = faultCounts(['Key frame "p1" is too full.', 'Key frame "p7" is too full.', 'Segment s12 has no beat.']);
    expect(counts).toEqual([
      { text: 'Key frame "…" is too full.', count: 2 },
      { text: 'Segment s# has no beat.', count: 1 },
    ]);
  });

  it('keeps ten at most, most first, ties by text', () => {
    const faults = Array.from({ length: 12 }, (_, index) => `Fault ${String.fromCharCode(97 + index)}`);
    const counts = faultCounts([...faults, 'Fault l', 'Fault l']);
    expect(counts).toHaveLength(10);
    expect(counts[0]).toEqual({ text: 'Fault l', count: 3 });
    expect(counts[1]?.text).toBe('Fault a');
  });
});

const scores = (value: number): JudgeRow['scores'] => ({ meaning: value, clarity: value, style: value, layout: value, flow: value, accuracy: value });
const runOf = (costUsd: number, seconds: number): RunRow & { recurrence: Recurrence | null } => ({
  answers: 1,
  faultsPerAnswer: [0],
  faultsLeft: 0,
  kept: true,
  costUsd,
  seconds,
  inputTokens: 10000,
  outputTokens: 1200,
  recurrence: { keyStills: 4, recurring: 2, carried: 3 },
});

const COMPLETE: StoryRows = {
  id: 'roadmap-update',
  segments: 7,
  scenes: 2,
  keyFrames: { ...runOf(0.1, 40), keyFrames: 4, keyVisuals: 2, medianFrames: 2.5, sizeSpread: 1.2 },
  animated: runOf(0.3, 120),
  update: { ...runRow(answerOf({ saved: savedWith([{ versionId: 'v3', frameId: 'p1' }]) })), kind: 'kept', fixedFaultsPerAnswer: [0], frameNote: 'applied', keyVisualNote: 'not-applied', keyVisualCase: 'blocked', approvalCarried: true },
  judgeKeyFrames: { verdict: 'good', scores: scores(4), issues: 0, stills: 4, costUsd: 0.03, seconds: 20 },
  judgeAnimated: { verdict: 'fix', scores: scores(3), issues: 2, stills: 6, costUsd: 0.05, seconds: 25 },
  hints: [{ label: '1.1', moves: '—', text: '', keeps: '' }],
};

const PARTIAL: StoryRows = {
  ...COMPLETE,
  id: 'hiring-steps',
  animated: null,
  update: null,
  judgeAnimated: null,
  judgeKeyFrames: { verdict: 'bad', scores: scores(2), issues: 3, stills: 4, costUsd: 0.03, seconds: 20 },
};

const STATE: RoundState = {
  schema: 1,
  stamp: 's',
  briefFile: 'scripts/briefs/storyboard-round1.json',
  cap: 3,
  host: 'http://localhost:3001',
  createdAt: '2026-12-19T10:00:00.000Z',
  stories: {},
  ledger: [
    { story: 'roadmap-update', step: 'key-frames', at: 'a', outcome: 'kept', costUsd: 0.1, seconds: 40 },
    { story: 'roadmap-update', step: 'animated', at: 'a', outcome: 'kept', costUsd: 0.3, seconds: 120 },
    { story: 'hiring-steps', step: 'animated', at: 'a', outcome: 'skipped-budget', costUsd: 0, seconds: 0 },
  ],
};

describe('roundTables', () => {
  const markdown = roundTables(STATE, [COMPLETE, PARTIAL], [{ text: 'Key frame "…" is too full.', count: 2 }]);

  it('writes the seven headings in order', () => {
    const headings = markdown.split('\n').filter((row) => row.startsWith('### '));
    expect(headings).toEqual(['### Runs', '### Updates', '### Judge', '### Key visuals and recurrence', '### Hints', '### Faults', '### Spend']);
  });

  it('totals only the stories with both runs', () => {
    expect(markdown).toContain('Total: storyboard $0.10, animated $0.30, ratio 0.33; stories at or under a third: 1 of 1.');
    expect(markdown).toContain('Median time of a storyboard run: 40 s.');
    expect(markdown).toContain('Kept with the frame note applied: 1 of 1.');
  });

  it('writes — in the missing cells', () => {
    const partialRun = markdown.split('\n').find((row) => row.startsWith('| hiring-steps | 7 | 2 |'));
    expect(partialRun).toBe('| hiring-steps | 7 | 2 | 1 · 0 · 0 | $0.100 · 40 s | — | — | — |');
    expect(markdown).toContain('| hiring-steps | — | — | — | — | — | — |');
    expect(markdown).toContain('| hiring-steps | animated | — | — | — | — | — | — | — | — | — |');
  });

  it('writes the judge means', () => {
    expect(markdown).toContain('| Mean | storyboard | — | 3.0 | 3.0 | 3.0 | 3.0 | 3.0 | 3.0 | — | — |');
    expect(markdown).toContain('| Mean | animated | — | 3.0 | 3.0 | 3.0 | 3.0 | 3.0 | 3.0 | — | — |');
  });

  it('writes the spend from the ledger and the cap', () => {
    expect(markdown).toContain('| animated | 1 | $0.300 | 120 |');
    expect(markdown).toContain('Total: $0.40 of $3.00.');
    expect(markdown).toMatch(/Key-frames basis: \d+ output tokens and [\d.]+ s per answer and segment \(median of 2 runs\)\./);
  });

  it('counts a killed call and what earlier rounds spent', () => {
    const at = 'a';
    const ledger = [earlierEntry(1.25, at), ...withReserved(STATE.ledger, 'hiring-steps', 'animated', at)];
    const tables = roundTables({ ...STATE, ledger }, [], []);
    expect(tables).toContain('| animated | 2 | $0.900 | 120 |');
    expect(tables).toContain('| key-frames | 1 | $0.100 | 40 |');
    expect(tables).toContain('Total: $2.25 of $3.00. $1.25 of it in earlier rounds.');
  });

  it('rounds a median of seconds to one decimal', () => {
    const update = (seconds: number): RoundState['ledger'][number] => ({ story: 'roadmap-update', step: 'update', at: 'a', outcome: 'kept', costUsd: 0.1, seconds });
    const state: RoundState = { ...STATE, ledger: [...STATE.ledger, update(61.7), update(84.4)] };
    const run = COMPLETE.keyFrames;
    if (run === null) throw new Error('COMPLETE has a storyboard run.');
    const rows = [COMPLETE, { ...PARTIAL, keyFrames: { ...run, seconds: 84.4 } }];
    const tables = roundTables(state, rows, []);
    expect((61.7 + 84.4) / 2).not.toBe(73.05);
    expect(tables).toContain('| update | 2 | $0.200 | 73.1 |');
    expect(tables).toContain('Median time of a storyboard run: 62.2 s.');
  });
});
