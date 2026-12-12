import type { ElementState } from '../types';
import type { StoryDraft } from './builder';

/** A number that counts up while the line of the step that shows it first is spoken. What `typing` is for a text. */
export interface CountingFields {
  counting?: boolean;
}

/** What decides whether a `stat` counts up. */
interface Counted {
  value: number;
  prefix?: string;
  suffix?: string;
}

const RATIO = /^\/(\d+(?:\.\d+)?)/;

/**
 * Whether a number counts up. A number written as it is (`2024`, its prefix ends in a digit),
 * zero, and a ratio over its denominator (`24/7`, an idiom, not a score; `4.8/5` is one) do not.
 */
export function countsUp({ value, prefix = '', suffix = '' }: Counted): boolean {
  if (value === 0 || /\d$/.test(prefix)) return false;
  const denominator = RATIO.exec(suffix)?.[1];
  return denominator === undefined || Math.abs(value) <= Number(denominator);
}

/** The stats among `ids` that count up. */
export function countingIds(draft: StoryDraft, ids: readonly string[]): string[] {
  return ids.filter((id) => {
    const content = draft.elements.find((element) => element.id === id)?.content;
    return content?.kind === 'stat' && countsUp(content);
  });
}

/** States with the stats among `ids` marked to count up, when `counting` is set. Where a stat showed before, the commit drops the mark. */
export function withCounting(
  draft: StoryDraft,
  states: Record<string, ElementState>,
  ids: readonly string[],
  counting: boolean | undefined,
): Record<string, ElementState> {
  if (!counting) return states;
  const next = { ...states };
  for (const id of countingIds(draft, ids)) {
    const state = next[id];
    if (state) next[id] = { ...state, counting: true };
  }
  return next;
}
