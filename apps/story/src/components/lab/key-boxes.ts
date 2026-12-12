import type { Project } from '@visual-flow/story-core';

/** The boxes and the camera of one key snapshot, rounded. Stored with a run, so a later engine can be compared with the one that drew it. */
export interface KeyBoxes {
  title: string;
  /** Element id → x, y, width, height on the canvas. */
  boxes: Record<string, [number, number, number, number]>;
  camera: [number, number, number] | null;
}

const VISIBLE = 0.01;

export function keyBoxes(project: Project): KeyBoxes[] {
  return project.story.snapshots
    .filter((snapshot) => (snapshot.kind ?? 'key') === 'key')
    .map(({ id, title, states, camera }) => ({
      title: title || id,
      boxes: Object.fromEntries(
        Object.entries(states)
          .filter(([, state]) => state.opacity > VISIBLE)
          .map(([element, { x, y, width, height }]) => [element, [Math.round(x), Math.round(y), Math.round(width), Math.round(height)]] as const),
      ) as KeyBoxes['boxes'],
      camera: camera ? [Math.round(camera.x), Math.round(camera.y), Math.round(camera.width)] : null,
    }));
}

/** The titles of the key snapshots that look different now. */
export function changedKeys(before: readonly KeyBoxes[], after: readonly KeyBoxes[]): string[] {
  const changed = after.filter((key, index) => JSON.stringify(sorted(before[index])) !== JSON.stringify(sorted(key))).map(({ title }) => title);
  return before.length === after.length ? changed : [...changed, '(number of key snapshots)'];
}

const sorted = (key: KeyBoxes | undefined): unknown => key && [Object.entries(key.boxes).sort(([a], [b]) => a.localeCompare(b)), key.camera];
