import { describe, expect, it } from 'vitest';
import { EMPTY_REVIEW, frameKey, reviewFrom, stepLetter, withFrame, type FrameReview } from '../review';

const entry = (frame: number, step?: number): FrameReview => ({
  section: 'Intro',
  frame,
  ...(step ? { step } : {}),
  line: 'A line.',
  verdict: 'changes',
  note: 'Bigger.',
  hash: 'h',
});

describe('review entries for interim snapshots', () => {
  it('keys an interim note apart from its key snapshot', () => {
    expect(frameKey('Intro', 2)).toBe('Intro#2');
    expect(frameKey('Intro', 2, 1)).toBe('Intro#2.1');
    expect(stepLetter(1)).toBe('a');
    expect(stepLetter(3)).toBe('c');
  });

  it('sets and clears a step note without touching the key snapshot review', () => {
    const withKey = withFrame(EMPTY_REVIEW, { section: 'Intro', frame: 2 }, { ...entry(2), verdict: 'approved' });
    const withStep = withFrame(withKey, { section: 'Intro', frame: 2, step: 1 }, entry(2, 1));
    expect(Object.keys(withStep.frames).sort()).toEqual(['Intro#2', 'Intro#2.1']);
    const cleared = withFrame(withStep, { section: 'Intro', frame: 2, step: 1 }, null);
    expect(Object.keys(cleared.frames)).toEqual(['Intro#2']);
  });

  it('reads step notes back from stored JSON', () => {
    const stored = JSON.parse(JSON.stringify({ frames: { a: entry(2, 1), b: entry(1) }, sections: {} }));
    const review = reviewFrom(stored);
    expect(review.frames['Intro#2.1']?.step).toBe(1);
    expect(review.frames['Intro#1']?.step).toBeUndefined();
  });
});
