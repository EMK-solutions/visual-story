import { DRAFT_UPDATE, KEY_FRAMES_FIXTURES, VERTICAL_FRAME, assembleFreeStory, assembleKeyFrames, mergeUpdateAnswer, withFont, withThemePreset, type FrameDifference, type KeyFramesComparison, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { compareCandidates, compareSummary, compareVersions, defaultCompareWith, differenceText, type CompareSide } from '../storyboard-compare';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1, SCENES_ANSWER, SCENES_PROJECT, UPDATE_ANSWER, UPDATE_PROJECT, scenesVersion, updateVersion, asDraft } from './parcel-versions';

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

describe('compareVersions of animated drafts', () => {
  const sideOf = (id: string, changes: unknown): CompareSide => {
    const merged = mergeUpdateAnswer(DRAFT_UPDATE.answer, changes, { isDraft: true }).answer;
    const { project } = assembleFreeStory(merged, DRAFT_UPDATE.segments, 'v3-story', { requirePanelTypes: false });
    if (project === null) throw new Error('The draft did not assemble.');
    return { version: asDraft({ ...PARCEL_V1, id }), project, answer: JSON.stringify(merged) };
  };

  it('marks a frame whose move alone changed', () => {
    const { rows } = compareVersions(sideOf('v1', {}), sideOf('v2', DRAFT_UPDATE.goodChanges));
    expect(rows.map(({ change }) => change)).toEqual(['same', 'same', 'changed', 'same']);
    expect(rows[2]?.lines).toEqual(['The move into it changed']);
  });

  it('compares a draft with a storyboard by its pictures only', () => {
    const storyboard: CompareSide = { ...sideOf('v1', {}), version: PARCEL_V1 };
    expect(compareVersions(storyboard, sideOf('v2', DRAFT_UPDATE.goodChanges)).rows.every(({ change }) => change === 'same')).toBe(true);
  });

  it.each(['left', 'right'] as const)('leaves out hints and key visuals, which only the storyboard has: draft on the %s', (at) => {
    const draft: CompareSide = { ...V1, version: asDraft({ ...PARCEL_V1, id: 'v9' }), answer: null };
    const comparison = at === 'left' ? compareVersions(draft, V1) : compareVersions(V1, draft);
    expect(comparison.rows.map(({ change, lines }) => [change, lines])).toEqual([['same', []], ['same', []], ['same', []], ['same', []]]);
    expect([comparison.keyVisualLines, comparison.summary]).toEqual([[], 'No key frame changed']);
  });
});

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

describe('compareVersions: a scene added between two', () => {
  const WITH_HALL: CompareSide = { version: scenesVersion(), project: SCENES_PROJECT as Project, answer: SCENES_ANSWER };
  const comparison = compareVersions(V1, WITH_HALL);

  it('keeps the frames of the other scenes the same: the numbers of their segments are no other words', () => {
    expect(comparison.rows.map((row) => [row.label, row.frameId, row.change])).toEqual([
      ['1.1', 'p1', 'same'],
      ['1.2', 'p2', 'same'],
      ['2.1', 'h1', 'new'],
      ['2.2', 'h2', 'new'],
      ['3.1', 'p3', 'changed'],
      ['3.2', 'p4', 'same'],
    ]);
    expect(comparison.summary).toBe('1 of 4 key frames changed · 2 new · 1 new scene');
  });

  it('says that only the move into the frame after it changed, and which number a frame had', () => {
    const lines = Object.fromEntries(comparison.rows.map((row) => [row.frameId, row.lines]));
    expect(lines).toEqual({ p1: [], p2: [], h1: [], h2: [], p3: ['Was 2.1', 'The move into it changed'], p4: ['Was 2.2'] });
  });

  it('keeps the segment ids in what it shows', () => {
    expect(comparison.rows.find((row) => row.frameId === 'p4')?.right?.segments.map(({ number }) => number)).toEqual([6]);
  });

  it('still says when a frame covers other words', () => {
    const project = structuredClone(SCENES_PROJECT) as Project;
    const spoken = project.speech.segments.find(({ id }) => id === 's6');
    if (spoken === undefined) throw new Error('No sixth segment');
    spoken.text = 'Other words.';
    const row = compareVersions(V1, { ...WITH_HALL, project }).rows.find(({ frameId }) => frameId === 'p4');
    expect(row).toMatchObject({ change: 'changed', lines: ['Was 2.2', 'Covers other words'] });
  });
});

