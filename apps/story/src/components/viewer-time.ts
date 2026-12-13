import { stopTime, type OutlineBeat, type StorylineOutline } from '@visual-flow/story-core';

/** When a beat's time starts: with a voice its move, else its hold. */
const beatStart = (beat: OutlineBeat): number => beat.enterSeconds ?? beat.startSeconds;

/** Where the other timing of the same story rests on the beat that is current at `seconds`. */
export function timeInOther(from: StorylineOutline, to: StorylineOutline, seconds: number): number {
  const beatsOf = (outline: StorylineOutline): OutlineBeat[] => outline.scenes.flatMap((scene) => scene.beats.filter((beat) => !beat.joined));
  const current = beatsOf(from).filter((beat) => beatStart(beat) <= seconds).at(-1);
  const same = beatsOf(to).find((beat) => beat.beatId === current?.beatId);
  return same ? stopTime(same) : 0;
}

/**
 * Where a jump to a picture goes: to its still. With a voice that is the end of
 * its line, so when the whole story plays the jump goes to the line's start instead.
 */
export function jumpTime(stop: OutlineBeat, isPlayAll: boolean): number {
  return isPlayAll && stop.enterSeconds !== undefined ? stop.enterSeconds : stopTime(stop);
}
