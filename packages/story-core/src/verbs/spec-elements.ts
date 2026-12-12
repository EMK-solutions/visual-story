import type { SpecItem } from '../storyboard-spec';
import type { ScriptElement } from './cards';
import type { PlaceForm, PlaceShape } from './place-types';
import { cardWidth, contentFor, isLoose, letterLimit, scriptElements, type CastLook, type ElementShape } from './spec-content';
import type { Stay } from './spec-cast';
import { hasMarks, markIds, marksOf, type MarkKey } from './spec-marks';
import { specialOf } from './spec-special';
import { stateBefore } from './spec-views';
import { fitBoxPictures, fitCardPictures, fitSpecialPictures, peerGroups, type FitRole, type Fitted, type Spot } from './spec-fit';
import { fitShapes, fitTextPictures } from './spec-fit-text';
import { flagWidths, sharedFits } from './spec-peers';
import { restingFits } from './step-cards';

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
  /** Its label takes two lines. */
  isWrapped: boolean;
}

/** The stays one element has, joined. */
interface Role {
  stays: readonly number[];
  label: string;
  item: SpecItem;
  /** The number on its badge. */
  number?: number;
  parent?: number;
  uses: Stay['uses'];
  to: number;
  shape: ElementShape;
  formOf: CastElement['formOf'];
}

/** The element of every stay, by its number, the script elements, and what cannot be drawn. `comesFrom`: for every picture, the number of the one it is compared with. */
export function castElements(stays: readonly Stay[], comesFrom: readonly number[]): { elements: CastElement[]; script: ScriptElement[]; labelOf: Map<string, string>; shapes: Map<number, Record<string, PlaceShape>>; issues: string[] } {
  const roles = withShownMarks(withTextCards(stays.reduce<readonly Role[]>((known, stay, number) => joinStay(known, stay, number, stays), [])));
  const ids = roles.reduce<readonly string[]>((known, role, index) => [...known, uniqueId(role, known.flatMap((id, at) => [id, ...partIds(id, roles[at] as Role)]))], []);
  const roleOf = (stay: number): number => roles.findIndex((role) => role.stays.includes(stay));
  const { fits, pictures } = elementFits(roles, stays, comesFrom);
  const script = roles.flatMap((role, index) =>
    scriptElements({
      id: ids[index] as string,
      item: { ...role.item, ...numberOf(role) },
      shape: role.shape,
      ...(role.parent !== undefined ? { parentId: ids[roleOf(role.parent)] as string } : {}),
      changesShape: role.shape.kind !== 'group' && [...pictures.values()].some((shapes) => shapes.has(index)),
      fit: fits[index] ?? {},
    }),
  );
  return {
    elements: stays.map((_stay, number) => {
      const index = roleOf(number);
      const { item, formOf, shape } = roles[index] as Role;
      return { id: ids[index] as string, item, formOf, shape, isWrapped: fits[index]?.lines !== undefined };
    }),
    script,
    labelOf: new Map(ids.flatMap((id, index) => [id, ...partIds(id, roles[index] as Role)].map((each): [string, string] => [each, roles[index]?.label ?? id]))),
    shapes: new Map([...pictures].map(([picture, shapes]) => [picture, Object.fromEntries([...shapes].map(([index, shape]) => [ids[index] as string, shape]))])),
    issues: roles.flatMap(labelIssues),
  };
}

/** Texts beside one that has a caption or another mark become cards as it does, so the labels of a picture are of one size. */
function withTextCards(roles: readonly Role[]): readonly Role[] {
  const bodies = (role: Role): Spot[] => role.uses.flatMap(({ spot }) => (spot?.region === 'body' ? [spot] : []));
  const texts = roles.filter(({ shape }) => shape.kind === 'text');
  const marked = new Set(texts.flatMap(bodies).filter(hasMarks).map(({ picture }) => picture));
  return roles.map((role) => {
    const { shape } = role;
    const isCard = shape.kind === 'text' && (role.uses.some(({ spot }) => hasMarks(spot)) || bodies(role).some(({ picture }) => marked.has(picture)));
    return isCard ? { ...role, shape: { ...shape, isCard: true as const } } : role;
  });
}

