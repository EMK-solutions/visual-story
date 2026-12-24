import { describe, expect, it } from 'vitest';
import type { Project, VoicePart } from '../types';
import { captionAt, captionParts, MAX_CAPTION_WORDS } from '../voice/captions';
import { testStory, withSegments, withVoice } from './voice-helpers';

const sentence = (count: number): string => Array.from({ length: count }, (_, index) => `w${index + 1}`).join(' ');
const split = (text: string): string[] => captionParts(text).map((part) => part.join(' '));

describe('captionParts', () => {
  it.each([
    [['Can your PC do what Google Photos and Apple Photos do,', 'while keeping your data fully private?']],
    [['Detect faces automatically,', 'and recognize family and friends in both photos and videos.']],
    [["That's the challenge I took on a few months ago,", 'as a proof of concept.']],
  ])('breaks a long line where a reader pauses: %j', (parts) => {
    expect(split(parts.join(' '))).toEqual(parts);
  });

  it('splits from 13 words on', () => {
    expect(MAX_CAPTION_WORDS).toBe(12);
    expect(captionParts(sentence(12))).toHaveLength(1);
    expect(captionParts(sentence(13)).map((part) => part.length).sort()).toEqual([6, 7]);
  });

  it('splits evenly without punctuation', () => {
    expect(captionParts(sentence(14)).map((part) => part.length)).toEqual([7, 7]);
  });

  it('sees a full stop before a closing quote or bracket', () => {
    const parts = ['He said (quietly: “it works today.”)', 'Nobody in the room had believed that before'];
    expect(split(parts.join(' '))).toEqual(parts);
  });

  it('works for one word and for none', () => {
    expect(captionParts('Yes.')).toEqual([['Yes.']]);
    expect(captionParts(' ')).toEqual([]);
  });

  it('keeps every word in order, at most 12 in a part', () => {
    const text = `${sentence(20)}, and ${sentence(17)}. ${sentence(9)}`;
    expect(split(text).join(' ')).toBe(text);
    expect(Math.max(...captionParts(text).map((part) => part.length))).toBeLessThanOrEqual(12);
  });
});

const LONG = 'One two three four five six seven, eight nine ten eleven twelve thirteen.';
const said = (index: number, startSeconds: number, endSeconds = startSeconds + 0.5) => ({ index, startSeconds, endSeconds });
const shown = (project: Project, time: number): [string, string | null] | null => {
  const caption = captionAt(project, time);
  return caption && [caption.words.join(' '), caption.current === null ? null : caption.words[caption.current]];
};

