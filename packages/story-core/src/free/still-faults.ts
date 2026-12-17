import type { Project, Snapshot } from '../types';

/**
 * Checks of every still of a free answer, key and interim: a camera keeps the frame's shape.
 */

/** A camera's height may differ from its width × the frame's shape by this many world units. */
const CAMERA_SHAPE_TOLERANCE = 1;

const nameOf = (snapshot: Snapshot): string => `Picture "${snapshot.title || snapshot.id}"`;

/** A camera whose height is not its width × the frame's shape (16:9: height = width × 9/16). */
export function cameraShapeFaults(project: Project): string[] {
  const shape = project.frame.designHeight / project.frame.designWidth;
  return project.story.snapshots.flatMap((snapshot) => {
    const { camera } = snapshot;
    if (camera === undefined || Math.abs(camera.height - camera.width * shape) <= CAMERA_SHAPE_TOLERANCE) return [];
    return [`${nameOf(snapshot)}: a camera keeps the frame's shape (height = width × 9/16); this one is ${camera.width} × ${camera.height}.`];
  });
}

/** The faults of every still. */
export function stillFaults(project: Project): string[] {
  return cameraShapeFaults(project);
}
