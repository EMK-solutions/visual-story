import type { Snapshot } from '@visual-flow/story-core';

/** One top-level area of a key frame, for the inspector: what kind of area it is, how much of the view it takes, what it holds. */
export interface FrameAreaRow {
  name: string;
  /** The area type: header, nav, main, section, aside or footer. */
  role: string;
  /** Share of the view's surface, 0 to 100, rounded. */
  share: number;
  /** Elements placed in it, its nested areas' included. */
  items: number;
  /** Its nested areas as "name (role)", in written order. */
  inner: string[];
}

type StoredArea = NonNullable<Snapshot['areas']>[number];

/** The areas nested in `name`, however deep. */
function descendants(areas: readonly StoredArea[], name: string): StoredArea[] {
  const children = areas.filter((area) => area.parent === name);
  return children.flatMap((child) => [child, ...descendants(areas, child.name)]);
}

/**
 * The top-level areas of a picture of spec v3, read from the areas the engine measured and stored on the snapshot.
 * Empty for a picture without areas (free boxes, layouts, older stories).
 */
export function frameAreaRows(snapshot: Snapshot, view: { width: number; height: number }): FrameAreaRow[] {
  const areas = snapshot.areas ?? [];
  const surface = view.width * view.height;
  return areas
    .filter((area) => area.level === 1)
    .map((area) => {
      const nested = descendants(areas, area.name);
      const ids = new Set([area, ...nested].flatMap((each) => each.ids ?? []));
      return {
        name: area.name,
        role: area.role,
        share: surface > 0 ? Math.round(((area.box.width * area.box.height) / surface) * 100) : 0,
        items: ids.size,
        inner: nested.map((each) => (each.name === each.role ? each.name : `${each.name} (${each.role})`)),
      };
    });
}

/** "header ×1, main ×1": how many top-level areas of each type a picture has, in the order they first appear. */
export function areaTypesLine(rows: readonly FrameAreaRow[]): string {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.role, (counts.get(row.role) ?? 0) + 1);
  return [...counts].map(([role, count]) => (count > 1 ? `${role} ×${count}` : role)).join(', ');
}
