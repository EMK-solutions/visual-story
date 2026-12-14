import { layoutEntry } from '../layouts/catalogue';
import { lineSegments } from '../speech';
import type { StoryboardSpec } from '../storyboard-spec';
import { revealBeats, withMainBeat } from './reveal-beats';
import { castSpec, type CastPicture } from './spec-cast';
import { linesOf } from './spec-check';

/**
 * How long the pictures of a spec stand, on the seconds of its segments. A hint is told to the
 * model once and time never refuses a draft: the voice does not wait, whatever the picture does.
 */

/** A new item that appears in less time can't be taken in. */
export const MIN_SECONDS_PER_ITEM = 0.5;
/** A picture that stands still for longer looks stuck. */
export const LONG_STILL_SECONDS = 15;

/** One say line: what appears with its first segment, and how long the picture then stays. */
export interface StepTime {
  /** `1.2`, the key snapshot. */
  where: string;
  /** The segments of one list, by their number from 1. */
  segments: number[];
  /** All of them together. */
  seconds: number;
  /** The first one: everything moves during it. */
  moveSeconds: number;
  /** New things that appear in it; 0 for a camera move or a highlight. A new `main` or title is no item. */
  newItems: number;
}

/** The say lines of the whole story, in order. `seconds`: of each segment of the spec, in order. */
export function stepTimes(spec: StoryboardSpec, seconds: readonly number[]): StepTime[] {
  return timedPictures(spec, seconds).flatMap(({ steps }) => steps);
}

/** What the model should know about the times of its draft, by key snapshot. */
export function timeHints(spec: StoryboardSpec, seconds: readonly number[]): string[] {
  return timedPictures(spec, seconds).flatMap(({ where, steps }) =>
    steps.length > 0 ? steps.flatMap((step) => [...rushed(step), ...stuck(step)]) : [`${where} has no segment, and the voice does not wait for it; give it one, or leave it out`],
  );
}

function timedPictures(spec: StoryboardSpec, seconds: readonly number[]): Array<{ where: string; steps: StepTime[] }> {
  let counted = 0;
  return castSpec(spec)
    .pictures.flat()
    .map((picture) => {
      const newItems = newItemsPerLine(picture);
      const steps = picture.snapshot.say.map((line, index): StepTime => {
        const segments = lineSegments(line).map(() => (counted += 1));
        const times = segments.map((number) => seconds[number - 1] ?? 0);
        return { where: picture.label, segments, seconds: times.reduce((sum, time) => sum + time, 0), moveSeconds: times[0] ?? 0, newItems: newItems[index] ?? 0 };
      });
      return { where: picture.label, steps };
    });
}

/** How many new things each say line brings in. */
function newItemsPerLine(picture: CastPicture): number[] {
  const { move, lines } = linesOf(picture);
  const { snapshot, main, arrivals, units } = picture;
  const isTogether = (snapshot.reveal ?? layoutEntry(snapshot)?.defaults.reveal) === 'together';
  const beats = isTogether ? [units] : (withMainBeat(main?.isNew === true, lines.length, (count) => revealBeats(arrivals, count)) ?? []);
  return [...(move === undefined ? [] : [0]), ...beats.map((beat) => beat.length)];
}

const secondsText = (seconds: number): string => `${Math.round(seconds * 10) / 10} s`;

function segmentsText(segments: readonly number[]): string {
  return segments.length > 1 ? `segments ${segments[0]} to ${segments.at(-1)}` : `segment ${segments[0]}`;
}

function rushed({ where, segments, moveSeconds, newItems }: StepTime): string[] {
  if (newItems < 2 || moveSeconds / newItems >= MIN_SECONDS_PER_ITEM) return [];
  return [`${where}: ${newItems} new items appear in ${secondsText(moveSeconds)} (${segmentsText(segments.slice(0, 1))}); show fewer, or give them a list each`];
}

function stuck({ where, segments, seconds }: StepTime): string[] {
  if (segments.length < 2 || seconds <= LONG_STILL_SECONDS) return [];
  return [`${where}: the picture stands still for ${secondsText(seconds)} (${segmentsText(segments)}); show something new in between, such as another key snapshot or a highlight`];
}
