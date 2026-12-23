import { DEMO_FRAME, VERTICAL_FRAME } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { isPortrait, stageVars } from '../stage-shape';

describe('the shape of a story', () => {
  it('gives the size of the output, and its ratio in lowest terms', () => {
    expect(stageVars(DEMO_FRAME)).toEqual({ '--stage-ratio': '16 / 9', '--stage-width': '1920px', '--stage-height': '1080px' });
    expect(stageVars(VERTICAL_FRAME)).toEqual({ '--stage-ratio': '9 / 16', '--stage-width': '1080px', '--stage-height': '1920px' });
    expect(stageVars({ aspectRatio: '1:1', designWidth: 1080, designHeight: 1080 })).toMatchObject({ '--stage-ratio': '1 / 1' });
  });

  it('is portrait only when it is higher than wide', () => {
    expect(isPortrait(VERTICAL_FRAME)).toBe(true);
    expect(isPortrait(DEMO_FRAME)).toBe(false);
    expect(isPortrait({ aspectRatio: '1:1', designWidth: 1080, designHeight: 1080 })).toBe(false);
  });
});
