import type { Project } from '@visual-flow/story-core';
import type { EditionSummary } from '@/lib/story-editions';
import { scenesOfVersion } from '@/lib/version-scenes';
import { sceneLabel } from './create-outcome';
import { activeEditions } from './edition-words';
import type { CompareSide } from './storyboard-compare';
import { sheetOfVersion, storyboardView, type SceneView } from './storyboard-view';

/** Two variants of a story side by side: which scene of one is which of the other. Pure. */

export interface VariantScene {
  key: string;
  /** 'Scene 2 · On the road', by the right side; by the left one for a scene only that has. */
  label: string;
  left: SceneView | null;
  right: SceneView | null;
}

/** A variant with key frames to compare with. */
export type ComparedEdition = Pick<EditionSummary, 'id' | 'name' | 'keyFramesName'> & { keyFramesId: string };

/** The other variants that have key frames. */
export function comparableEditions(editions: readonly EditionSummary[], editionId: string): ComparedEdition[] {
  return activeEditions(editions).flatMap(({ id, name, keyFramesId, keyFramesName }) => (id === editionId || keyFramesId === null ? [] : [{ id, name, keyFramesId, ...(keyFramesName === undefined ? {} : { keyFramesName }) }]));
}

/** A scene with the document's scene it was made from (null: the version does not say it) and its words. */
interface MadeScene {
  scene: SceneView;
  documentId: string | null;
  words: string;
}

function madeScenes({ version, project, answer }: CompareSide): MadeScene[] {
  const made = scenesOfVersion(version, project) ?? [];
  const { segments } = version.input.script;
  return scenesOf(project, answer).map((scene) => {
    const from = made.find(({ answerSceneId }) => answerSceneId === scene.sceneId);
    return { scene, documentId: from?.sceneId ?? null, words: from === undefined ? '' : segments.slice(from.first - 1, from.last).join('\n') };
  });
}

const scenesOf = (project: Project, answer: string | null): SceneView[] => storyboardView(project, sheetOfVersion(project, answer)).scenes;

/** The left scene for each right one, each given once: by the document's scene, then by the same words. Ids in the answers say nothing: each variant was written for itself. */
function pairsOf(left: readonly MadeScene[], right: readonly MadeScene[]): ReadonlyMap<MadeScene, MadeScene> {
  const rules: ((a: MadeScene, b: MadeScene) => boolean)[] = [(a, b) => a.documentId !== null && a.documentId === b.documentId, (a, b) => a.words !== '' && a.words === b.words];
  return rules.reduce<ReadonlyMap<MadeScene, MadeScene>>((pairs, fits) => {
    const next = new Map(pairs);
    const given = new Set(pairs.values());
    for (const after of right) {
      const before = next.has(after) ? undefined : left.find((one) => !given.has(one) && fits(one, after));
      if (before === undefined) continue;
      next.set(after, before);
      given.add(before);
    }
    return next;
  }, new Map());
}

/** The scenes in the order of the right side; one that only the left side has stands after the scene before it there. */
export function compareVariants(left: CompareSide, right: CompareSide): VariantScene[] {
  const [before, after] = [madeScenes(left), madeScenes(right)];
  const pairs = pairsOf(before, after);
  const labelOf = ({ number, title }: SceneView): string => sceneLabel(number, title);
  const shown = after.map(({ scene }, index): VariantScene => {
    const made = after[index];
    return { key: scene.sceneId, label: labelOf(scene), left: (made && pairs.get(made)?.scene) ?? null, right: scene };
  });
  return before.reduce<VariantScene[]>((list, { scene }, index) => {
    if (list.some((one) => one.left === scene)) return list;
    const previous = before[index - 1]?.scene;
    const at = previous === undefined ? 0 : list.findIndex((one) => one.left === previous) + 1;
    return [...list.slice(0, at), { key: `left-${scene.sceneId}`, label: labelOf(scene), left: scene, right: null }, ...list.slice(at)];
  }, shown);
}