/** The cards without a caption, status or number that is given only where nothing but their icon shows: no picture has a place for it, and the part would show in all the others. */
function withShownMarks(roles: readonly Role[]): readonly Role[] {
  return roles.map((role) => {
    if (role.shape.kind !== 'card') return role;
    const whole = role.uses.flatMap(({ look, spot }) => (spot && role.formOf(look) === 'whole' ? [spot] : []));
    const { caption, status, ...item } = role.item;
    const { number, ...rest } = role;
    const has = (key: MarkKey): boolean => whole.some((spot) => spot[key] !== undefined);
    return { ...rest, item: { ...item, ...marksOf({ ...(has('caption') ? { caption } : {}), ...(has('status') ? { status } : {}) }) }, ...(has('number') ? { number } : {}) };
  });
}

/** Adds a stay to the first element that was off screen by then and would be drawn the same way for both, else as a new element: a label that comes back in another look must not change the picture it left. */
function joinStay(roles: readonly Role[], stay: Stay, number: number, stays: readonly Stay[]): readonly Role[] {
  const holdsChildren = (each: number): boolean => stays.some((child) => child.parent === each);
  // What a box held shows with it, so a box that comes back starts empty, as a new one.
  const canReturn = (role: Role): boolean =>
    role.parent === stay.parent && role.to < stay.from && role.label.toLowerCase() === stay.label.toLowerCase() && !role.stays.some(holdsChildren) && sharesItem(role, stay) && isDrawnAlike(role.uses, stay.uses);
  const index = roles.findIndex(canReturn);
  const before = roles[index];
  const uses = [...(before?.uses ?? []), ...stay.uses];
  const content = contentFor(uses);
  // The walk refuses a look that conflicts with the stay, so a stay alone always has content.
  if ('conflict' in content) throw new Error(`"${stay.label}" has looks no element can show in`);
  const role: Role = {
    label: before?.label ?? stay.label,
    ...numberOf(before ?? stay),
    item: before ? { ...stay.item, ...before.item } : { ...earlierMarks(roles, stay), ...stay.item },
    ...(stay.parent !== undefined ? { parent: stay.parent } : {}),
    stays: [...(before?.stays ?? []), number],
    uses,
    to: stay.to,
    ...content,
  };
  return before ? roles.map((each, at) => (at === index ? role : each)) : [...roles, role];
}

/** The icon and tone of the latest element of this label that left: a label that comes back in another look keeps them, so they need not be repeated. */
function earlierMarks(roles: readonly Role[], { label, from }: Stay): Pick<SpecItem, 'icon' | 'tone'> {
  const { icon, tone } = roles.filter((role) => role.to < from && role.label.toLowerCase() === label.toLowerCase()).at(-1)?.item ?? {};
  return { ...(icon ? { icon } : {}), ...(tone ? { tone } : {}) };
}

const numberOf = ({ number }: Pick<Role, 'number'>): Pick<Role, 'number'> => (number === undefined ? {} : { number });

/** One element can show in all these looks, and both parts by themselves ask for the same one: the same kind, and the same size of type. */
function isDrawnAlike(earlier: Stay['uses'], later: Stay['uses']): boolean {
  const [all, ...parts] = [[...earlier, ...later], earlier, later].map((uses) => contentFor(uses)).map((content) => ('shape' in content ? JSON.stringify(content.shape) : undefined));
  return all !== undefined && parts.every((part) => part === all);
}

/** The icon, tone, caption, status and number of an element that comes back are its own, or not mentioned. An icon nobody has seen yet may still come; another mark is another element. */
function sharesItem(role: Role, { item, number }: Stay): boolean {
  const isUnseen = role.item.icon === undefined && role.shape.kind === 'text';
  return (number === undefined || number === role.number) && (item.icon === undefined || item.icon === role.item.icon || isUnseen) && (item.tone === undefined || item.tone === role.item.tone) && (['caption', 'status'] as const).every((key) => item[key] === undefined || item[key] === role.item[key]);
}

/** Parts an element may get (see `expandCards`): an icon and a title always count, so an id does not depend on the look; the others only where the spec asks for them. */
function partIds(id: string, { item, number, shape }: Role): string[] {
  return [...['icon', 'title', ...(specialOf(shape)?.parts ?? [])].map((part) => `${id}-${part}`), ...markIds(id, { ...item, number })];
}

/** An id from the label that no element or part has. */
function uniqueId(role: Role, known: readonly string[]): string {
  const { label } = role;
  const taken = new Set(known);
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  const isFree = (id: string): boolean => [id, ...partIds(id, role)].every((each) => !taken.has(each));
  let id = base;
  for (let suffix = 2; !isFree(id); suffix += 1) id = `${base}-${suffix}`;
  return id;
}

