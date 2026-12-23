import { easeProgress, windowProgress } from '../interpolate';
import { directedMove, momentAt, requireSnapshot } from '../timeline';
import type { Frame, Project, Snapshot, ViewBox } from '../types';
import { stagingBoxes } from './boxes';
import { stagingOf, type Staging } from './types';
import { viewportOf } from './viewport';

/** The one answer to where the speaker is (ADR-015). Checks and the player ask here and never work it out themselves. */

export interface SpeakerView {
  /** Where the speaker is, in output pixels. It may lie outside the output while it slides out or in. */
  slot: ViewBox;
  opacity: number;
  /** What the content must not cover: the corner of a picture at rest. Empty in a move, and where the slot is outside the viewport or covers it. */
  keepClear: ViewBox[];
}

/** What is drawn on the output, from the back to the front. */
export type OutputLayer = 'animation' | 'speaker';

/** The size of a corner slot, as a share of its full size, where it has faded out. */
const FADED_CORNER_SHARE = 0.6;

const lerp = (from: number, to: number, share: number): number => from + (to - from) * share;

/** The speaker who leaves for a picture without one, `share` of the way. Coming in is the same backwards. */
function leaving(staging: Staging, slot: ViewBox, share: number): Pick<SpeakerView, 'slot' | 'opacity'> {
  switch (staging.kind) {
    case 'content':
    case 'speaker':
      return { slot, opacity: 1 - share };
    case 'beside': {
      const x = slot.x + (staging.side === 'left' ? -share : share) * slot.width;
      return { slot: { ...slot, x }, opacity: 1 };
    }
    case 'stacked': {
      const y = slot.y + (staging.speaker === 'top' ? -share : share) * slot.height;
      return { slot: { ...slot, y }, opacity: 1 };
    }
    case 'over': {
      const size = lerp(1, FADED_CORNER_SHARE, share);
      const [width, height] = [slot.width * size, slot.height * size];
      const x = staging.corner === 'bottom-left' ? slot.x : slot.x + slot.width - width;
      return { slot: { x, y: slot.y + slot.height - height, width, height }, opacity: 1 - share };
    }
  }
}

/** The speaker in a move between two pictures. `share`: eased progress of the whole move. */
function speakerInMove(frame: Frame, from: Snapshot, to: Snapshot, share: number): SpeakerView | null {
  const [before, after] = [stagingOf(from), stagingOf(to)];
  const [start, end] = [stagingBoxes(before, frame).slot, stagingBoxes(after, frame).slot];
  if (start && end) {
    const slot = {
      x: lerp(start.x, end.x, share),
      y: lerp(start.y, end.y, share),
      width: lerp(start.width, end.width, share),
      height: lerp(start.height, end.height, share),
    };
    return { slot, opacity: 1, keepClear: [] };
  }
  if (start) return { ...leaving(before, start, share), keepClear: [] };
  if (end) return { ...leaving(after, end, 1 - share), keepClear: [] };
  return null;
}

/** The speaker of a picture at rest. `null`: it has none. */
export function speakerOf(project: Project, snapshot: Snapshot): SpeakerView | null {
  const staging = stagingOf(snapshot);
  const { slot } = stagingBoxes(staging, project.frame);
  return slot && { slot, opacity: 1, keepClear: staging.kind === 'over' ? [slot] : [] };
}

/** The place under a speaker over the picture at rest, in pixels of the picture's viewport; [] without one. The checks of a picture ask here. */
export function keepClearIn(project: Project, snapshot: Snapshot): ViewBox[] {
  const viewport = viewportOf(project, snapshot);
  return (speakerOf(project, snapshot)?.keepClear ?? []).map((box) => ({ ...box, x: box.x - viewport.x, y: box.y - viewport.y }));
}

/** The speaker at a time. `null`: nobody is there. */
export function speakerAt(project: Project, timeSeconds: number): SpeakerView | null {
  const moment = momentAt(project, timeSeconds);
  if (!moment) return null;
  if (moment.kind === 'hold') return speakerOf(project, moment.snapshot);
  return speakerInMove(project.frame, moment.from, moment.to, moment.share);
}

/** The speaker of a pose drawn with `blendSnapshots`; `progress` as there (not eased). */
export function speakerBetween(project: Project, fromSnapshotId: string, toSnapshotId: string, progress: number): SpeakerView | null {
  const { ease, reverse } = directedMove(project.story, fromSnapshotId, toSnapshotId);
  const [from, to] = [requireSnapshot(project.story, fromSnapshotId), requireSnapshot(project.story, toSnapshotId)];
  const clock = windowProgress(progress);
  // A move that is stored the other way round is sampled backwards, as in `blendSnapshots`.
  return reverse ? speakerInMove(project.frame, to, from, easeProgress(ease, 1 - clock)) : speakerInMove(project.frame, from, to, easeProgress(ease, clock));
}

/** The layers of a story. One without a speaker has the animation alone. */
export const outputLayers = ({ story }: Project): OutputLayer[] =>
  story.snapshots.some((snapshot) => stagingOf(snapshot).kind !== 'content') ? ['animation', 'speaker'] : ['animation'];
