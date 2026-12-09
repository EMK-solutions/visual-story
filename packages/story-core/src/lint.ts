import { cameraOrFrame } from './camera';
import { resolveWorldStates } from './nesting';
import type { Camera, ElementState, Project } from './types';

/** An end counts as on screen when its centre is inside the camera window. */
function centreInside(box: ElementState, camera: Camera): boolean {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  return x >= camera.x && x <= camera.x + camera.width && y >= camera.y && y <= camera.y + camera.height;
}

/**
 * Design rule: a still never shows a line that leads off screen. A connector
 * drawn on a still must have both ends inside the camera window, or neither.
 * The script builder never draws such a line; this checks hand-made projects.
 * Returns one message per still and connector that breaks the rule.
 */
export function offFrameConnectors(project: Project): string[] {
  const { elements, snapshots } = project.story;
  const connectors = elements.filter((element) => element.content.kind === 'connector');
  if (connectors.length === 0) return [];
  const issues: string[] = [];
  for (const snapshot of snapshots) {
    const world = resolveWorldStates(elements, snapshot.states);
    const camera = cameraOrFrame(project.frame, snapshot.camera);
    for (const connector of connectors) {
      if (connector.content.kind !== 'connector' || (snapshot.states[connector.id]?.draw ?? 0) <= 0) continue;
      const from = world[connector.content.fromId];
      const to = world[connector.content.toId];
      if (!from || !to || from.opacity <= 0 || to.opacity <= 0) continue;
      const fromIn = centreInside(from, camera);
      const toIn = centreInside(to, camera);
      if (fromIn === toIn) continue;
      const outside = fromIn ? connector.content.toId : connector.content.fromId;
      issues.push(`snapshot "${snapshot.id}": line "${connector.id}" leads to "${outside}", which is outside the frame`);
    }
  }
  return issues;
}
