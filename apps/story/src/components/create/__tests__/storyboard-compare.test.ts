import { KEY_FRAMES_FIXTURES, assembleKeyFrames, type FrameDifference, type KeyFramesComparison, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { compareCandidates, compareSummary, compareVersions, defaultCompareWith, differenceText, type CompareSide } from '../storyboard-compare';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1, UPDATE_ANSWER, UPDATE_PROJECT, updateVersion } from './parcel-versions';

type Json = Record<string, unknown>;
const { parcel } = KEY_FRAMES_FIXTURES;

const versionOf = (id: string, mode: StoryboardVersion['mode'], over: Partial<StoryboardVersion> = {}): StoryboardVersion => ({ ...PARCEL_V1, id, mode, answerFile: `${id}.answer.json`, ...over });
const V1: CompareSide = { version: PARCEL_V1, project: PARCEL_PROJECT as Project, answer: PARCEL_ANSWER };
const V2: CompareSide = { version: updateVersion(), project: UPDATE_PROJECT as Project, answer: UPDATE_ANSWER };

/** The parcel answer without p4: its snapshot, beat and `on-time` element gone, s4 given to p3. */
function withoutP4(): CompareSide {
  const answer = parcel.answer as Json;
  const shorter = {
    ...answer,
    elements: (answer.elements as Json[]).filter((element) => element.id !== 'on-time'),
    snapshots: (answer.snapshots as Json[]).filter((snapshot) => snapshot.id !== 'p4'),
    scenes: (answer.scenes as Json[]).map((scene) =>
      scene.id === 'delivery' ? { ...scene, beats: [{ id: 'b3', snapshotId: 'p3', speechSegmentId: 's3', moreSegmentIds: ['s4'] }] } : scene,
    ),
  };
  const { project } = assembleKeyFrames(shorter, parcel.segments, 'parcel');
  if (project === null) throw new Error('The shorter answer did not assemble.');
  return { version: versionOf('v3', 'storyboard'), project, answer: JSON.stringify(shorter) };
}

const marks = (left: CompareSide, right: CompareSide) => compareVersions(left, right).rows.map((row) => [row.label, row.change]);

describe('compareVersions', () => {
  it('marks the update fixture against the parcel: only 2.1 changed, with the truck in place of the house', () => {
    const comparison = compareVersions(V1, V2);
    expect(comparison.rows.map((row) => [row.label, row.change])).toEqual([
      ['1.1', 'same'],
      ['1.2', 'same'],
      ['2.1', 'changed'],
      ['2.2', 'same'],
    ]);
    const changed = comparison.rows[2];
    expect(changed?.frameId).toBe('p3');
    expect(changed?.title).toBe('To the door');
    expect(changed?.lines).toEqual(['The move into it changed', '"house" is gone', '"truck" is new here']);
    expect(changed?.left?.label).toBe('2.1');
    expect(changed?.right?.label).toBe('2.1');
    expect(comparison.summary).toBe('1 of 4 key frames changed');
    expect(comparison.keyVisualLines).toEqual([]);
  });

  it('marks a frame only the right side has as new, with no left frame', () => {
    const rows = compareVersions(withoutP4(), V2).rows;
    const p4 = rows.find((row) => row.frameId === 'p4');
    expect(p4).toMatchObject({ change: 'new', label: '2.2', left: null, lines: [] });
    expect(p4?.right?.label).toBe('2.2');
  });

  it('lists a frame only the left side has as gone, last, named by the left side', () => {
    const comparison = compareVersions(V2, withoutP4());
    expect(marks(V2, withoutP4()).at(-1)).toEqual(['2.2', 'gone']);
    const gone = comparison.rows.at(-1);
    expect(gone).toMatchObject({ frameId: 'p4', right: null, lines: ['Gone'] });
    expect(gone?.left?.label).toBe('2.2');
    expect(comparison.summary).toBe('1 of 3 key frames changed · 1 gone');
  });
});

