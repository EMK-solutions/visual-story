import type { HoldSegment, ProjectVoice, Timeline, TimelineSegment } from '../types';

/** A move takes at most this share of its beat, so that even a short line has a moment of rest. */
export const MOVE_SHARE = 0.9;

/** The segments of one listed beat: what leads up to its picture, then its hold. */
interface Block {
  front: TimelineSegment[];
  hold: HoldSegment;
  startSeconds: number;
}

/**
 * The same segments on the time of a voice. Each listed beat starts where the
 * voice says, with its move, and lasts until the next one starts. Only the times
 * change: number, kind and order of the segments stay the same. Never throws:
 * a beat that the voice does not know counts as part of the move into the next one.
 */
export function retimed(segments: readonly TimelineSegment[], voice: ProjectVoice): Timeline {
  const blocks = blocksOf(segments, voice);
  return {
    segments: blocks.flatMap((block, index) => timedBlock(block, blocks[index + 1]?.startSeconds ?? voice.durationSeconds)),
    durationSeconds: blocks.length === 0 ? 0 : voice.durationSeconds,
  };
}

function blocksOf(segments: readonly TimelineSegment[], voice: ProjectVoice): Block[] {
  const starts = new Map<string, number>();
  for (const { beatId, startSeconds } of voice.beats) {
    if (!starts.has(beatId)) starts.set(beatId, startSeconds);
  }
  const blocks: Block[] = [];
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

function timedBlock({ front, hold, startSeconds }: Block, endSeconds: number): TimelineSegment[] {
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
