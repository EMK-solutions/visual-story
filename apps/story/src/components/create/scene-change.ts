import type { Staging } from '@visual-flow/story-core';
import { layoutWords } from '@/lib/layout-words';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneShows, sceneStats } from '@/lib/storyboard-scenes';
import type { VersionScene } from '@/lib/version-record';

/** What the script and the layout of a scene are now against what its key frames were made from. Pure. */

export interface ChangeLine {
  kind: 'same' | 'before' | 'now';
  text: string;
}

export interface SceneChange {
  /** Speech segments; [] when they are the same. */
  words: ChangeLine[];
  /** Lines of the description; [] when it is the same. */
  shows: ChangeLine[];
  /** Where the speaker was and is; [] when it is the same. */
  layout: ChangeLine[];
}

/** For each pair of places the length of the longest common subsequence of what follows. */
function commonLengths(before: readonly string[], now: readonly string[]): number[][] {
  const lengths = Array.from({ length: before.length + 1 }, () => new Array<number>(now.length + 1).fill(0));
  const at = (i: number, j: number): number => lengths[i]?.[j] ?? 0;
  for (let i = before.length - 1; i >= 0; i -= 1) {
    const row = lengths[i] ?? [];
    for (let j = now.length - 1; j >= 0; j -= 1) row[j] = before[i] === now[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  }
  return lengths;
}

/** Both texts as one list in order, a line taken out before the one that came instead; [] when they are the same. */
function changeOf(before: readonly string[], now: readonly string[]): ChangeLine[] {
  const lengths = commonLengths(before, now);
  const lines: ChangeLine[] = [];
  let [i, j] = [0, 0];
  while (i < before.length || j < now.length) {
    const [old, next] = [before[i], now[j]];
    if (old !== undefined && old === next) {
      lines.push({ kind: 'same', text: old });
      i += 1;
      j += 1;
    } else if (old !== undefined && (next === undefined || (lengths[i + 1]?.[j] ?? 0) >= (lengths[i]?.[j + 1] ?? 0))) {
      lines.push({ kind: 'before', text: old });
      i += 1;
    } else {
      lines.push({ kind: 'now', text: next ?? '' });
      j += 1;
    }
  }
  return lines.some(({ kind }) => kind !== 'same') ? lines : [];
}

const linesOf = (shows: string): string[] => sceneShows(shows).split('\n').filter((line) => line !== '');

/** The layout a scene was made with, and the one it has now. */
export interface SceneLayouts {
  before: Staging;
  now: Staging;
}

/** `made`: the scene in the version; `segments`: all speech segments of the version. */
export function sceneChange(scene: StoryboardScene, made: VersionScene, segments: readonly string[], layouts: SceneLayouts): SceneChange {
  return {
    words: changeOf(segments.slice(made.first - 1, made.last), sceneStats(scene).segments),
    shows: changeOf(linesOf(made.shows), linesOf(scene.shows)),
    layout: changeOf([layoutWords(layouts.before)], [layoutWords(layouts.now)]),
  };
}
