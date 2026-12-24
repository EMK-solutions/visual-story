import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';

/** Pure changes of the scene list: every function returns a new array and never mutates its input. */

export type ScenesUpdate = (change: (scenes: StoryboardScene[]) => StoryboardScene[]) => void;

/** Said of a scene without words, in the list and on its page. */
export const NO_WORDS = 'No words yet';

/** The scene's title, or 'Scene n' while it has none. `position` from 0. */
export const sceneLabel = (scene: StoryboardScene, position: number): string => (scene.title.trim() === '' ? `Scene ${position + 1}` : scene.title);

/** '2 The plan', or 'Scene 2' while it has no title. */
export const numberedLabel = (scene: StoryboardScene, position: number): string =>
  scene.title.trim() === '' ? sceneLabel(scene, position) : `${position + 1} ${scene.title}`;

/** The place of the open scene: that of `sceneId`, 0 when it is null or gone, -1 without scenes. */
export function openIndex(scenes: readonly StoryboardScene[], sceneId: string | null): number {
  if (scenes.length === 0) return -1;
  return Math.max(0, scenes.findIndex((scene) => scene.id === sceneId));
}

export interface PressedKey {
  key: string;
  altKey: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  nativeEvent: { isComposing: boolean };
}

/** Alt+↑ moves a scene up (-1), Alt+↓ down (1); null: another key, another modifier with it, or a word being composed. */
export function sceneMoveOf(event: PressedKey): -1 | 1 | null {
  if (!event.altKey || event.shiftKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return null;
  if (event.key === 'ArrowUp') return -1;
  return event.key === 'ArrowDown' ? 1 : null;
}

export function canAddScene(scenes: readonly StoryboardScene[]): boolean {
  return scenes.length < SCENE_LIMITS.scenes;
}

export function addScene(scenes: readonly StoryboardScene[], id: string): StoryboardScene[] {
  return [...scenes, { id, title: '', shows: '', speech: '' }];
}

/** A copy right after the scene; its title is '<title or Scene n> (copy)', cut to the title limit. */
export function duplicateScene(scenes: readonly StoryboardScene[], index: number, id: string): StoryboardScene[] {
  const source = scenes[index];
  if (!source) return [...scenes];
  const copy: StoryboardScene = { ...source, id, title: `${sceneLabel(source, index)} (copy)`.slice(0, SCENE_LIMITS.title) };
  return [...scenes.slice(0, index + 1), copy, ...scenes.slice(index + 1)];
}

export function removeScene(scenes: readonly StoryboardScene[], index: number): StoryboardScene[] {
  return scenes.filter((_, position) => position !== index);
}

/** One place up or down; out of range gives a copy in the same order. */
export function moveScene(scenes: readonly StoryboardScene[], index: number, delta: -1 | 1): StoryboardScene[] {
  const target = index + delta;
  const next = [...scenes];
  if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next;
  const moved = next[index];
  next[index] = next[target];
  next[target] = moved;
  return next;
}

/** The scene with the changes; a `staging` of undefined takes the field away: as the story. */
export function updateScene(scenes: readonly StoryboardScene[], id: string, patch: Partial<Omit<StoryboardScene, 'id'>>): StoryboardScene[] {
  return scenes.map((scene) => {
    if (scene.id !== id) return scene;
    const { staging, ...rest } = { ...scene, ...patch };
    return staging === undefined ? rest : { ...rest, staging };
  });
}

const SECONDS_PER_MINUTE = 60;

/** '0 s', '38 s' (under 60, rounded), '1:26' (m:ss). */
export function formatDuration(seconds: number): string {
  const rounded = Math.round(seconds);
  if (rounded < SECONDS_PER_MINUTE) return `${rounded} s`;
  const minutes = Math.floor(rounded / SECONDS_PER_MINUTE);
  return `${minutes}:${String(rounded % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

export interface FittedScenes {
  scenes: StoryboardScene[];
  /** Said after a successful import. */
  notices: string[];
  /** Any problem refuses the import: words are never cut. */
  problems: string[];
}

const TITLE_CUT_MARK = '…';

/** Checks imported scenes against the document's limits; only a too-long title is shortened. */
export function fitScenes(scenes: readonly StoryboardScene[]): FittedScenes {
  const notices: string[] = [];
  const problems: string[] = [];
  if (scenes.length > SCENE_LIMITS.scenes) problems.push(`The script has ${scenes.length} scenes; a storyboard holds at most ${SCENE_LIMITS.scenes}.`);
  const fitted = scenes.map((scene, index) => {
    const n = index + 1;
    if (scene.speech.length > SCENE_LIMITS.speech) {
      problems.push(`Scene ${n} ("${scene.title}") has ${scene.speech.length} characters of speech; at most ${SCENE_LIMITS.speech}.`);
    }
    if (scene.shows.length > SCENE_LIMITS.shows) {
      problems.push(`Scene ${n} ("${scene.title}") has ${scene.shows.length} characters in what it shows; at most ${SCENE_LIMITS.shows}.`);
    }
    if (scene.title.length <= SCENE_LIMITS.title) return scene;
    notices.push(`The title of scene ${n} was shortened to ${SCENE_LIMITS.title} characters.`);
    return { ...scene, title: scene.title.slice(0, SCENE_LIMITS.title - 1) + TITLE_CUT_MARK };
  });
  return { scenes: fitted, notices, problems };
}

/** '1 word', '2 words'. */
export const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;
