import { isStrokeContent } from '../kinds';
import { BACKDROPS } from '../lint';
import { resolveWorldStates } from '../nesting';
import { cameraOrFrame } from '../camera';
import type { Camera, Element, ElementState } from '../types';
import type { Box, Size } from './arrange';
import { currentCamera, fullStates, isVisible, requireElement, type StoryDraft } from './builder';
import { lineage } from './carry';
import { displayName, splitLines, textFont } from './children';
import { assertDistinct } from './common';
import { isEngineLink, linkId } from './explain';
import { boxWithLabels, isInCorner } from './map-corner';
import { levelsOver } from '../maps/stack';
import { seenBoxes } from '../maps/tilt';
import { mapsShown } from './map-return';
import { mapInHalf, mapToMove, shownPart, type MapSide } from './map-side';
import { BAND_GAP, isOnScreen, overlaps } from './free-space';
import { lineEms } from './letters';
import { boxAroundPart, fadingParts, isComingApart, insideChildren, isGrowingBack, isPart, leavingChildren, pictureForms, pictureRooms, shownId, type FormChange } from './place-forms';
import { crossingParts, laterChildren, reshapedInPlace, shiftedParts, swappingElements, withShapes } from './place-shapes';
import { LEADS } from './place-lead';
import { LAYOUT_GEOMETRY } from './geometry';
import type { PlacedBody } from './geometry/types';
import { assertBody, bodyIds, isTextAlone, placeBody } from './place-layouts';
import { freeArea, grownBand, placeTitle, regionAreas } from './place-regions';
import { ALONE_GROWTH, LIST_TEXT, TITLE_LABEL, itemSpec, type ItemSpec } from './place-size';
import { assertDimmed, assertQuiet, dimOpacity, silentIds, silentLeads, withDimmed } from './place-silent';
import { descendants } from './regroup';
import type { OthersRule, PlaceBody, PlacePicture, PlaceStep, PlaceTitle } from './place-types';
import { beatsPerUnit, type Arrival } from './reveal-beats';

/** Boxes closer than this are the same box, in design pixels. */
const SAME_BOX = 0.01;

/**
 * The whole picture computed, and how it differs from what is on screen now. The ids
 * are those that show: an element listed as its icon appears here as that icon.
 */
export interface PicturePlan {
  camera: Camera;
  /** The final box of everything the picture lists. */
  boxes: Record<string, ElementState>;
  /** The id that shows a listed element → the element. */
  elementOf: Readonly<Record<string, string>>;
  title: string[];
  main: string | undefined;
  items: string[];
  /** Listed elements that are on screen now. */
  kept: string[];
  /** Title items, `main` and silent elements that are not on screen yet and come before the body items. They enter without a line of their own. */
  entering: string[];
  /** What each body item brings in, in reveal order, `main` first. */
  arrivals: Arrival[];
  /** The same in one list: each new body item, and each child that appears in a body item, right after it. */
  units: string[];
  /** The children among `units`. They wait, hidden in their place, until their beat. */
  children: string[];
  /** Headers and divider: listed, and never spoken about. */
  silent: string[];
  /** New body item, or child of one → the new silent elements that enter with it. */
  leads: Readonly<Record<string, readonly string[]>>;
  /** Children of kept groups that leave. */
  outgoing: string[];
  /** What stays in a kept group and gets another place in it, when the picture sizes its groups itself (`room`, `shapes`). */
  shifted: string[];
  /** What stays in a kept group but would pass over its neighbours on the way, and with a `pace` an element that would pass through another: it fades where it is, and appears in its new place. With its parts. */
  crossing: string[];
  /** The elements with their shapes from this picture on. */
  elements: readonly Element[];
  /** What no group lays out from this picture on. */
  gone: ReadonlySet<string>;
  /** The room of every group from this picture on. */
  rooms: StoryDraft['rooms'];
  /** New elements that still stand outside the view. They vanish there and enter at their place, so nothing flies in from afar. */
  outside: string[];
  /** The states those leave behind outside the view: their own, and those of their loose parts. */
  behind: string[];
  /** Unlisted elements that leave. */
  leaving: string[];
  /** Unlisted elements that stay put, at the opacity `others` gives them. */
  staying: Record<string, ElementState>;
  /** Parts that fade in a still of their own before anything moves, because only one part of their element is kept. */
  fading: string[];
  /** The parts kept from those elements. They leave their element in that still. */
  detaching: string[];
  /** Parts that go back into their element, which shows whole again. */
  returning: string[];
  /** Where the elements that show whole again start: hidden, around the part that showed. */
  growing: Record<string, ElementState>;
  /** Kept elements whose box changes. */
  moved: string[];
  /** Elements that only get dimmer or brighter. */
  faded: string[];
  /** Lines the picture shows, from element to element. */
  links: PlacedBody['links'];
  /** The sizes a larger title would have had (`StoryDraft.ordinary`). */
  ordinary: StoryDraft['ordinary'];
}

