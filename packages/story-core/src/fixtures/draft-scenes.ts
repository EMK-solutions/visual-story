import { DRAFT_UPDATE } from './draft-update';
import { KEY_FRAMES_SCENES_FIXTURE } from './key-frames-scenes';

/**
 * A run of scenes on an animated draft (DN5), invented: the scene *At the sorting hall* made between the two scenes of
 * the parcel draft, which keep their pictures and moves.
 */

type Json = Record<string, unknown>;

const { segments, scenes, run, changes } = KEY_FRAMES_SCENES_FIXTURE;
const { hints: _hints, snapshots, ...rest } = changes;
const move = (id: string, fromSnapshotId: string, toSnapshotId: string, durationSeconds: number): Json => ({ id, fromSnapshotId, toSnapshotId, durationSeconds, ease: 'settle', path: 'straight' });

export const DRAFT_SCENES = {
  base: DRAFT_UPDATE,
  segments,
  scenes,
  run,
  /** The model's answer: the new scene with its moves, and a new move into the joint `p3`. */
  changes: {
    ...rest,
    // The parcel stays on the left in both, so that nothing crosses on the way.
    snapshots: (snapshots as Json[]).map(({ hint: _hint, ...frame }) => (frame.id === 'h2' ? { ...frame, contents: { main: { arrange: 'row', ids: ['parcel', 'sorting-hall', 'van'] } } } : frame)),
    transitions: [move('m-h1', 'p2', 'h1', 1.4), move('m-h2', 'h1', 'h2', 1.1), move('m-p3', 'h2', 'p3', 1.8)],
  } as Json,
};
