import type { Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { comparableEditions, compareVariants } from '../compare-variants';
import type { CompareSide } from '../storyboard-compare';
import { ORIGINAL } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1, SCENES_ANSWER, SCENES_PROJECT, scenesVersion } from './parcel-versions';

const side = (version: StoryboardVersion, answer: string, project: unknown): CompareSide => ({ version, answer, project: project as Project });
const TWO = side(PARCEL_V1, PARCEL_ANSWER, PARCEL_PROJECT);
const THREE = side(scenesVersion(), SCENES_ANSWER, SCENES_PROJECT);
const numbers = (left: CompareSide, right: CompareSide) => compareVariants(left, right).map((scene) => [scene.left?.number ?? null, scene.right?.number ?? null]);

describe('compareVariants', () => {
  it('pairs the scenes and keeps a new one where it stands', () => {
    expect(numbers(TWO, THREE)).toEqual([[1, 1], [null, 2], [2, 3]]);
  });

  it('puts a scene that only the left one has after the scene before it', () => {
    expect(numbers(THREE, TWO)).toEqual([[1, 1], [2, null], [3, 2]]);
  });

  it('gives each scene once', () => {
    const keys = compareVariants(THREE, TWO).map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('comparableEditions', () => {
  it('leaves out the open one, archived ones and those without key frames', () => {
    const editions: EditionSummary[] = [ORIGINAL, { ...ORIGINAL, id: 'e2', keyFramesId: null }, { ...ORIGINAL, id: 'e3', isArchived: true }, { ...ORIGINAL, id: 'e4', name: 'Bold', keyFramesId: 'v4', keyFramesName: 'v1' }];
    expect(comparableEditions(editions, 'e1')).toEqual([{ id: 'e4', name: 'Bold', keyFramesId: 'v4', keyFramesName: 'v1' }]);
  });
});
