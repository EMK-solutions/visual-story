import type { SpecItem, SpecKeySnapshot } from '../storyboard-spec';

/**
 * The picture a key snapshot shows, with what its `via` leaves out filled in. The
 * spec keeps what the author wrote; cast, checker, compiler and comparison read this.
 */

const isSame = (label: string, other: string): boolean => label.trim().toLowerCase() === other.trim().toLowerCase();
const inBody = (snapshot: SpecKeySnapshot): SpecItem[] => [...snapshot.items, ...(snapshot.columns ?? []).flat(), ...(snapshot.rows ?? []).flat()];

/** Whether the key snapshot says itself what is in the body. Without it, a zoom shows its element alone, and back the earlier picture. */
export const hasBody = (snapshot: SpecKeySnapshot): boolean => snapshot.main !== undefined || inBody(snapshot).length > 0;

/** True for a `back` that shows the earlier picture as it was. */
export const isPlainBack = (snapshot: SpecKeySnapshot): boolean => snapshot.via?.move === 'back' && !hasBody(snapshot) && (snapshot.title?.length ?? 0) === 0;

/**
 * After a zoom: the element zoomed into stands where the picture lists it. Without
 * a body it is alone in the middle; with a body and no title it becomes the title.
 * Any other key snapshot is as it stands.
 */
export function shownSnapshot(snapshot: SpecKeySnapshot): SpecKeySnapshot {
  const { via } = snapshot;
  if (via?.move !== 'zoom') return snapshot;
  if (!hasBody(snapshot)) return alone(snapshot, via.into);
  const listed = [...(snapshot.title ?? []), ...(snapshot.main ? [snapshot.main] : []), ...inBody(snapshot)];
  const isListed = listed.flatMap((item) => [item, ...(item.subItems ?? [])]).some((item) => isSame(item.label, via.into));
  return isListed || (snapshot.title?.length ?? 0) > 0 ? snapshot : { ...snapshot, title: [{ label: via.into }] };
}

/** The element in the middle, under another title when there is one. The layout fields have nothing to lay out. */
function alone({ name, via, title, others, look, size, bigger, say }: SpecKeySnapshot, into: string): SpecKeySnapshot {
  const rest = title?.filter((item) => !isSame(item.label, into)) ?? [];
  return {
    ...(name ? { name } : {}),
    ...(via ? { via } : {}),
    layout: 'center',
    ...(rest.length > 0 ? { title: rest } : {}),
    items: [{ label: into }],
    ...(others ? { others } : {}),
    ...(look ? { look } : {}),
    size: size ?? 'hero',
    ...(bigger ? { bigger } : {}),
    say,
  };
}
