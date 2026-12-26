import type { EditionState, EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { isLookNew } from '@/lib/version-look';
import { sceneStates, scenesOfVersion } from '@/lib/version-scenes';
import { readEditions, readVersion } from './storyboards';

type Standing = Pick<EditionState, 'outdated' | 'isLookNew'>;
const UNKNOWN: Standing = { outdated: null, isLookNew: null };

/** The scenes to make and those of the key frames that the script no longer has, and whether the look changed since. */
async function standingOf(doc: StoryboardDoc, { isArchived, keyFramesId }: EditionSummary): Promise<Standing> {
  const version = doc.versions.find(({ id }) => id === keyFramesId);
  if (isArchived || version === undefined) return UNKNOWN;
  const read = await readVersion(doc.id, version.id);
  const project = read?.project ?? null;
  if (read === null || project === null) return UNKNOWN;
  const look = isLookNew(doc.settings, { version, project, answer: read.answer });
  if (scenesOfVersion(version, project) === null) return { outdated: null, isLookNew: look };
  const { scenes, removed } = sceneStates({ scenes: doc.scenes, format: doc.settings.format }, { version, project }, doc);
  return { outdated: scenes.filter(({ state }) => state === 'no-key-frames' || state === 'script-changed').length + removed.length, isLookNew: look };
}

/**
 * How each variant stands against the script and the look as they are now (SV P4, ADR-017). Reads the projects of the
 * variants, so it is asked for only when somebody looks. A variant whose files cannot be read is not known; the others still are.
 */
export async function editionStates(id: string): Promise<EditionState[] | null> {
  const views = await readEditions(id);
  if (views === null) return null;
  return Promise.all(views.map(async ({ doc, summary }): Promise<EditionState> => ({ ...summary, ...(await standingOf(doc, summary).catch(() => UNKNOWN)) })));
}