export function planPicture(draft: StoryDraft, step: PlaceStep): PicturePlan {
  const { title, body } = step.picture;
  assertPicture(step.picture);
  const { main, items } = body ? bodyIds(body) : { main: undefined, items: [] };
  const first = [...(title?.items ?? []), ...(main ? [main] : [])];
  const silent = body ? silentIds(body) : [];
  const listed = [...first, ...items, ...silent];
  assertDimmed(step.picture.dimmed ?? [], listed);
  const inside = insideChildren(draft, body?.inside ?? {}, main ? [main, ...items] : items);
  const children = Object.values(inside).flat();
  const quiet = step.picture.quiet ?? [];
  assertQuiet(quiet, children);
  const outgoing = leavingChildren(draft, step.picture.leaving ?? {}, listed);
  assertNoLines(draft, listed);
  assertDistinct([...listed, ...children], 'place');
  const forms = pictureForms(draft, step.picture, listed);
  assertApart(draft, listed, forms);
  const rooms = pictureRooms(draft, forms);
  // Sizes are those of the finished picture: groups in their new rooms, their new children still waiting.
  const elements = withShapes(draft.elements, step.picture.shapes);
  const away = childrenAway(draft, children, [...outgoing, ...childrenBeside(draft, listed, forms)]);
  const gone = new Set([...away.gone, ...laterChildren(draft, step.picture, forms, children)]);
  const target: StoryDraft = { ...draft, elements, rooms, held: away.held, gone };
  const camera = currentCamera(draft);
  const others = othersInView(draft, [...listed, ...children]);
  const rule = step.others ?? 'leave';
  const aside = step.mapAt === undefined ? {} : movedMap(draft, step.mapAt, listed);
  const pinned = stayingIds(draft, others, [...new Set([...(step.stay ?? []), ...Object.keys(aside)])]);
  const kept = { ...(rule === 'leave' ? {} : stayingStates(draft, others, rule)), ...stayingStates(draft, pinned, 'keep'), ...aside };
  const compact = reshapedInPlace(draft, target, kept, step.picture.shapes);
  const staying = { ...kept, ...compact };
  const stayingForms = Object.fromEntries(Object.keys(compact).map((id): [string, FormChange] => [id, { from: 'whole', to: 'whole', shown: id }]));
  const placed = inView(draft, camera, (view) => placeRegions(target, step.picture, forms, view, staying, draft));
  const boxes = withDimmed(placed.boxes, (step.picture.dimmed ?? []).map((id) => forms[id]?.shown ?? id), (id) => dimOpacity(requireElement(draft, id)));
  // A card grows with the part it gets, and its others make room.
  const isCardFilled = Object.keys(inside).some((id) => requireElement(draft, id).content.kind === 'card');
  const shifted = step.picture.room === 'picture' || step.picture.shapes || isCardFilled ? shiftedParts(draft, target, { ...forms, ...stayingForms }) : [];
  const crossing = [...crossingParts(draft, target, shifted, placed.boxes), ...(step.pace !== undefined ? swappingElements(draft, placed.boxes) : [])];
  const hidden = new Set([...crossing, ...descendants(draft, crossing)]);
  const isNew = (id: string): boolean => forms[id]?.from === null;
  const shown = (id: string): string => forms[id]?.shown ?? id;
  const arriving = items.filter(isNew);
  const behind = leftBehind(draft, [...listed.filter(isNew), ...children]);
  const parts = partChanges(draft, forms, arriving, behind);
  const { arrivals, units, leads } = bodyArrivals(step.picture, forms, inside);
  const led = Object.values(leads).flat();
  return {
    camera,
    boxes,
    elementOf: Object.fromEntries(listed.map((id) => [shown(id), id])),
    title: (title?.items ?? []).map(shown),
    main: main && shown(main),
    items: items.map(shown),
    kept: listed.filter((id) => !isNew(id)).map(shown),
    entering: [...first, ...silent.filter((id) => !led.includes(shown(id)))].filter(isNew).map(shown),
    arrivals,
    units,
    children,
    silent: silent.map(shown),
    leads,
    outgoing,
    shifted: shifted.filter((id) => !hidden.has(id)),
    crossing: [...hidden],
    rooms,
    elements,
    gone,
    outside: listed.filter((id) => isNew(id) && [id, ...descendants(draft, [id])].some((part) => behind.includes(part))).map(shown),
    behind,
    leaving: [...others.filter((id) => !staying[id]), ...parts.leaving.filter((id) => !staying[id])],
    staying,
    ...withMoved(keptChanges(target, forms, boxes, staying, parts.returning), [...Object.keys(compact), ...Object.keys(aside)]),
    fading: parts.fading,
    detaching: parts.detaching,
    returning: parts.returning,
    links: placed.links,
    ordinary: { ...Object.fromEntries(Object.entries(draft.ordinary).filter(([id]) => staying[id])), ...placed.ordinary },
  };
}

