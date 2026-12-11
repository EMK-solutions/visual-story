import { isStrokeContent } from '../kinds';
import type { Camera, ElementState } from '../types';
import type { Box } from './arrange';
import { currentCamera, isVisible, requireElement, type StoryDraft } from './builder';
import { assertDistinct } from './common';
import { linkId } from './explain';
import { BAND_GAP, overlaps } from './free-space';
import { assertBody, bodyIds, placeBody, type PlacedBody } from './place-layouts';
import { freeArea, placeTitle, regionAreas } from './place-regions';
import { itemSpec, nameOf, type ItemSpec } from './place-size';
import type { OthersRule, PlaceBody, PlacePicture, PlaceStep, PlaceTitle } from './place-types';

/** Opacity of the elements a picture keeps in the background. */
export const DIM_OPACITY = 0.3;
/** Boxes closer than this are the same box, in design pixels. */
const SAME_BOX = 0.01;

/** The whole picture computed, and how it differs from what is on screen now. */
export interface PicturePlan {
  camera: Camera;
  /** The final box of every listed element. */
  boxes: Record<string, ElementState>;
  title: string[];
  main: string | undefined;
  items: string[];
  /** Listed elements that are on screen now. */
  kept: string[];
  /** Title items and `main` that are not on screen yet. They enter without a line of their own. */
  entering: string[];
  /** New body items in reveal order: each is worth a beat. */
  units: string[];
  /** Unlisted elements that leave. */
  leaving: string[];
  /** Unlisted elements that stay put, at the opacity `others` gives them. */
  staying: Record<string, ElementState>;
  /** Kept elements whose box changes. */
  moved: string[];
  /** Elements that only get dimmer or brighter. */
  faded: string[];
  /** Lines the picture shows, from element to element. */
  links: PlacedBody['links'];
}

export function planPicture(draft: StoryDraft, step: PlaceStep): PicturePlan {
  const { title, body } = step.picture;
  assertPicture(draft, step.picture);
  const { main, items } = body ? bodyIds(body) : { main: undefined, items: [] };
  const titleIds = title?.items ?? [];
  const listed = [...titleIds, ...(main ? [main] : []), ...items];
  assertListed(draft, listed);
  const camera = currentCamera(draft);
  const others = othersInView(draft, camera, listed);
  const rule = step.others ?? 'leave';
  const staying = rule === 'leave' ? {} : stayingStates(draft, others, rule);
  const placed = placeRegions(draft, step.picture, camera, staying);
  const kept = listed.filter((id) => isVisible(draft.current, id));
  const isNew = (id: string): boolean => !kept.includes(id);
  const now = draft.current?.states ?? {};
  return {
    camera,
    boxes: placed.boxes,
    title: titleIds,
    main,
    items,
    kept,
    entering: [...titleIds, ...(main ? [main] : [])].filter(isNew),
    units: items.filter(isNew),
    leaving: rule === 'leave' ? others : [],
    staying,
    moved: kept.filter((id) => !sameBox(now[id], placed.boxes[id])),
    faded: [...kept, ...Object.keys(staying)].filter((id) => now[id]?.opacity !== (placed.boxes[id] ?? staying[id])?.opacity),
    links: placed.links,
  };
}

/** What the verb does not do yet, and pictures with nothing in them. */
function assertPicture(draft: StoryDraft, picture: PlacePicture): void {
  if (!picture.title && !picture.body) throw new Error('"place" needs a "title" or a "body" in its "picture"');
  if (picture.as && Object.keys(picture.as).length > 0) throw new Error('"place": "as" is not supported yet');
  if (picture.body?.inside && Object.keys(picture.body.inside).length > 0) throw new Error('"place": "inside" is not supported yet');
  if (picture.body) assertBody(picture.body);
}

function assertListed(draft: StoryDraft, listed: readonly string[]): void {
  assertDistinct(listed, 'place');
  for (const id of listed) {
    if (isStrokeContent(requireElement(draft, id).content)) throw new Error(`"place": "${id}" is a line; lines follow the elements they connect, so do not list it`);
  }
}

