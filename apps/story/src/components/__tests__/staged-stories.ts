import { assembleFreeStory, resolveTimeline, type Frame, type Project, type Staging } from '@visual-flow/story-core';

/** Small stories with a speaker, for the tests of the stage. */

export interface StagedPicture {
  staging?: Staging;
  camera?: { x: number; y: number; width: number; height: number };
}

const HOLD_SECONDS = 2;
const MOVE_SECONDS = 1;

/** One picture per entry (`p1`, `p2`, …): a title that stands on the view, two dots and a line between them. */
export function stagedStory(pictures: readonly StagedPicture[], frame?: Frame): Project {
  const ids = pictures.map((_, index) => `p${index + 1}`);
  const dot = (id: string) => ({ id, content: { kind: 'shape', shape: 'circle' } });
  const answer = {
    elements: [
      { id: 'title', anchor: 'view', content: { kind: 'text', text: 'The plan', style: 'title' } },
      dot('from'),
      dot('to'),
      { id: 'line', content: { kind: 'connector', fromId: 'from', toId: 'to' } },
    ],
    snapshots: pictures.map((picture, index) => ({
      id: ids[index],
      title: ids[index],
      ...picture,
      states: {
        title: { x: (picture.camera?.x ?? 0) + 80, y: (picture.camera?.y ?? 0) + 60, width: 400, height: 110, opacity: 1 },
        from: { x: 120, y: 300, width: 160, height: 160, opacity: 1 },
        to: { x: 380, y: 300, width: 160, height: 160, opacity: 1 },
        line: { x: 0, y: 0, width: 1, height: 1, opacity: 1, draw: 1 },
      },
    })),
    scenes: [{ id: 'main', title: 'Main', beats: ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` })) }],
    transitions: ids.slice(1).map((id, index) => ({ id: `t${index + 1}`, fromSnapshotId: ids[index], toSnapshotId: id, durationSeconds: MOVE_SECONDS, ease: 'settle' })),
  };
  const segments = ids.map((_, index) => ({ id: `s${index + 1}`, text: 'Words.', durationSeconds: HOLD_SECONDS }));
  const { project, faults } = assembleFreeStory(answer, segments, 'staged', frame ? { frame } : {});
  if (!project) throw new Error(JSON.stringify(faults));
  return project;
}

/** A moment of the move into picture `index` (from 1), by its share of the time. */
export function moveTime(project: Project, share: number, index = 1): number {
  const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition')[index - 1];
  if (!move) throw new Error(`no move ${index}`);
  return move.startSeconds + move.durationSeconds * share;
}
