import type { KeySnapshotGroup, OutlineBeat } from '@visual-flow/story-core';
import { frameKey, stepLetter, type FrameReview, type StoryReview } from './review';

/** One thumbnail under a storyboard frame: the key snapshot, or an interim step leading to it. */
export interface StripFrame {
  /** 1-based interim step, as review entries count it; none for the key snapshot. */
  step?: number;
  beat: OutlineBeat;
  /** `1.2` for the key snapshot, `1.2a` for its first step. */
  label: string;
}

export interface FrameComment {
  frame: StripFrame;
  entry: FrameReview;
  note: string;
}

/** A key snapshot and its interim steps in playback order, so the key snapshot normally comes last. */
export function stripFrames(group: KeySnapshotGroup, label: string): StripFrame[] {
  const steps: StripFrame[] = group.interim.map((beat, index) => ({ step: index + 1, beat, label: `${label}${stepLetter(index + 1)}` }));
  return [...steps, { beat: group.key, label }].sort((a, b) => a.beat.startSeconds - b.beat.startSeconds);
}

/** The saved comments on a key snapshot and its steps, in strip order. */
export function frameComments(review: StoryReview, section: string, frame: number, frames: readonly StripFrame[]): FrameComment[] {
  return frames.flatMap((item) => {
    const entry = review.frames[frameKey(section, frame, item.step)];
    return entry?.note ? [{ frame: item, entry, note: entry.note }] : [];
  });
}

/** Where a key press moves the selection in a strip of `count` frames; null for a key the strip ignores. */
export function nextIndex(key: string, index: number, count: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return Math.max(0, index - 1);
    case 'ArrowRight':
      return Math.min(count - 1, index + 1);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
