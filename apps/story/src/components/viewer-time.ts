import { previousStop, stopTime, type OutlineBeat, type StorylineOutline } from '@visual-flow/story-core';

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
 * The stop whose picture is shown or coming. With a voice a beat starts with its
 * move, so a jump to the start of a line already counts for that line.
 */
export function currentStop(outline: StorylineOutline, seconds: number): OutlineBeat | undefined {
  const isBeforeEnd = (beat: OutlineBeat): boolean => seconds < beat.startSeconds + beat.durationSeconds + 1e-6;
  const entered = outline.stops.filter((stop) => stop.enterSeconds !== undefined && stop.enterSeconds <= seconds + 1e-6).at(-1);
  if (entered) return isBeforeEnd(entered) ? entered : undefined;
  return outline.stops.find((stop) => seconds >= stop.startSeconds && isBeforeEnd(stop));
}

/** Where a step back goes. With a voice a step rests at the end of its line, so from the first line it goes to the start. */
export function backTime(outline: StorylineOutline, seconds: number): number | null {
  const stop = previousStop(outline, seconds);
  if (!stop) return null;
  const rest = stopTime(stop);
  return stop.enterSeconds !== undefined && rest >= seconds - 1e-6 ? 0 : rest;
}

/**
 * Where a jump to a picture goes: to its still. With a voice that is the end of
 * its line, so when the whole story plays the jump goes to the line's start instead.
 */
export function jumpTime(stop: OutlineBeat, isPlayAll: boolean): number {
  return isPlayAll && stop.enterSeconds !== undefined ? stop.enterSeconds : stopTime(stop);
}
