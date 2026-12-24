import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneStats } from '@/lib/storyboard-scenes';
import { hasSpokenWord } from '@/lib/speech-pieces';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { numberedLabel } from './scene-list';

/** Which scenes the author reads into the microphone. Pure. */

/** A scene that can be read. */
export interface ReadingScene {
  id: string;
  /** Its number and title. */
  title: string;
  /** One per speech segment. */
  lines: string[];
  /** About how long its words take. */
  seconds: number;
}

/** The first and the last scene to read, by id. */
export interface ReadingRange {
  fromId: string;
  toId: string;
}

/** The scenes that can be read, in script order: those with words. */
export const scenesToRead = (scenes: readonly StoryboardScene[]): ReadingScene[] =>
  scenes.flatMap((scene, position) => {
    const { segments, seconds } = sceneStats(scene);
    const lines = segments.filter(hasSpokenWord);
    return lines.length === 0 ? [] : [{ id: scene.id, title: numberedLabel(scene, position), lines, seconds }];
  });

/** From the first scene that does not use the author's voice, or from the first of all, to the last one. Null: nothing to read. */
export function firstRange(offered: readonly ReadingScene[], rows: readonly SceneVoiceRow[]): ReadingRange | null {
  const [first] = offered;
  const last = offered.at(-1);
  if (first === undefined || last === undefined) return null;
  const own = new Set(rows.filter(({ isOwn }) => isOwn).map(({ sceneId }) => sceneId));
  return { fromId: (offered.find(({ id }) => !own.has(id)) ?? first).id, toId: last.id };
}

/** The range around these scenes; null: none of them can be read. */
export function rangeAround(offered: readonly ReadingScene[], sceneIds: readonly string[]): ReadingRange | null {
  const inside = offered.filter(({ id }) => sceneIds.includes(id));
  const [first] = inside;
  const last = inside.at(-1);
  return first === undefined || last === undefined ? null : { fromId: first.id, toId: last.id };
}

const placeOf = (offered: readonly ReadingScene[], sceneId: string): number => offered.findIndex(({ id }) => id === sceneId);

/** The range with another first scene; the last one goes with it when it would come before. */
export const withFrom = (offered: readonly ReadingScene[], { toId }: ReadingRange, fromId: string): ReadingRange =>
  placeOf(offered, toId) < placeOf(offered, fromId) ? { fromId, toId: fromId } : { fromId, toId };

/** The range with another last scene; the first one goes with it when it would come after. */
export const withTo = (offered: readonly ReadingScene[], { fromId }: ReadingRange, toId: string): ReadingRange =>
  placeOf(offered, toId) < placeOf(offered, fromId) ? { fromId: toId, toId } : { fromId, toId };

/** The scenes between both ends. A scene can be moved past the other end while the page is open. */
export const scenesInRange = (offered: readonly ReadingScene[], range: ReadingRange | null): ReadingScene[] => {
  const ends = range === null ? [] : [range.fromId, range.toId].map((id) => placeOf(offered, id)).filter((place) => place >= 0);
  return ends.length === 0 ? [] : offered.slice(Math.min(...ends), Math.max(...ends) + 1);
};

/** Those of these scenes that can be read, in the order of the ids. */
export const scenesById = (offered: readonly ReadingScene[], sceneIds: readonly string[]): ReadingScene[] => sceneIds.flatMap((id) => offered.find((scene) => scene.id === id) ?? []);

export const readingSeconds = (scenes: readonly ReadingScene[]): number => scenes.reduce((sum, { seconds }) => sum + seconds, 0);
