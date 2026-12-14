import { describe, expect, it } from 'vitest';
import { segmentIdsOf, speechReader } from '../index';

describe('segmentIdsOf', () => {
  it('gives the one segment of a beat', () => {
    expect(segmentIdsOf({ speechSegmentId: 'a' })).toEqual(['a']);
  });

  it('gives further segments after the first one, in order', () => {
    expect(segmentIdsOf({ speechSegmentId: 'b', moreSegmentIds: ['c', 'a'] })).toEqual(['b', 'c', 'a']);
  });
});

describe('speechReader', () => {
  const read = speechReader({ segments: [{ id: 'a', text: 'One.' }, { id: 'b', text: 'Two.', durationSeconds: 3 }] });

  it('looks the segments up in the order in which they are said', () => {
    expect(read({ speechSegmentId: 'b', moreSegmentIds: ['a'] })).toEqual([
      { id: 'b', text: 'Two.', durationSeconds: 3 },
      { id: 'a', text: 'One.' },
    ]);
  });

  it('gives an unknown segment without words', () => {
    expect(read({ speechSegmentId: 'x' })).toEqual([{ id: 'x', text: '' }]);
    expect(read({ speechSegmentId: 'a', moreSegmentIds: ['x'] })).toEqual([{ id: 'a', text: 'One.' }, { id: 'x', text: '' }]);
  });
});
