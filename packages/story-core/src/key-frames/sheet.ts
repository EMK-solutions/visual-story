import { segmentIdsOf } from '../speech';
import type { Beat, Project } from '../types';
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

/** The beats of a scene, each key frame with the words of the interim pictures before it (the steps of a reveal); words after the last one stay with it. */
function frameBeats(beats: readonly Beat[], interim: ReadonlySet<string>): { snapshotId: string; segmentIds: string[] }[] {
  const frames: { snapshotId: string; segmentIds: string[] }[] = [];
  let before: string[] = [];
  for (const beat of beats) {
    if (interim.has(beat.snapshotId)) before = [...before, ...segmentIdsOf(beat)];
    else {
      frames.push({ snapshotId: beat.snapshotId, segmentIds: [...before, ...segmentIdsOf(beat)] });
      before = [];
    }
  }
  const last = frames.at(-1);
  if (last && before.length > 0) last.segmentIds = [...last.segmentIds, ...before];
  return frames;
}

/** The rows of the sheet: scenes in `story.sceneIds` order, then each scene's key frames; a picture shown again has one row, its first, with the words of every visit. */
function sheetRows(project: Project, hints: KeyFramesRead['hints']): KeyFrameRow[] {
  const { sceneIds, scenes, snapshots } = project.story;
  const interim = new Set(snapshots.filter(({ kind }) => kind === 'interim').map(({ id }) => id));
  const rows = sceneIds.flatMap((sceneId) => frameBeats(scenes[sceneId]?.beats ?? [], interim).map((frame) => ({ ...frame, sceneId })));
  const shown = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const first = shown.get(row.snapshotId);
    shown.set(row.snapshotId, first ? { ...first, segmentIds: [...first.segmentIds, ...row.segmentIds] } : row);
  }
  return [...shown.values()].map(({ snapshotId, sceneId, segmentIds }, index) => ({
      snapshotId,
      sceneId,
      title: snapshots.find((one) => one.id === snapshotId)?.title ?? snapshotId,
      segmentIds,
      hint: index === 0 ? null : (hints[snapshotId] ?? null),
    }));
}

/** The sheet of an assembled animated draft (ADR-022): no hints and no key visuals; `answer`: its spec v3 answer. Pure. */
export const draftSheet = (project: Project, answer: unknown): KeyFramesSheet =>
  keyFramesSheet(project, { hints: {}, keyVisuals: [], v3: typeof answer === 'object' && answer !== null && !Array.isArray(answer) ? (answer as Record<string, unknown>) : null });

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
