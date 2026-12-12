/**
 * How the new things of a picture share out over its beats. A picture with boxes can
 * be told three ways, and the number of lines says which: the box with everything in
 * it, the box and then each child, or each child with its box entering with the first.
 */

/** A body item and what it brings into a picture. */
export interface Arrival {
  owner: string;
  /** It enters in this picture, before its children. Otherwise only the children are new. */
  isNew: boolean;
  /** The children that appear in it. */
  children: readonly string[];
  /** With one line fewer it needs none of its own: it comes in the beat of the item after it. Like the middle of `sides`, which may enter with the first output. */
  canJoinNext?: true;
  /** It gets a caption or a status. One line may then tell everything that is new. */
  canShareOne?: true;
}

/** One beat per body item, with all that is new in it. */
export const beatsPerItem = (arrivals: readonly Arrival[]): string[][] => arrivals.filter(bringsAny).map(unitsOf);

/** One beat per new body item and per new child. */
export const beatsPerUnit = (arrivals: readonly Arrival[]): string[][] => arrivals.flatMap(unitsOf).map((id) => [id]);

/** One beat per new child, where a new box enters with its first one. An item without children has its own. */
const beatsPerChild = (arrivals: readonly Arrival[]): string[][] =>
  arrivals.flatMap((arrival) => {
    const [first, ...rest] = unitsOf(arrival);
    if (first === undefined) return [];
    return arrival.isNew && arrival.children.length > 0 ? [[first, ...arrival.children.slice(0, 1)], ...arrival.children.slice(1).map((id) => [id])] : [first, ...rest].map((id) => [id]);
  });

/** One beat per item, where each that can join the next one shares its beat. The last one has no next. */
const beatsJoined = (arrivals: readonly Arrival[]): string[][] =>
  arrivals.filter(bringsAny).reduceRight<string[][]>((beats, arrival, index, all) => {
    const [next, ...later] = beats;
    const joins = arrival.canJoinNext === true && index < all.length - 1 && next !== undefined;
    return joins ? [[...unitsOf(arrival), ...next], ...later] : [unitsOf(arrival), ...beats];
  }, []);

/**
 * What each of `lines` beats brings in, or undefined when no way has that many. The
 * first three ways are the same beats when their counts are the same; joined beats are
 * tried last, so they never take the place of those.
 */
export function revealBeats(arrivals: readonly Arrival[], lines: number): string[][] | undefined {
  const beats = [beatsPerItem, beatsPerUnit, beatsPerChild, beatsJoined].map((way) => way(arrivals)).find((each) => each.length === lines);
  return beats ?? (lines === 1 && arrivals.some(({ canShareOne }) => canShareOne) ? [arrivals.flatMap(unitsOf)] : undefined);
}

/** Some item brings in more than one thing, so there is more than one way. */
export const hasWays = (arrivals: readonly Arrival[]): boolean => arrivals.some((arrival) => unitsOf(arrival).length > 1);

const unitsOf = ({ owner, isNew, children }: Arrival): string[] => [...(isNew ? [owner] : []), ...children];
const bringsAny = (arrival: Arrival): boolean => unitsOf(arrival).length > 0;

/**
 * The beats of a picture whose `main` may be new: with one line more than the items
 * take, the first is about `main`, which enters in a beat of its own. The first beat
 * is then empty, as `main` is no item.
 */
export function withMainBeat(isMainNew: boolean, count: number, beatsFor: (count: number) => string[][] | undefined): string[][] | undefined {
  const beats = beatsFor(count);
  if (beats || !isMainNew || count < 2) return beats;
  const rest = beatsFor(count - 1);
  return rest && [[], ...rest];
}
