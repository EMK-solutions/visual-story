import { stillTime, stopTime, storylineOutline, type Project } from '@visual-flow/story-core';

export interface JudgeStill {
  /** `key 2`, or `interim 1→2` for the pictures passed between key 1 and key 2. */
  label: string;
  kind: 'key' | 'interim';
  /** Playhead seconds at which the still is drawn. */
  time: number;
  /** The speech segment of a key still's beat. */
  segmentId?: string;
}

/**
 * The stills a judge looks at, in story order: every key snapshot where step mode rests, and every
 * interim snapshot passed on the way to the next key one. A beat that only keeps the picture of the
 * scene before it adds no still.
 */
export function judgeStills(project: Project): JudgeStill[] {
  const segmentOf = new Map<string, string>();
  for (const scene of Object.values(project.story.scenes)) {
    for (const beat of scene.beats) segmentOf.set(beat.id, beat.speechSegmentId);
  }
  const stills: JudgeStill[] = [];
  let keys = 0;
  let interims = 0;
  for (const scene of storylineOutline(project).scenes) {
    for (const beat of scene.beats) {
      if (beat.joined) continue;
      if (beat.kind === 'key') {
        keys += 1;
        interims = 0;
        const segmentId = segmentOf.get(beat.beatId);
        stills.push({ label: `key ${keys}`, kind: 'key', time: stopTime(beat), ...(segmentId !== undefined ? { segmentId } : {}) });
      } else {
        interims += 1;
        const next = `${keys + 1}`;
        stills.push({ label: `interim ${keys === 0 ? 'start' : keys}→${next}${interims > 1 ? ` (${interims})` : ''}`, kind: 'interim', time: stillTime(beat) });
      }
    }
  }
  return stills;
}
