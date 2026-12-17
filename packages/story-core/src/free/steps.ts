import type { ElementState } from '../types';
import { stepId, waiting, type RevealSpec } from './reveal';

type Json = Record<string, unknown>;

/** The pictures of steps 1 to n−1: what has arrived stands (made room for, with `reflow`), the rest waits unseen. */
export function stepPictures(
  snapshot: Json,
  reveal: RevealSpec,
  placedIds: readonly string[],
  whole: Record<string, ElementState>,
  picture: (shown?: ReadonlySet<string>) => Record<string, ElementState>,
): Json[] {
  const arrangedIds = new Set(placedIds);
  const building = new Set(reveal.steps.flat());
  return reveal.steps.slice(0, -1).map((_, index) => {
    const arrived = new Set(reveal.steps.slice(0, index + 1).flat());
    const shown = new Set([...arrangedIds].filter((id) => !building.has(id) || arrived.has(id)));
    const base = reveal.reflow ? picture(shown) : whole;
    const states = { ...base };
    for (const id of building) {
      if (arrived.has(id) || !whole[id]) continue;
      states[id] = waiting(whole[id], reveal.enter);
    }
    return { ...snapshot, id: stepId(String(snapshot.id), index + 1), title: `${String(snapshot.title ?? snapshot.id)} (${index + 1}/${reveal.steps.length})`, kind: 'interim', states };
  });
}
