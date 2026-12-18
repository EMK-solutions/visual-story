import { describe, expect, it } from 'vitest';
import { assembleFreeStory, type FreeStoryOptions } from '../free/story';
import { perCharMeasurer } from './measurer-helpers';

type Json = Record<string, unknown>;

const segments = [{ id: 's1', text: 'This is what our customers said.' }];
const ANSWER: Json = {
  elements: [
    { id: 'title', content: { kind: 'text', text: 'What customers said', style: 'title' } },
    {
      id: 'notes',
      content: { kind: 'list', title: 'Feedback', items: ['Deliveries arrive late on Mondays and Fridays across the region', 'Packaging', 'The app asks for the address twice'] },
    },
  ],
  snapshots: [{ id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['notes'] } } }],
  scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
  transitions: [],
};

const rowIn = (options: FreeStoryOptions) => {
  const { project, faults } = assembleFreeStory(ANSWER, segments, 'story', options);
  const row = project?.story.snapshots.find(({ id }) => id === 'p1')?.states['notes-1'];
  return { row, faults };
};

describe('a free list measured with the measurer', () => {
  it('keeps the estimate: the long row in a list as wide as 560, cut off', () => {
    const { row, faults } = rowIn({});
    expect(row?.x).toBeCloseTo(0.045, 3);
    expect(faults.some((fault) => fault.includes('text cut off') && fault.includes('notes-1'))).toBe(true);
  });

  it('widens the list for its long row with a real measurer', () => {
    const estimate = rowIn({}).row?.x ?? 0;
    const { row } = rowIn({ measurer: perCharMeasurer(0.5), font: 'inter' });
    expect(row?.x).toBeLessThan(estimate);
  });
});
