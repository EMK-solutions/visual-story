import type { StoryboardDoc, StoryboardScene } from '@/lib/storyboard-doc';
import { keyFramesVersion } from '@/lib/story-editions';
import { sceneStates, scenesOfVersion, type SceneStatus } from '@/lib/version-scenes';
import { readVersion } from '@/lib/server/storyboards';

/** The characters of `shows` and `speech` that one answer holds: harnesses cut long answers off. With the ids and the JSON around the texts an answer stays near 30,000. */
export const SCENE_PAGE_CHARS = 24_000;

/** The scenes from position `from` (counts from 1) that fit in one answer, at least one; `next`: the position to go on with, null at the end. */
export function scenePage(scenes: readonly StoryboardScene[], from: number): { scenes: StoryboardScene[]; next: number | null } {
  const page: StoryboardScene[] = [];
  let chars = 0;
  for (const scene of scenes.slice(from - 1)) {
    chars += scene.shows.length + scene.speech.length;
    if (page.length > 0 && chars > SCENE_PAGE_CHARS) break;
    page.push(scene);
  }
  const next = from + page.length;
  return { scenes: page, next: next <= scenes.length ? next : null };
}

/** How each scene stands against the current key frames; null: not known, because their files cannot be read. */
export async function sceneStanding(doc: StoryboardDoc): Promise<readonly SceneStatus[] | null> {
  const script = { scenes: doc.scenes, format: doc.settings.format };
  const version = keyFramesVersion(doc.versions, doc.currentVersionId);
  if (version === null) return sceneStates(script, null, doc).scenes;
  const read = await readVersion(doc.id, version.id).catch(() => null);
  const project = read?.project ?? null;
  if (project === null || scenesOfVersion(version, project) === null) return null;
  return sceneStates(script, { version, project }, doc).scenes;
}
