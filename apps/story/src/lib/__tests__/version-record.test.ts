import { describe, expect, it } from 'vitest';
import { newStoryboard, newVersionSchema, storyboardDocSchema, storyboardVersionSchema, type StoryboardVersion } from '@/lib/storyboard-doc';
import { SCENE_LIMITS, fitsSegments, versionScenesSchema, type VersionScene } from '@/lib/version-record';

const AT = '2026-12-22T10:00:00.000Z';
const scene = (sceneId: string | null, first: number, last: number, answerSceneId = `a-${first}`): VersionScene => ({ sceneId, title: 'Scene', shows: '', first, last, answerSceneId });
const SCENES = [scene('scene-a', 1, 2), scene('scene-b', 3, 3), scene('scene-c', 4, 5)];
const FIELDS = { input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: ['1', '2', '3', '4', '5'] } }, costUsd: null, seconds: 1 } as const;
const stored = (over: object = {}): unknown => ({ ...FIELDS, id: 'v2', createdAt: AT, mode: 'storyboard', answerFile: 'v2.answer.json', projectFile: null, promptFile: null, ...over });
const isRead = (over: object): boolean => {
  const { id: _id, createdAt: _at, answerFile: _a, projectFile: _p, promptFile: _q, ...rest } = stored(over) as Record<string, unknown>;
  const asStored = storyboardVersionSchema.safeParse(stored(over)).success;
  // The two schemas say the same about these fields.
  expect(newVersionSchema.safeParse({ ...rest, answer: '{}', project: null }).success).toBe(asStored);
  return asStored;
};

describe('the scenes of a version', () => {
  it('take the segments in order', () => {
    expect(isRead({ scenes: SCENES })).toBe(true);
    expect(fitsSegments(SCENES, 5)).toBe(true);
    expect(fitsSegments(SCENES, 6)).toBe(false);
    expect(fitsSegments([], 0)).toBe(false);
  });

  it.each([
    ['a gap', [scene('scene-a', 1, 2), scene('scene-b', 4, 5)]],
    ['an overlap', [scene('scene-a', 1, 3), scene('scene-b', 3, 5)]],
    ['a missing first segment', [scene('scene-a', 2, 5)]],
    ['a missing last segment', [scene('scene-a', 1, 4)]],
    ['more segments than the script', [scene('scene-a', 1, 6)]],
    ['a range that ends before it starts', [scene('scene-a', 1, 5), scene('scene-b', 6, 5)]],
    ['two scenes of the same id', [scene('scene-a', 1, 2), scene('scene-a', 3, 5)]],
    ['two scenes with one scene of the answer', [scene('scene-a', 1, 2, 'x'), scene('scene-b', 3, 5, 'x')]],
    ['none', []],
  ])('refuses %s', (_, scenes) => {
    expect(isRead({ scenes })).toBe(false);
  });

  it('may have no scene of the document, more than once', () => {
    expect(isRead({ scenes: [scene(null, 1, 2), scene(null, 3, 5)] })).toBe(true);
  });

  it('are at most as many as a document holds', () => {
    const many = (count: number) => Array.from({ length: count }, (_, index) => scene(null, index + 1, index + 1));
    expect(versionScenesSchema.safeParse(many(SCENE_LIMITS.scenes)).success).toBe(true);
    expect(versionScenesSchema.safeParse(many(SCENE_LIMITS.scenes + 1)).success).toBe(false);
  });
});

describe('the fields of the modes', () => {
  const kept = { scenes: ['a-1'], frames: ['p1'] };

  it('reads a version of every mode', () => {
    expect(isRead({ mode: 'scenes', basedOn: 'v1', scenes: SCENES, kept })).toBe(true);
    expect(isRead({ mode: 'look', basedOn: 'v1' })).toBe(true);
    expect(isRead({ mode: 'update', basedOn: 'v1', scenes: SCENES })).toBe(true);
    expect(isRead({ mode: 'animated', scenes: SCENES })).toBe(true);
  });

  it.each([
    ['kept missing on scenes', { mode: 'scenes', basedOn: 'v1', scenes: SCENES }],
    ['kept on an update', { mode: 'update', basedOn: 'v1', scenes: SCENES, kept }],
    ['scenes missing on scenes', { mode: 'scenes', basedOn: 'v1', kept: { scenes: [], frames: [] } }],
    ['a kept scene that is none of the version', { mode: 'scenes', basedOn: 'v1', scenes: SCENES, kept: { scenes: ['gone'], frames: [] } }],
    ['201 kept frames', { mode: 'scenes', basedOn: 'v1', scenes: SCENES, kept: { ...kept, frames: Array.from({ length: 201 }, (_, index) => `p${index}`) } }],
    ['basedOn missing on a look', { mode: 'look' }],
    ['basedOn missing on scenes', { mode: 'scenes', scenes: SCENES, kept }],
    ['basedOn on a storyboard', { mode: 'storyboard', basedOn: 'v1' }],
    ['basedOn on an animated draft', { mode: 'animated', basedOn: 'v1' }],
    ['an update record on scenes', { mode: 'scenes', basedOn: 'v1', scenes: SCENES, kept, update: { notes: [], fixed: { frames: [], approved: [], keyVisuals: [] }, notApplied: [] } }],
  ])('refuses %s', (_, over) => {
    expect(isRead(over)).toBe(false);
  });

  it('reads a stored version without the new fields, unchanged', () => {
    const version = stored() as StoryboardVersion;
    const doc = { ...newStoryboard('parcel-1a2b3c', 'Parcel', new Date(AT)), versions: [version], currentVersionId: 'v2' };
    expect(storyboardDocSchema.parse(structuredClone(doc))).toEqual(doc);
  });
});
