import { isStrokeContent } from '../kinds';
import { resolveWorldStates } from '../nesting';
import type { Element, ElementState } from '../types';
import { center } from './arrange';
import { currentCamera, fullStates, requireElement, type StoryDraft } from './builder';
import { compositeLayout, partId, roomElements, type BoxRoom } from './children';
import { isOnScreen, overlaps } from './free-space';
import type { PlaceForm, PlacePicture } from './place-types';
import { descendants } from './regroup';

/**
 * Forms: an element shows whole, or as one of its parts (its icon or its title).
 * A group also shows as a box (room for the children shown so far) or a container
 * (room for all of them). A list without a surface is always a container.
 * Its content never changes; a form only shows more or less of one composite.
 */

const VISIBLE = 0.01;
const PART_FORMS = ['icon', 'title'] as const;

/** How one listed element shows now (null: not on screen) and in the picture, and the id of what shows there. */
export interface FormChange {
  from: PlaceForm | null;
  to: PlaceForm;
  shown: string;
}

/** A form that shows one part of an element, and none of its children. */
export const isPart = (form: PlaceForm | null): boolean => form === 'icon' || form === 'title';

/** It has room for what it holds: a group, or a label with points under it. A list on paper shows whole, with all its rows. */
const isContainer = ({ content }: Element): boolean => content.kind === 'group' || (content.kind === 'list' && content.surface === 'none');

/** The form an element shows in on the current still, or null when it is not on screen: hidden, or outside the view. */
export function formOf(draft: StoryDraft, id: string): PlaceForm | null {
  if (isOnScreen(draft, id)) {
    const room = draft.rooms[id];
    return room === 'all' ? 'container' : room === 'shown' ? 'box' : 'whole';
  }
  const element = requireElement(draft, id);
  return (
    PART_FORMS.find((form) => {
      const part = partId(draft.elements, element, form);
      return part !== undefined && isOnScreen(draft, part);
    }) ?? null
  );
}

/** The id that shows an element in a form: its own, or its part's. */
export function shownId(draft: StoryDraft, id: string, form: PlaceForm): string {
  if (form !== 'icon' && form !== 'title') return id;
  const part = partId(draft.elements, requireElement(draft, id), form);
  if (!part) throw new Error(`"place": "${id}" has no ${form} to show`);
  return part;
}

/**
 * The form of every listed element: the one the picture asks for, else the one it
 * shows in, else `whole`. A group that is filled (`inside`) is a container, so it
 * has its final size before its children come.
 */
export function pictureForms(draft: StoryDraft, picture: PlacePicture, listed: readonly string[]): Record<string, FormChange> {
  const asked = picture.as ?? {};
  const unknown = Object.keys(asked).find((id) => !listed.includes(id));
  if (unknown !== undefined) throw new Error(`"place": "${unknown}" in "as" is not in the picture; list it in the title or the body`);
  return Object.fromEntries(
    listed.map((id) => {
      const from = formOf(draft, id);
      const to = targetForm(draft, id, from, asked[id], picture.body?.inside?.[id] !== undefined);
      if (isPart(from) && isPart(to) && from !== to) {
        throw new Error(`"place": "${id}" shows as its ${from} and cannot turn into its ${to} in one picture; show it "whole" in a picture between them`);
      }
      return [id, { from, to, shown: shownId(draft, id, to) }];
    }),
  );
}

function targetForm(draft: StoryDraft, id: string, from: PlaceForm | null, asked: PlaceForm | undefined, isFilled: boolean): PlaceForm {
  const element = requireElement(draft, id);
  const { kind } = element.content;
  if ((asked === 'box' && kind !== 'group') || (asked === 'container' && !isContainer(element))) {
    throw new Error(`"place": "${id}" is a ${kind}, and only a group can show as a ${asked}`);
  }
  if (!isFilled) return asked ?? from ?? 'whole';
  if (asked === 'box' || isPart(asked ?? null)) {
    throw new Error(`"place": "${id}" cannot show items inside as ${asked === 'box' ? 'a box' : `its ${asked}`}; use "container"`);
  }
  return isContainer(element) ? 'container' : 'whole';
}

