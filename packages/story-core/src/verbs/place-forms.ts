import { isStrokeContent } from '../kinds';
import { resolveWorldStates } from '../nesting';
import type { ElementState } from '../types';
import { center } from './arrange';
import { fullStates, isVisible, requireElement, type StoryDraft } from './builder';
import { compositeLayout, partId } from './children';
import type { PlaceForm, PlacePicture } from './place-types';
import { descendants } from './regroup';

/**
 * Forms: an element shows whole, or as one of its parts (its icon or its title).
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

const isPart = (form: PlaceForm | null): boolean => form === 'icon' || form === 'title';

/** The form an element shows in on the current still, or null when it is not on screen. */
export function formOf(draft: StoryDraft, id: string): PlaceForm | null {
  if (isVisible(draft.current, id)) return 'whole';
  const element = requireElement(draft, id);
  return (
    PART_FORMS.find((form) => {
      const part = partId(draft.elements, element, form);
      return part !== undefined && isVisible(draft.current, part);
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

/** The form of every listed element: the one the picture asks for, else the one it shows in, else `whole`. */
export function pictureForms(draft: StoryDraft, picture: PlacePicture, listed: readonly string[]): Record<string, FormChange> {
  const asked = picture.as ?? {};
  const unknown = Object.keys(asked).find((id) => !listed.includes(id));
  if (unknown !== undefined) throw new Error(`"place": "${unknown}" in "as" is not in the picture; list it in the title or the body`);
  return Object.fromEntries(
    listed.map((id) => {
      const from = formOf(draft, id);
      const to = asked[id] ?? from ?? 'whole';
      if (isPart(from) && isPart(to) && from !== to) {
        throw new Error(`"place": "${id}" shows as its ${from} and cannot turn into its ${to} in one picture; show it "whole" in a picture between them`);
      }
      return [id, { from, to, shown: shownId(draft, id, to) }];
    }),
  );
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
  const { size, boxes } = compositeLayout(requireElement(draft, id), draft.elements);
  const inside = boxes[part];
  if (!inside || inside.height <= 0) return { ...box, opacity: 0 };
  const scale = box.height / inside.height;
  const middle = center(box);
  const offset = center(inside);
  return { x: middle.x - offset.x * scale, y: middle.y - offset.y * scale, width: size.width * scale, height: size.height * scale, opacity: 0 };
}
