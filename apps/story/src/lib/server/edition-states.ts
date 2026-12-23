import type { EditionState, EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { sceneStates, scenesOfVersion } from '@/lib/version-scenes';
import { readEditions, readVersion } from './storyboards';

/** The scenes to make and those of the key frames that the script no longer has; null: not known. */
async function outdatedOf(doc: StoryboardDoc, { isArchived, keyFramesId }: EditionSummary): Promise<number | null> {
  const version = doc.versions.find(({ id }) => id === keyFramesId);
  if (isArchived || version === undefined) return null;
  const project = (await readVersion(doc.id, version.id))?.project ?? null;
  if (project === null || scenesOfVersion(version, project) === null) return null;
  const { scenes, removed } = sceneStates({ scenes: doc.scenes, format: doc.settings.format }, { version, project }, doc);
  return scenes.filter(({ state }) => state === 'no-key-frames' || state === 'script-changed').length + removed.length;
}

/**
 * How each variant stands against the script as it is now (SV P4). Reads the projects of the variants, so it is asked
 * for only when somebody looks. A variant whose files cannot be read is not known; the others still are.
 */
export async function editionStates(id: string): Promise<EditionState[] | null> {
  const views = await readEditions(id);
  if (views === null) return null;
  return Promise.all(views.map(async ({ doc, summary }): Promise<EditionState> => ({ ...summary, outdated: await outdatedOf(doc, summary).catch(() => null) })));
}
