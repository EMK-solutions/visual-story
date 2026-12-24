import type { StoryboardScene } from '@/lib/storyboard-doc';
import { firstSpokenLine } from '@/lib/storyboard-scenes';
import { sceneStates, scenesOfVersion, type SceneStatus, type ScriptNow } from '@/lib/version-scenes';
import { isLayoutOnly } from './change-words';
import type { LoadedBoard } from './loaded-board';
import type { SceneView, StoryboardView } from './storyboard-view';

/** The scenes of a version beside the script as it is now: what is missing, changed or gone. Pure. */

/** The script beside the version, and the ways from Review into the other steps. */
export interface ReviewScript extends ScriptNow {
  /** To Create with exactly these scenes ticked. */
  onCreate: (sceneIds: readonly string[]) => void;
  /** To Script with this scene open. */
  onEdit: (sceneId: string) => void;
  /** Review shows this scene now, so Script opens it too. */
  onShow: (sceneId: string) => void;
}

/** A scene of the script without key frames: a dashed place. `first`: the first line that is spoken, '' without words. */
export interface ScenePlace {
  sceneId: string;
  /** 'Untitled scene' for a blank title. */
  title: string;
  first: string;
}

export type SceneMark = 'script-changed' | 'layout-changed' | 'removed';

/** A scene of the version, or a scene of the script that it does not have. `scriptSceneId`: its scene in the script; null: none, or not known. */
export type BandEntry = { kind: 'scene'; scene: SceneView; mark: SceneMark | null; scriptSceneId: string | null } | { kind: 'place'; place: ScenePlace };

export interface ReviewScenes {
  entries: BandEntry[];
  /** The scenes with words that are new or changed, in the order of the script. */
  toCreate: string[];
}

export const UNTITLED = 'Untitled scene';
/** What a mark says under the title of its scene. */
export const MARK_WORDS: Readonly<Record<SceneMark, string>> = { 'script-changed': 'Script changed', 'layout-changed': 'Layout changed', removed: 'Removed from the script' };

/** 'No key frames yet'; 'No words yet' for a scene without words. */
export const placeWords = ({ first }: ScenePlace): string => (first === '' ? 'No words yet' : 'No key frames yet');

/** The scenes of a version alone. */
export function plainEntries({ scenes }: StoryboardView): BandEntry[] {
  return scenes.map((scene) => ({ kind: 'scene', scene, mark: null, scriptSceneId: null }));
}

function placeOf(scene: StoryboardScene): ScenePlace {
  return { sceneId: scene.id, title: scene.title.trim() || UNTITLED, first: firstSpokenLine(scene) };
}

/** Its scene in the script; null: none, or not known. */
export const scriptIdOf = (entry: BandEntry): string | null => (entry.kind === 'place' ? entry.place.sceneId : entry.scriptSceneId);

/** Each scene without key frames comes after the scene that is before it in the script, else first. */
function withPlaces(made: BandEntry[], scenes: readonly StoryboardScene[], states: readonly SceneStatus[]): BandEntry[] {
  return scenes.reduce<BandEntry[]>((entries, scene, index) => {
    if (states[index]?.made !== null) return entries;
    const before = scenes[index - 1]?.id;
    const at = before === undefined ? 0 : entries.findIndex((entry) => scriptIdOf(entry) === before) + 1;
    return [...entries.slice(0, at), { kind: 'place', place: placeOf(scene) }, ...entries.slice(at)];
  }, made);
}

/** What changed in a scene of the version. Nothing for another shape: that would stand on every scene. */
function changeMark({ changes }: SceneStatus): SceneMark | null {
  if (changes.length === 0 || changes.includes('shape')) return null;
  return isLayoutOnly(changes) ? 'layout-changed' : 'script-changed';
}

const NEEDS_FRAMES: readonly SceneStatus['state'][] = ['no-key-frames', 'script-changed'];

/**
 * The scenes of the version in its own order, which is what plays, with places for those of the script it does not
 * have. `script` null, or a version that does not say which scenes it has: the version alone.
 */
export function reviewScenes(script: ScriptNow | null, { version, project, view }: Pick<LoadedBoard, 'version' | 'project' | 'view'>): ReviewScenes {
  if (script === null || scenesOfVersion(version, project) === null) return { entries: plainEntries(view), toCreate: [] };
  // The marks of the author change no place.
  const states = sceneStates(script, { version, project }, { notes: [], approvals: [] });
  const removed = new Set(states.removed.map(({ answerSceneId }) => answerSceneId));
  const made = view.scenes.map((scene): BandEntry => {
    const status = states.scenes.find((one) => one.made?.answerSceneId === scene.sceneId);
    const mark = status !== undefined ? changeMark(status) : removed.has(scene.sceneId) ? 'removed' : null;
    return { kind: 'scene', scene, mark, scriptSceneId: status?.sceneId ?? null };
  });
  return {
    entries: withPlaces(made, script.scenes, states.scenes),
    toCreate: states.scenes.filter(({ state }) => NEEDS_FRAMES.includes(state)).map(({ sceneId }) => sceneId),
  };
}
