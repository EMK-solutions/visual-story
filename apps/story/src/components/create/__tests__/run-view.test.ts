import { describe, expect, it } from 'vitest';
import type { AgentMode } from '@/lib/storyboard-doc';
import { isAnswering, runView, type AskingState } from '../run-view';

const T0 = Date.parse('2026-12-01T12:00:00.000Z');

/** A run whose answers had these faults; each came `after` that many seconds since the start (10 s apart by default). */
const asking = (faults: number[], after: number[] = faults.map((_, index) => (index + 1) * 10), mode: AgentMode = 'update'): AskingState => ({
  kind: 'asking',
  mode,
  startedAt: T0,
  answers: faults.map((count, index) => ({ number: index + 1, most: 3, faults: count, endedAt: T0 + (after[index] ?? 0) * 1000 })),
});
const wordsOf = (state: AskingState) => {
  const { finished, now } = runView(state, 60);
  return { finished: finished.map((step) => step.words), now: now.words };
};

describe('runView: the words', () => {
  it.each([
    ['key-frames', 'Writing the storyboard', 'Storyboard written'],
    ['animated', 'Writing the animated draft', 'Animated draft written'],
    ['update', 'Writing the changes', 'Changes written'],
  ] as const)('names the first answer of %s', (mode, writing, written) => {
    expect(wordsOf(asking([], [], mode))).toEqual({ finished: [], now: writing });
    expect(wordsOf(asking([0], [10], mode))).toEqual({ finished: [written], now: 'Finishing' });
  });

  it.each([
    ['one problem', [1], ['Changes written'], 'Fixing 1 problem · pass 1 of 2'],
    ['several problems', [3], ['Changes written'], 'Fixing 3 problems · pass 1 of 2'],
    ['a pass that fixed all', [3, 0], ['Changes written', 'Problems fixed'], 'Finishing'],
    ['a pass that left one', [3, 1], ['Changes written', 'Pass 1 of 2 done · 1 problem left'], 'Fixing 1 problem · pass 2 of 2'],
    ['a last pass that fixed all', [3, 1, 0], ['Changes written', 'Pass 1 of 2 done · 1 problem left', 'Problems fixed'], 'Finishing'],
    ['a last pass that left some', [3, 2, 4], ['Changes written', 'Pass 1 of 2 done · 2 problems left', 'Pass 2 of 2 done · 4 problems left'], 'Finishing'],
  ])('says %s', (_name, faults, finished, now) => {
    expect(wordsOf(asking(faults))).toEqual({ finished, now });
  });

  it('knows when the model still writes', () => {
    expect([[], [2], [2, 1], [0], [2, 0], [2, 1, 1]].map((faults) => isAnswering(asking(faults)))).toEqual([true, true, true, false, false, false]);
  });
});

describe('runView: the times', () => {
  it('counts the first step from the start', () => {
    expect(runView(asking([]), 7)).toMatchObject({ finished: [], now: { seconds: 7 }, total: 7 });
  });

  it('gives each step its own time, in whole seconds that add up to the total', () => {
    const { finished, now, total } = runView(asking([3, 1], [41.9, 53.2]), 60);
    expect(finished.map((step) => step.seconds)).toEqual([41, 12]);
    expect(now.seconds).toBe(7);
    expect(total).toBe(60);
  });

  it('is never behind the last answer, though the tick is', () => {
    const { finished, now, total } = runView(asking([3], [41]), 40);
    expect(finished[0]?.seconds).toBe(41);
    expect(now.seconds).toBe(0);
    expect(total).toBe(41);
  });
});
