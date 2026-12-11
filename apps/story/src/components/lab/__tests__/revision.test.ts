import { describe, expect, it } from 'vitest';
import { MEDIA_LIBRARY_SPEC, parseStoryboardSpec, type StoryboardSpec } from '@visual-flow/story-core';
import { EMPTY_REVIEW, frameKey, withFrames, type FrameReview } from '../review';
import { carriedReview, revisionRequest } from '../revision';

function spec(text: string): StoryboardSpec {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const before = spec(MEDIA_LIBRARY_SPEC);
const [overview, faces] = before.scenes.map((scene) => scene.title);
const entry = (section: string, frame: number, fields: Partial<FrameReview>): FrameReview => ({ section, frame, line: '', verdict: 'approved', hash: 'old', ...fields });

const review = withFrames(EMPTY_REVIEW, [
  entry(overview!, 1, {}),
  entry(overview!, 2, { verdict: 'changes', line: 'It spots faces in photos and videos.', note: 'All at once, please' }),
  entry(overview!, 2, { step: 1, verdict: 'changes', note: 'Slower' }),
  entry(faces!, 1, {}),
  entry(faces!, 1, { step: 2, verdict: 'changes', note: '' }),
]);

describe('revisionRequest', () => {
  it('names each note by scene and key snapshot, and lists the approved key snapshots', () => {
    expect(revisionRequest(review, before)).toEqual({
      notes: [
        { scene: 1, snapshot: 2, line: 'It spots faces in photos and videos.', note: 'All at once, please' },
        { scene: 1, snapshot: 2, step: 1, note: 'Slower' },
      ],
      approved: [
        { scene: 1, snapshot: 1 },
        { scene: 2, snapshot: 1 },
      ],
    });
  });
});

describe('carriedReview', () => {
  it('keeps the approvals of unchanged key snapshots and drops the rest', () => {
    const after = spec(MEDIA_LIBRARY_SPEC.replace('- size: large\n', '- size: large\n- reveal: together\n'));
    const carried = carriedReview(review, before, after, ['new-1', 'new-2']);
    expect(Object.keys(carried.frames).sort()).toEqual([frameKey(overview!, 1), frameKey(faces!, 1)].sort());
    expect(carried.frames[frameKey(overview!, 1)]).toMatchObject({ verdict: 'approved', hash: 'new-1' });
    expect(carried.frames[frameKey(faces!, 1)]).toMatchObject({ verdict: 'approved', hash: 'new-2' });
  });

  it('follows an approved key snapshot to its new number when one is added before it', () => {
    const added = { ...before, scenes: [{ ...before.scenes[0]!, snapshots: [before.scenes[0]!.snapshots[0]!, { ...before.scenes[0]!.snapshots[1]!, name: 'extra' }, ...before.scenes[0]!.snapshots.slice(1)] }, before.scenes[1]!] };
    const carried = carriedReview(withFrames(EMPTY_REVIEW, [entry(overview!, 2, {})]), before, added, ['h1', 'h2']);
    expect(Object.keys(carried.frames)).toEqual([frameKey(overview!, 3)]);
  });
});
