import { describe, expect, it } from 'vitest';
import { DEMO_FRAME, VERTICAL_FRAME, type Staging } from '@visual-flow/story-core';
import {
  DEFAULT_STORY_FORMAT,
  fittedStaging,
  frameOfShape,
  layoutFitsSegments,
  layoutOfVersion,
  layoutOfWords,
  shapeOfFrame,
  stagingAt,
  stagingOfScene,
  storyFormatSchema,
  storyLayout,
  storyLayoutSchema,
  type StoryLayout,
} from '../story-format';

const CONTENT: Staging = { kind: 'content' };
const LEFT: Staging = { kind: 'beside', side: 'left' };
const BELOW: Staging = { kind: 'stacked', speaker: 'bottom' };
const CORNER: Staging = { kind: 'over', corner: 'bottom-left' };

describe('fittedStaging', () => {
  it.each<[Staging, Staging, Staging]>([
    [LEFT, LEFT, BELOW],
    [{ kind: 'beside', side: 'right', share: 70 }, { kind: 'beside', side: 'right', share: 70 }, BELOW],
    [BELOW, LEFT, BELOW],
    [{ kind: 'stacked', speaker: 'top', share: 60 }, LEFT, { kind: 'stacked', speaker: 'top', share: 60 }],
    [CONTENT, CONTENT, CONTENT],
    [{ kind: 'speaker' }, { kind: 'speaker' }, { kind: 'speaker' }],
    [CORNER, CORNER, CORNER],
  ])('uses %j as %j in 16:9 and as %j in 9:16', (stored, wide, tall) => {
    expect(fittedStaging(stored, '16:9')).toEqual(wide);
    expect(fittedStaging(stored, '9:16')).toEqual(tall);
  });

  it('gives the choice back when the shape goes back', () => {
    const scene = { staging: { kind: 'beside', side: 'right' } as Staging };
    expect(stagingOfScene(scene, { shape: '9:16', staging: CONTENT })).toEqual(BELOW);
    expect(stagingOfScene(scene, { shape: '16:9', staging: CONTENT })).toEqual(scene.staging);
  });
});

describe('stagingOfScene', () => {
  it("takes the scene's own choice before the usual one, also when it is no speaker", () => {
    expect(stagingOfScene({}, { shape: '16:9', staging: LEFT })).toEqual(LEFT);
    expect(stagingOfScene({ staging: CORNER }, { shape: '16:9', staging: LEFT })).toEqual(CORNER);
    expect(stagingOfScene({ staging: CONTENT }, { shape: '16:9', staging: LEFT })).toEqual(CONTENT);
  });
});

describe('the room for the animation in a scene with its own layout', () => {
  const RIGHT: Staging = { kind: 'beside', side: 'right' };

  it("is the story's, in both shapes", () => {
    expect(stagingOfScene({ staging: RIGHT }, { shape: '16:9', staging: { ...LEFT, share: 70 } })).toEqual({ ...RIGHT, share: 70 });
    expect(stagingOfScene({ staging: { kind: 'stacked', speaker: 'top' } }, { shape: '9:16', staging: { ...BELOW, share: 60 } })).toEqual({ kind: 'stacked', speaker: 'top', share: 60 });
  });

  it('is the default one when the usual layout has none, also when it was made for the other shape', () => {
    for (const staging of [CONTENT, CORNER]) expect(stagingOfScene({ staging: RIGHT }, { shape: '16:9', staging })).toEqual(RIGHT);
    expect(stagingOfScene({ staging: { kind: 'stacked', speaker: 'top' } }, { shape: '9:16', staging: { ...LEFT, share: 70 } })).toEqual({ kind: 'stacked', speaker: 'top' });
  });

  it('ignores a share stored on the scene', () => {
    const scene = { staging: { ...RIGHT, share: 70 } as Staging };
    expect(stagingOfScene(scene, { shape: '16:9', staging: LEFT })).toEqual(RIGHT);
    expect(stagingOfScene(scene, { shape: '16:9', staging: CONTENT })).toEqual(RIGHT);
  });
});

describe('the frame of a shape', () => {
  it('is the output of the engine, and back', () => {
    expect(frameOfShape('16:9')).toEqual(DEMO_FRAME);
    expect(frameOfShape('9:16')).toEqual(VERTICAL_FRAME);
    expect(shapeOfFrame(frameOfShape('16:9'))).toBe('16:9');
    expect(shapeOfFrame(frameOfShape('9:16'))).toBe('9:16');
  });
});

