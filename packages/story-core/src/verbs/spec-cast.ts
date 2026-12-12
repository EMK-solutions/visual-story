import { layoutEntry } from '../layouts/catalogue';
import { shownSnapshot } from '../layouts/via-picture';
import { bodyItems, bodyLists, everyItem, layoutOf, mainOf, specLabel, type SpecItem, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import type { Ask, Cast, CastBodyItem, CastCamera, CastMention, CastPicture, CastRest, LookClash, Mention, Picture, Region, Restated, Stay, StayUse, Walk } from './spec-cast-types';
import { castElements, type CastElement } from './spec-elements';
import { BOX_LOOKS, HOLDER_LOOKS, ICON_LOOKS, contentFor, drawnAs, type CastLook, type LookUse } from './spec-content';
import { hasMarks, marksOf, pictureMarks, type MarkedMention, type MarkKey, type Marks, type PictureMarks } from './spec-marks';
import { specialFor } from './spec-special';
import { isAloneInView, isZoomedInto, keepsPins, openingOf, pinsAfter, stayOf, withPicture, type Camera, type Opening, type Screen, type Shown } from './spec-views';
import { afterSpotlight, namedByLabel, spotlightOf } from './spotlight';

/**
 * The cast of a storyboard: which element every label of the spec means, what is
 * on screen before and after each key snapshot, and the form each element shows in.
 * It decides from the spec alone.
 *
 * It walks the key snapshots once and follows every element from the picture it
 * enters in to the one it leaves in: its stay. A label that comes back starts
 * another stay. `castElements` then joins the stays one element can show in.
 */

export type { CastMention, CastBodyItem, CastRest, CastPicture, CastCamera, Cast, StayUse, Stay } from './spec-cast-types';

const sameLabel = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

interface WalkedSpec {
  walk: Walk;
  scenes: Picture[][];
}

function walkSpec(spec: StoryboardSpec, cards: ReadonlySet<number>): WalkedSpec {
  let walk: Walk = { cards, clashes: [], stays: [], screen: new Map(), views: [], pins: new Set(), shown: -1, snapshots: [], issues: [], restated: [] };
  let index = 0;
  const scenes = spec.scenes.map((scene, sceneIndex) =>
    scene.snapshots.map((snapshot, snapshotIndex) => {
      const read = readPicture(walk, snapshot, specLabel(sceneIndex, snapshotIndex), index);
      walk = read.walk;
      index += 1;
      return read.picture;
    }),
  );
  return { walk, scenes };
}

/**
 * An icon over its label by default is no reason to refuse a look that is asked for later: the
 * items of that picture are cards from the start then, all of them alike.
 */
function walkWithCards(spec: StoryboardSpec): WalkedSpec & { cardsFor: ReadonlyMap<number, LookClash> } {
  const cardsFor = new Map<number, LookClash>();
  let walked = walkSpec(spec, new Set());
  for (let clashes = walked.walk.clashes; clashes.length > 0; clashes = clashes.slice(1)) {
    const clash = clashes[0] as LookClash;
    const source = walked.scenes.flat().map(({ snapshot, written }, index) => (!written && snapshot.look === undefined && index <= clash.from && !cardsFor.has(index) && layoutEntry(snapshot)?.itemLook?.(snapshot) !== undefined ? index : -1)).reduce((a, b) => Math.max(a, b), -1);
    if (source < 0) continue;
    const next = walkSpec(spec, new Set([...cardsFor.keys(), source]));
    if (next.walk.clashes.length >= walked.walk.clashes.length) continue;
    cardsFor.set(source, clash);
    walked = next;
    clashes = [clash, ...next.walk.clashes];
  }
  return { ...walked, cardsFor };
}

export function castSpec(spec: StoryboardSpec): Cast {
  const { walk, scenes, cardsFor } = walkWithCards(spec);
  const cast = castElements(walk.stays, scenes.flat().map(({ from }) => from));
  const marks = pictureMarks(scenes.flat().map((picture) => markedMentions(picture, cast.elements)), scenes.flat().map(({ from }) => from));
  let number = 0;
  const read = scenes.map((scene) => scene.map((picture): CastPicture => {
    const clash = cardsFor.get(number);
    return { ...castPicture(picture, { ...cast, marks }, number++), ...(clash ? { cardsFor: clash } : {}) };
  }));
  const pictures = read.map((scene) => scene.map((picture) => (picture.camera?.isPlain ? withAgain(picture, read.flat()[picture.from]) : picture)));
  const issues = [...walk.issues, ...cast.issues];
  return { elements: cast.script, pictures, labelOf: cast.labelOf, issues: [...new Set(issues)], restated: walk.restated };
}

const withAgain = (picture: CastPicture, again: CastPicture | undefined): CastPicture => (again ? { ...picture, again } : picture);

/** One key snapshot: what its `via` does, who every label is, then what is on screen after it. */
function readPicture(before: Walk, given: SpecKeySnapshot, where: string, index: number): { walk: Walk; picture: Picture } {
  const lastIn = (label: string): string | undefined => before.stays.filter((stay) => sameLabel(stay.label, label)).at(-1)?.uses.at(-1)?.where;
  const opening = openingOf(before, given, where, (stay) => before.stays[stay]?.label ?? '', lastIn);
  const { snapshot, written, next, issues } = readAs(before, opening, shownSnapshot(given));
  const start: Walk = { ...before, screen: opening.screen, views: opening.views, pins: opening.pins, snapshots: [...before.snapshots, next], issues: [...before.issues, ...opening.issues, ...issues.map((issue) => `${where}: ${issue}`)] };
  if (opening.camera?.isPlain) return plainBack(start, opening, snapshot, where, index);
  let walk: Walk = { ...start, issues: [...start.issues, ...repeatIssues(written ?? snapshot, where)] };
  const taken = new Set<number>();
  const mention = (item: SpecItem, region: Region, place = 0, stands = region): Mention => {
    const read = readMention(walk, { item, region, snapshot, ...(written ? { written } : {}), where, index, taken, spot: { snapshot, region: stands, index: place, picture: index } });
    walk = read.walk;
    taken.add(read.mention.stay);
    return read.mention;
  };
  // A box that shrinks to its title loses what it held for good.
  const emptied = <Read extends Mention>(read: Read): Read => (read.look === 'text' ? { ...read, goneChildren: heldBy(start.screen, read.stay).filter((stay) => !taken.has(stay)) } : read);
  const titles = (snapshot.title ?? []).map((item) => mention(item, 'title'));
  const first = mainOf(snapshot);
  const mains = first && mention(first, 'main');
  const heads = (snapshot.headers ?? []).map((item, place) => mention(item, 'header', place));
  const owners = bodyItems(snapshot).map((item, place) => ({ item, mention: item === snapshot.main ? { ...mention(item, 'main', place, 'body'), isMain: true as const } : mention(item, 'body', place) }));
  const title = titles.map(emptied);
  const main = mains && emptied(mains);
  const headers = heads.map(emptied);
  const listed = [...title, ...(main ? [main] : []), ...headers, ...owners.map((owner) => owner.mention)];
  walk = { ...walk, issues: [...walk.issues, ...(written ? [] : insideIssues(walk, listed, where, opening.camera?.into))] };
  const items = owners.map(({ item, mention: owner }) => {
    const read = readSubItems(walk, owner, item.subItems ?? [], where, index, taken);
    walk = read.walk;
    return emptied({ ...owner, newChildren: read.added, goneChildren: read.gone, holds: owner.look === 'text' ? [] : read.holds });
  });
  const isPinned = keepsPins(snapshot, start.pins);
  const screen = screenAfter(walk.screen, snapshot, { pins: isPinned ? start.pins : undefined, listed, children: items.flatMap((item) => item.newChildren.map((stay) => ({ stay, owner: item.stay, look: partLook(item.look) }))), gone: items.flatMap((item) => item.goneChildren) });
  const all = listed.map(({ stay }) => stay);
  const pins = pinsAfter(start.pins, snapshot, { all, body: items.map(({ stay }) => stay) }, screen);
  const areOthersDim = snapshot.others === 'dim' && start.pins.size > 0 && (opening.camera === undefined || opening.camera.move === 'back');
  const pinned = isPinned || areOthersDim ? { pinned: [...start.pins].filter((stay) => screen.has(stay) && !all.includes(stay)), hasUnpinned: [...start.screen].some(([stay, { inside }]) => inside === undefined && !screen.has(stay)) } : {};
  const camera = opening.camera ? { camera: opening.camera } : {};
  // A sub-item that stood by itself and leaves does not slip back into its box.
  const alone = [...start.screen].filter(([stay, { inside }]) => inside === undefined && !screen.has(stay)).map(([stay]) => stay);
  const withoutAlone = <Read extends Mention>(read: Read): Read => ({ ...read, goneChildren: [...read.goneChildren, ...alone.filter((stay) => walk.stays[stay]?.parent === read.stay && !read.goneChildren.includes(stay))] });
  return {
    walk: { ...walk, screen, pins, shown: index, stays: shownOn(walk.stays, screen, index) },
    picture: { label: where, snapshot, ...(written ? { written } : {}), title: title.map(withoutAlone), ...(main ? { main: withoutAlone(main) } : {}), headers: headers.map(withoutAlone), items: items.map(withoutAlone), dimmed: written ? dimmedIn(walk, written, [...(main ? [main] : []), ...items]) : [], rest: unlisted(walk, screen, listed, start.pins), from: opening.from, ...camera, ...pinned },
  };
}

/** The key snapshot to read: the one given, or the picture before it when this one only puts a spotlight on it. `next`: what a spotlight after it repeats. */
function readAs({ snapshots, stays }: Walk, { screen, from }: Opening, given: SpecKeySnapshot): { snapshot: SpecKeySnapshot; written?: SpecKeySnapshot; next: SpecKeySnapshot; issues: string[] } {
  const isOnScreen = (label: string): boolean => stayOf(screen, label, (stay) => stays[stay]?.label ?? '') !== undefined;
  const shown = [...screen].map(([stay, { marks }]) => ({ label: stays[stay]?.label ?? '', ...(marks?.caption !== undefined ? { caption: marks.caption } : {}) }));
  const { snapshot: written, issues } = namedByLabel(given, shown);
  const before = snapshots[from];
  const again = spotlightOf(written, { snapshot: before, isOnScreen });
  return again && before ? { snapshot: again, written, next: afterSpotlight(again, before), issues } : { snapshot: written, next: written, issues };
}

/** Those the written key snapshot does not list, neither the element nor what it holds. */
function dimmedIn(walk: Walk, written: SpecKeySnapshot, mentions: readonly Mention[]): number[] {
  const lit = everyItem(written).map(({ label }) => label);
  const isLit = (stay: number): boolean => lit.some((label) => sameLabel(label, walk.stays[stay]?.label ?? ''));
  return mentions.filter(({ stay, holds }) => ![stay, ...holds].some(isLit)).map(({ stay }) => stay);
}

/** The earlier picture again: nothing is read, and what it shows is back on screen. */
function plainBack(walk: Walk, { camera, from }: Opening, snapshot: SpecKeySnapshot, where: string, index: number): { walk: Walk; picture: Picture } {
  return { walk: { ...walk, shown: from, stays: shownOn(walk.stays, walk.screen, index) }, picture: { label: where, snapshot, title: [], headers: [], items: [], dimmed: [], rest: [], from, ...(camera ? { camera } : {}) } };
}

const shownOn = (stays: readonly Stay[], screen: Screen, index: number): Stay[] =>
  stays.map((stay, number) => (screen.has(number) ? { ...stay, to: index, spans: withPicture(stay.spans, index) } : stay));

/** The sub-items that show in a box. */
const heldBy = (screen: Screen, box: number): number[] => [...screen].filter(([, { inside }]) => inside === box).map(([stay]) => stay);

/** Elements on screen by themselves that the picture does not list. */
function unlisted(walk: Walk, screen: Screen, listed: readonly Mention[], pins: ReadonlySet<number>): CastRest[] {
  return [...screen].flatMap(([stay, { look, inside, marks }]) => {
    if (inside !== undefined || listed.some((mention) => mention.stay === stay)) return [];
    const { label, uses, item } = walk.stays[stay] as Stay;
    const from = uses.at(-1)?.spot;
    return [{ label, look, ...(marks && hasMarks(marks) ? { marks } : {}), ...(item.icon ? { icon: item.icon } : {}), ...(item.tone ? { tone: item.tone } : {}), ...(from ? { from } : {}), ...(pins.has(stay) ? { isPinned: true as const } : {}) }];
  });
}

/** The same label twice in one list, or in two of title, main, headers and body. Different columns, rows and boxes may repeat one. */
function repeatIssues(snapshot: SpecKeySnapshot, where: string): string[] {
  const body = bodyItems(snapshot);
  const lists = [snapshot.title ?? [], snapshot.headers ?? [], ...bodyLists(snapshot), ...body.map((item) => item.subItems ?? [])];
  const twice = lists.flatMap((list) => list.filter((item, index) => list.findIndex((other) => sameLabel(other.label, item.label)) < index));
  const regions: Array<[string, readonly SpecItem[]]> = [['title', snapshot.title ?? []], ['main', snapshot.main ? [snapshot.main] : []], ['headers', snapshot.headers ?? []], ['items', body.filter((item) => item !== snapshot.main)]];
  const across = regions.flatMap(([name, list], index) =>
    regions.slice(index + 1).flatMap(([other, others]) =>
      list.filter((item) => others.some((each) => sameLabel(each.label, item.label))).map((item) => `${where}: "${item.label}" is in both ${name} and ${other}; list it once`),
    ),
  );
  return [...twice.map((item) => `${where}: "${item.label}" is listed twice; ${twiceAdvice(item, snapshot)}`), ...across];
}

/** Elements are told apart by their labels, so two equal numbers have to differ in one. */
function twiceAdvice({ label, caption }: SpecItem, { look }: SpecKeySnapshot): string {
  const word = caption?.trim().split(/\s+/)[0]?.toLowerCase();
  return look === 'stat' && word ? `write what each one counts in its label, such as "${label} ${word}"` : 'list each element once';
}

/**
 * An item listed next to the box it sits in, or was taken out of: it is still a part of
 * it. The box a zoom moved into shows as its label, so its items may stand next to it.
 */
function insideIssues(walk: Walk, listed: readonly Mention[], where: string, into: number | undefined): string[] {
  const isLabel = (box: Mention): boolean => box.look === 'text' && (box.stay === into || (box.stay === walk.views.at(-1)?.into && box.before === 'text'));
  const stays = new Set(listed.filter((mention) => !isLabel(mention)).map((mention) => mention.stay));
  return listed.flatMap(({ stay }) => {
    const inside = walk.stays[stay]?.parent;
    return inside !== undefined && stays.has(inside)
      ? [`${where}: "${walk.stays[stay]?.label}" is inside "${walk.stays[inside]?.label}", and both are listed; list only the box, or only the item`]
      : [];
  });
}

/** Who a label means: an element on screen that stands by itself, then one inside a box on screen, else one that enters. */
function readMention(walk: Walk, ask: Ask): { walk: Walk; mention: Mention } {
  const known = stayOf(walk.screen, ask.item.label, (stay) => walk.stays[stay]?.label ?? '', ask.taken);
  const found = known !== undefined && (becomesBox(walk, known, ask) || isOtherInside(walk, known, ask)) ? undefined : known;
  const isStacked = ask.region === 'body' && isList(ask.snapshot);
  const layout = ask.spot.region === 'body' ? layoutOf(ask.snapshot) : undefined;
  const stands = { isStacked, ...(layout ? { layout } : {}), where: ask.where };
  const inBody = (marks: Marks): Pick<StayUse, 'isMarked'> => (hasMarks(marks) && (ask.region === 'body' || ask.region === 'main') ? { isMarked: true } : {});
  const isZoomed = found !== undefined && isZoomedInto(walk.views, found);
  if (found === undefined) {
    // Another element for a sub-item, but the same thing: it has its icon and tone.
    const { number: numberBefore, ...earlier } = known === undefined ? marksBefore(walk, ask) : { ...walk.stays[known]?.item };
    const item = { ...earlier, ...plain(ask.item) };
    const marks = marksOf({ ...item, number: numberOf(ask) ?? numberBefore });
    const look = newLook({ ...ask, item: { ...ask.item, ...item } }, standingLooks(walk, ask.snapshot), { hadIcon: hadIcon(walk, ask), isCard: walk.cards.has(ask.index) });
    const stay: Stay = { label: ask.item.label, item, ...marksOf({ number: marks.number }), uses: [{ look, ...stands, ...inBody(marks), spot: { ...ask.spot, ...marks } }], from: ask.index, to: ask.index, spans: [] };
    return { walk: { ...walk, stays: [...walk.stays, stay] }, mention: { stay: walk.stays.length, look, ...NO_CHILDREN, marks } };
  }
  const shown = walk.screen.get(found);
  const before = shown?.look ?? 'icon-label';
  const marks = marksNow(walk.stays[found] as Stay, shown?.marks, ask);
  const isMarkNew = (key: MarkKey): boolean => marks[key] !== undefined && shown?.marks?.[key] === undefined;
  const look = isZoomed ? ownLook(ask, before, walk.stays[found] as Stay, listsParts(walk, found, ask.snapshot)) : keptLook(ask, before, walk.stays[found] as Stay);
  // What it gets there needs room, so its card is shaped anew.
  const isAlone = isAloneInView(walk.views, found, ask.snapshot, ask.region) && !(['caption', 'status', 'number'] as const).some(isMarkNew);
  const use: StayUse = { look, ...stands, ...inBody(marks), ...(isZoomed ? { isZoomed } : {}), ...(isAlone ? {} : { spot: { ...ask.spot, ...marks } }) };
  const kept = keepStay(walk.stays[found] as Stay, givenIn(ask), before, use);
  const own: Stay = { ...marksOf({ number: marks.number }), ...kept.stay };
  const stays = walk.stays.map((stay, number) => (number === found ? own : stay));
  return { walk: { ...walk, stays, issues: [...walk.issues, ...kept.issues], clashes: [...walk.clashes, ...(kept.hasClash ? [{ label: own.label, look, where: ask.where, from: own.from }] : [])], restated: [...walk.restated, ...kept.restated] }, mention: { stay: found, look: kept.look, before, ...NO_CHILDREN, marks, ...(isMarkNew('caption') ? { isCaptionNew: true as const } : {}), ...(isMarkNew('status') ? { isStatusNew: true as const } : {}) } };
}

/** What the key snapshot itself says of it. A highlight repeats the rest from the picture before it, so what is wrong with that is told there. */
const givenIn = ({ item, written }: Ask): SpecItem => (written ? (everyItem(written).find(({ label }) => sameLabel(label, item.label)) ?? { label: item.label }) : item);

/** Its place in the body, when the picture numbers its items. */
const numberOf = ({ snapshot, spot }: Ask): number | undefined => (snapshot.numbers === true && spot.region === 'body' ? spot.index + 1 : undefined);

/** The marks of an element that stays: those it has on screen, and those this picture gives it. One it had only in a picture the camera came back from is not here. Each is the first one given. */
function marksNow({ item, number }: Stay, shown: Marks | undefined, ask: Ask): Marks {
  const given: Marks = { caption: ask.item.caption, status: ask.item.status, number: numberOf(ask) };
  const own: Marks = { caption: item.caption, status: item.status, number };
  const pick = <Key extends MarkKey>(key: Key): Marks[Key] => (shown?.[key] === undefined && given[key] === undefined ? undefined : (own[key] ?? given[key]));
  return marksOf({ caption: pick('caption'), status: pick('status'), number: pick('number') });
}

/** The caption, status and number of a label that left and comes back: they hold for the whole story. Its icon and tone come back with its element (`earlierMarks`). */
function marksBefore({ stays, screen }: Walk, { item, index }: Ask): Marks {
  const last = stays.filter((stay, number) => stay.to < index && !screen.has(number) && sameLabel(stay.label, item.label)).at(-1);
  return marksOf({ ...last?.item, number: last?.number });
}

/** The label left with an icon, which it has again when it comes back. */
const hadIcon = ({ stays, screen }: Walk, { item, index }: Ask): boolean => stays.some((stay, number) => stay.to < index && !screen.has(number) && stay.item.icon !== undefined && sameLabel(stay.label, item.label));

/**
 * A sub-item asked for as a box of its own is another element: as one, it would be an
 * empty box in the picture that holds it. Next to the box it sits in it stays the
 * same, and is refused.
 */
function becomesBox(walk: Walk, found: number, { item, region, snapshot }: Ask): boolean {
  const parent = walk.stays[found]?.parent;
  const look = askedLook(item, region, snapshot);
  if (parent === undefined || look === undefined || !HOLDER_LOOKS.has(look)) return false;
  const all = [...(snapshot.title ?? []), ...(snapshot.main ? [snapshot.main] : []), ...bodyItems(snapshot)];
  return !all.some(({ label }) => sameLabel(label, walk.stays[parent]?.label ?? ''));
}

/**
 * In the picture of a zoom into a box, a sub-item that would be drawn in another way
 * than in the box is another element: the overview must not change for it.
 */
function isOtherInside(walk: Walk, found: number, { item, region, snapshot, where, spot }: Ask): boolean {
  const { parent, uses } = walk.stays[found] as Stay;
  const look = askedLook(item, region, snapshot);
  if (parent === undefined || look === undefined || !isZoomedInto(walk.views, parent)) return false;
  // Listed next to it as a box, the box still holds the item, and the picture is refused.
  const standsAsBox = [...bodyItems(snapshot), ...(snapshot.main && snapshot.mainLook ? [snapshot.main] : [])].some(({ label }) => sameLabel(label, walk.stays[parent]?.label ?? ''));
  if (standsAsBox) return false;
  const [now, next] = [contentFor(uses), contentFor([...uses, { look, isStacked: false, ...(spot.region === 'body' ? { layout: layoutOf(snapshot) } : {}) }])];
  return 'conflict' in next || ('shape' in now && drawnAs(now.shape, 'whole') !== drawnAs(next.shape, 'whole'));
}

const NO_CHILDREN: Pick<Mention, 'newChildren' | 'goneChildren' | 'holds'> = { newChildren: [], goneChildren: [], holds: [] };

const plain = ({ label, icon, tone, status, caption }: SpecItem): SpecItem => ({ label, ...(icon ? { icon } : {}), ...(tone ? { tone } : {}), ...(status ? { status } : {}), ...(caption !== undefined ? { caption } : {}) });

/** The items stand one under another, each as a line of a list. */
function isList(snapshot: SpecKeySnapshot): boolean {
  return layoutEntry(snapshot)?.isList === true;
}

/** The looks of the listed items that are on screen already. The middle of `sides` is in its body, but is no item they have to match. */
const standingLooks = ({ screen, stays }: Walk, snapshot: SpecKeySnapshot): CastLook[] =>
  bodyItems(snapshot).flatMap((item) => {
    const { label } = item;
    if (item === snapshot.main) return [];
    const found = stayOf(screen, label, (stay) => stays[stay]?.label ?? '');
    const look = found === undefined ? undefined : screen.get(found)?.look;
    return look ? [look] : [];
  });

/** The look of an element that enters: the one asked for, else the one its place and its icon call for. `standing`: the looks of the items it stands beside, which it has to match. `hadIcon`: it comes back with an icon that this picture does not repeat. `isCard`: not the icon over the label its layout has by default. */
function newLook({ item, region, snapshot }: Ask, standing: readonly CastLook[], { hadIcon, isCard }: { hadIcon: boolean; isCard: boolean }): CastLook {
  const asked = askedLook(item, region, snapshot);
  if (asked) return asked;
  const layout = layoutOf(snapshot);
  if (region === 'main' && item.icon) return layout === 'sidebar' ? 'icon-only' : (layoutEntry(snapshot)?.defaults.mainLook ?? 'icon-label');
  if (region === 'main' && endsLines(snapshot) && isBesideCards(snapshot, standing)) return 'icon-label';
  const own = region === 'body' && standing.length === 0 && !isCard ? layoutEntry(snapshot)?.itemLook?.(snapshot) : undefined;
  if (own) return own;
  // A box has a shape of its own and says nothing about the cards beside it.
  const cards = standing.filter((look) => !HOLDER_LOOKS.has(look));
  const [shared, ...others] = new Set(cards);
  // Below each other, icons on top take the room of two cards: one element alone does not ask that of the others. With a second list beside it they match, as in any layout where they stand side by side.
  const isOneInList = cards.length === 1 && ((isList(snapshot) && bodyLists(snapshot).length === 1) || snapshot.direction === 'down');
  if (region === 'body' && (item.icon || hadIcon) && shared?.startsWith('icon-top') && others.length === 0 && !isOneInList) return shared;
  return item.icon || (region === 'body' && layout !== 'center') ? 'icon-label' : 'text';
}

/** The lines of the picture end at its `main`: they need an edge to end at. */
const endsLines = (snapshot: SpecKeySnapshot): boolean => ['tree', 'sides'].includes(layoutOf(snapshot) ?? '');

/** Its items are cards or boxes: no look is asked for that has no surface, and those on screen already are not all words or icons. */
function isBesideCards({ look }: SpecKeySnapshot, standing: readonly CastLook[]): boolean {
  const hasSurface = (each: CastLook): boolean => each !== 'text' && each !== 'stat' && !ICON_LOOKS.has(each);
  return look === undefined ? standing.length === 0 || standing.some(hasSurface) : hasSurface(look);
}

/** The body lists sub-items of this box, which it still holds. */
const listsParts = (walk: Walk, box: number, snapshot: SpecKeySnapshot): boolean =>
  heldBy(walk.screen, box).some((stay) => bodyItems(snapshot).some(({ label }) => sameLabel(label, walk.stays[stay]?.label ?? '')));

/** The element a zoom moved into: a box is its label as the title, as what it holds may stand below it, and as `main` with what it holds next to it; at the side, a card is its icon alone, as a new one would be. */
function ownLook(ask: Ask, before: CastLook, stay: Stay, listsParts: boolean): CastLook {
  if (ask.region === 'main' && HOLDER_LOOKS.has(before) && listsParts && ask.snapshot.mainLook === undefined) return 'text';
  if (ask.region === 'title' && HOLDER_LOOKS.has(before)) return 'text';
  // A whole stop of a timeline is too high for a title; `named` shows its label.
  if (ask.region === 'title' && specialFor(stay.uses)?.kind === 'stop') return 'named';
  const isCard = before !== 'text' && !HOLDER_LOOKS.has(before);
  const isAtSide = ask.region === 'main' && layoutOf(ask.snapshot) === 'sidebar' && ask.snapshot.mainLook === undefined;
  return isAtSide && isCard && (stay.item.icon ?? ask.item.icon) !== undefined ? 'icon-only' : keptLook(ask, before, stay);
}

/** The look of an element that stays: the one asked for, else the one it has. A title shows its label, with its icon unless the picture asks for `text` as it moves up. A label with points keeps them where it stands in a list again. */
function keptLook({ item, region, snapshot }: Ask, before: CastLook, { uses }: Stay): CastLook {
  if (region === 'title') {
    if (ICON_LOOKS.has(before)) return 'named';
    const movesUp = uses.at(-1)?.spot?.region !== 'title';
    // `look` is for the items: the icon written again in the title stays over them, where no card comes with it.
    const keepsIcon = item.icon !== undefined && before.startsWith('icon-top');
    return before === 'container' || before === 'list' || (snapshot.look === 'text' && movesUp && !keepsIcon && !BOX_LOOKS.has(before)) ? 'text' : before;
  }
  const asked = askedLook(item, region, snapshot);
  if (before === 'list' && asked === 'text' && region === 'body' && isList(snapshot)) return 'list';
  // A stop that was a title shows whole again, with its dot and its caption.
  if (before === 'named' && specialFor(uses)?.kind === 'stop') return asked ?? 'icon-label';
  return asked ?? before;
}

function askedLook(item: SpecItem, region: Region, snapshot: SpecKeySnapshot): CastLook | undefined {
  if (region === 'title') return undefined;
  if (region === 'header') return 'text';
  if (region === 'main') return snapshot.mainLook;
  if (!item.subItems?.length) return snapshot.look;
  return snapshot.look === 'text' && isList(snapshot) && isPointsBuilt() ? 'list' : 'container';
}

/** Until something draws a label with points (`spec-list.ts`), sub-items stand in a box, and the checker refuses the look. */
const isPointsBuilt = (): boolean => specialFor([{ look: 'list', isStacked: true }]) !== undefined;

/** The look of what an element holds: points in a list, cards in a box. */
const partLook = (owner: CastLook): CastLook => (owner === 'list' ? 'text' : 'icon-label');

/** The stay with one more look, or what is wrong with asking for it while the element is on screen. */
function keepStay(stay: Stay, item: SpecItem, before: CastLook, use: StayUse): { stay: Stay; look: CastLook; issues: string[]; restated: Restated[]; hasClash?: true } {
  const { where } = use;
  const name = `"${stay.label}"`;
  const last = stay.uses.at(-1)?.where ?? where;
  const hasShownIcon = stay.uses.some(({ look }) => look !== 'text' && !HOLDER_LOOKS.has(look));
  const isOtherIcon = item.icon !== undefined && item.icon !== stay.item.icon && (stay.item.icon !== undefined || hasShownIcon);
  const isOtherTone = item.tone !== undefined && item.tone !== stay.item.tone;
  const had = (kind: string, own: string | undefined, now = ''): string =>
    `${where}: ${name} had ${own ? `${kind} ${bare(own)}` : `no ${kind} ${bare(now)}`} in ${last}${own ? `, not ${bare(now)}` : ''}; an icon and a tone hold for the whole story, so give it the same one everywhere`;
  // A caption or a status may come later, not change.
  const marks = (['caption', 'status'] as const).flatMap((key) => {
    const [own, now] = [stay.item[key], item[key]];
    const given = stay.uses.find(({ spot }) => spot?.[key] !== undefined)?.where ?? last;
    return own !== undefined && now !== undefined && own !== now ? [`${where}: ${name} had the ${key} "${own}" in ${given}, not "${now}"; a ${key} holds for the whole story`] : [];
  });
  const issues = [...(isOtherIcon ? [had('icon', stay.item.icon, item.icon)] : []), ...(isOtherTone ? [had('tone', stay.item.tone, item.tone)] : []), ...marks];
  const restated: Restated[] = [...(isOtherIcon ? [{ label: stay.label, key: 'icon' as const }] : []), ...(isOtherTone ? [{ label: stay.label, key: 'tone' as const }] : [])];
  const merged: SpecItem = { ...stay.item, ...(item.icon && !stay.item.icon && !isOtherIcon ? { icon: item.icon } : {}), ...(item.caption !== undefined && stay.item.caption === undefined ? { caption: item.caption } : {}), ...(item.status && !stay.item.status ? { status: item.status } : {}) };
  const clash = lookIssue(stay, before, use);
  if (clash) return { stay: { ...stay, item: merged }, look: before, issues: [...issues, `${where}: ${clash}`], restated, hasClash: true };
  return { stay: { ...stay, item: merged, uses: [...stay.uses, use] }, look: use.look, issues, restated };
}

const bare = (name: string): string => name.replace(/^lucide:/, '');
const LOOK_WORDS: Partial<Record<CastLook, string>> = { 'icon-only': 'an icon alone', named: 'an icon with its label' };
export const lookWord = (look: CastLook): string => LOOK_WORDS[look] ?? look;
/** What a message calls an element by one of its uses: its look, or the special thing that use makes of it. */
const useWord = (use: LookUse): string => specialFor([use])?.name ?? lookWord(use.look);

/** The picture lists this one element and nothing else, and the camera stays. */
const standsAlone = ({ spot }: StayUse): boolean => spot?.region === 'body' && spot.snapshot.via === undefined && everyItem(spot.snapshot).length === 1;

/** Why an element on screen can't take this look. */
function lookIssue(stay: Stay, before: CastLook, use: StayUse): string | undefined {
  const name = `"${stay.label}"`;
  const last = stay.uses.at(-1)?.where ?? '';
  if (ICON_LOOKS.has(before) && use.look === 'text') return `${name} shows only its icon in ${last} and can't turn straight into its text; show it as icon-label in between`;
  if (before === 'text' && ICON_LOOKS.has(use.look)) return `${name} shows only its text in ${last} and can't turn straight into its icon; show it as icon-label in between`;
  if (!('conflict' in contentFor([...stay.uses, use]))) return undefined;
  const other = stay.uses.find((earlier) => 'conflict' in contentFor([earlier, use])) ?? stay.uses.at(-1);
  // A stop is asked for by its layout, so no look would help.
  const isStop = other && [other, use].some((each) => specialFor([each])?.kind === 'stop');
  const zoom = isStop && standsAlone(use) ? `, or show it alone and large with via: zoom into ${stay.label}` : '';
  const advice = isStop ? `show it in a timeline in both, or let it leave first${zoom}` : 'use one look for both';
  return other && `${name} is ${useWord(other)} in ${other.where} and can't become ${useWord(use)} while it stays on screen; ${advice}`;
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
      const use: StayUse = { look: partLook(owner.look), isStacked: false, where };
      if (own) {
        const kept = keepStay(walk.stays[own[0]] as Stay, item, own[1].look, { ...use, look: own[1].look });
        const stays = walk.stays.map((stay, number) => (number === own[0] ? kept.stay : stay));
        return { walk: { ...walk, stays, issues: [...walk.issues, ...kept.issues], restated: [...walk.restated, ...kept.restated] }, added };
      }
      const alone = matches.find(([stay, shown]) => shown.inside === undefined && !taken.has(stay));
      const issues = alone ? [`${where}: "${item.label}" stands by itself on screen and can't move into "${box}"; list it next to the box, or inside it from the start`] : [];
      const child: Stay = { label: item.label, item: plain(item), parent: owner.stay, uses: [use], from: index, to: index, spans: [] };
      return { walk: { ...walk, stays: [...walk.stays, child], issues: [...walk.issues, ...issues] }, added: [...added, walk.stays.length] };
    },
    { walk: start, added: [] },
  );
  return { ...read, gone, holds: [...held.filter((stay) => !gone.includes(stay)), ...read.added] };
}

