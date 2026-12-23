'use client';

import { shareOf, type TimeRange } from './scene-range';

/** Half the width of the thumb: the track reaches that far past each end, so the thumb's centre lines up with the storyline above. */
const THUMB_HALF = '7px';
const THUMB_OVERHANG = '-mx-[7px] w-[calc(100%+14px)]';

/** Played and still to play: Tailwind's blue-600 (the playhead and the current dot above) and slate-300 (the storyline's line). */
const PLAYED_COLOUR = '#2563eb';
const AHEAD_COLOUR = '#cbd5e1';

const THUMB = [
  '[&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full',
  '[&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-blue-600 [&::-webkit-slider-thumb]:shadow',
  '[&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2',
  '[&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-blue-600 [&::-moz-range-thumb]:shadow',
].join(' ');

interface TimeSliderProps {
  timeSeconds: number;
  durationSeconds: number;
  /** The part of the story it covers; absent: all of it. */
  range?: TimeRange;
  isDisabled: boolean;
  onSeek: (seconds: number) => void;
  /** It was let go: the pointer or the key is up, or the focus left. */
  onSettle?: () => void;
}

/** The playhead as a slider, as wide as the storyline strip, so a moment lines up with its snapshot above. */
export function TimeSlider({ timeSeconds, durationSeconds, range, isDisabled, onSeek, onSettle }: TimeSliderProps) {
  const { startSeconds, endSeconds } = range ?? { startSeconds: 0, endSeconds: durationSeconds };
  const share = shareOf({ startSeconds, endSeconds }, timeSeconds);
  /** Where the thumb's centre is on the overhanging track. */
  const filled = `calc(${THUMB_HALF} + ${share} * (100% - 2 * ${THUMB_HALF}))`;
  return (
    <input
      aria-label="Time"
      type="range"
      min={startSeconds}
      max={endSeconds}
      step={0.01}
      value={timeSeconds}
      disabled={isDisabled}
      onChange={(event) => onSeek(Number(event.target.value))}
      onPointerUp={onSettle}
      onPointerCancel={onSettle}
      onKeyUp={onSettle}
      onBlur={onSettle}
      style={{ background: `linear-gradient(to right, ${PLAYED_COLOUR} ${filled}, ${AHEAD_COLOUR} ${filled})` }}
      className={`block h-1.5 cursor-pointer appearance-none rounded-full disabled:cursor-default disabled:opacity-50 ${THUMB_OVERHANG} ${THUMB}`}
    />
  );
}