describe('captions with a voice', () => {
  const story = testStory([
    { id: 'red', shot: 'a', text: 'Red apples grow.' },
    { id: 'pic', shot: 'b' },
    { id: 'lost', shot: 'c', text: 'Never said.' },
    { id: 'blue', shot: 'd', text: 'Blue boats.' },
  ]);
  const project = withVoice(story, {
    durationSeconds: 12,
    beats: [
      { beatId: 'red', startSeconds: 0, words: [said(0, 1), said(1, 1.5), said(2, 2.5)] },
      { beatId: 'pic', startSeconds: 3.5 },
      { beatId: 'lost', startSeconds: 5 },
      { beatId: 'blue', startSeconds: 7.8, words: [said(0, 8), said(1, 8.5)] },
    ],
  });

  it('shows nothing before the first word', () => {
    expect(captionAt(project, 0)).toBeNull();
    expect(captionAt(project, 0.99)).toBeNull();
  });

  it('marks the word being said, from its start until just before its end', () => {
    expect(captionAt(project, 1)).toEqual({ beatId: 'red', words: ['Red', 'apples', 'grow.'], current: 0 });
    expect(shown(project, 1.5)).toEqual(['Red apples grow.', 'apples']);
  });

  it('marks nothing while something else is said, and after the last word', () => {
    expect(shown(project, 2.2)).toEqual(['Red apples grow.', null]);
    expect(shown(project, 3)).toEqual(['Red apples grow.', null]);
    expect(shown(project, 11.9)).toEqual(['Blue boats.', null]);
  });

  it('stays during a pause and a picture without words, and ends with a line that was not heard', () => {
    expect(shown(project, 4.9)).toEqual(['Red apples grow.', null]);
    expect(captionAt(project, 5)).toBeNull();
    expect(captionAt(project, 7.9)).toBeNull();
    expect(shown(project, 8)).toEqual(['Blue boats.', 'Blue']);
  });

  it('keeps a caption until its last word is said, also when a missing line starts earlier', () => {
    const early = withVoice(story, { durationSeconds: 9, beats: [{ beatId: 'red', startSeconds: 0, words: [said(0, 1), said(2, 3)] }, { beatId: 'lost', startSeconds: 2 }] });
    expect(shown(early, 3.2)).toEqual(['Red apples grow.', 'grow.']);
    expect(captionAt(early, 3.5)).toBeNull();
  });

  it('starts each part of a long line with its first word', () => {
    const long = withVoice(testStory([{ id: 'b', shot: 'a', text: LONG }]), {
      durationSeconds: 20,
      beats: [{ beatId: 'b', startSeconds: 0, words: [said(0, 1), said(6, 4), said(8, 6)] }],
    });
    expect(shown(long, 5.9)).toEqual(['One two three four five six seven,', null]);
    expect(shown(long, 6)).toEqual(['eight nine ten eleven twelve thirteen.', 'nine']);
  });

  it('starts a part that was not heard after the last word before it', () => {
    const tail = withVoice(testStory([{ id: 'b', shot: 'a', text: LONG }]), { durationSeconds: 20, beats: [{ beatId: 'b', startSeconds: 0, words: [said(0, 1), said(5, 4)] }] });
    expect(shown(tail, 4.4)).toEqual(['One two three four five six seven,', 'six']);
    expect(shown(tail, 4.5)).toEqual(['eight nine ten eleven twelve thirteen.', null]);
    const head = withVoice(testStory([{ id: 'b', shot: 'a', text: LONG }]), { durationSeconds: 20, beats: [{ beatId: 'b', startSeconds: 0, words: [said(8, 3)] }] });
    expect(captionAt(head, 2.9)).toBeNull();
    expect(shown(head, 3)).toEqual(['eight nine ten eleven twelve thirteen.', 'nine']);
  });
});

describe('captions of lines without a voice, when they are asked for', () => {
  const story = testStory([
    { id: 'red', shot: 'a', text: 'Red apples grow.' },
    { id: 'lost', shot: 'b', text: LONG },
    { id: 'blue', shot: 'c', text: 'Blue boats.' },
    { id: 'end', shot: 'd', text: 'The end.' },
  ]);
  const project = withVoice(story, {
    durationSeconds: 24,
    captionsUnheard: true,
    beats: [
      { beatId: 'red', startSeconds: 0, words: [said(0, 1), said(1, 1.5), said(2, 2.5)] },
      { beatId: 'lost', startSeconds: 5 },
      { beatId: 'blue', startSeconds: 18, words: [said(0, 19), said(1, 19.5)] },
      { beatId: 'end', startSeconds: 21 },
    ],
  });

  it('shares the time of the line among its parts, without a mark', () => {
    expect(shown(project, 4.9)).toEqual(['Red apples grow.', null]);
    expect(shown(project, 5)).toEqual(['One two three four five six seven,', null]);
    expect(shown(project, 11.9)?.[0]).toBe('One two three four five six seven,');
    expect(shown(project, 12.1)).toEqual(['eight nine ten eleven twelve thirteen.', null]);
    expect(shown(project, 19)).toEqual(['Blue boats.', 'Blue']);
    expect(shown(project, 24)).toEqual(['The end.', null]);
  });

  it('waits for the last word of the line before', () => {
    const early = withVoice(story, { durationSeconds: 9, captionsUnheard: true, beats: [{ beatId: 'red', startSeconds: 0, words: [said(2, 3)] }, { beatId: 'lost', startSeconds: 2 }] });
    expect(shown(early, 3.2)).toEqual(['Red apples grow.', 'grow.']);
    expect(shown(early, 3.5)?.[0]).toBe('One two three four five six seven,');
  });
});

