import { readVersion, type VersionRead } from '@/lib/server/storyboards';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { sceneStates } from '@/lib/version-scenes';
import { versionKind } from '@/lib/version-kind';

/** The scenes whose script changed after a version was made: the version holds their earlier one, also after an update. */

/** Nothing when the version holds the script as it is. `doc`: that of the version's variant. */
export function scriptBehind(doc: StoryboardDoc, { version, project }: Pick<VersionRead, 'version' | 'project'>): object {
  if (project === null) return {};
  const states = sceneStates({ scenes: doc.scenes, format: doc.settings.format }, { version, project }, doc).scenes;
  const scenes = states
    .filter(({ state }) => state === 'script-changed')
    .map(({ sceneId, changes }) => ({ sceneId, title: doc.scenes.find(({ id }) => id === sceneId)?.title ?? '', changed: changes }));
  if (scenes.length === 0) return {};
  const mode = versionKind(version) === 'animated' ? 'animated' : 'key-frames';
  const next = `Version ${version.id} holds the earlier script of these scenes, and an update keeps it. To get the new one in, draw them anew: mode ${mode}, their ids as sceneIds, baseVersionId ${version.id}.`;
  return { scriptChanged: { scenes, next } };
}

/** The same for a version that was just kept. Never throws: the run has ended, and its answer must reach the harness. */
export async function scriptBehindOf(doc: StoryboardDoc, versionId: string): Promise<object> {
  try {
    const read = await readVersion(doc.id, versionId);
    return read === null ? {} : scriptBehind(doc, read);
  } catch (error) {
    console.error('mcp: the script changes of a version could not be read', error);
    return {};
  }
}