describe('compareVersions: key visuals', () => {
  it('names the key visuals that changed, are new or are gone', () => {
    const answer = parcel.answer as Json;
    const visuals = answer.keyVisuals as Json[];
    const changed = { ...answer, keyVisuals: [{ ...visuals[1], role: 'Another role.' }, { id: 'van', name: 'The van', role: 'It drives.', elementId: 'title' }] };
    const right: CompareSide = { ...V1, version: versionOf('v3', 'storyboard'), answer: JSON.stringify(changed) };
    expect(compareVersions(V1, right).keyVisualLines).toEqual(['The parcel changed', 'The van is new', 'The warehouse is gone']);
  });
});

describe('compare candidates', () => {
  const v1 = versionOf('v1', 'storyboard');
  const v2 = versionOf('v2', 'update', { basedOn: 'v1' });
  const v3 = versionOf('v3', 'animated');
  const v4 = versionOf('v4', 'storyboard');

  it('leaves out animated versions and the shown one, newest first', () => {
    expect(compareCandidates([v1, v2, v3, v4], 'v2').map((one) => one.id)).toEqual(['v4', 'v1']);
  });

  it('compares with the version it was made from by default', () => {
    expect(defaultCompareWith([v1, v2, v3, v4], v2)).toBe('v1');
  });

  it('else with the newest earlier storyboard or update, else the newest other one', () => {
    const v5 = versionOf('v5', 'storyboard');
    expect(defaultCompareWith([v1, v2, v3, v4, v5], v5)).toBe('v4');
    expect(defaultCompareWith([v1, v2, v3, v4], v1)).toBe('v4');
  });

  it('is null when there is no other storyboard', () => {
    expect(defaultCompareWith([v1, v3], v1)).toBeNull();
  });
});

describe('differenceText', () => {
  const names = new Map([['parcel', 'The parcel']]);
  it.each<[FrameDifference, string]>([
    [{ kind: 'state', elementId: 'parcel' }, 'The parcel moved or changed size'],
    [{ kind: 'shown', elementId: 'truck' }, '"truck" is new here'],
    [{ kind: 'hidden', elementId: 'house' }, '"house" is gone'],
    [{ kind: 'element', elementId: 'parcel' }, 'The parcel looks different'],
    [{ kind: 'camera' }, 'The view changed'],
    [{ kind: 'hint' }, 'The move into it changed'],
    [{ kind: 'title' }, 'Its title changed'],
    [{ kind: 'segments', before: ['s3'], after: ['s3', 's4'] }, 'Covers other words'],
    [{ kind: 'missing' }, 'Gone'],
    [{ kind: 'look', elementId: 'parcel', before: null, after: 'active' }, 'The parcel shows its "active" look'],
    [{ kind: 'look', elementId: 'parcel', before: 'active', after: null }, 'The parcel is back to its own look'],
    [{ kind: 'look', elementId: 'parcel', before: 'active', after: 'active' }, 'The parcel\'s "active" look changed'],
    [{ kind: 'look', elementId: 'truck', before: null, after: null }, '"truck" has another look'],
  ])('%o → %s', (difference, text) => {
    expect(differenceText(difference, names)).toBe(text);
  });
});

describe('compareSummary', () => {
  const frame = (change: 'same' | 'changed' | 'new' | 'gone') => ({ frameId: change, change, differences: [] });
  const of = (...changes: Array<'same' | 'changed' | 'new' | 'gone'>): KeyFramesComparison => ({ frames: changes.map(frame), keyVisuals: [] });

  it('counts the changed frames of those both sides have, then the new and gone ones', () => {
    expect(compareSummary(of('same', 'changed', 'new', 'new', 'gone'))).toBe('1 of 2 key frames changed · 2 new · 1 gone');
    expect(compareSummary(of('same', 'new'))).toBe('0 of 1 key frames changed · 1 new');
  });

  it('says so when nothing changed', () => {
    expect(compareSummary(of('same', 'same'))).toBe('No key frame changed');
  });
});
