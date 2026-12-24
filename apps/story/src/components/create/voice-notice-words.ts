import { listed } from './reach-words';

/** Which scenes of a version play without a voice, by their numbers in it; null: every scene has one. */
export function silentWords(scenes: readonly number[]): string | null {
  if (scenes.length === 0) return null;
  if (scenes.length === 1) return `Scene ${scenes[0]} has no voice and plays silently.`;
  return `Scenes ${listed(scenes.map(String))} have no voice and play silently.`;
}
