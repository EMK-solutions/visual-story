import type { ElementState } from '../types';
import { LINE_STATE } from '../areas/drawn';
import { stepId, waiting, type RevealSpec } from './reveal';

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The pictures of steps 1 to n−1: what has arrived stands (made room for, with `reflow`), the rest waits unseen.
 * `lines`: the diagram lines of the picture by id (P5.1); a line to an element that waits is not drawn yet.
 */
export function stepPictures(
  snapshot: Json,
  reveal: RevealSpec,
  placedIds: readonly string[],
  whole: Record<string, ElementState>,
  picture: (shown?: ReadonlySet<string>) => Record<string, ElementState>,
  lines: Readonly<Record<string, { fromId: string; toId: string }>> = {},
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
    const waits = (id: string): boolean => building.has(id) && !arrived.has(id) && whole[id] !== undefined;
    for (const [id, line] of Object.entries(lines)) {
      if (waits(line.fromId) || waits(line.toId)) states[id] = { ...LINE_STATE, opacity: 0, draw: 0 };
    }
    return { ...snapshot, id: stepId(String(snapshot.id), index + 1), title: `${String(snapshot.title ?? snapshot.id)} (${index + 1}/${reveal.steps.length})`, kind: 'interim', states };
  });
}

/** A counting stat is seen from this opacity on. */
const SEEN_OPACITY = 0.5;

/**
 * G9: in the pictures of one reveal (its steps, then the whole picture), a stat with `counting` counts only in the
 * first of them where it is seen; the others lose `counting` and `countFrom`, so a later step's hold shows its value.
 */
export function countOnce(pictures: readonly Json[]): Json[] {
  const counted = new Set<string>();
  return pictures.map((picture) => {
    const states = (isRecord(picture.states) ? picture.states : {}) as Record<string, ElementState>;
    let next: Record<string, ElementState> | null = null;
    for (const [id, state] of Object.entries(states)) {
      // A state that is not an object is left as written: the project's validation reports it.
      if (!isRecord(state) || state.counting !== true) continue;
      if (!counted.has(id) && state.opacity >= SEEN_OPACITY) {
        counted.add(id);
        continue;
      }
      const { counting: _counting, countFrom: _countFrom, ...rest } = state;
      next = { ...(next ?? states), [id]: rest };
    }
    return next === null ? picture : { ...picture, states: next };
  });
}
