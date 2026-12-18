import { keySnapshotGroups, stopTime, storylineOutline, type Project } from '@visual-flow/story-core';
import type { Still } from '@/components/lab/gallery/StillLightbox';

/** The key snapshots of a story as stills: `${scene}.${frame} ${title}`, at their stop time. */
export function keyStillsOf(project: Project): Still[] {
  return storylineOutline(project).scenes.flatMap((scene, sceneIndex) =>
    keySnapshotGroups(scene).map((group, frameIndex) => ({
      id: group.key.beatId,
      label: `${sceneIndex + 1}.${frameIndex + 1} ${group.key.title}`,
      time: stopTime(group.key),
    })),
  );
}
