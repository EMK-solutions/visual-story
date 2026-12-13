import { getMap, lettersBox, regionInk, splitRegionRef, stageLook, type Element, type ElementState, type Project, type RegionInk } from '@visual-flow/story-core';
import { isOnRegion, outlinesOf } from '@visual-flow/story-maps';
import { outlineDetail } from './use-map-outlines';
import { moveShare, stillZoom, type SeenStill } from './map-view';

/** Where the letters of a label are looked up, as shares of their box. */
const ACROSS = [0, 0.25, 0.5, 0.75, 1];
const DOWN = [0, 0.5, 1];

/** The country a label lies on at a still, by label. Stills don't change, so it is found once. */
const landUnder = new WeakMap<SeenStill['snapshot'], Map<string, string | undefined>>();

/** The region of the story on whose land all letters of a label lie. */
function regionUnder(project: Project, label: Element, map: Element, still: SeenStill): string | undefined {
  const known = landUnder.get(still.snapshot) ?? new Map<string, string | undefined>();
  landUnder.set(still.snapshot, known);
  if (known.has(label.id)) return known.get(label.id);
  const found = findRegion(project, still.world[label.id], map, still.world[map.id]);
  known.set(label.id, found);
  return found;
}

function findRegion(project: Project, box: ElementState | undefined, map: Element, whole: ElementState | undefined): string | undefined {
  const { elements } = project.story;
  const index = map.content.kind === 'map' ? getMap(map.content.map) : undefined;
  const outlines = index && outlinesOf(index.id, outlineDetail(project, index.id));
  if (!box || !whole || !index || !outlines) return undefined;
  const letters = lettersBox(box);
  const [across, down] = [index.width / whole.width, index.height / whole.height];
  const points = ACROSS.flatMap((x) => DOWN.map((y) => ({ x: (letters.x + x * letters.width - whole.x) * across, y: (letters.y + y * letters.height - whole.y) * down })));
  return elements.find(({ parentId, content }) => {
    const code = parentId === map.id && content.kind === 'region' ? splitRegionRef(content.region)?.code : undefined;
    return code !== undefined && points.every((point) => isOnRegion(outlines, code, point));
  })?.id;
}

/**
 * The ink of a marker's label on a light stage: as that of the country's own name where it lies
 * on a lit country in a strong colour, and undefined anywhere else. In a zoom it changes
 * along with the camera, as the land gets large enough for the label (`labelsFitNow`).
 */
export function markerInk(project: Project, label: Element, map: Element, stills: readonly SeenStill[], now: { zoom: number; boxes: Readonly<Record<string, { highlight?: number }>> }): RegionInk | undefined {
  if (stageLook(project) === 'dark') return undefined;
  const under = stills.map((still) => regionUnder(project, label, map, still));
  const regionId = under.at(-1) ?? under[0];
  if (regionId === undefined) return undefined;
  const [from = 1, to = from] = stills.flatMap((still) => stillZoom(project.frame, still, map.id) ?? []);
  const [before, after] = [under[0], under.at(-1)].map((id) => (id === regionId ? 1 : 0)) as [number, number];
  return regionInk(project, regionId, now.boxes[regionId]?.highlight ?? 0, before + (after - before) * moveShare(from, to, now.zoom));
}