describe('storyLayout', () => {
  const plain = [
    { first: 1, last: 2, staging: CONTENT },
    { first: 3, last: 4, staging: CONTENT },
  ];

  it('is nothing only for 16:9 without a speaker anywhere', () => {
    expect(storyLayout('16:9', plain)).toBeUndefined();
    expect(storyLayout('16:9', [])).toBeUndefined();
    expect(storyLayout('9:16', plain)).toEqual({ shape: '9:16', scenes: plain });
  });

  it('lists every scene when one has a speaker', () => {
    const scenes = [plain[0] as (typeof plain)[number], { first: 3, last: 4, staging: LEFT }];
    expect(storyLayout('16:9', scenes)).toEqual({ shape: '16:9', scenes });
  });
});

describe('a layout given beside the words', () => {
  const range = (first: number, last: number) => ({ first, last, staging: LEFT });

  it.each<[string, StoryLayout['scenes'], boolean]>([
    ['no scenes', [], true],
    ['all segments', [range(1, 2), range(3, 5)], true],
    ['one scene over all', [range(1, 5)], true],
    ['a gap', [range(1, 2), range(4, 5)], false],
    ['a late start', [range(2, 5)], false],
    ['a short end', [range(1, 2), range(3, 4)], false],
    ['one segment too many', [range(1, 2), range(3, 6)], false],
  ])('with %s', (_name, scenes, fits) => {
    expect(layoutFitsSegments({ shape: '16:9', scenes }, 5)).toBe(fits);
  });

  it('shows no speaker without scenes, which is no layout in 16:9 and one scene in 9:16', () => {
    expect(layoutOfWords({ shape: '16:9', scenes: [] }, 5)).toBeUndefined();
    expect(layoutOfWords({ shape: '16:9', scenes: [{ first: 1, last: 5, staging: CONTENT }] }, 5)).toBeUndefined();
    expect(layoutOfWords({ shape: '9:16', scenes: [] }, 5)).toEqual({ shape: '9:16', scenes: [{ first: 1, last: 5, staging: CONTENT }] });
    expect(layoutOfWords({ shape: '16:9', scenes: [range(1, 5)] }, 5)).toEqual({ shape: '16:9', scenes: [range(1, 5)] });
  });
});

describe('layoutOfVersion and stagingAt', () => {
  const layout: StoryLayout = { shape: '16:9', scenes: [{ first: 2, last: 3, staging: LEFT }, { first: 4, last: 4, staging: CORNER }] };

  it('reads a version that says nothing as 16:9 without a speaker', () => {
    expect(layoutOfVersion({ input: {} })).toEqual({ shape: '16:9', scenes: [] });
    expect(layoutOfVersion({ input: { layout } })).toBe(layout);
  });

  it('finds the layout at both ends of a range, and no speaker outside', () => {
    expect([1, 2, 3, 4, 5].map((segment) => stagingAt(layout, segment))).toEqual([CONTENT, LEFT, LEFT, CORNER, CONTENT]);
  });
});

describe('the schemas', () => {
  const reads = (layout: unknown): boolean => storyLayoutSchema.safeParse(layout).success;
  const scene = (first: number, last: number, staging: Staging = CONTENT) => ({ first, last, staging });

  it('take scenes in order whose layouts fit the shape', () => {
    expect(reads({ shape: '16:9', scenes: [scene(1, 2, LEFT), scene(3, 3, { kind: 'speaker' })] })).toBe(true);
    expect(reads({ shape: '9:16', scenes: [scene(1, 2, BELOW), scene(5, 6, CORNER)] })).toBe(true);
  });

  it.each([
    ['an overlap', { shape: '16:9', scenes: [scene(1, 2), scene(2, 3)] }],
    ['scenes out of order', { shape: '16:9', scenes: [scene(3, 4), scene(1, 2)] }],
    ['a range that runs backwards', { shape: '16:9', scenes: [scene(2, 1)] }],
    ['segment 0', { shape: '16:9', scenes: [scene(0, 1)] }],
    ['a speaker at the side in 9:16', { shape: '9:16', scenes: [scene(1, 1, LEFT)] }],
    ['a speaker below in 16:9', { shape: '16:9', scenes: [scene(1, 1, BELOW)] }],
    ['another shape', { shape: '1:1', scenes: [] }],
    ['an unknown field', { shape: '16:9', scenes: [], extra: 1 }],
  ])('refuse %s', (_name, layout) => {
    expect(reads(layout)).toBe(false);
  });

  it('take every usual layout, also one for the other shape, but not the speaker alone', () => {
    expect(storyFormatSchema.parse(DEFAULT_STORY_FORMAT)).toEqual(DEFAULT_STORY_FORMAT);
    expect(storyFormatSchema.safeParse({ shape: '16:9', staging: BELOW }).success).toBe(true);
    expect(storyFormatSchema.safeParse({ shape: '16:9', staging: { kind: 'speaker' } }).success).toBe(false);
  });
});
