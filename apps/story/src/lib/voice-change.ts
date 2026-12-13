import { hasSameWords } from '@visual-flow/story-core';

/** How a story differs from the one that was recorded: in some lines (counted from 1, as they are spoken), or in their number. */
export type StoryChange = { kind: 'lines'; numbers: number[] } | { kind: 'count'; before: number; now: number };

/**
 * What changed in the spoken words since the recording, or null. Another comma
 * or a new picture without words is no change: the recording still fits.
 * An empty `recorded` list means the lines are not known, so nothing can be said.
 */
export function storyChange(recorded: readonly string[], current: readonly string[]): StoryChange | null {
  if (recorded.length === 0) return null;
  const spoken = (lines: readonly string[]): string[] => lines.filter((line) => line.trim() !== '');
  const before = spoken(recorded);
  const now = spoken(current);
  if (before.length !== now.length) return { kind: 'count', before: before.length, now: now.length };
  const numbers = now.flatMap((line, index) => (hasSameWords(before[index], line) ? [] : [index + 1]));
  return numbers.length > 0 ? { kind: 'lines', numbers } : null;
}
