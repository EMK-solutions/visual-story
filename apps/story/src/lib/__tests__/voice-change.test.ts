import { describe, expect, it } from 'vitest';
import { storyChange } from '../voice-change';

const LINES = ['Ask a question.', '', 'Open the photo, then the video.', 'See what it finds.'];
const withLine = (index: number, text: string): string[] => LINES.map((line, at) => (at === index ? text : line));

describe('storyChange', () => {
  it('says nothing when the recorded lines are not known', () => {
    expect(storyChange([], LINES)).toBeNull();
  });

  it('sees no change in the same words', () => {
    expect(storyChange(LINES, LINES)).toBeNull();
    expect(storyChange(LINES, withLine(2, 'Open the photo then the video'))).toBeNull();
    expect(storyChange(LINES, withLine(0, 'ASK a Question.'))).toBeNull();
  });

  it('sees no change in a picture without words that is added or removed', () => {
    expect(storyChange(LINES, ['', ...LINES, '  '])).toBeNull();
    expect(storyChange(LINES, LINES.filter((line) => line !== ''))).toBeNull();
  });

  it('numbers the changed lines as they are spoken', () => {
    expect(storyChange(LINES, withLine(2, 'Open the photo, then the film.'))).toEqual({ kind: 'lines', numbers: [2] });
    expect(storyChange(LINES, ['Ask two questions.', LINES[2], 'See what it shows.'])).toEqual({ kind: 'lines', numbers: [1, 3] });
  });

  it('counts the lines when their number changed', () => {
    expect(storyChange(LINES, [...LINES, 'One more.'])).toEqual({ kind: 'count', before: 3, now: 4 });
    expect(storyChange(LINES, withLine(3, ''))).toEqual({ kind: 'count', before: 3, now: 2 });
  });
});
