import { describe, expect, it } from 'vitest';
import type { ModeEstimate } from '@/lib/storyboard-estimate';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import type { RunOutcome } from '../agent-call';
import { estimateLine, outcomeAnswer, runAnswer } from '../generation-answers';
import type { GenerationRun } from '../generation-runs';

const ESTIMATE: ModeEstimate = {
  mode: 'key-frames',
  model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
  basis: 'measured',
  costUsd: { one: 0.0421, most: 0.2 },
  seconds: { one: 37, most: 111 },
  basisNote: 'From measured runs.',
};

describe('estimateLine', () => {
  it('gives time in words and cost in credits', () => {
    expect(estimateLine(ESTIMATE)).toEqual({
      model: 'GPT-6.2 Sol',
      time: { oneAnswer: 'about 35 s', most: 'about 2 min' },
      credits: { oneAnswer: 43, most: 200 },
      from: 'From measured runs.',
    });
  });

  it('leaves out what is not known', () => {
    expect(estimateLine({ ...ESTIMATE, seconds: null })).not.toHaveProperty('time');
    expect(estimateLine({ ...ESTIMATE, costUsd: null })).not.toHaveProperty('credits');
    expect(estimateLine({ ...ESTIMATE, basis: 'not-measured', costUsd: null, seconds: null, basisNote: null })).toEqual({
      model: 'GPT-6.2 Sol',
      from: 'Not measured yet: the first run shows it.',
    });
  });

  it('gives 0 credits for a local model', () => {
    expect(estimateLine({ ...ESTIMATE, costUsd: { one: 0, most: 0 } })).toMatchObject({ credits: { oneAnswer: 0, most: 0 } });
  });
});

const CHECKED = { answers: 2, faultsLeft: 0, faults: [], notApplied: [], costUsd: 0.0421, seconds: 90.4 };
const KEPT: RunOutcome = { kind: 'kept', versionId: 'v3', ...CHECKED, warnings: [] };
const FAULTY = { faultsLeft: 1, faults: ['No hint'], notApplied: [{ noteId: 'n-1', partly: true, reason: 'No room.' }] };

describe('outcomeAnswer', () => {
  it('gives a kept version, its lists only when they hold something', () => {
    expect(outcomeAnswer(KEPT)).toEqual({ state: 'done', versionId: 'v3', answers: 2, faultsLeft: 0 });
    expect(outcomeAnswer({ ...KEPT, ...FAULTY, warnings: ['Pale words'] })).toEqual({ state: 'done', versionId: 'v3', answers: 2, ...FAULTY, warnings: ['Pale words'] });
  });

  it('names a note that was not carried out by its words, cut, and without them when it is gone', () => {
    const [entry] = FAULTY.notApplied;
    const note = (text: string): StoryboardNote[] => [{ id: 'n-1', versionId: 'v1', scope: 'story', text, at: '2026-12-01T12:00:00.000Z' }];
    const notAppliedWith = (notes: StoryboardNote[]) => outcomeAnswer({ ...KEPT, ...FAULTY }, notes).notApplied;
    expect(notAppliedWith(note('Warmer.'))).toEqual([{ ...entry, note: 'Warmer.' }]);
    expect(notAppliedWith(note('x'.repeat(121)))).toEqual([{ ...entry, note: `${'x'.repeat(119)}…` }]);
    expect(notAppliedWith([])).toEqual([entry]);
    expect(outcomeAnswer({ kind: 'not-kept', ...CHECKED, ...FAULTY }, note('Warmer.')).notApplied).toEqual([{ ...entry, note: 'Warmer.' }]);
  });

  it('says that an update carried out all notes, and only an update that was kept', () => {
    expect(outcomeAnswer(KEPT, [], 'update')).toMatchObject({ carriedOut: 'All notes were carried out.' });
    expect(outcomeAnswer(KEPT, [], 'key-frames')).not.toHaveProperty('carriedOut');
    expect(outcomeAnswer({ ...KEPT, ...FAULTY, warnings: [] }, [], 'update')).not.toHaveProperty('carriedOut');
    expect(outcomeAnswer({ kind: 'not-kept', ...CHECKED }, [], 'update')).not.toHaveProperty('carriedOut');
  });

  it('says that nothing was kept', () => {
    expect(outcomeAnswer({ kind: 'not-kept', ...CHECKED, ...FAULTY })).toEqual({ state: 'nothing kept', answers: 2, ...FAULTY });
  });

  it('says a failure in the words of a harness', () => {
    expect(outcomeAnswer({ kind: 'failed', error: 'It is gone. Reload the page.', costUsd: null })).toEqual({ state: 'failed', error: 'It is gone.' });
  });
});

describe('runAnswer', () => {
  const RUN: GenerationRun = { id: 'run-0123456789ab', storyboardId: 'a-1', editionId: 'e1', mode: 'key-frames', startedAt: 1_000, seenAt: 21_400, answers: [{ number: 1, most: 3, faults: 2 }], outcome: null };
  const NOW = 31_000;

  it('says how far a run is', () => {
    expect(runAnswer(RUN, NOW)).toEqual({ state: 'working', seconds: 30, answers: RUN.answers, next: 'Call get_generation again with the same runId.' });
  });

  it('gives credits and seconds of a run that has ended', () => {
    expect(runAnswer({ ...RUN, outcome: KEPT }, NOW)).toEqual({ state: 'done', versionId: 'v3', answers: 2, faultsLeft: 0, credits: 43, seconds: 90 });
    expect(runAnswer({ ...RUN, outcome: { ...KEPT, costUsd: null } }, NOW)).not.toHaveProperty('credits');
  });

  it('counts the seconds of a failed run to its end', () => {
    expect(runAnswer({ ...RUN, outcome: { kind: 'failed', error: 'Busy.', costUsd: 0.02 } }, NOW)).toEqual({
      state: 'failed',
      error: 'Busy.',
      ownModel: 'With your own model (get_own_model_request) it costs no credits.',
      credits: 20,
      seconds: 20,
    });
  });
});
