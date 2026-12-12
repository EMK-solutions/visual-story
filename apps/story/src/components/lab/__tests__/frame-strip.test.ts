import type { KeySnapshotGroup, OutlineBeat } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { frameComments, nextIndex, stripFrames } from '../frame-strip';
import { frameKey, type FrameReview, type StoryReview } from '../review';

const beat = (id: string, kind: OutlineBeat['kind'], startSeconds: number): OutlineBeat => ({
  beatId: id,
  sceneId: 's1',
  snapshotId: `snap-${id}`,
  title: id,
  kind,
  startSeconds,
  durationSeconds: 2,
  joined: false,
  isStop: kind === 'key',
});

const entry = (frame: number, step: number | undefined, note: string | undefined, section = 'Intro', verdict: FrameReview['verdict'] = 'changes'): FrameReview => ({
  section,
  frame,
  ...(step ? { step } : {}),
  line: 'A line.',
  verdict,
  ...(note ? { note } : {}),
  hash: 'h',
});

const reviewOf = (entries: FrameReview[]): StoryReview => ({
  frames: Object.fromEntries(entries.map((item) => [frameKey(item.section, item.frame, item.step), item])),
  sections: {},
});

describe('stripFrames', () => {
  it('puts interim steps first and the key snapshot last', () => {
    const group: KeySnapshotGroup = { key: beat('k', 'key', 6), interim: [beat('i1', 'interim', 2), beat('i2', 'interim', 4)] };
    const frames = stripFrames(group, '1.2');
    expect(frames.map((frame) => frame.label)).toEqual(['1.2a', '1.2b', '1.2']);
    expect(frames.map((frame) => frame.step)).toEqual([1, 2, undefined]);
    expect(frames[2]?.beat).toBe(group.key);
  });

  it('places an interim beat that starts after the key behind it, keeping its step', () => {
    const group: KeySnapshotGroup = { key: beat('k', 'key', 2), interim: [beat('i1', 'interim', 0), beat('i2', 'interim', 5)] };
    const frames = stripFrames(group, '1.2');
    expect(frames.map((frame) => frame.label)).toEqual(['1.2a', '1.2', '1.2b']);
    expect(frames[2]?.step).toBe(2);
  });

  it('gives only the key frame when there is no interim beat', () => {
    const frames = stripFrames({ key: beat('k', 'key', 1), interim: [] }, '3.1');
    expect(frames).toHaveLength(1);
    expect(frames[0]?.label).toBe('3.1');
    expect(frames[0]?.step).toBeUndefined();
  });
});

describe('frameComments', () => {
  const group: KeySnapshotGroup = { key: beat('k', 'key', 6), interim: [beat('i1', 'interim', 2), beat('i2', 'interim', 4)] };
  const frames = stripFrames(group, '1.2');

  it('returns saved notes in strip order, skipping entries without a note or of other frames and sections', () => {
    const review = reviewOf([
      entry(2, undefined, 'Key note.'),
      entry(2, 2, 'Second step.'),
      entry(2, 1, undefined),
      entry(3, 1, 'Other frame.'),
      entry(2, 1, 'Other section.', 'Outro'),
    ]);
    const comments = frameComments(review, 'Intro', 2, frames);
    expect(comments.map((comment) => comment.frame.label)).toEqual(['1.2b', '1.2']);
    expect(comments.map((comment) => comment.note)).toEqual(['Second step.', 'Key note.']);
  });

  it('includes a note on an approved key snapshot', () => {
    const review = reviewOf([entry(2, undefined, 'Nice.', 'Intro', 'approved')]);
    const comments = frameComments(review, 'Intro', 2, frames);
    expect(comments).toHaveLength(1);
    expect(comments[0]?.entry.verdict).toBe('approved');
  });
});

describe('nextIndex', () => {
  it('moves by one with the arrows and stops at both ends', () => {
    expect(nextIndex('ArrowRight', 1, 4)).toBe(2);
    expect(nextIndex('ArrowLeft', 1, 4)).toBe(0);
    expect(nextIndex('ArrowLeft', 0, 4)).toBe(0);
    expect(nextIndex('ArrowRight', 3, 4)).toBe(3);
  });

  it('jumps to the ends with Home and End', () => {
    expect(nextIndex('Home', 2, 4)).toBe(0);
    expect(nextIndex('End', 1, 4)).toBe(3);
  });

  it('ignores an unrelated key', () => {
    expect(nextIndex('a', 1, 4)).toBeNull();
  });
});
