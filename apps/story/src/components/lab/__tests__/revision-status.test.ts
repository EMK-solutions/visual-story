import { describe, expect, it } from 'vitest';
import type { RevisedSpecResponse } from '../lab-api';
import { revisionStatus } from '../use-spec-revision';

const base: RevisedSpecResponse = {
  ok: true,
  attempts: 1,
  issues: [],
  outline: '# Spec',
  guideVersion: 'abc',
  notApplied: [],
  removed: [],
  moved: [],
  unchanged: false,
  provider: 'openai',
  model: 'gpt-6-luna',
  seconds: 4.2,
  usage: { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 },
  costUsd: null,
};

describe('revisionStatus', () => {
  it('lists each note the model could not carry out under the summary', () => {
    const status = revisionStatus({ ...base, notApplied: [{ where: '1.2', partly: false, reason: 'No field for a label below the icon.' }] }, '1 attempt');
    expect(status.split('\n')).toEqual([
      'gpt-6-luna: revised in 1 attempt, 4.2 s. Changed key snapshots are back to "not reviewed".',
      'Not applied, 1.2: No field for a label below the icon.',
    ]);
  });

  it('lists each key snapshot that is gone, unless the revision failed', () => {
    const removed = [{ where: '2.2', name: 'upgrades', labels: ['New press', 'Sensors'], lines: ['Next, sensors.'] }, { where: '2.3', labels: [], lines: ['That is all.'] }];
    expect(revisionStatus({ ...base, removed }, '1 attempt').split('\n').slice(1)).toEqual(['Removed: 2.2 upgrades (New press, Sensors)', 'Removed: 2.3 ("That is all.")']);
    expect(revisionStatus({ ...base, removed, ok: false, issues: ['x'] }, '3 attempts')).not.toContain('Removed');
  });

  it('lists each key snapshot that moved without being asked to, unless the revision failed', () => {
    const moved = [{ where: '3.1', name: 'facts', to: '2.1' }, { where: '3.2', to: '2.2' }];
    expect(revisionStatus({ ...base, moved }, '2 attempts').split('\n').slice(1)).toEqual(['Moved: 3.1 facts is now 2.1', 'Moved: 3.2 is now 2.2']);
    expect(revisionStatus({ ...base, moved, ok: false, issues: ['x'] }, '3 attempts')).not.toContain('Moved');
  });

  it('says nothing changed instead of "revised" when the spec came back the same', () => {
    expect(revisionStatus({ ...base, unchanged: true }, '1 attempt')).toBe('gpt-6-luna: nothing changed (1 attempt, 4.2 s).');
  });
});

describe('revisionStatus, partly applied notes', () => {
  it('names a half-done note "Partly applied" and a missing flag (older runs) "Not applied"', () => {
    const status = revisionStatus(
      {
        ...base,
        notApplied: [
          { where: '1.2', partly: true, reason: 'The arrow is missing.' },
          { where: '2.1', reason: 'No field.' } as RevisedSpecResponse['notApplied'][number],
        ],
      },
      '1 attempt',
    );
    expect(status.split('\n').slice(1)).toEqual(['Partly applied, 1.2: The arrow is missing.', 'Not applied, 2.1: No field.']);
  });
});