/** What the body brings in, in reveal order, and the silent elements that come with each new thing. Ids are those that show. */
function bodyArrivals({ body, quiet = [] }: PlacePicture, forms: Forms, inside: Readonly<Record<string, readonly string[]>>): Pick<PicturePlan, 'arrivals' | 'units' | 'leads'> {
  if (!body) return { arrivals: [], units: [], leads: {} };
  const { main, items } = bodyIds(body);
  const shown = (id: string): string => forms[id]?.shown ?? id;
  const isNew = (id: string): boolean => forms[id]?.from === null;
  const told = (id: string): string[] => (inside[id] ?? []).filter((child) => !quiet.includes(child));
  const joining = LAYOUT_GEOMETRY[body.layout]?.joinsNext?.(body) ?? [];
  const arrivals: Arrival[] = [
    ...(main ? [{ owner: shown(main), isNew: false, children: told(main) }] : []),
    ...items.map((id) => ({ owner: shown(id), isNew: isNew(id), children: told(id), ...(joining.includes(id) ? { canJoinNext: true as const } : {}) })),
  ];
  const units = beatsPerUnit(arrivals).flat();
  const leads = silentLeads(body, isNew, items.find((id) => shown(id) === units[0]) ?? units[0]);
  return { arrivals, units, leads: Object.fromEntries(Object.entries(leads).map(([id, ids]) => [shown(id), ids.map(shown)])) };
}

/** Listed children of a listed element that shows only as its label: they stand on their own from here on. */
const childrenBeside = (draft: StoryDraft, listed: readonly string[], forms: Forms): string[] =>
  listed.filter((id) => {
    const parent = requireElement(draft, id).parentId;
    return parent != null && forms[parent] !== undefined;
  });

/** What a group no longer lays out, and what waits hidden, once `outgoing` left it and `children` are about to come. */
function childrenAway(draft: StoryDraft, children: readonly string[], outgoing: readonly string[]): Pick<StoryDraft, 'held' | 'gone'> {
  return { held: new Set([...draft.held, ...children, ...outgoing]), gone: new Set([...draft.gone, ...outgoing].filter((id) => !children.includes(id))) };
}

type Forms = Readonly<Record<string, FormChange>>;
type PartChanges = Pick<PicturePlan, 'fading' | 'detaching' | 'returning' | 'leaving'>;

/** Those of `ids`, and their parts, that show on their own where the camera no longer looks. */
function leftBehind(draft: StoryDraft, ids: readonly string[]): string[] {
  return [...new Set([...ids, ...descendants(draft, ids)])].filter(
    (id) => isVisible(draft.current, id) && !isOnScreen(draft, id) && !isStrokeContent(requireElement(draft, id).content),
  );
}

