import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, stagingOf } from '@visual-flow/story-core';
import { isKnownIcon } from '../icons';
import { checkKeyFramesAnswer, checkKeyFramesValue } from '../key-frames-story';

type Json = Record<string, unknown>;

const { parcel } = KEY_FRAMES_FIXTURES;
const text = (answer: unknown): string => JSON.stringify(answer);
const snapshotsOf = (answer: Json): Json[] => answer.snapshots as Json[];
const elementsOf = (answer: Json): Json[] => answer.elements as Json[];

describe('checkKeyFramesAnswer', () => {
  it('refuses an answer that is not JSON', () => {
    expect(checkKeyFramesAnswer('The storyboard of a parcel.', parcel.segments, 'x')).toEqual({ project: null, sheet: null, faults: ['The answer is not valid JSON.'] });
  });

  it('builds the parcel storyboard, written plain or fenced', () => {
    for (const written of [text(parcel.answer), `\`\`\`json\n${text(parcel.answer)}\n\`\`\``]) {
      const { project, sheet, faults } = checkKeyFramesAnswer(written, parcel.segments, 'parcel', { isKnownIcon });
      expect(faults).toEqual([]);
      expect(project).not.toBeNull();
      expect(sheet?.rows.map((row) => row.snapshotId)).toEqual(['p1', 'p2', 'p3', 'p4']);
    }
  });

  it("keeps the author's scenes, and stops before assembly when they differ", () => {
    expect(checkKeyFramesAnswer(text(parcel.answer), parcel.segments, 'parcel', { scenes: parcel.scenes, isKnownIcon }).faults).toEqual([]);
    const other = [
      { title: 'In the warehouse', description: '', first: 1, last: 1 },
      { title: 'On the road', description: '', first: 2, last: 4 },
    ];
    const { project, sheet, faults } = checkKeyFramesAnswer(text(parcel.answer), parcel.segments, 'parcel', { scenes: other, isKnownIcon });
    expect(project).toBeNull();
    expect(sheet).toBeNull();
    expect(faults.length).toBeGreaterThan(0);
    expect(faults.every((fault) => fault.includes('scene'))).toBe(true);
  });

  it('puts the icon faults after the others', () => {
    const answer: Json = structuredClone(parcel.answer);
    const [first, second, ...rest] = snapshotsOf(answer);
    const withoutHint = Object.fromEntries(Object.entries(second ?? {}).filter(([key]) => key !== 'hint'));
    answer.snapshots = [first, withoutHint, ...rest];
    answer.elements = elementsOf(answer).map((element) => (element.id === 'house' ? { ...element, content: { kind: 'icon', icon: 'lucide:not-an-icon', shape: 'circle' } } : element));
    const { project, faults } = checkKeyFramesAnswer(text(answer), parcel.segments, 'parcel', { isKnownIcon });
    expect(project).not.toBeNull();
    expect(faults.some((fault) => fault.startsWith('Key frame "p2" has no "hint"'))).toBe(true);
    expect(faults.at(-1)).toBe('Element "house": "lucide:not-an-icon" is no Lucide icon the player knows. Pick another, or draw your own in "icons" and use "custom:<id>".');
  });

  it('draws the storyboard in the font given', () => {
    const { project, faults } = checkKeyFramesAnswer(text(parcel.answer), parcel.segments, 'parcel', { isKnownIcon, font: 'lora' });
    expect(faults).toEqual([]);
    expect(project?.theme?.font).toBe('lora');
  });
});

describe('the layouts of a storyboard', () => {
  const LAYOUT = { shape: '16:9', scenes: [{ first: 1, last: 2, staging: { kind: 'beside', side: 'left' } }, { first: 3, last: 4, staging: { kind: 'content' } }] } as const;
  const layout = { shape: LAYOUT.shape, scenes: [...LAYOUT.scenes] };
  const written = { ...parcel.answer, snapshots: snapshotsOf(parcel.answer).map((snapshot) => ({ ...snapshot, staging: { kind: 'nonsense' } })) };

  it('are the ones given: a "staging" of the model is ignored, with and without them', () => {
    const plain = checkKeyFramesValue(written, parcel.segments, 'parcel');
    expect(plain).toEqual(checkKeyFramesValue(parcel.answer, parcel.segments, 'parcel'));
    const { project } = checkKeyFramesValue(written, parcel.segments, 'parcel', { layout });
    expect(project?.story.snapshots.map((snapshot) => stagingOf(snapshot).kind)).toEqual(['beside', 'beside', 'content', 'content']);
  });

  it('stop the assembly when one key frame would have two', () => {
    const [warehouse, delivery] = parcel.answer.scenes as [Json, Json];
    const shared = { ...parcel.answer, scenes: [warehouse, { ...delivery, beats: (delivery.beats as Json[]).map((beat) => ({ ...beat, snapshotId: 'p2' })) }] };
    expect(checkKeyFramesValue(shared, parcel.segments, 'parcel', { layout })).toEqual({
      project: null,
      sheet: null,
      faults: ['Snapshot "p2" is shown in scenes with different layouts, so it cannot fit both. Give each scene a snapshot of its own.'],
    });
  });
});

describe('checkKeyFramesValue', () => {
  it('checks a parsed answer as checkKeyFramesAnswer checks its text', () => {
    const options = { scenes: parcel.scenes, isKnownIcon, font: 'inter' as const };
    expect(checkKeyFramesValue(parcel.answer, parcel.segments, 'parcel', options)).toEqual(checkKeyFramesAnswer(text(parcel.answer), parcel.segments, 'parcel', options));
  });
});
