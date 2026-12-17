import { z } from 'zod';
import type { Snapshot } from '../types';
import { AREA_LIMITS, AREA_NAME, AREA_ROLES, type SnapshotArea } from './types';

/** The areas a snapshot stores (`Snapshot.areas`): measured by the engine, read by the editor, ignored by the player. */

const finite = z.number().refine(Number.isFinite, 'must be a finite number');
const nonNegative = finite.refine((value) => value >= 0, 'must not be negative');

export const snapshotAreaSchema: z.ZodType<SnapshotArea> = z.strictObject({
  name: z.string().max(AREA_LIMITS.nameLength).regex(AREA_NAME, 'is not an area name'),
  role: z.enum(AREA_ROLES),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  parent: z.string().optional(),
  box: z.strictObject({ x: finite, y: finite, width: nonNegative, height: nonNegative }),
  ids: z.array(z.string().min(1)).optional(),
});

/** What is wrong with the areas of one snapshot. */
function areaIssues(snapshotId: string, areas: readonly SnapshotArea[], elementIds: ReadonlySet<string>): string[] {
  const at = `snapshot "${snapshotId}"`;
  const issues: string[] = [];
  const byName = new Map<string, SnapshotArea>();
  for (const area of areas) {
    if (byName.has(area.name)) issues.push(`${at}: area "${area.name}" is listed twice`);
    else byName.set(area.name, area);
  }
  const parents = new Set(areas.flatMap((area) => (area.parent === undefined ? [] : [area.parent])));
  for (const area of areas) issues.push(...placeIssues(at, area, byName, parents));
  const holder = new Map<string, string>();
  for (const area of areas) {
    for (const elementId of area.ids ?? []) {
      if (!elementIds.has(elementId)) issues.push(`${at}: area "${area.name}": unknown element "${elementId}"`);
      const first = holder.get(elementId);
      if (first === undefined) holder.set(elementId, area.name);
      else if (first !== area.name) issues.push(`${at}: element "${elementId}" is in the areas "${first}" and "${area.name}"`);
    }
  }
  return issues;
}

/** Where an area lies: its parent, its level, and whether it may list elements. */
function placeIssues(at: string, area: SnapshotArea, byName: ReadonlyMap<string, SnapshotArea>, parents: ReadonlySet<string>): string[] {
  const issues: string[] = [];
  const parent = area.parent === undefined ? undefined : byName.get(area.parent);
  if (area.parent !== undefined && parent === undefined) issues.push(`${at}: area "${area.name}": unknown parent "${area.parent}"`);
  const parentLevel = parent?.level ?? 0;
  if (area.parent === undefined || parent !== undefined) {
    if (area.level !== parentLevel + 1) issues.push(`${at}: area "${area.name}": level ${area.level} does not follow its parent's ${parentLevel}`);
  }
  if (parents.has(area.name) && area.ids !== undefined) issues.push(`${at}: area "${area.name}" holds areas and cannot list elements`);
  return issues;
}

/** What is wrong with the stored areas of the snapshots. */
export function storedAreaIssues(snapshots: readonly Snapshot[], elementIds: ReadonlySet<string>): string[] {
  return snapshots.flatMap((snapshot) => (snapshot.areas === undefined ? [] : areaIssues(snapshot.id, snapshot.areas, elementIds)));
}
