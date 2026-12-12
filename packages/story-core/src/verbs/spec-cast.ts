import { layoutEntry } from '../layouts/catalogue';
import { bodyItems, bodyLists, layoutOf, specLabel, type SpecItem, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import type { ScriptElement } from './cards';
import type { PlaceForm, PlaceShape } from './place-types';
import { castElements, type CastElement } from './spec-elements';
import type { Arrival } from './reveal-beats';
import { BOX_LOOKS, ICON_LOOKS, contentFor, drawnAs, type CastLook, type LookUse } from './spec-content';
import type { Spot } from './spec-fit';

/**
 * The cast of a storyboard: which element every label of the spec means, what is
 * on screen before and after each key snapshot, and the form each element shows in.
 * It decides from the spec alone.
 *
 * It walks the key snapshots once and follows every element from the picture it
 * enters in to the one it leaves in: its stay. A label that comes back starts
 * another stay. `castElements` then joins the stays one element can show in.
 */

export interface CastMention {
  id: string;
  /** The item with the icon and tone the element has in the whole story. */
  item: SpecItem;
  isNew: boolean;
  /** The look it has in this picture. */
  look: CastLook;
  /** What is drawn for it, which other key snapshots have a say in. */
  drawn: string;
  /** The form it shows in. */
  shows: PlaceForm;
  /** The same form, when it must be asked for. Omitted: it shows so already, or it enters whole. */
  form?: PlaceForm;
}

export interface CastBodyItem extends CastMention {
  /** The sub-items that appear in this picture. */
  newChildren: string[];
  /** All sub-items that show in it, by label. */
  holds: string[];
  /** The same, by id. */
  holdIds: string[];
}

/** An element that stays without being listed: its look, and where it was placed last. */
export interface CastRest {
  label: string;
  look: CastLook;
  from?: Spot;
}

export interface CastPicture {
  /** `1.2`. */
  label: string;
  snapshot: SpecKeySnapshot;
  title: CastMention[];
  main?: CastMention;
  items: CastBodyItem[];
  /** Id of a listed box → the sub-items that leave it. */
  leaving: Record<string, string[]>;
  /** Id of a box or a sub-item → its shape from this picture on, when that changes. */
  shapes: Record<string, PlaceShape>;
  /** What stays on screen unlisted (`others: keep`). */
  rest: CastRest[];
  /** What each item brings in, by label, for the say lines. */
  arrivals: Arrival[];
  /** The ids that are new, in order: each new item, and each new sub-item right after it. */
  units: string[];
  /** Their labels. */
  unitLabels: string[];
}

export interface Cast {
  elements: ScriptElement[];
  /** Per scene, one picture per key snapshot. */
  pictures: CastPicture[][];
  /** The label of every id, parts of elements included. */
  labelOf: ReadonlyMap<string, string>;
  issues: string[];
}

/** A look the spec asks for, and the key snapshot that does. */
export interface StayUse extends LookUse {
  where: string;
  /** Where it stands there. A sub-item stands in its box. */
  spot?: Spot;
  /** It enters there in a zoom pattern, which brings in whole elements only. */
  entersByZoom?: boolean;
}

/** One unbroken time on screen of one element. */
export interface Stay {
  label: string;
  /** Its icon and tone are the first ones given. */
  item: SpecItem;
  /** The stay of the box that holds it. */
  parent?: number;
  uses: readonly StayUse[];
  /** Number of the first and last picture it is in, over the whole story. */
  from: number;
  to: number;
}

/** How an element on screen shows. `inside`: the stay of the box it still sits in. */
interface Shown {
  look: CastLook;
  inside?: number;
}

type Screen = ReadonlyMap<number, Shown>;

/** A mention before its element is known: which stay it is, and its look before and in this picture. */
interface Mention {
  stay: number;
  look: CastLook;
  before?: CastLook;
  newChildren: number[];
  goneChildren: number[];
  holds: number[];
}

interface Picture {
  label: string;
  snapshot: SpecKeySnapshot;
  title: Mention[];
  main?: Mention;
  items: Mention[];
  rest: CastRest[];
}

interface Walk {
  stays: readonly Stay[];
  screen: Screen;
  issues: readonly string[];
}

type Region = 'title' | 'main' | 'body';

/** What a mention asks for, and where. */
interface Ask {
  item: SpecItem;
  region: Region;
  snapshot: SpecKeySnapshot;
  where: string;
  index: number;
  spot: Spot;
  /** Stays this picture already lists. */
  taken: ReadonlySet<number>;
}

const sameLabel = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
const isZoom = (snapshot: SpecKeySnapshot): boolean => snapshot.pattern === 'zoom-into' || snapshot.pattern === 'rail-detail';

export function castSpec(spec: StoryboardSpec): Cast {
  let walk: Walk = { stays: [], screen: new Map(), issues: [] };
  let index = 0;
  const scenes = spec.scenes.map((scene, sceneIndex) =>
    scene.snapshots.map((snapshot, snapshotIndex) => {
      const read = readPicture(walk, snapshot, specLabel(sceneIndex, snapshotIndex), index);
      walk = read.walk;
      index += 1;
      return read.picture;
    }),
  );
  const cast = castElements(walk.stays);
  let number = 0;
  const pictures = scenes.map((scene) => scene.map((picture) => castPicture(picture, cast, number++)));
  const issues = [...walk.issues, ...cast.issues, ...pictures.flat().flatMap((picture) => zoomItemIssues(picture))];
  return { elements: cast.script, pictures, labelOf: cast.labelOf, issues: [...new Set(issues)] };
}

/** One key snapshot: who every label is, then what is on screen after it. */
function readPicture(start: Walk, snapshot: SpecKeySnapshot, where: string, index: number): { walk: Walk; picture: Picture } {
  let walk: Walk = { ...start, issues: [...start.issues, ...repeatIssues(snapshot, where)] };
  const taken = new Set<number>();
  const mention = (item: SpecItem, region: Region, place = 0): Mention => {
    const read = readMention(walk, { item, region, snapshot, where, index, taken, spot: { snapshot, region, index: place, picture: index } });
    walk = read.walk;
    taken.add(read.mention.stay);
    return read.mention;
  };
  // A box that shrinks to its title loses what it held for good.
  const emptied = (read: Mention): Mention => (read.look === 'text' ? { ...read, goneChildren: heldBy(start.screen, read.stay) } : read);
  const title = (snapshot.title ?? []).map((item) => emptied(mention(item, 'title')));
  const main = snapshot.main && emptied(mention(snapshot.main, 'main'));
  const owners = bodyItems(snapshot).map((item, place) => ({ item, mention: mention(item, 'body', place) }));
  const listed = [...title, ...(main ? [main] : []), ...owners.map((owner) => owner.mention)];
  walk = { ...walk, issues: [...walk.issues, ...insideIssues(walk, listed, where)] };
  const items = owners.map(({ item, mention: owner }) => {
    const read = readSubItems(walk, owner, item.subItems ?? [], where, index, taken);
    walk = read.walk;
    return emptied({ ...owner, newChildren: read.added, goneChildren: read.gone, holds: owner.look === 'text' ? [] : read.holds });
  });
  const screen = screenAfter(walk.screen, snapshot, { listed, children: items.flatMap((item) => item.newChildren.map((stay) => ({ stay, owner: item.stay }))), gone: items.flatMap((item) => item.goneChildren) });
  const stays = walk.stays.map((stay, number) => (screen.has(number) ? { ...stay, to: index } : stay));
  return { walk: { ...walk, screen, stays }, picture: { label: where, snapshot, title, ...(main ? { main } : {}), items, rest: unlisted(walk, screen, listed) } };
}

/** The sub-items that show in a box. */
const heldBy = (screen: Screen, box: number): number[] => [...screen].filter(([, { inside }]) => inside === box).map(([stay]) => stay);

/** Elements on screen by themselves that the picture does not list. */
function unlisted(walk: Walk, screen: Screen, listed: readonly Mention[]): CastRest[] {
  return [...screen].flatMap(([stay, { look, inside }]) => {
    if (inside !== undefined || listed.some((mention) => mention.stay === stay)) return [];
    const { label, uses } = walk.stays[stay] as Stay;
    const from = uses.at(-1)?.spot;
    return [{ label, look, ...(from ? { from } : {}) }];
  });
}

/** The same label twice in one list, or in two of title, main and body. Different columns, rows and boxes may repeat one. */
function repeatIssues(snapshot: SpecKeySnapshot, where: string): string[] {
  const body = bodyItems(snapshot);
  const lists = [snapshot.title ?? [], ...bodyLists(snapshot), ...body.map((item) => item.subItems ?? [])];
  const twice = lists.flatMap((list) => list.filter((item, index) => list.findIndex((other) => sameLabel(other.label, item.label)) < index));
  const regions: Array<[string, readonly SpecItem[]]> = [['title', snapshot.title ?? []], ['main', snapshot.main ? [snapshot.main] : []], ['items', body]];
  const across = regions.flatMap(([name, list], index) =>
    regions.slice(index + 1).flatMap(([other, others]) =>
      list.filter((item) => others.some((each) => sameLabel(each.label, item.label))).map((item) => `${where}: "${item.label}" is in both ${name} and ${other}; list it once`),
    ),
  );
  return [...twice.map((item) => `${where}: "${item.label}" is listed twice; list each element once`), ...across];
}

/** An item listed next to the box it sits in, or was taken out of: it is still a part of it. */
function insideIssues(walk: Walk, listed: readonly Mention[], where: string): string[] {
  const stays = new Set(listed.map((mention) => mention.stay));
  return listed.flatMap(({ stay }) => {
    const inside = walk.stays[stay]?.parent;
    return inside !== undefined && stays.has(inside)
      ? [`${where}: "${walk.stays[stay]?.label}" is inside "${walk.stays[inside]?.label}", and both are listed; list only the box, or only the item`]
      : [];
  });
}

/** Who a label means: an element on screen that stands by itself, then one inside a box on screen, else one that enters. */
function readMention(walk: Walk, ask: Ask): { walk: Walk; mention: Mention } {
  const matches = [...walk.screen.keys()].sort((a, b) => a - b).filter((stay) => !ask.taken.has(stay) && sameLabel(walk.stays[stay]?.label ?? '', ask.item.label));
  const known = matches.find((stay) => walk.screen.get(stay)?.inside === undefined) ?? matches[0];
  const found = known !== undefined && becomesBox(walk, known, ask) ? undefined : known;
  const isStacked = ask.region === 'body' && isList(ask.snapshot);
  if (found === undefined) {
    const look = newLook(ask);
    const stay: Stay = { label: ask.item.label, item: plain(ask.item), uses: [{ look, isStacked, where: ask.where, spot: ask.spot, ...(isZoom(ask.snapshot) ? { entersByZoom: true } : {}) }], from: ask.index, to: ask.index };
    return { walk: { ...walk, stays: [...walk.stays, stay] }, mention: { stay: walk.stays.length, look, ...NO_CHILDREN } };
  }
  const before = walk.screen.get(found)?.look ?? 'icon-label';
  const use: StayUse = { look: keptLook(ask, before), isStacked, where: ask.where, spot: ask.spot };
  const kept = keepStay(walk.stays[found] as Stay, ask.item, before, use);
  const stays = walk.stays.map((stay, number) => (number === found ? kept.stay : stay));
  const isIconToRail = ask.region === 'main' && ask.snapshot.pattern === 'rail-detail' && ICON_LOOKS.has(before);
  const railIssues = isIconToRail ? [`${ask.where} (rail-detail): "${ask.item.label}" shows only its icon already; use layout sidebar`] : [];
  return { walk: { ...walk, stays, issues: [...walk.issues, ...kept.issues, ...railIssues] }, mention: { stay: found, look: kept.look, before, ...NO_CHILDREN } };
}

/**
 * A sub-item asked for as a box of its own is another element: as one, it would be an
 * empty box in the picture that holds it. Next to the box it sits in it stays the
 * same, and is refused.
 */
function becomesBox(walk: Walk, found: number, { item, region, snapshot }: Ask): boolean {
  const parent = walk.stays[found]?.parent;
  const look = askedLook(item, region, snapshot);
  if (parent === undefined || look === undefined || !BOX_LOOKS.has(look)) return false;
  const all = [...(snapshot.title ?? []), ...(snapshot.main ? [snapshot.main] : []), ...bodyItems(snapshot)];
  return !all.some(({ label }) => sameLabel(label, walk.stays[parent]?.label ?? ''));
}

const NO_CHILDREN: Pick<Mention, 'newChildren' | 'goneChildren' | 'holds'> = { newChildren: [], goneChildren: [], holds: [] };

const plain = ({ label, icon, tone }: SpecItem): SpecItem => ({ label, ...(icon ? { icon } : {}), ...(tone ? { tone } : {}) });

/** The items stand one under another, each as a line of a list. */
function isList(snapshot: SpecKeySnapshot): boolean {
  return ['column', 'columns', 'sidebar'].includes(layoutOf(snapshot) ?? '');
}

/** The look of an element that enters: the one asked for, else the one its place and its icon call for. */
function newLook({ item, region, snapshot }: Ask): CastLook {
  const asked = askedLook(item, region, snapshot);
  if (asked) return asked;
  const layout = layoutOf(snapshot);
  if (region === 'main' && item.icon) return layout === 'sidebar' ? 'icon-only' : (layoutEntry(snapshot)?.defaults.mainLook ?? 'icon-label');
  return item.icon || (region === 'body' && layout !== 'center') ? 'icon-label' : 'text';
}

/** The look of an element that stays: the one asked for, else the one it has. A title shows its label. */
function keptLook({ item, region, snapshot }: Ask, before: CastLook): CastLook {
  if (region === 'title') return ICON_LOOKS.has(before) ? 'named' : before === 'container' ? 'text' : before;
  if (snapshot.pattern === 'rail-detail' && region === 'main') return 'icon-only';
  return askedLook(item, region, snapshot) ?? before;
}

function askedLook(item: SpecItem, region: Region, snapshot: SpecKeySnapshot): CastLook | undefined {
  if (region === 'title') return undefined;
  if (region === 'main') return snapshot.mainLook;
  return item.subItems?.length ? 'container' : snapshot.look;
}

/** The stay with one more look, or what is wrong with asking for it while the element is on screen. */
function keepStay(stay: Stay, item: SpecItem, before: CastLook, use: StayUse): { stay: Stay; look: CastLook; issues: string[] } {
  const { where } = use;
  const name = `"${stay.label}"`;
  const last = stay.uses.at(-1)?.where ?? where;
  const hasShownIcon = stay.uses.some(({ look }) => look !== 'text' && !BOX_LOOKS.has(look));
  const isOtherIcon = item.icon !== undefined && item.icon !== stay.item.icon && (stay.item.icon !== undefined || hasShownIcon);
  const isOtherTone = item.tone !== undefined && item.tone !== stay.item.tone;
  const had = (kind: string, own: string | undefined, now = ''): string =>
    `${where}: ${name} had ${own ? `${kind} ${bare(own)}` : `no ${kind} ${bare(now)}`} in ${last}${own ? `, not ${bare(now)}` : ''}; an icon and a tone hold for the whole story, so give it the same one everywhere`;
  const issues = [...(isOtherIcon ? [had('icon', stay.item.icon, item.icon)] : []), ...(isOtherTone ? [had('tone', stay.item.tone, item.tone)] : [])];
  const merged: SpecItem = { ...stay.item, ...(item.icon && !stay.item.icon && !isOtherIcon ? { icon: item.icon } : {}) };
  const clash = lookIssue(stay, before, use);
  if (clash) return { stay: { ...stay, item: merged }, look: before, issues: [...issues, `${where}: ${clash}`] };
  return { stay: { ...stay, item: merged, uses: [...stay.uses, use] }, look: use.look, issues };
}

const bare = (name: string): string => name.replace(/^lucide:/, '');
const LOOK_WORDS: Partial<Record<CastLook, string>> = { 'icon-only': 'an icon alone', named: 'an icon with its label' };
export const lookWord = (look: CastLook): string => LOOK_WORDS[look] ?? look;

/** Why an element on screen can't take this look. */
function lookIssue(stay: Stay, before: CastLook, use: StayUse): string | undefined {
  const name = `"${stay.label}"`;
  const last = stay.uses.at(-1)?.where ?? '';
  if (ICON_LOOKS.has(before) && use.look === 'text') return `${name} shows only its icon in ${last} and can't turn straight into its text; show it as icon-label in between`;
  if (before === 'text' && ICON_LOOKS.has(use.look)) return `${name} shows only its text in ${last} and can't turn straight into its icon; show it as icon-label in between`;
  if (!('conflict' in contentFor([...stay.uses, use]))) return undefined;
  const other = stay.uses.find((earlier) => 'conflict' in contentFor([earlier, use])) ?? stay.uses.at(-1);
  return other && `${name} is ${lookWord(other.look)} in ${other.where} and can't become ${lookWord(use.look)} while it stays on screen; use one look for both`;
}

/**
 * The sub-items of a box: those on screen in it stay, the others appear, and what it
 * held and no longer lists leaves. A box listed without any keeps what it holds.
 */
function readSubItems(start: Walk, owner: Mention, subItems: readonly SpecItem[], where: string, index: number, taken: ReadonlySet<number>): { walk: Walk; added: number[]; gone: number[]; holds: number[] } {
  const held = heldBy(start.screen, owner.stay);
  const isListed = (stay: number): boolean => subItems.some((item) => sameLabel(item.label, start.stays[stay]?.label ?? ''));
  const gone = subItems.length > 0 ? held.filter((stay) => !isListed(stay)) : [];
  const box = start.stays[owner.stay]?.label ?? '';
  const read = subItems.reduce<{ walk: Walk; added: number[] }>(
    ({ walk, added }, item) => {
      const matches = [...walk.screen].filter(([stay]) => sameLabel(walk.stays[stay]?.label ?? '', item.label));
      const own = matches.find(([, shown]) => shown.inside === owner.stay);
      const use: StayUse = { look: 'icon-label', isStacked: false, where };
      if (own) {
        const kept = keepStay(walk.stays[own[0]] as Stay, item, own[1].look, { ...use, look: own[1].look });
        const stays = walk.stays.map((stay, number) => (number === own[0] ? kept.stay : stay));
        return { walk: { ...walk, stays, issues: [...walk.issues, ...kept.issues] }, added };
      }
      const alone = matches.find(([stay, shown]) => shown.inside === undefined && !taken.has(stay));
      const issues = alone ? [`${where}: "${item.label}" stands by itself on screen and can't move into "${box}"; list it next to the box, or inside it from the start`] : [];
      const child: Stay = { label: item.label, item: plain(item), parent: owner.stay, uses: [use], from: index, to: index };
      return { walk: { ...walk, stays: [...walk.stays, child], issues: [...walk.issues, ...issues] }, added: [...added, walk.stays.length] };
    },
    { walk: start, added: [] },
  );
  return { ...read, gone, holds: [...held.filter((stay) => !gone.includes(stay)), ...read.added] };
}

interface Listed {
  listed: readonly Mention[];
  children: ReadonlyArray<{ stay: number; owner: number }>;
  /** Sub-items that leave their box. */
  gone: readonly number[];
}

/** What is on screen after a picture: what it lists, the contents of its boxes, and with `others: keep` the rest. */
function screenAfter(before: Screen, snapshot: SpecKeySnapshot, { listed, children, gone }: Listed): Screen {
  const keepsRest = snapshot.others === 'keep' && !isZoom(snapshot);
  const rest = [...before].filter(([stay, shown]) => (shown.inside !== undefined ? !gone.includes(stay) : keepsRest));
  const next = new Map<number, Shown>([
    ...rest,
    ...children.map(({ stay, owner }): [number, Shown] => [stay, { look: 'icon-label', inside: owner }]),
    ...listed.map(({ stay, look }): [number, Shown] => [stay, { look }]),
  ]);
  // A box that left, or that shows only its text, shows nothing inside.
  return new Map([...next].filter(([, { inside }]) => inside === undefined || (next.get(inside)?.look ?? 'text') !== 'text'));
}

/** The picture with its elements' ids and the forms to ask for. */
function castPicture(picture: Picture, { elements, shapes }: Pick<ReturnType<typeof castElements>, 'elements' | 'shapes'>, number: number): CastPicture {
  const mention = ({ stay, look, before }: Mention): CastMention => {
    const { id, item, formOf, shape, isWrapped } = elements[stay] as CastElement;
    const form = formOf(look);
    const now = before === undefined ? 'whole' : formOf(before);
    return { id, item, isNew: before === undefined, look, drawn: `${drawnAs(shape, form)}${isWrapped && shape.kind === 'group' ? ', label on two lines' : ''}`, shows: form, ...(form === now ? {} : { form }) };
  };
  const idOf = (stay: number): string => (elements[stay] as CastElement).id;
  const labelOf = (stay: number): string => (elements[stay] as CastElement).item.label;
  const items = picture.items.map((item) => ({ ...mention(item), newChildren: item.newChildren.map(idOf), holds: item.holds.map(labelOf), holdIds: item.holds.map(idOf) }));
  const losing = [...picture.title, ...(picture.main ? [picture.main] : []), ...picture.items].filter((each) => each.goneChildren.length > 0);
  const added = picture.items.flatMap((item) => [...(item.before === undefined ? [item.stay] : []), ...item.newChildren]).map((stay) => elements[stay] as CastElement);
  return {
    label: picture.label,
    snapshot: picture.snapshot,
    title: picture.title.map(mention),
    ...(picture.main ? { main: mention(picture.main) } : {}),
    items,
    leaving: Object.fromEntries(losing.map((each) => [idOf(each.stay), each.goneChildren.map(idOf)])),
    shapes: shapes.get(number) ?? {},
    rest: picture.rest,
    arrivals: picture.items.map((item) => ({ owner: labelOf(item.stay), isNew: item.before === undefined, children: item.newChildren.map(labelOf) })),
    units: added.map(({ id }) => id),
    unitLabels: added.map(({ item }) => item.label),
  };
}

/** The zoom patterns bring in whole elements only. */
function zoomItemIssues({ label, snapshot, items }: CastPicture): string[] {
  if (!isZoom(snapshot)) return [];
  return items.flatMap(({ item, form, newChildren }) => {
    if (form === undefined && newChildren.length === 0) return [];
    if (form === 'icon' || form === 'title') return [`${label} (${snapshot.pattern}): "${item.label}" shows only its ${form === 'icon' ? 'icon' : 'text'} here and more of it in another key snapshot; give it one look in both`];
    return [`${label} (${snapshot.pattern}): "${item.label}" can't be a box here; show its sub-items as items, or use another layout`];
  });
}
