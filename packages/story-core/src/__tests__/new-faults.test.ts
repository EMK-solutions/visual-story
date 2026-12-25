import { describe, expect, it } from 'vitest';
import { newFaults, silenceBefore } from '../free/faults';

const silence = (length: string, at: string, id = 'p10') => `Silence of ${length} s before the picture "${id}" speaks at ${at} s. Shorten the moves or add a beat.`;
const crossing = (count: number, at: string) => `Motion: ${count} crossing${count === 1 ? '' : 's'} of "card" x "line" while moving (worst 30%; first: card at ${at} s).`;

describe('newFaults', () => {
  it('knows a silence and a crossing again when the story runs later', () => {
    expect(newFaults([silence('2.9', '54.9'), crossing(2, '3.1')], [silence('3.0', '55.1'), crossing(2, '3.4')])).toEqual([]);
  });

  it('gives those that grew, and those of another picture', () => {
    const found = [silence('3.4', '55.4'), silence('2.9', '12.0', 'p2'), crossing(3, '3.1')];
    expect(newFaults([silence('2.9', '54.9'), crossing(2, '3.1')], found)).toEqual(found);
  });

  it('gives any other fault that is worded anew', () => {
    expect(newFaults(['Picture "A": "a" and "b" overlap by 10%.'], ['Picture "A": "a" and "b" overlap by 60%.'])).toHaveLength(1);
  });

  it('counts empty views, one or more', () => {
    const [one, two] = ['Motion: 1 move pass through an empty view.', 'Motion: 2 moves pass through an empty view.'] as [string, string];
    expect(newFaults([one], [two])).toEqual([two]);
    expect(newFaults([two], [one])).toEqual([]);
  });

  it('names the picture of a silence only', () => {
    expect([silenceBefore(silence('2.9', '1.0')), silenceBefore(crossing(1, '1'))]).toEqual(['p10', null]);
  });
});