/** What happens to the parts of the listed elements that the picture does not list themselves. */
function partChanges(draft: StoryDraft, forms: Forms, units: readonly string[], behind: readonly string[]): PartChanges {
  const entries = Object.entries(forms);
  const ownerOf = (id: string): string | undefined => lineage(draft, id).find((ancestor) => forms[ancestor]);
  const isOwnedBy = (owner: string) => (id: string): boolean => ownerOf(id) === owner;
  const apart = entries.filter(([, change]) => isComingApart(change));
  // Parts a verb took out of their element: they are in the still on their own.
  const loose = Object.keys(draft.current?.states ?? {}).filter((id) => !behind.includes(id)).flatMap((id) => {
    const owner = ownerOf(id);
    const change = owner === undefined || owner === id ? undefined : forms[owner];
    return owner !== undefined && change && !isComingApart(change) ? [{ id, owner, change }] : [];
  });
  const isExtra = ({ id, owner, change }: (typeof loose)[number]): boolean =>
    change.shown === owner ? units.includes(owner) : !lineage(draft, id).includes(change.shown);
  return {
    fading: apart.flatMap(([id, change]) => fadingParts(draft, id, change.shown).filter(isOwnedBy(id))),
    detaching: apart.map(([, change]) => change.shown),
    leaving: loose.filter(isExtra).map(({ id }) => id).filter((id) => isOnScreen(draft, id)),
    returning: loose.filter((part) => part.change.shown === part.owner && !isExtra(part)).map(({ id }) => id),
  };
}

/** The kept elements and parts that move, grow or change opacity. */
function keptChanges(
  draft: StoryDraft,
  forms: Forms,
  boxes: Readonly<Record<string, ElementState>>,
  staying: Readonly<Record<string, ElementState>>,
  returning: readonly string[],
): Pick<PicturePlan, 'moved' | 'faded' | 'growing'> {
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const growing = Object.fromEntries(
    Object.entries(forms).flatMap(([id, change]) => {
      const part = isGrowingBack(change) && change.from ? shownId(draft, id, change.from) : undefined;
      const box = part ? world[part] : undefined;
      return part && box ? [[id, boxAroundPart(draft, id, part, box)]] : [];
    }),
  );
  const shown = Object.values(forms).filter((change) => change.from !== null).map((change) => change.shown);
  const back = returning.filter((id) => isVisible(draft.current, id));
  return {
    growing,
    moved: [...shown.filter((id) => growing[id] !== undefined || !sameBox(world[id], boxes[id])), ...back],
    faded: [...shown, ...Object.keys(staying)].filter((id) => !growing[id] && world[id]?.opacity !== (boxes[id] ?? staying[id])?.opacity),
  };
}

const withMoved = <Changes extends Pick<PicturePlan, 'moved'>>(changes: Changes, ids: readonly string[]): Changes => ({ ...changes, moved: [...changes.moved, ...ids] });

/** Refuses a picture with nothing in it, or a body its layout cannot read. */
function assertPicture(picture: PlacePicture): void {
  if (!picture.title && !picture.body) throw new Error('"place" needs a "title" or a "body" in its "picture"');
  if (picture.body) assertBody(picture.body);
  const { items = [], bigger } = picture.title ?? {};
  if (bigger !== undefined && !items.includes(bigger)) throw new Error(`"place": "${bigger}" in "bigger" is not in the title`);
}

function assertNoLines(draft: StoryDraft, listed: readonly string[]): void {
  assertDistinct(listed, 'place');
  for (const id of listed) {
    if (isStrokeContent(requireElement(draft, id).content)) throw new Error(`"place": "${id}" is a line; lines follow the elements they connect, so do not list it`);
  }
}

/** Refuses an element next to a box that shows it inside. One that shows only its title or icon has no children in the picture. */
function assertApart(draft: StoryDraft, listed: readonly string[], forms: Forms): void {
  for (const id of listed) {
    const [, ...ancestors] = lineage(draft, id);
    const isShownIn = ({ to, shown }: FormChange): boolean => !isPart(to) || id === shown || ancestors.includes(shown);
    const box = ancestors.find((ancestor) => forms[ancestor] && isShownIn(forms[ancestor]));
    if (box !== undefined) throw new Error(`"place": "${id}" is part of "${box}", and the picture lists both; list only one of them (the items of a box go in "inside")`);
  }
}