interface Listed {
  /** The pinned elements, when only those stay. Omitted: `others` holds for all. */
  pins: ReadonlySet<number> | undefined;
  listed: readonly Mention[];
  children: ReadonlyArray<{ stay: number; owner: number; look: CastLook }>;
  /** Sub-items that leave their box. */
  gone: readonly number[];
}

/** What is on screen after a picture: what it lists, the contents of its boxes, and the rest that stays. */
function screenAfter(before: Screen, snapshot: SpecKeySnapshot, { pins, listed, children, gone }: Listed): Screen {
  const isKept = (stay: number): boolean => pins?.has(stay) ?? (snapshot.others === 'keep' || snapshot.others === 'dim');
  const rest = [...before].filter(([stay, { inside }]) => (inside !== undefined ? !gone.includes(stay) : isKept(stay)));
  const next = new Map<number, Shown>([
    ...rest,
    ...children.map(({ stay, owner, look }): [number, Shown] => [stay, { look, inside: owner }]),
    ...listed.map(({ stay, look, marks }): [number, Shown] => [stay, { look, marks }]),
  ]);
  // A box that left, or that shows only its text, shows nothing inside.
  return new Map([...next].filter(([, { inside }]) => inside === undefined || (next.get(inside)?.look ?? 'text') !== 'text'));
}