describe('captions on estimated time', () => {
  // Holds at 0–13, 14–16 (silent) and 17–19, with moves of 1 s between them.
  const story = testStory([
    { id: 'long', shot: 'a', text: LONG, seconds: 13 },
    { id: 'pic', shot: 'b' },
    { id: 'end', shot: 'c', text: 'The end.' },
  ]);

  it('gives each part its share of the hold, without a mark', () => {
    expect(shown(story, 0)).toEqual(['One two three four five six seven,', null]);
    expect(shown(story, 6.9)?.[0]).toBe('One two three four five six seven,');
    expect(shown(story, 7.1)).toEqual(['eight nine ten eleven twelve thirteen.', null]);
  });

  it('shows nothing in a silent beat, and the first part already in the move before its hold', () => {
    expect(captionAt(story, 13.5)).toBeNull();
    expect(captionAt(story, 15)).toBeNull();
    expect(shown(story, 16.5)).toEqual(['The end.', null]);
    expect(shown(story, 19)).toEqual(['The end.', null]);
  });
});

describe('captions of a picture with several speech segments, on estimated time', () => {
  // Holds at 0–2 and 3–12; the second one says its segments from 3, 6 and 9 on.
  const middle = sentence(15);
  const story = withSegments(testStory([{ id: 'first', shot: 'a', text: 'Hello.' }, { id: 'stay', shot: 'b', text: LONG, seconds: 3 }]), 'stay', [middle, 'The end.'], 3);
  const texts = [LONG, middle, 'The end.'];

  it('never holds words of two segments', () => {
    for (let step = 0; step <= 180; step += 1) {
      const time = 3 + step / 20;
      const index = Math.min(2, Math.floor(step / 60));
      const words = shown(story, time)?.[0] ?? '';
      expect(captionParts(texts[index]).map((part) => part.join(' '))).toContain(words);
    }
  });

  it('starts each segment with a caption of its own', () => {
    expect(shown(story, 5.99)?.[0]).toBe('eight nine ten eleven twelve thirteen.');
    expect(shown(story, 6)?.[0]).toBe(split(middle)[0]);
    expect(shown(story, 8.99)?.[0]).toBe(split(middle)[1]);
    expect(shown(story, 9)).toEqual(['The end.', null]);
    expect(shown(story, 12)).toEqual(['The end.', null]);
  });

  it('shows the first part of the first segment during the move', () => {
    expect(shown(story, 2.5)).toEqual(['One two three four five six seven,', null]);
  });
});

describe('captions of a picture with several speech segments, with a voice', () => {
  const story = withSegments(testStory([{ id: 'stay', shot: 'a', text: 'Red apples grow.' }, { id: 'next', shot: 'b', text: 'The end.' }]), 'stay', ['Blue boats sail.', LONG]);
  const red = { startSeconds: 0, words: [said(0, 1), said(1, 1.5), said(2, 2)] };
  const blue = { startSeconds: 3, words: [said(0, 3), said(1, 3.5), said(2, 4)] };
  const long = { startSeconds: 6, words: [said(0, 6), said(6, 9), said(7, 9.5)] };
  const voiced = (more: VoicePart[]) => withVoice(story, { durationSeconds: 15, beats: [{ beatId: 'stay', ...red, more }, { beatId: 'next', startSeconds: 11.8, words: [said(0, 12)] }] });

  it('marks the right word in each segment, and starts each one with its first word', () => {
    const project = voiced([blue, long]);
    expect(shown(project, 1.5)).toEqual(['Red apples grow.', 'apples']);
    expect(shown(project, 2.9)).toEqual(['Red apples grow.', null]);
    expect(shown(project, 3)).toEqual(['Blue boats sail.', 'Blue']);
    expect(shown(project, 4)).toEqual(['Blue boats sail.', 'sail.']);
    expect(shown(project, 6)).toEqual(['One two three four five six seven,', 'One']);
    expect(shown(project, 9.5)).toEqual(['eight nine ten eleven twelve thirteen.', 'eight']);
    expect(shown(project, 12)).toEqual(['The end.', 'The']);
    expect(captionAt(project, 3)?.beatId).toBe('stay');
  });

  it('shows nothing for a segment that was not heard, once the one before it has been said', () => {
    // It starts at 2 s, while the last word of the first segment is still said until 2.5 s.
    const project = voiced([{ startSeconds: 2 }, long]);
    expect(shown(project, 2.4)).toEqual(['Red apples grow.', 'grow.']);
    expect(captionAt(project, 2.5)).toBeNull();
    expect(captionAt(project, 5.9)).toBeNull();
    expect(shown(project, 6)).toEqual(['One two three four five six seven,', 'One']);
  });
});