/** Visible elements the picture does not list: top-level or out of their composite, not a line, and reaching into the view. */
function othersInView(draft: StoryDraft, camera: Camera, listed: readonly string[]): string[] {
  const known = new Set(listed);
  return Object.entries(draft.current?.states ?? {}).flatMap(([id, box]) => {
    if (!isVisible(draft.current, id) || !overlaps(box, camera)) return [];
    const isLine = isStrokeContent(requireElement(draft, id).content);
    return isLine || lineage(draft, id).some((ancestor) => known.has(ancestor)) ? [] : [id];
  });
}

/** An element and its ancestors. */
function lineage(draft: StoryDraft, id: string): string[] {
  const parent = requireElement(draft, id).parentId;
  return parent == null ? [id] : [id, ...lineage(draft, parent)];
}

function stayingStates(draft: StoryDraft, ids: readonly string[], rule: Exclude<OthersRule, 'leave'>): Record<string, ElementState> {
  const opacity = rule === 'dim' ? DIM_OPACITY : 1;
  return Object.fromEntries(ids.map((id) => [id, { ...(draft.current?.states[id] as ElementState), opacity }]));
}

/** Boxes of the title and the body, each in its area or in the room left beside the elements that stay. */
function placeRegions(draft: StoryDraft, picture: PlacePicture, camera: Camera, staying: Readonly<Record<string, ElementState>>): PlacedBody {
  const { title, body } = picture;
  const unit = camera.width / draft.frame.designWidth;
  const areas = regionAreas(camera, title !== undefined);
  const titleBoxes = title ? placeTitle(title, areaBeside(draft, areas.title, camera, staying), titleSpecs(draft, title, unit), unit) : {};
  if (!body) return { boxes: titleBoxes, links: [] };
  const placed = placeBody(body, areaBeside(draft, areas.body, camera, staying), bodySpecs(draft, body, unit), unit);
  return { boxes: { ...titleBoxes, ...placed.boxes }, links: placed.links };
}

function areaBeside(draft: StoryDraft, area: Box, camera: Camera, staying: Readonly<Record<string, ElementState>>): Box {
  const free = freeArea(area, Object.values(staying), camera.height * BAND_GAP);
  if (free) return free;
  const [inTheWay = ''] = Object.keys(staying).filter((id) => overlaps(staying[id] as ElementState, area));
  throw new Error(`"place": no room beside "${nameOf(draft, inTheWay)}"; list it in the picture, or let the others leave`);
}

function bodySpecs(draft: StoryDraft, body: PlaceBody, unit: number): Record<string, ItemSpec> {
  const { main, items } = bodyIds(body);
  return Object.fromEntries([...(main ? [main] : []), ...items].map((id) => [id, itemSpec(draft, id, 'whole', unit)]));
}

/** A title item on screen starts from its box now, so it looks the same from picture to picture. A new one starts from its natural size. */
function titleSpecs(draft: StoryDraft, title: PlaceTitle, unit: number): Record<string, ItemSpec> {
  return Object.fromEntries(
    title.items.map((id) => {
      const spec = itemSpec(draft, id, 'whole', unit);
      const now = isVisible(draft.current, id) ? draft.current?.states[id] : undefined;
      const by = title.scale ?? Math.max(1, spec.min);
      const size = now ? { width: now.width, height: now.height } : { width: spec.size.width * by, height: spec.size.height * by };
      return [id, { ...spec, size, min: (spec.min * spec.size.height) / size.height }];
    }),
  );
}

function sameBox(a: Box | undefined, b: Box | undefined): boolean {
  if (!a || !b) return a === b;
  return (['x', 'y', 'width', 'height'] as const).every((side) => Math.abs(a[side] - b[side]) < SAME_BOX);
}

/**
 * The engine's own lines that must not show in this picture: every one it does not
 * ask for, except a line between two elements that stay put.
 */
export function unwantedLinks(draft: StoryDraft, plan: PicturePlan): string[] {
  const wanted = new Set(plan.links.map(([from, to]) => linkId(from, to)));
  return draft.elements.flatMap(({ id, content }) => {
    if (content.kind !== 'connector' || id !== linkId(content.fromId, content.toId) || wanted.has(id)) return [];
    return plan.staying[content.fromId] && plan.staying[content.toId] && !draft.held.has(id) ? [] : [id];
  });
}