/** Visible elements the picture does not list: top-level or out of their composite, not a line, and reaching into the view. One that left its composite for good stands by itself, so listing the composite does not list it. */
function othersInView(draft: StoryDraft, listed: readonly string[]): string[] {
  const known = new Set(listed);
  return Object.keys(draft.current?.states ?? {}).flatMap((id) => {
    if (!isOnScreen(draft, id)) return [];
    const isLine = isStrokeContent(requireElement(draft, id).content);
    const family = lineage(draft, id);
    const apart = family.findIndex((ancestor) => draft.gone.has(ancestor));
    return isLine || (apart < 0 ? family : family.slice(0, apart + 1)).some((ancestor) => known.has(ancestor)) ? [] : [id];
  });
}

/** The elements on screen that `stay` names, or the parts that show them. */
function stayingIds(draft: StoryDraft, others: readonly string[], stay: readonly string[]): string[] {
  return stay.flatMap((id) => {
    const shown = others.filter((other) => lineage(draft, other).includes(requireElement(draft, id).id));
    if (shown.length === 0) throw new Error(`"place": "${id}" in "stay" is not on screen, or the picture lists it`);
    return shown;
  });
}

function stayingStates(draft: StoryDraft, ids: readonly string[], rule: Exclude<OthersRule, 'leave'>): Record<string, ElementState> {
  return Object.fromEntries(ids.map((id) => [id, { ...(draft.current?.states[id] as ElementState), opacity: rule === 'dim' ? dimOpacity(requireElement(draft, id)) : 1 }]));
}

/** Boxes of the title and the body, by the id that shows, each in its area or in the room left beside the elements that stay. `before`: the draft with the shapes elements have now. */
function placeRegions(draft: StoryDraft, picture: PlacePicture, forms: Forms, camera: Camera, staying: Readonly<Record<string, ElementState>>, before: StoryDraft): PlacedBody & Pick<StoryDraft, 'ordinary'> {
  const { title, body } = picture;
  const unit = camera.width / draft.frame.designWidth;
  const areas = regionAreas(camera, title !== undefined);
  const beside = <Placed>(area: Box, lay: (room: Box) => Placed): Placed => placeBeside(draft, area, camera, staying, lay);
  const specs = title ? titleSpecs(draft, title, forms, unit, picture.titleSize === 'new', before) : {};
  // One that grew in an earlier picture keeps its size in this one.
  const isGrownNow = title !== undefined && title.scale === undefined && picture.titleSize !== 'new' && title.items.some((id) => isTitleNow(draft, forms[id]?.shown ?? id, areas.title) && (titleNow(draft, forms[id]?.shown ?? id, unit)?.height ?? 0) > areas.title.height + SAME_BOX);
  const layTitle = (scale: number, isLed = false): Record<string, ElementState> => {
    if (!title) return {};
    const lead = isLed ? title.bigger : undefined;
    const area = lead !== undefined || scale > 1 || isGrownNow ? grownBand(camera, lead !== undefined || title.items.every((id) => isBareCard(draft, id))) : areas.title;
    return beside(area, (room) => placeTitle(title, room, grownSpecs(specs, (id) => (id === lead ? scale * (LEADS[0] ?? 1) : scale)), unit));
  };
  const items = body ? bodySpecs(draft, body, forms, unit, picture) : {};
  // A hero is meant to be larger than everything else, but a list of words stays near its title.
  const isHero = body?.size === 'hero';
  const isHeroList = isHero && body !== undefined && bodyIds(body).items.length > 1 && isTextAlone(body, items);
  const canGrow = title !== undefined && title.scale === undefined && (body ? body.size !== undefined && (!isHero || isHeroList) : picture.titleSize === 'new') && (picture.titleSize === 'new' || !title.items.some((id) => isTitleNow(draft, forms[id]?.shown ?? id, areas.title)));
  const fontOf = (boxes: Readonly<Record<string, ElementState>>, own: Readonly<Record<string, ItemSpec>>): number[] =>
    Object.entries(boxes).flatMap(([id, box]) => (own[id]?.font ? [(own[id].font * box.height) / own[id].size.height] : []));
  // The labels are no larger than the title can be, and the title then grows as far as they need.
  const limit = isHero && !isHeroList ? Infinity : Math.min(Infinity, ...fontOf(layTitle(canGrow ? MAX_TITLE_GROWTH : 1), specs)) * (isHeroList ? HERO_LEAD : 1);
  const layBody = (own: PlaceBody): PlacedBody => beside(areas.body, (room) => placeBody(own, room, items, unit, limit));
  const placed = body ? layBody(body) : { boxes: {}, links: [] };
  const plainBoxes = body ? withoutBigger(body, placed, items, layBody) : {};
  // A title with nothing below it: an icon with a small label grows to the size of a title in words.
  const wanted = body ? Math.max(0, ...fontOf(plainBoxes, items)) * (isHeroList ? 1 / HERO_LEAD : TITLE_LEAD) : TITLE_LABEL;
  const own = Math.min(Infinity, ...fontOf(layTitle(1), specs));
  const titleScale = canGrow ? Math.max(1, wanted / own) : 1;
  const titleBoxes = layTitle(titleScale, true);
  const shown = (id: string): string => forms[id]?.shown ?? id;
  const lines = Object.fromEntries((picture.asList ?? []).flatMap((id) => (placed.boxes[id] ? [[id, startingAtLeft(draft, shown(id), placed.boxes[id])] as const] : [])));
  return {
    boxes: Object.fromEntries(Object.entries({ ...titleBoxes, ...placed.boxes, ...lines }).map(([id, box]) => [shown(id), box])),
    links: placed.links.map((link) => ({ ...link, from: shown(link.from), to: shown(link.to) })),
    ordinary: title?.bigger === undefined ? {} : Object.fromEntries(Object.entries(layTitle(titleScale)).map(([id, { width, height }]) => [shown(id), { width: width / unit, height: height / unit }])),
  };
}

