import { DEMO_FRAME, VERTICAL_FRAME } from '@visual-flow/story-core';
import { expect, it } from 'vitest';
import { stillSize } from '../../../scripts/still-size';

it('takes a still at the size of its story', () => {
  expect(stillSize({ frame: DEMO_FRAME })).toEqual({ width: 1920, height: 1080 });
  expect(stillSize({ frame: VERTICAL_FRAME })).toEqual({ width: 1080, height: 1920 });
});
