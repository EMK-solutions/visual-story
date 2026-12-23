import { segmentIdsOf } from '../speech';
import type { Project } from '../types';
import { buildingBlocks, type BuildingBlock } from './blocks';
import { withHeldKeeps } from './checks';
import type { KeyFramesRead } from './read';
import { isSeenIn } from './seen';
import type { KeyFrameHint, KeyVisual } from './types';

export { SEEN_OPACITY } from './types';

/**
 * The storyboard sheet (ADR-010): one row per key frame in story order, with its scene, its speech
 * segments and the hint into it, and the key visuals with the frames they are seen in. What the
 * studio shows; rebuilt from a saved version's answer and project. Not named `KeyFrame`: that name
 * belongs to the key-frame gallery of `apps/story`.
 */

export interface KeyFrameRow {
  snapshotId: string;
  sceneId: string;
  title: string;
  /** `segmentIdsOf(beat)`. */
  segmentIds: string[];
  /** Null for the first frame of the story, and for a frame whose hint did not read. */
  hint: KeyFrameHint | null;
}

export interface KeyVisualUse extends KeyVisual {
  /** The frames it is seen in, in story order. */
  frames: string[];
}

export interface KeyFramesSheet {
  keyVisuals: KeyVisualUse[];
  rows: KeyFrameRow[];
  /** The building blocks (`buildingBlocks`), for the studio's Review step and for notes on a block. */
  blocks: BuildingBlock[];
}

/** The rows of the sheet: scenes in `story.sceneIds` order, then each scene's beats. */
function sheetRows(project: Project, hints: KeyFramesRead['hints']): KeyFrameRow[] {
  const { sceneIds, scenes, snapshots } = project.story;
  return sceneIds.flatMap((sceneId) =>
    (scenes[sceneId]?.beats ?? []).map((beat, index) => {
      const snapshot = snapshots.find((one) => one.id === beat.snapshotId);
      const isFirst = sceneId === sceneIds[0] && index === 0;
      return {
        snapshotId: beat.snapshotId,
        sceneId,
        title: snapshot?.title ?? beat.snapshotId,
        segmentIds: segmentIdsOf(beat),
        hint: isFirst ? null : (hints[beat.snapshotId] ?? null),
      };
    }),
  );
}

/** The sheet of an assembled storyboard; its hints keep only what really stays (`withHeldKeeps`), also in a version stored before. `read`: what `readKeyFramesAnswer` gave. Pure. */
export function keyFramesSheet(project: Project, read: Pick<KeyFramesRead, 'hints' | 'keyVisuals' | 'v3'>): KeyFramesSheet {
  const frameIds = sheetRows(project, {}).map((row) => row.snapshotId);
  const rows = sheetRows(project, withHeldKeeps(project, { frameIds, hints: read.hints, keyVisuals: read.keyVisuals }).hints);
  const keyVisuals = read.keyVisuals.map((visual) => ({
    ...visual,
    frames: rows
      .map((row) => row.snapshotId)
      .filter((id) => isSeenIn(project.story.snapshots.find((one) => one.id === id), visual.elementId)),
  }));
  const blocks = buildingBlocks(read.v3 === null ? null : { ...read.v3, keyVisuals: read.keyVisuals }, project);
  return { keyVisuals, rows, blocks };
}
