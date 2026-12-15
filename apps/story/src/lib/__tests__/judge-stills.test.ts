import { describe, expect, it } from 'vitest';
import { judgeStills } from '../judge-stills';
import { inventedProject } from './invented-project';

describe('judgeStills', () => {
  const stills = judgeStills(inventedProject());

  it('lists keys and interims in story order with their labels', () => {
    expect(stills.map((still) => still.label)).toEqual(['key 1', 'interim 1→2', 'key 2', 'key 3']);
    expect(stills.map((still) => still.kind)).toEqual(['key', 'interim', 'key', 'key']);
  });

  it('gives each key still the speech segment of its beat, and an interim none', () => {
    expect(stills.map((still) => still.segmentId)).toEqual(['s1', undefined, 's2', 's3']);
  });

  it('draws the stills at rising times', () => {
    const times = stills.map((still) => still.time);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(new Set(times).size).toBe(times.length);
  });
});