/** The room each listed group takes in the picture. */
export function pictureRooms(draft: StoryDraft, forms: Readonly<Record<string, FormChange>>): Record<string, BoxRoom> {
  const groups = Object.entries(forms).filter(([id, { to }]) => !isPart(to) && isContainer(requireElement(draft, id)));
  const others = Object.entries(draft.rooms).filter(([id]) => !groups.some(([group]) => group === id));
  const rooms = groups.flatMap(([id, { to }]): Array<[string, BoxRoom]> => (to === 'whole' ? [] : [[id, to === 'box' ? 'shown' : 'all']]));
  return Object.fromEntries([...others, ...rooms]);
}

/** The children the picture brings in, and the parts a card gets later, by the element they appear in. Throws when one cannot. */
export function insideChildren(draft: StoryDraft, inside: Readonly<Record<string, string[]>>, body: readonly string[]): Record<string, string[]> {
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const camera = currentCamera(draft);
  const isShowing = (box: ElementState | undefined): boolean => box !== undefined && box.opacity > VISIBLE && overlaps(box, camera);
  for (const [id, children] of Object.entries(inside)) {
    if (!body.includes(id)) throw new Error(`"place": "${id}" in "inside" is not in the body; list it there too`);
    const parent = requireElement(draft, id);
    const { kind } = parent.content;
    if (kind !== 'group' && kind !== 'list' && kind !== 'card') throw new Error(`"place": "${id}" is a ${kind}, and only a group, a list or a card can show items inside`);
    for (const child of children) {
      if (requireElement(draft, child).parentId !== id) throw new Error(`"place": "${child}" is not a child of "${id}"`);
      if (partId(draft.elements, parent, 'title') === child || (kind === 'card' && partId(draft.elements, parent, 'icon') === child)) throw new Error(`"place": "${child}" is the ${partId(draft.elements, parent, 'title') === child ? 'title' : 'icon'} of "${id}" and shows with it; leave it out of "inside"`);
      if (isShowing(world[child])) throw new Error(`"place": "${child}" is already on screen; list only the children that appear in this picture in "inside"`);
    }
  }
  return inside;
}

/** The children the picture sends away, after checking that each shows in its group now. */
export function leavingChildren(draft: StoryDraft, leaving: Readonly<Record<string, string[]>>, listed: readonly string[]): string[] {
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  return Object.entries(leaving).flatMap(([id, children]) => {
    if (!listed.includes(id)) throw new Error(`"place": "${id}" in "leaving" is not in the picture; list it in the title or the body`);
    if (!isContainer(requireElement(draft, id))) throw new Error(`"place": "${id}" is not a group, so nothing can leave it`);
    const stranger = children.find((child) => requireElement(draft, child).parentId !== id || (world[child]?.opacity ?? 0) <= VISIBLE);
    if (stranger !== undefined) throw new Error(`"place": "${stranger}" does not show in "${id}", so it cannot leave it`);
    return children;
  });
}

/** True when an element on screen loses everything but one part. */
export const isComingApart = (change: FormChange): boolean => change.from !== null && !isPart(change.from) && isPart(change.to);

/** True when an element that shows as one part becomes whole again. */
export const isGrowingBack = (change: FormChange): boolean => isPart(change.from) && !isPart(change.to);

/** What fades when only `keep` stays of an element: the element and its other visible parts, at any depth. */
export function fadingParts(draft: StoryDraft, id: string, keep: string): string[] {
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const stays = new Set([keep, ...descendants(draft, [keep])]);
  return [id, ...descendants(draft, [id])].filter(
    (part) => !stays.has(part) && (world[part]?.opacity ?? 0) > VISIBLE && !isStrokeContent(requireElement(draft, part).content),
  );
}

/**
 * The box of a hidden composite drawn around one of its parts: its natural shape,
 * scaled so the part in it is as tall as the part on screen, centred on it.
 */
export function boxAroundPart(draft: StoryDraft, id: string, part: string, box: ElementState): ElementState {
  const element = requireElement(draft, id);
  const { size, boxes } = compositeLayout(element, roomElements(draft, element));
  const inside = boxes[part];
  if (!inside || inside.height <= 0) return { ...box, opacity: 0 };
  const scale = box.height / inside.height;
  const middle = center(box);
  const offset = center(inside);
  return { x: middle.x - offset.x * scale, y: middle.y - offset.y * scale, width: size.width * scale, height: size.height * scale, opacity: 0 };
}