describe('compareVersions: a new look', () => {
  const guideIn = (preset: string) => ({ ...PARCEL_V1.input, guide: { core: 'c', version: 'g', params: [{ name: 'theme', preset }], notes: [] } });
  const looked = (id: string, preset: 'midnight' | 'daylight', font: 'inter' | 'lora'): CompareSide => ({
    ...V1,
    version: versionOf(id, 'look', { basedOn: 'v1', input: guideIn(preset) }),
    project: withThemePreset(withFont(PARCEL_PROJECT as Project, font), preset),
  });

  it('names the colours and the font before and now, with no frame changed', () => {
    const comparison = compareVersions(looked('v2', 'midnight', 'inter'), looked('v3', 'daylight', 'lora'));
    expect(comparison.lookLine).toBe('Colours and font: Midnight, Inter → Daylight, Lora');
    expect(comparison.summary).toBe('No key frame changed');
    expect(comparison.rows.every(({ change }) => change === 'same')).toBe(true);
  });

  it("names the model's colours, and says nothing of the same look", () => {
    expect(compareVersions(V1, looked('v2', 'daylight', 'inter')).lookLine).toBe("Colours and font: Model's colours, Inter → Daylight, Inter");
    expect(compareVersions(V1, V2).lookLine).toBeNull();
  });
});

describe('compareVersions: shapes and layouts', () => {
  const sideOf = (id: string, answer: unknown, frame?: typeof VERTICAL_FRAME): CompareSide => {
    const { project, faults } = assembleKeyFrames(answer, parcel.segments, 'parcel', frame ? { frame } : {});
    if (project === null) throw new Error(faults.join('\n'));
    return { version: versionOf(id, 'storyboard'), project, answer: JSON.stringify(answer) };
  };

  it('names both shapes, and says of each frame only that its layout changed', () => {
    const comparison = compareVersions(V1, sideOf('v3', parcel.answer, VERTICAL_FRAME));
    expect(comparison.shapeLine).toBe('Shape: 16:9 → 9:16');
    expect(comparison.rows.map((row) => [row.change, row.lines])).toEqual(Array.from({ length: 4 }, () => ['changed', ['Its layout changed']]));
    expect(compareVersions(sideOf('v3', parcel.answer, VERTICAL_FRAME), V1).shapeLine).toBe('Shape: 9:16 → 16:9');
  });

  it('says that the layout of a frame changed within one shape, with no line for the shape', () => {
    const answer = parcel.answer as Json;
    const snapshots = (answer.snapshots as Json[]).map((one) => (one.id === 'p4' ? { ...one, staging: { kind: 'beside', side: 'left' } } : one));
    const comparison = compareVersions(V1, sideOf('v3', { ...answer, snapshots }));
    expect(comparison.shapeLine).toBeNull();
    expect(comparison.rows.map(({ change }) => change)).toEqual(['same', 'same', 'same', 'changed']);
    // The figure and the parcel have other places and sizes: that is the new room, no change of the content.
    expect(comparison.rows[3]?.lines).toEqual(['Its layout changed']);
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
  const v3 = asDraft(versionOf('v3', 'animated'));
  const v4 = versionOf('v4', 'storyboard');

  it('are all versions but the shown one, animated drafts too, newest first', () => {
    expect(compareCandidates([v1, v2, v3, v4], 'v2').map((one) => one.id)).toEqual(['v4', 'v3', 'v1']);
  });

  it('compares with the version it was made from by default', () => {
    expect(defaultCompareWith([v1, v2, v3, v4], v2)).toBe('v1');
  });

  it('else with the newest earlier one of its kind, else the newest of its kind, else any', () => {
    const v5 = versionOf('v5', 'storyboard');
    expect(defaultCompareWith([v1, v2, v3, v4, v5], v5)).toBe('v4');
    expect(defaultCompareWith([v1, v2, v3, v4], v1)).toBe('v4');
    expect(defaultCompareWith([v1, v3, v4], v4)).toBe('v1');
    expect(defaultCompareWith([v1, v3, v4], v3)).toBe('v1');
    const draft = asDraft(versionOf('v5', 'animated'));
    expect(defaultCompareWith([v1, v2, v3, v4, draft], v1)).toBe('v4');
    expect(defaultCompareWith([v3, v1, v4], v1)).toBe('v4');
    expect(defaultCompareWith([v1, v3, v4, draft], draft)).toBe('v3');
  });

  it('is null when there is no other version', () => {
    expect(defaultCompareWith([v1], v1)).toBeNull();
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
    [{ kind: 'staging' }, 'Its layout changed'],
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

  it('counts the scenes after the frames, each word in its number', () => {
    expect(compareSummary(of('same', 'new', 'gone'), { added: 1, madeAgain: 1, gone: 1 })).toBe('0 of 1 key frames changed · 1 new · 1 gone · 1 new scene · 1 scene made again · 1 scene gone');
    expect(compareSummary(of('changed'), { added: 2, madeAgain: 3, gone: 4 })).toBe('1 of 1 key frames changed · 2 new scenes · 3 scenes made again · 4 scenes gone');
    expect(compareSummary(of('same'), { added: 0, madeAgain: 1, gone: 0 })).toBe('No key frame changed · 1 scene made again');
  });

  it('says so when nothing changed', () => {
    expect(compareSummary(of('same', 'same'))).toBe('No key frame changed');
  });
});