/** The player centres a large text in its box, which is a little wider than the words. In a list its words start where those of the others do. */
function startingAtLeft(draft: StoryDraft, id: string, box: ElementState): ElementState {
  const own = requireElement(draft, id).content;
  const { content } = own.kind === 'card' && own.variant === 'text' && own.titleId ? requireElement(draft, own.titleId) : { content: own };
  if (content.kind !== 'text') return box;
  const widthOf = (line: string): number => lineEms(line) * textFont(box.height, content.lines, content.lineHeight);
  const words = Math.max(...(content.lines === 2 ? splitLines(content.text, widthOf) : [content.text]).map(widthOf));
  return { ...box, x: box.x - Math.max(0, box.width - words) / 2 };
}

/** The boxes the title is sized after. One larger item does not make it larger, as it would stay so in the next pictures: tiles are shaped for their picture, so their peers tell; a text or an icon is drawn as in the plain layout. */
function withoutBigger({ bigger, ...plain }: PlaceBody, { boxes }: PlacedBody, items: Readonly<Record<string, ItemSpec>>, lay: (body: PlaceBody) => PlacedBody): PlacedBody['boxes'] {
  if (bigger === undefined) return boxes;
  const isOpen = Object.values(items).some((item) => item.isOpen);
  const peers = Object.entries(boxes).filter(([id]) => id !== bigger);
  return isOpen || peers.length === 0 ? lay(plain).boxes : Object.fromEntries(peers);
}

/** A title element as it stands on screen; one that was drawn larger there (`bigger`) in its ordinary size. */
function titleNow(draft: StoryDraft, id: string, unit: number): ElementState | undefined {
  const box = draft.current?.states[id];
  const size = draft.ordinary[id];
  return box && size ? { ...box, width: size.width * unit, height: size.height * unit } : box;
}

/** What a title grows to at most when it is new, before its band limits it. */
const MAX_TITLE_GROWTH = 3;
/** A title reads a little larger than the largest label below it, where its band has room. */
const TITLE_LEAD = 1.1;
/** The words of a `hero` list are at most this much larger than their title. */
const HERO_LEAD = 1.4;

const grownSpecs = (specs: Readonly<Record<string, ItemSpec>>, byOf: (id: string) => number): Record<string, ItemSpec> =>
  Object.fromEntries(
    Object.entries(specs).map(([id, spec]) => {
      const by = byOf(id);
      return [id, { ...spec, size: { width: spec.size.width * by, height: spec.size.height * by }, min: spec.min / by, ...(spec.font ? { font: spec.font * by } : {}) }];
    }),
  );

