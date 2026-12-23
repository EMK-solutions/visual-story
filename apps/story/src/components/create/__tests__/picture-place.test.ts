import { DEMO_FRAME, VERTICAL_FRAME, type Frame, type Project, type Staging } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { isOnAnimation, picturePlace, placeStyle } from '../picture-place';
import { STEPS_PROJECT } from './steps-parts';

const WHOLE = { x: 0, y: 0, width: 1, height: 1 };

/** The steps story in a shape, with a layout on `k2`. */
function staged(frame: Frame, staging: Staging): Project {
  const { story } = STEPS_PROJECT;
  return { ...STEPS_PROJECT, frame, story: { ...story, snapshots: story.snapshots.map((one) => (one.id === 'k2' ? { ...one, camera: undefined, staging } : one)) } };
}

/** A box in output pixels as shares. */
const shares = ({ designWidth, designHeight }: Frame, [x, y, width, height]: readonly [number, number, number, number]) => ({
  x: x / designWidth,
  y: y / designHeight,
  width: width / designWidth,
  height: height / designHeight,
});

describe('picturePlace', () => {
  it.each<[string, Frame, Staging, readonly [number, number, number, number], readonly [number, number, number, number]]>([
    ['beside, speaker left', DEMO_FRAME, { kind: 'beside', side: 'left' }, [768, 0, 1152, 1080], [0, 0, 768, 1080]],
    ['beside, speaker right, 70', DEMO_FRAME, { kind: 'beside', side: 'right', share: 70 }, [0, 0, 1344, 1080], [1344, 0, 576, 1080]],
    ['over the bottom left', DEMO_FRAME, { kind: 'over', corner: 'bottom-left' }, [0, 0, 1920, 1080], [48, 494, 538, 538]],
    ['stacked, speaker below', VERTICAL_FRAME, { kind: 'stacked', speaker: 'bottom' }, [0, 0, 1080, 960], [0, 960, 1080, 960]],
    ['over the bottom right, 9:16', VERTICAL_FRAME, { kind: 'over', corner: 'bottom-right' }, [0, 0, 1080, 1920], [546, 1224, 486, 648]],
  ])('%s', (_, frame, staging, viewport, slot) => {
    expect(picturePlace(staged(frame, staging), 'k2')).toEqual({ viewport: shares(frame, viewport), slot: shares(frame, slot) });
  });

  it('is the whole output without a speaker, and for a frame it does not know', () => {
    expect(picturePlace(STEPS_PROJECT, 'k2')).toEqual({ viewport: WHOLE, slot: null });
    expect(picturePlace(STEPS_PROJECT, 'gone')).toEqual({ viewport: WHOLE, slot: null });
  });
});

it('tells the animation from the speaker and from what is outside', () => {
  const over = picturePlace(staged(DEMO_FRAME, { kind: 'over', corner: 'bottom-left' }), 'k2');
  expect(isOnAnimation(over, { x: 0.1, y: 0.2 })).toBe(true);
  expect(isOnAnimation(over, { x: 0.1, y: 0.7 })).toBe(false);
  const beside = picturePlace(staged(DEMO_FRAME, { kind: 'beside', side: 'left' }), 'k2');
  expect(isOnAnimation(beside, { x: 0.1, y: 0.7 })).toBe(true);
  expect(isOnAnimation(beside, { x: -0.1, y: 0.7 })).toBe(false);
});

it('writes a box in percent', () => {
  expect(placeStyle({ x: 0.25, y: 0, width: 0.5, height: 1 })).toEqual({ left: '25%', top: '0%', width: '50%', height: '100%' });
});
