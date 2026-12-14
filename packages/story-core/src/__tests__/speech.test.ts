import { describe, expect, it } from 'vitest';
import { joinLines, lineSegments, segmentIdsOf, speechReader } from '../index';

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

describe('lineSegments', () => {
  it.each([
    ['a line without a break, as it is', ' One  line. ', [' One  line. ']],
    ['an empty line', '', ['']],
    ['\\n', 'One.\nTwo.', ['One.', 'Two.']],
    ['\\r\\n', 'One.\r\nTwo.', ['One.', 'Two.']],
    ['\\r', 'One.\rTwo.', ['One.', 'Two.']],
    ['the Unicode line and paragraph separators', 'One.\u2028Two.\u2029Three.', ['One.', 'Two.', 'Three.']],
    ['spaces around a break', ' One. \n\tTwo. ', ['One.', 'Two.']],
    ['blank rows between and around', '\nOne.\n\n  \nTwo.\n', ['One.', 'Two.']],
    ['only breaks', '\n \r\n', ['']],
  ])('reads %s', (_name, line, segments) => {
    expect(lineSegments(line)).toEqual(segments);
  });

  it('does not cut sentences', () => {
    expect(lineSegments('One. Two.\nThree.')).toEqual(['One. Two.', 'Three.']);
  });
});

describe('joinLines', () => {
  it('gives no words for no line, and one line as it is', () => {
    expect(joinLines([])).toBe('');
    expect(joinLines([' One. '])).toBe(' One. ');
    expect(joinLines(['One.\nTwo.'])).toBe('One.\nTwo.');
  });

  it('joins with a space, unless a line has a break: then no segment is merged with another', () => {
    expect(joinLines(['One.', 'Two.', 'Three.'])).toBe('One. Two. Three.');
    expect(joinLines(['One.', 'Two.\nThree.', 'Four.'])).toBe('One.\nTwo.\nThree.\nFour.');
  });
});
