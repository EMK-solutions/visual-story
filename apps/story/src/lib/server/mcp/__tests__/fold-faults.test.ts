import { describe, expect, it } from 'vitest';
import { foldFaults } from '../fold-faults';

const opacity = (snapshot: string, element: string): string => `Invalid project: story.snapshots["${snapshot}"].states.${element}.opacity: Invalid input`;

describe('foldFaults', () => {
  it('makes one line of faults that differ only in the id', () => {
    expect(foldFaults([opacity('p1', 'title'), 'Key frame "p2" has no "hint".', opacity('p1', 'parcel')])).toEqual([
      'Invalid project: story.snapshots["p1"].states.<id>.opacity: Invalid input (<id>: title, parcel)',
      'Key frame "p2" has no "hint".',
    ]);
  });

  it('lists the ids in pairs when two differ', () => {
    expect(foldFaults([opacity('p1', 'title'), opacity('p2', 'parcel')])).toEqual([
      'Invalid project: story.snapshots["<id>"].states.<id2>.opacity: Invalid input (<id> / <id2>: p1 / title, p2 / parcel)',
    ]);
  });

  it('leaves other faults as they are, and says a repeated one once', () => {
    const faults = ['The answer is not valid JSON.', 'Beat "b1" shows "p9", which is no snapshot.'];
    expect(foldFaults(faults)).toEqual(faults);
    expect(foldFaults([faults[0]!, faults[0]!])).toEqual([faults[0]]);
    expect(foldFaults([])).toEqual([]);
  });
});