/** The shape of every element: the one its cells call for, and for a card without a cell the width of its label. A card, a box and its sub-items have the one of the first picture they show in; `pictures` holds the later changes, by role. */
function elementFits(roles: readonly Role[], stays: readonly Stay[], comesFrom: readonly number[]): { fits: Fitted[]; pictures: Map<number, Map<number, PlaceShape>> } {
  const ownerOf = (role: Role): number | undefined => {
    const index = roles.findIndex((each) => role.parent !== undefined && each.stays.includes(role.parent));
    return index < 0 ? undefined : index;
  };
  const spotsOf = (role: Role): Spot[] => role.uses.flatMap((use) => (use.spot ? [use.spot] : []));
  const unshared = roles.map((role): FitRole => {
      const parent = ownerOf(role);
      return { item: { ...role.item, ...numberOf(role) }, shape: role.shape, spots: spotsOf(role), ...(parent !== undefined ? { parent } : {}), from: stays[role.stays[0] ?? 0]?.from ?? 0, shownIn: role.stays.flatMap((stay) => stays[stay]?.spans ?? []) };
  });
  const groups = peerGroups(unshared);
  const flags = flagWidths(unshared, groups);
  const special = sharedFits(unshared, groups);
  const fitRoles = unshared.map((role, index): FitRole => (flags[index] === undefined ? role : { ...role, item: { ...role.item, flagWidth: flags[index] } }));
  const widths = cardWidths(roles, stays, groups);
  const widened = (fit: Fitted, index: number): Fitted => (widths[index] !== undefined && fit.width === undefined ? { ...fit, width: widths[index] } : fit);
  const all = [fitBoxPictures(fitRoles, comesFrom), fitCardPictures(fitRoles), fitTextPictures(fitRoles), fitSpecialPictures(fitRoles), restingFits(fitRoles)];
  const boxes = [...new Set(all.flatMap((fits) => [...fits.keys()]))]
    .sort((a, b) => a - b)
    .map((picture) => [picture, all.flatMap((fits) => fits.get(picture) ?? []).map(([index, fit]): [number, Fitted] => [index, widened(fit, index)])] as const);
  const changes = boxes.flatMap(([, each]) => each);
  const fits = fitShapes(fitRoles).map((fit, index): Fitted => {
    const own = changes.filter(([role]) => role === index).map(([, each]) => each);
    const shared = flags[index] === undefined ? {} : { flagWidth: flags[index] };
    return own[0] ? { ...special[index], ...fit, ...own[0], ...shared, ...(own.some(({ lines }) => lines) ? { lines: 2 } : {}), ...(own.some(({ captionLines }) => captionLines) ? { captionLines: 2 } : {}) } : { ...special[index], ...widened(fit, index), ...shared };
  });
  return { fits, pictures: shapeChanges(boxes, comesFrom, (index) => roles[index]?.shape) };
}

/** For every picture, the shapes that differ from those the element had in the picture it is compared with, or else from its first one. */
function shapeChanges(boxes: ReadonlyArray<readonly [picture: number, changes: ReadonlyArray<readonly [index: number, fit: Fitted]>]>, comesFrom: readonly number[], shapeOf: (index: number) => ElementShape | undefined): Map<number, Map<number, PlaceShape>> {
  const first = new Map<number, string>();
  const after = new Map<number, ReadonlyMap<number, string>>();
  return new Map(
    boxes.map(([picture, changes]) => {
      const last = new Map(stateBefore(after, comesFrom, picture));
      const changed = changes.flatMap(([index, { width, height, layout, variant, isCaptionOneLine, isFlagUnder }]): Array<[number, PlaceShape]> => {
        const own = shapeOf(index);
        const shape: PlaceShape = { ...(width !== undefined ? { width } : {}), ...(height !== undefined ? { height } : {}), ...(variant ? { variant } : {}), ...(isCaptionOneLine ? { isCaptionOneLine } : {}), ...(isFlagUnder ? { isFlagUnder } : {}), ...(own?.kind === 'group' ? { layout: layout ?? 'column' } : {}) };
        const now = JSON.stringify(shape);
        const before = last.get(index) ?? first.get(index);
        last.set(index, now);
        if (!first.has(index)) first.set(index, now);
        // Its content has the variant of its look, which the first picture may not use.
        const isOwn = before === undefined ? own?.kind !== 'card' || variant === undefined || variant === own.variant : before === now;
        return isOwn ? [] : [[index, shape]];
      });
      after.set(picture, last);
      return [picture, new Map(changed)];
    }),
  );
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
  return letters === undefined ? [] : [`${(uses.find(({ look }) => look !== 'text') ?? uses[0])?.where}: "${label}" is too long for a card; use at most ${letters} letters, or look text`];
}
