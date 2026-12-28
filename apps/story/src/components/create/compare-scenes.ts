import type { Project } from '@visual-flow/story-core';
import { shapeOfFrame } from '@/lib/story-format';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { VersionName } from '@/lib/version-names';
import { scenesOfVersion } from '@/lib/version-scenes';
import { sceneLabel } from './create-outcome';
import type { CompareGroup, CompareRow } from './storyboard-compare';
import type { SceneView } from './storyboard-view';

/** Which scene of one storyboard is which of another, and the rows of *Compare* by scene. Pure. */

export interface ScenesSide {
  version: StoryboardVersion;
  project: Project;
  scenes: readonly SceneView[];
}

/** How many scenes only the right side has, both have but made anew, and only the left side has. */
export interface SceneCounts {
  added: number;
  madeAgain: number;
  gone: number;
}

/** A scene with the document's scene it was made from; null when the version does not say it. */
interface NamedScene {
  scene: SceneView;
  documentId: string | null;
}

function namedScenes({ version, project, scenes }: ScenesSide): NamedScene[] {
  const made = scenesOfVersion(version, project) ?? [];
  return scenes.map((scene) => ({ scene, documentId: made.find(({ answerSceneId }) => answerSceneId === scene.sceneId)?.sceneId ?? null }));
}

/** Each scene of the right side with its scene on the left: by the document's scene, then, where a side does not say it, by the id in the answer. */
function pairScenes(left: readonly NamedScene[], right: readonly NamedScene[]): ReadonlyMap<SceneView, SceneView> {
  const pairs = new Map<SceneView, SceneView>();
  const given = new Set<SceneView>();
  const pairBy = (belong: (before: NamedScene, after: NamedScene) => boolean): void => {
    for (const after of right) {
      if (pairs.has(after.scene)) continue;
      const found = left.find((before) => !given.has(before.scene) && belong(before, after));
      if (found === undefined) continue;
      pairs.set(after.scene, found.scene);
      given.add(found.scene);
    }
  };
  pairBy((before, after) => before.documentId !== null && before.documentId === after.documentId);
  pairBy((before, after) => (before.documentId === null || after.documentId === null) && before.scene.sceneId === after.scene.sceneId);
  return pairs;
}

/** In both, but with another id in the answer, or without a common key frame. */
function isMadeAgain(before: SceneView, after: SceneView): boolean {
  return before.sceneId !== after.sceneId || !after.frames.some(({ snapshotId }) => before.frames.some((frame) => frame.snapshotId === snapshotId));
}

const labelOf = ({ number, title }: SceneView): string => sceneLabel(number, title);

/** A group with what it is and its scene on the left, by which the gone ones find their place. */
interface Placed {
  kind: 'both' | 'added' | 'madeAgain' | 'gone';
  before: SceneView | undefined;
  group: CompareGroup;
}

/**
 * The rows by scene, in the order of the right side; a scene that is gone stands after the scene before it on the left
 * side. In a group: the frames of the right side in order, then those that are gone. A frame that moved to another scene
 * stands in its scene on the right.
 */
export function compareScenes(left: ScenesSide, right: ScenesSide, rows: readonly CompareRow[], nameOf: VersionName = (versionId) => versionId): { groups: CompareGroup[]; counts: SceneCounts } {
  const pairs = pairScenes(namedScenes(left), namedScenes(right));
  const rowOf = new Map(rows.map((row) => [row.frameId, row]));
  const rowsOf = (scene: SceneView): CompareRow[] => scene.frames.flatMap(({ snapshotId }) => rowOf.get(snapshotId) ?? []);
  const goneOf = (scene: SceneView | undefined): CompareRow[] => (scene === undefined ? [] : rowsOf(scene).filter(({ change }) => change === 'gone'));
  // Key frames cannot change their shape: in another one every scene was made again, whatever its ids are.
  const isReshaped = shapeOfFrame(left.project.frame) !== shapeOfFrame(right.project.frame);
  const words: Record<Placed['kind'], string | null> = { both: null, added: 'New scene', madeAgain: 'Made again', gone: `Not in ${nameOf(right.version.id)}` };

  const shown = right.scenes.map((scene): Placed => {
    const before = pairs.get(scene);
    const kind = before === undefined ? 'added' : isReshaped || isMadeAgain(before, scene) ? 'madeAgain' : 'both';
    return { kind, before, group: { key: scene.sceneId, label: labelOf(scene), words: words[kind], rows: [...rowsOf(scene), ...goneOf(before)] } };
  });
  const placed = left.scenes.reduce<Placed[]>((list, scene, index) => {
    if (list.some(({ before }) => before === scene)) return list;
    const at = index === 0 ? 0 : list.findIndex(({ before }) => before === left.scenes[index - 1]) + 1;
    const gone: Placed = { kind: 'gone', before: scene, group: { key: `gone-${scene.sceneId}`, label: labelOf(scene), words: words.gone, rows: goneOf(scene) } };
    return [...list.slice(0, at), gone, ...list.slice(at)];
  }, shown);

  const count = (kind: Placed['kind']): number => placed.filter((one) => one.kind === kind).length;
  return { groups: placed.map(({ group }) => group), counts: { added: count('added'), madeAgain: count('madeAgain'), gone: count('gone') } };
}
