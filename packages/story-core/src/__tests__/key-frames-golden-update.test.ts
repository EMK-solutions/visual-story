import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { compareKeyFrames, fixedFrameFaults, type KeyFramesSide } from '../key-frames/compare';
import { mergeUpdateAnswer } from '../key-frames/merge';
import { fixedInputOf, keyFramesUpdateRequest, type UpdateRequest } from '../key-frames/update';

/** What an update of a storyboard sends, merges and compares, recorded before updates of drafts were added (DN2.1). */

const { parcel } = KEY_FRAMES_FIXTURES;
const sideOf = (answer: unknown): KeyFramesSide => {
  const { project, sheet } = assembleKeyFrames(answer, parcel.segments, 'parcel');
  if (project === null || sheet === null) throw new Error('The fixture assembles');
  return { project, sheet };
};
const base = sideOf(parcel.answer);
const [first] = base.sheet.rows;
const request: UpdateRequest = { notes: [{ handle: 'N1', scope: 'frame', target: first?.snapshotId ?? '', text: 'Make the number larger' }], approved: [] };
const changes = { title: 'Changed', transitions: [{ id: 't9' }], remove: { snapshots: [base.sheet.rows.at(-1)?.snapshotId ?? ''] } };

describe('updates of storyboards stay as they were', () => {
  it('asks in the same words', () => {
    expect(keyFramesUpdateRequest(base, request, fixedInputOf(base.sheet, request))).toMatchSnapshot();
  });

  it('merges the same way', () => {
    expect(mergeUpdateAnswer(parcel.answer, changes)).toMatchSnapshot();
  });

  it('compares and faults the same way', () => {
    const after = sideOf(mergeUpdateAnswer(parcel.answer, { title: 'Changed' }).answer);
    const moved: KeyFramesSide = { ...after, project: { ...after.project, story: { ...after.project.story, transitions: after.project.story.transitions.map((one) => ({ ...one, durationSeconds: one.durationSeconds + 1 })) } } };
    expect(compareKeyFrames(base, moved)).toMatchSnapshot();
    expect(fixedFrameFaults(base, moved, fixedInputOf(base.sheet, request))).toMatchSnapshot();
  });
});