/** It stands in the title band already, so it keeps its size there. */
function isTitleNow(draft: StoryDraft, id: string, band: Box): boolean {
  const box = draft.current?.states[id];
  if (!box || !isVisible(draft.current, id)) return false;
  const middle = box.y + box.height / 2;
  return middle > band.y && middle < band.y + band.height;
}

function isBareCard(draft: StoryDraft, id: string): boolean {
  const { content } = requireElement(draft, id);
  return content.kind === 'card' && content.surface === 'none' && content.variant !== 'text';
}

/**
 * Lays a region out in the room left beside the elements that stay. When it would
 * fit without them, the refusal names them: they are the cause, not the items.
 * Backdrops are made to lie behind others, so they take no room.
 */
function placeBeside<Placed>(draft: StoryDraft, area: Box, camera: Camera, staying: Readonly<Record<string, ElementState>>, lay: (room: Box) => Placed): Placed {
  const now = fullStates(draft);
  const solid = Object.fromEntries(
    Object.entries(staying).flatMap(([id, state]): Array<[string, ElementState]> => {
      const { kind } = requireElement(draft, id).content;
      // A map in one half of the view is no backdrop: the other half is what is free.
      if (kind === 'map' && state.half) return [[id, { ...state, ...shownPart(state, camera) }]];
      return BACKDROPS.has(kind) ? [] : [[id, kind === 'map-region' ? { ...state, ...boxWithLabels(draft.elements, now, id) } : state]];
    }),
  );
  const inTheWay = Object.keys(solid).filter((id) => overlaps(solid[id] as ElementState, area));
  if (inTheWay.length === 0) return lay(area);
  const isOne = inTheWay.length === 1;
  const names = listNames(draft, inTheWay);
  const advice = `list ${isOne ? 'it' : 'them'} in the picture, or let the others leave`;
  const room = freeArea(area, Object.values(solid), camera.height * BAND_GAP, inTheWay.some((id) => isInCorner(draft.elements, now, id)));
  if (!room) throw new Error(`"place": no room beside ${names}; ${advice}`);
  try {
    return lay(room);
  } catch (error) {
    if (!fits(() => lay(area))) throw error;
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason}. ${names} ${isOne ? 'stays' : 'stay'} on screen and ${isOne ? 'leaves' : 'leave'} too little room: ${advice}`);
  }
}

/** The map on screen in one half of the view. */
function movedMap(draft: StoryDraft, side: MapSide, listed: readonly string[]): Record<string, ElementState> {
  const id = mapToMove(draft, listed, 'place');
  const { content } = requireElement(draft, id);
  return content.kind === 'map' ? { [id]: { ...(draft.current?.states[id] as ElementState), ...mapInHalf(content.map, currentCamera(draft), side) } } : {};
}

function isUppermost(draft: StoryDraft, mapId: string): boolean {
  const { content } = requireElement(draft, mapId);
  const shown = new Set(mapsShown(draft.elements, fullStates(draft)));
  return content.kind === 'map' && levelsOver(draft.elements.filter(({ id }) => shown.has(id)), content.map) === 0;
}

/** The picture laid out in the view. Close to a map, other layouts or fewer items are no help when the whole frame would have the room: the refusal then says how to get there. */
function inView<Placed>(draft: StoryDraft, camera: Camera, lay: (view: Camera) => Placed): Placed {
  try {
    return lay(camera);
  } catch (error) {
    // The uppermost one: after `open` the outer map shows around it.
    const map = mapsShown(draft.elements, fullStates(draft)).find((id) => isUppermost(draft, id));
    const whole = cameraOrFrame(draft.frame, undefined);
    if (map === undefined || camera.width >= whole.width || !fits(() => lay(whole))) throw error;
    throw new Error(`"place": the camera is close to a part of the map "${map}", and the picture has no room in so small a view; go "back" first, or send the region to a corner ("decompose" with "into": "corner")`);
  }
}

function fits(lay: () => unknown): boolean {
  try {
    lay();
    return true;
  } catch {
    return false;
  }
}

const MAX_NAMES = 3;

/** `"A", "B" and "C"`, or the first few and how many more. */
function listNames(draft: StoryDraft, ids: readonly string[]): string {
  const names = ids.slice(0, MAX_NAMES).map((id) => `"${displayName(draft.elements, id)}"`);
  const last = ids.length > MAX_NAMES ? `${ids.length - MAX_NAMES} more` : names.pop();
  return names.length > 0 ? `${names.join(', ')} and ${last}` : `${last}`;
}

function bodySpecs(draft: StoryDraft, body: PlaceBody, forms: Forms, unit: number, { asList = [], asText = [] }: Pick<PlacePicture, 'asList' | 'asText'>): Record<string, ItemSpec> {
  const { main, items } = bodyIds(body);
  const specs = Object.fromEntries([...(main ? [main] : []), ...items, ...silentIds(body)].map((id) => [id, itemSpec(draft, id, forms[id]?.to ?? 'whole', unit)]));
  const isLine = (id: string): boolean => {
    const { content: own } = requireElement(draft, forms[id]?.shown ?? id);
    const { content } = own.kind === 'card' && own.titleId ? requireElement(draft, own.titleId) : { content: own };
    return asList.includes(id) || (content.kind === 'text' && content.style === 'title' && !asText.includes(id));
  };
  const growth = isTextAlone(body, specs) && items.every(isLine) ? ALONE_GROWTH : 1;
  return grownSpecs(specs, (id) => growth * (asList.includes(id) ? LIST_TEXT : asText.includes(id) ? 1 / LIST_TEXT : 1));
}

/** A title item on screen in the same form starts from its box now, so it looks the same from picture to picture; it only grows when a wider view made it unreadable. A new one starts from its natural size, and so does any with `isNew`. */
function titleSpecs(draft: StoryDraft, title: PlaceTitle, forms: Forms, unit: number, isNew: boolean, before: StoryDraft): Record<string, ItemSpec> {
  return Object.fromEntries(
    title.items.map((id) => {
      const { from, to, shown } = forms[id] as FormChange;
      const spec = itemSpec(draft, id, to, unit);
      const now = from === to && !isNew ? titleNow(draft, shown, unit) : undefined;
      // A card that takes another shape here keeps its scale, not its box.
      const sizeNow = (box: ElementState, { size }: ItemSpec): Size => {
        if (requireElement(before, id).content === requireElement(draft, id).content) return box;
        const scale = box.height / itemSpec(before, id, to, unit).size.height;
        return { width: size.width * scale, height: size.height * scale };
      };
      const smallest = spec.min * spec.size.height;
      const by = now ? Math.max(1, smallest / sizeNow(now, spec).height) : (title.scale ?? Math.max(1, spec.min));
      const { width, height } = now ? sizeNow(now, spec) : spec.size;
      const font = spec.font ? { font: (spec.font * height * by) / spec.size.height } : {};
      return [id, { ...spec, size: { width: width * by, height: height * by }, min: smallest / (height * by), ...font }];
    }),
  );
}

function sameBox(a: Box | undefined, b: Box | undefined): boolean {
  if (!a || !b) return a === b;
  return (['x', 'y', 'width', 'height'] as const).every((side) => Math.abs(a[side] - b[side]) < SAME_BOX);
}

/**
 * The engine's own lines that must not show in this picture: every one it does not
 * ask for, except a line between two elements that stay put, or that both stand
 * outside the view.
 */
export function unwantedLinks(draft: StoryDraft, plan: PicturePlan): string[] {
  const wanted = new Set(plan.links.map((link) => linkId(link.from, link.to, link)));
  const world = seenBoxes(draft.elements, resolveWorldStates(draft.elements, fullStates(draft)), plan.camera, draft.frame);
  // The line of a timeline joins the dots, and the plan knows the stops they are part of. No other part stands for its element.
  const stopOf = new Map(draft.elements.flatMap(({ id, content }) => (content.kind === 'card' && content.dotId ? [[content.dotId, id] as const] : [])));
  const placed = (id: string): string => stopOf.get(id) ?? id;
  const isStaying = (id: string): boolean => plan.staying[placed(id)] !== undefined;
  const isElsewhere = (id: string): boolean => {
    const box = world[id];
    return !plan.boxes[placed(id)] && box !== undefined && box.opacity > 0 && !overlaps(box, plan.camera);
  };
  return draft.elements.flatMap((element) => {
    const { id, content } = element;
    if (content.kind !== 'connector' || !isEngineLink(element) || wanted.has(id)) return [];
    const ends = [content.fromId, content.toId];
    return ends.every(isStaying) || ends.every(isElsewhere) ? [] : [id];
  });
}
