import { describe, expect, it } from 'vitest';
import { isSpaceAdvice } from '../free/design-faults';

describe('isSpaceAdvice', () => {
  it.each([
    'Picture "Open": the bottom 38% of the frame is empty. Move things down or make them larger.',
    'Picture "Open": the top 32% of the place the animation has is empty.',
  ])('takes an empty band as advice: %s', (fault) => {
    expect(isSpaceAdvice(fault)).toBe(true);
  });

  it.each(['Picture "Plan": the area "main" is empty. Place elements in it, or leave the area out.', 'Picture "Open": text too small to read: "title" (40).', 'Silence of 3.0 s before the picture "p4" speaks at 18.9 s.'])(
    'leaves every other fault alone: %s',
    (fault) => {
      expect(isSpaceAdvice(fault)).toBe(false);
    },
  );
});
