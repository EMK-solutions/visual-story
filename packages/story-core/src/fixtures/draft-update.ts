import { readKeyFramesAnswer } from '../key-frames/read';
import type { UpdateRequest } from '../key-frames/update';
import { KEY_FRAMES_FIXTURES } from './key-frames';

/**
 * An animated draft and updates of it (DN2.8), invented: the parcel storyboard as the spec v3 answer code
 * makes of it, so it has four frames and three transitions. Frame p3 has a note on its motion only.
 */

type Json = Record<string, unknown>;

const { parcel } = KEY_FRAMES_FIXTURES;
const answer = readKeyFramesAnswer(parcel.answer).v3 as Json;
const transitions = answer.transitions as Json[];

const moveInto = (frameId: string): Json => transitions.find((one) => one.toSnapshotId === frameId) as Json;
const slower = (frameId: string): Json => ({ ...moveInto(frameId), durationSeconds: 2.4 });

const request: UpdateRequest = { notes: [{ handle: 'N1', scope: 'frame', target: 'p3', text: 'Let it come in more slowly' }], approved: ['p1'] };

export const DRAFT_UPDATE = {
  answer,
  segments: parcel.segments,
  request,
  /** The move into p3 is slower; nothing else is sent. */
  goodChanges: { transitions: [slower('p3')], notApplied: [] },
  /** Also the move into p2, which no note reaches and whose frame before is unchanged. */
  movesFixedFrame: { transitions: [slower('p3'), slower('p2')], notApplied: [] },
};
