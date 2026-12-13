import type { HoldSegment, Project, ProjectVoice, Timeline, TimelineSegment, TransitionSegment, VoiceCue } from '../types';
import { stretched, type CuedMove } from './stretch';

/** A move takes at most this share of its beat, so that even a short line has a moment of rest. */
export const MOVE_SHARE = 0.9;

/** The segments of one listed beat: what leads up to its picture, then its hold. */
export interface VoiceBlock {
  front: TimelineSegment[];
  hold: HoldSegment;
  startSeconds: number;
}

/**
 * The same segments on the time of a voice. Each listed beat starts where the
 * voice says, with its move, and lasts until the next one starts. Only the times
 * change: number, kind and order of the segments stay the same. Never throws:
 * a beat that the voice does not know counts as part of the move into the next one.
 * A beat with cues has a longer move, in which its items arrive one by one.
 */
export function retimed(segments: readonly TimelineSegment[], voice: ProjectVoice, project: Project): Timeline {
  const blocks = voiceBlocks(segments, voice);
  return {
    segments: blocks.flatMap((block, index) => {
      const endSeconds = blocks[index + 1]?.startSeconds ?? voice.durationSeconds;
      const timed = timedBlock(block, endSeconds);
      const cues = voice.beats.find(({ beatId }) => beatId === block.hold.beatId)?.cues ?? [];
      const lastSnapshotId = blocks[index - 1]?.hold.snapshotId;
      return cues.length === 0 || lastSnapshotId === undefined ? timed : withCues(timed, { project, cues, lastSnapshotId, endSeconds });
    }),
    durationSeconds: blocks.length === 0 ? 0 : voice.durationSeconds,
  };
}

/** The segments of the story, beat by beat as the voice lists them. */
export function voiceBlocks(segments: readonly TimelineSegment[], voice: ProjectVoice): VoiceBlock[] {
  const starts = new Map<string, number>();
  for (const { beatId, startSeconds } of voice.beats) {
    if (!starts.has(beatId)) starts.set(beatId, startSeconds);
  }
  const blocks: VoiceBlock[] = [];
  let front: TimelineSegment[] = [];
  segments.forEach((segment, index) => {
    const isLast = index === segments.length - 1;
    const listed = segment.kind === 'hold' ? (starts.get(segment.beatId) ?? (isLast ? voice.durationSeconds : null)) : null;
    const previous = blocks[blocks.length - 1];
    if (segment.kind === 'transition' || (previous && listed === null)) {
      front = [...front, segment];
      return;
    }
    const startSeconds = previous ? Math.max(previous.startSeconds, Math.min(listed ?? 0, voice.durationSeconds)) : 0;
    blocks.push({ front, hold: segment, startSeconds });
    front = [];
  });
  return blocks;
}

/** The move that ends in the picture of a block. Null when the picture before it simply stays. */
export function lastMove({ front }: VoiceBlock): TransitionSegment | null {
  const last = front[front.length - 1];
  return last?.kind === 'transition' ? last : null;
}

function timedBlock({ front, hold, startSeconds }: VoiceBlock, endSeconds: number): TimelineSegment[] {
  const frontSeconds = front.reduce((sum, segment) => sum + segment.durationSeconds, 0);
  const factor = frontSeconds === 0 ? 1 : Math.min(1, (MOVE_SHARE * (endSeconds - startSeconds)) / frontSeconds);
  let time = startSeconds;
  const moved = front.map((segment): TimelineSegment => {
    const durationSeconds = segment.durationSeconds * factor;
    const timed = { ...segment, startSeconds: time, durationSeconds };
    time += durationSeconds;
    return timed;
  });
  // The hold takes what is left, measured to the end of the block: rounding leaves no gap.
  return [...moved, { ...hold, startSeconds: time, durationSeconds: endSeconds - time }];
}

/** The segments of a beat with its last move stretched. The hold takes what is left, also when that is nothing. */
function withCues(timed: readonly TimelineSegment[], cued: Omit<CuedMove, 'move'>): TimelineSegment[] {
  const [move, hold] = timed.slice(-2);
  if (move?.kind !== 'transition') return [...timed];
  const longer = stretched({ ...cued, move });
  if (longer === move) return [...timed];
  const startSeconds = longer.startSeconds + longer.durationSeconds;
  return [...timed.slice(0, -2), longer, { ...hold, startSeconds, durationSeconds: Math.max(0, cued.endSeconds - startSeconds) }];
}
