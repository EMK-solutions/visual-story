import { resolveTimeline, withoutVoice, type JoinScene, type Project } from '@visual-flow/story-core';
import { partsInUse, type StoryVoice } from '@/lib/story-voice';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { matchScenes, scenesOfVersion } from '@/lib/version-scenes';

/** Which parts of the recordings a version plays (ADR-018): those its scenes use now, in the order of the version. Pure and client-safe. */

/**
 * How long each scene lasts without a voice: from the end of the last hold of the scenes before to the end of its own
 * last hold, so the moves into a scene count for it. A scene without a hold is not in the map.
 */
function silentLengths(project: Project): Map<string, number> {
  const ends = new Map<string, number>();
  for (const segment of resolveTimeline(withoutVoice(project)).segments) {
    if (segment.kind === 'hold') ends.set(segment.sceneId, segment.startSeconds + segment.durationSeconds);
  }
  let before = 0;
  return new Map(
    [...ends].map(([sceneId, end]) => {
      const seconds = end - before;
      before = end;
      return [sceneId, seconds];
    }),
  );
}

/** The scenes of a version as `joinVoice` takes them, in its order; null when its scenes are not known. */
export function versionVoice(version: StoryboardVersion, project: Project, scenes: readonly StoryboardScene[], voice: StoryVoice): JoinScene[] | null {
  const made = scenesOfVersion(version, project);
  if (made === null) return null;
  const { bySceneId } = matchScenes(scenes, made, version.input.script.segments);
  const matched = new Map([...bySceneId].map(([sceneId, { answerSceneId }]) => [answerSceneId, sceneId]));
  /** The document's scene of each scene of the project, also one that the script no longer has. */
  const documentScenes = new Map(made.map(({ answerSceneId, sceneId }) => [answerSceneId, sceneId ?? matched.get(answerSceneId)]));
  const silent = silentLengths(project);
  return project.story.sceneIds.map((id) => {
    const sceneId = documentScenes.get(id);
    return { parts: sceneId === undefined ? [] : partsInUse(voice, sceneId), silentSeconds: silent.get(id) ?? 0 };
  });
}