const listedIn = ({ title, main, headers, items }: Picture): Mention[] => [...title, ...(main ? [main] : []), ...headers, ...items];

/** What every listed element has of caption, status and number, for `pictureMarks`. Only a card has parts for them, and words that became one. */
function markedMentions(picture: Picture, elements: readonly CastElement[]): MarkedMention[] {
  return listedIn(picture).flatMap((mention) => {
    const { id, formOf, shape } = elements[mention.stay] as CastElement;
    if (shape.kind !== 'card' && shape.kind !== 'stop' && !(shape.kind === 'text' && shape.isCard)) return [];
    const wasWhole = mention.before !== undefined && formOf(mention.before) === 'whole';
    return [{ id, isNew: mention.before === undefined, wasWhole, isWhole: formOf(mention.look) === 'whole', isTitle: picture.title.includes(mention) || picture.headers.includes(mention), marks: mention.marks }];
  });
}

interface Drawn extends Pick<ReturnType<typeof castElements>, 'elements' | 'shapes'> {
  marks: readonly PictureMarks[];
}

/** The picture with its elements' ids and the forms to ask for. */
function castPicture(picture: Picture, { elements, shapes, marks }: Drawn, number: number): CastPicture {
  const mention = ({ stay, look, before, marks: own, isCaptionNew, isStatusNew }: Mention): CastMention => {
    const { id, item, formOf, shape, isWrapped } = elements[stay] as CastElement;
    const form = formOf(look);
    const now = before === undefined ? 'whole' : formOf(before);
    return { id, item, isNew: before === undefined, look, drawn: `${drawnAs(shape, form)}${isWrapped && shape.kind !== 'card' && shape.kind !== 'stop' ? ', label on two lines' : ''}`, shows: form, ...(form === now ? {} : { form }), ...own, ...(isCaptionNew ? { isCaptionNew } : {}), ...(isStatusNew ? { isStatusNew } : {}) };
  };
  const toldIn = (stay: number) => marks[number]?.told[idOf(stay)] ?? [];
  const idOf = (stay: number): string => (elements[stay] as CastElement).id;
  const labelOf = (stay: number): string => (elements[stay] as CastElement).item.label;
  // With room for a caption a text has the size of a line already (`fitTextPictures`).
  const hasCaptions = picture.items.some((item) => (elements[item.stay] as CastElement).shape.kind === 'text' && hasMarks(item.marks));
  const bodyItem = (item: Mention): CastMention & Pick<CastBodyItem, 'isListLine' | 'isLoneLabel'> => {
    const { shape } = elements[item.stay] as CastElement;
    const read = mention(item);
    const isLabel = read.shows === 'title';
    const isListLine = isList(picture.snapshot) && (shape.kind === 'text' ? !shape.isTitle && !hasCaptions : shape.kind === 'group' && isLabel);
    return { ...read, isListLine, isLoneLabel: shape.kind === 'card' && isLabel && !isList(picture.snapshot), ...(shape.kind === 'text' && isList(picture.snapshot) ? { drawn: drawnAs({ ...shape, isTitle: true }, read.shows) } : {}) };
  };
  const items = picture.items.map((item) => ({ ...bodyItem(item), ...(item.isMain ? { isMain: item.isMain } : {}), newChildren: [...toldIn(item.stay).map(({ id }) => id), ...item.newChildren.map(idOf)], holds: item.holds.map(labelOf), holdsDrawn: item.holds.map((stay) => drawnAs((elements[stay] as CastElement).shape, 'whole')), holdIds: item.holds.map(idOf) }));
  const losing = [...picture.title, ...(picture.main ? [picture.main] : []), ...picture.headers, ...picture.items].filter((each) => each.goneChildren.length > 0);
  const named = (stay: number) => ({ id: idOf(stay), text: labelOf(stay) });
  const mainMarks = picture.main ? toldIn(picture.main.stay) : [];
  const added = [...mainMarks, ...picture.items.flatMap((item) => [
    ...(item.before === undefined ? [named(item.stay)] : []), ...toldIn(item.stay), ...item.newChildren.map(named),
  ])];
  return {
    label: picture.label,
    snapshot: picture.snapshot,
    ...(picture.written ? { written: picture.written } : {}),
    ...(picture.camera ? { camera: castCamera(picture, picture.camera, idOf) } : {}),
    from: picture.from,
    ...(picture.pinned ? { pinned: picture.pinned.map(idOf), hasUnpinned: picture.hasUnpinned === true } : {}),
    title: picture.title.map(mention),
    ...(picture.main ? { main: mention(picture.main) } : {}),
    headers: picture.headers.map(mention),
    items,
    dimmed: picture.dimmed.map(idOf),
    leaving: Object.fromEntries(losing.map((each) => [idOf(each.stay), each.goneChildren.map(idOf)])),
    shapes: shapes.get(number) ?? {},
    marks: marks[number] ?? { told: {}, quiet: {}, waiting: [] },
    rest: picture.rest,
    arrivals: [
      ...(picture.main && mainMarks.length > 0 ? [{ owner: labelOf(picture.main.stay), isNew: false, children: mainMarks.map(({ text }) => text), canShareOne: true as const }] : []),
      ...picture.items.map((item) => {
        const told = toldIn(item.stay).map(({ text }) => text);
        return { owner: labelOf(item.stay), isNew: item.before === undefined, children: [...told, ...item.newChildren.map(labelOf)], ...(told.length > 0 ? { canShareOne: true as const } : {}), ...(item.isMain ? { canJoinNext: item.isMain } : {}) };
      }),
    ],
    units: added.map(({ id }) => id),
    unitLabels: added.map(({ text }) => text),
  };
}

/** The camera move with ids: everything listed or pinned that is on screen comes along. */
function castCamera({ title, main, headers, items, pinned = [] }: Picture, { move, into, isPlain }: Camera, idOf: (stay: number) => string): CastCamera {
  const kept = [...title, ...(main ? [main] : []), ...headers, ...items].filter((mention) => mention.before !== undefined).map(({ stay }) => stay);
  return {
    move,
    ...(into !== undefined ? { into: idOf(into) } : {}),
    carry: [...kept, ...pinned].filter((stay) => stay !== into).map(idOf),
    ...(isPlain ? { isPlain } : {}),
  };
}
