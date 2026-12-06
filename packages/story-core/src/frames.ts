import type { Snapshot, Story } from './types';

/** Direct sub-frames of a parent still, in story snapshot order. */
export function subframesOf(story: Story, parentSnapshotId: string): Snapshot[] {
  return story.snapshots.filter((snapshot) => snapshot.parentSnapshotId === parentSnapshotId);
}

/**
 * Parent links must name a real frame and must not cycle.
 * Called when a timeline is resolved so a bad outline fails before playback.
 */
export function assertFrameParents(story: Story): void {
  const byId = new Map(story.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  for (const snapshot of story.snapshots) {
    const parentId = snapshot.parentSnapshotId;
    if (parentId === undefined) continue;
    if (!byId.has(parentId)) {
      throw new Error(`Frame "${snapshot.id}" names unknown parent "${parentId}"`);
    }
    if (parentId === snapshot.id) {
      throw new Error(`Frame "${snapshot.id}" cannot be its own parent`);
    }
    const seen = new Set<string>();
    let current: string | undefined = snapshot.id;
    while (current) {
      if (seen.has(current)) {
        throw new Error(`Frame parent cycle includes "${snapshot.id}"`);
      }
      seen.add(current);
      current = byId.get(current)?.parentSnapshotId;
    }
  }
}
