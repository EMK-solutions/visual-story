import type { SpecItem } from '../storyboard-spec';
import type { ScriptElement } from './cards';
import type { PlaceForm } from './place-types';
import { cardWidth, contentFor, isLoose, letterLimit, scriptElements, type CastLook, type ElementShape } from './spec-content';
import type { Stay } from './spec-cast';
import { fitShapes, peerGroups, type FitRole, type Fitted, type Spot } from './spec-fit';

/**
 * The elements of a storyboard, from the stays on screen of its labels: stays that
 * one element can show in are the same element, the others get one each. Then
 * every element gets its id, its content and, as a card, its width.
 */

export interface CastElement {
  id: string;
  item: SpecItem;
  /** The form that shows it in a look. */
  formOf: (look: CastLook) => PlaceForm;
  shape: ElementShape;
}

/** The stays one element has, joined. */
interface Role {
  stays: readonly number[];
  label: string;
  item: SpecItem;
  parent?: number;
  uses: Stay['uses'];
  to: number;
  shape: ElementShape;
  formOf: CastElement['formOf'];
}

/** The element of every stay, by its number, the script elements, and what cannot be drawn. */
export function castElements(stays: readonly Stay[]): { elements: CastElement[]; script: ScriptElement[]; labelOf: Map<string, string>; issues: string[] } {
  const roles = stays.reduce<readonly Role[]>((known, stay, number) => joinStay(known, stay, number, stays), []);
  const ids = roles.reduce<readonly string[]>((known, role) => [...known, uniqueId(role.label, known)], []);
  const roleOf = (stay: number): number => roles.findIndex((role) => role.stays.includes(stay));
  const fits = elementFits(roles, stays);
  const script = roles.flatMap((role, index) =>
    scriptElements({
      id: ids[index] as string,
      item: role.item,
      shape: role.shape,
      ...(role.parent !== undefined ? { parentId: ids[roleOf(role.parent)] as string } : {}),
      fit: fits[index] ?? {},
    }),
  );
  return {
    elements: stays.map((_stay, number) => {
      const index = roleOf(number);
      const { item, formOf, shape } = roles[index] as Role;
      return { id: ids[index] as string, item, formOf, shape };
    }),
    script,
    labelOf: new Map(ids.flatMap((id, index) => [id, ...partIds(id)].map((each): [string, string] => [each, roles[index]?.label ?? id]))),
    issues: roles.flatMap(labelIssues),
  };
}

/** Adds a stay to the first element that was off screen by then and can show in every look of both, else as a new element. */
function joinStay(roles: readonly Role[], stay: Stay, number: number, stays: readonly Stay[]): readonly Role[] {
  const holdsChildren = (each: number): boolean => stays.some((child) => child.parent === each);
  // What a box held shows with it, so a box that comes back starts empty, as a new one.
  const canReturn = (role: Role): boolean =>
    role.parent === stay.parent && role.to < stay.from && role.label.toLowerCase() === stay.label.toLowerCase() && !role.stays.some(holdsChildren) && sharesItem(role, stay);
  const index = roles.findIndex((role) => canReturn(role) && showsWhole([...role.uses, ...stay.uses]));
  const before = roles[index];
  const uses = [...(before?.uses ?? []), ...stay.uses];
  const content = contentFor(uses);
  // The walk refuses a look that conflicts with the stay, so a stay alone always has content.
  if ('conflict' in content) throw new Error(`"${stay.label}" has looks no element can show in`);
  const role: Role = {
    label: before?.label ?? stay.label,
    item: { ...stay.item, ...before?.item },
    ...(stay.parent !== undefined ? { parent: stay.parent } : {}),
    stays: [...(before?.stays ?? []), number],
    uses,
    to: stay.to,
    ...content,
  };
  return before ? roles.map((each, at) => (at === index ? role : each)) : [...roles, role];
}

/** One element can show in every look, and whole in the zoom patterns that bring it in and before: they cannot put back the parts it lost. */
function showsWhole(uses: Stay['uses']): boolean {
  const content = contentFor(uses);
  if ('conflict' in content) return false;
  const zooms = uses.map((use) => use.entersByZoom === true).lastIndexOf(true);
  return uses.slice(0, zooms + 1).every(({ look }) => content.formOf(look) === 'whole');
}

/** The icon and tone of an element that comes back are its own, or not mentioned. An icon nobody has seen yet may still come. */
function sharesItem(role: Role, { item }: Stay): boolean {
  const isUnseen = role.item.icon === undefined && role.shape.kind === 'text';
  return (item.icon === undefined || item.icon === role.item.icon || isUnseen) && (item.tone === undefined || item.tone === role.item.tone);
}

/** Parts an element may get (see `expandCards`). */
const partIds = (id: string): string[] => [`${id}-icon`, `${id}-title`];

/** An id from the label that no element or part has. */
function uniqueId(label: string, known: readonly string[]): string {
  const taken = new Set(known.flatMap((id) => [id, ...partIds(id)]));
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  const isFree = (id: string): boolean => [id, ...partIds(id)].every((each) => !taken.has(each));
  let id = base;
  for (let suffix = 2; !isFree(id); suffix += 1) id = `${base}-${suffix}`;
  return id;
}

/** The shape of every element: the one its cells call for, and for a card without a cell the width of its label. */
function elementFits(roles: readonly Role[], stays: readonly Stay[]): Fitted[] {
  const ownerOf = (role: Role): number | undefined => {
    const index = roles.findIndex((each) => role.parent !== undefined && each.stays.includes(role.parent));
    return index < 0 ? undefined : index;
  };
  const spotsOf = (role: Role): Spot[] => role.uses.flatMap((use) => (use.spot ? [use.spot] : []));
  const fitRoles = roles.map((role): FitRole => {
      const parent = ownerOf(role);
      return { item: role.item, shape: role.shape, spots: spotsOf(role), ...(parent !== undefined ? { parent } : {}), from: stays[role.stays[0] ?? 0]?.from ?? 0 };
  });
  const fits = fitShapes(fitRoles);
  const widths = cardWidths(roles, stays, peerGroups(fitRoles));
  return fits.map((fit, index) => (widths[index] !== undefined && fit.width === undefined ? { ...fit, width: widths[index] } : fit));
}

/** The width of every card: cards of one kind that enter or stand together share the widest one's, so peers look equal. */
function cardWidths(roles: readonly Role[], stays: readonly Stay[], groups: readonly number[][]): Array<number | undefined> {
  const entry = (role: Role): number | undefined => stays[role.stays[0] ?? 0]?.from;
  const groupOf = (role: Role): readonly number[] => groups.find((group) => group.includes(roles.indexOf(role))) ?? [];
  const isPeer = (a: Role, b: Role): boolean =>
    b.shape.kind === 'card' && a.shape.kind === 'card' && a.shape.variant === b.shape.variant && !isLoose(b.shape) && (entry(a) === entry(b) || groupOf(a).includes(roles.indexOf(b))) && (a.parent === undefined) === (b.parent === undefined);
  return roles.map((role) => {
    if (role.shape.kind !== 'card') return undefined;
    if (isLoose(role.shape)) return cardWidth(role.shape, role.item);
    return Math.max(...roles.flatMap((peer) => (isPeer(role, peer) && peer.shape.kind === 'card' ? [cardWidth(peer.shape, peer.item)] : [])));
  });
}

function labelIssues({ label, shape, uses }: Role): string[] {
  const letters = shape.kind === 'card' ? letterLimit(shape, label) : undefined;
  return letters === undefined ? [] : [`${uses[0]?.where}: "${label}" is too long for a card; use at most ${letters} letters, or look text`];
}
