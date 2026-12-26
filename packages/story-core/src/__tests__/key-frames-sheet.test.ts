import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { KEY_FRAMES_BLOCKS_FIXTURE } from '../fixtures/key-frames-blocks';
import { assembleKeyFrames } from '../key-frames/assemble';
import { buildingBlocks } from '../key-frames/blocks';
import { readKeyFramesAnswer } from '../key-frames/read';
import { keyFramesSheet } from '../key-frames/sheet';
import type { Project } from '../types';

const { parcel } = KEY_FRAMES_FIXTURES;
const assembled = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project as Project;
const read = readKeyFramesAnswer({});

/** The project with these pictures as interim ones, such as the steps of a reveal. */
const withInterim = (ids: readonly string[]): Project => ({
  ...assembled,
  story: { ...assembled.story, snapshots: assembled.story.snapshots.map((one) => (ids.includes(one.id) ? { ...one, kind: 'interim' as const } : one)) },
});

const rowsOf = (project: Project) => keyFramesSheet(project, read).rows.map(({ snapshotId, segmentIds }) => [snapshotId, segmentIds]);

describe('keyFramesSheet with interim pictures (an animated draft)', () => {
  const all = rowsOf(assembled) as [string, string[]][];
  const [first, second] = all;
  if (!first || !second || all.length < 2) throw new Error('The fixture has at least two frames');

  it('gives the words of a step to the frame after it', () => {
    const rows = rowsOf(withInterim([first[0]])) as [string, string[]][];
    expect(rows).toHaveLength(all.length - 1);
    expect(rows[0]).toEqual([second[0], [...first[1], ...second[1]]]);
  });

  it('keeps the words after the last frame of a scene with that frame', () => {
    const { story } = assembled;
    const scene = story.sceneIds.find((id) => (story.scenes[id]?.beats.length ?? 0) > 1);
    const beats = story.scenes[scene ?? '']?.beats ?? [];
    const last = beats.at(-1);
    const before = beats.at(-2);
    if (!last || !before) throw new Error('The fixture has a scene with two frames');
    const rows = rowsOf(withInterim([last.snapshotId])) as [string, string[]][];
    const words = rows.find(([id]) => id === before.snapshotId)?.[1];
    expect(words).toEqual(all.filter(([id]) => id === before.snapshotId || id === last.snapshotId).flatMap(([, ids]) => ids));
  });
});

describe('keyFramesSheet and building blocks of a draft', () => {
  it('keeps the words of a picture that is shown again on its one row', () => {
    const { story } = assembled;
    const firstScene = story.scenes[story.sceneIds[0] ?? ''];
    const lastId = story.sceneIds.at(-1) ?? '';
    const lastScene = story.scenes[lastId];
    const opening = firstScene?.beats[0];
    if (!lastScene || !opening) throw new Error('The fixture has scenes with beats');
    const again = { ...opening, id: 'again', speechSegmentId: 's-again', moreSegmentIds: [] };
    const repeated: Project = { ...assembled, story: { ...story, scenes: { ...story.scenes, [lastId]: { ...lastScene, beats: [...lastScene.beats, again] } } } };
    const before = rowsOf(assembled) as [string, string[]][];
    const rows = rowsOf(repeated) as [string, string[]][];
    expect(rows).toHaveLength(before.length);
    expect(rows[0]?.[1]).toEqual([...(before[0]?.[1] ?? []), 's-again']);
  });

  it('lists no step of a reveal as a frame of a block', () => {
    const steps = assembleKeyFrames(KEY_FRAMES_BLOCKS_FIXTURE.answer, KEY_FRAMES_BLOCKS_FIXTURE.segments, 'blocks').project as Project;
    const framesOf = (project: Project) => buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, project).flatMap((block) => block.frames);
    const first = steps.story.snapshots[0]?.id ?? '';
    expect(framesOf(steps)).toContain(first);
    const revealed: Project = { ...steps, story: { ...steps.story, snapshots: steps.story.snapshots.map((one) => (one.id === first ? { ...one, kind: 'interim' as const } : one)) } };
    expect(framesOf(revealed).length).toBeGreaterThan(0);
    expect(framesOf(revealed)).not.toContain(first);
  });
});
