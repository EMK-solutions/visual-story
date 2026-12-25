import { isBackdropId } from '../areas/drawn';
import { isOneByOne, newLeavesIn } from '../areas/free-fields';
import { textVersionBase } from '../areas/texts';
import { walkthroughEntry } from '../areas/walkthrough';
import { withInner } from '../free/fields';
import type { Project, Snapshot } from '../types';

/**
 * Two rules of a reduced storyboard (`scene-run.ts`): what a kept key frame took over from the key frames
 * before it is written into it (headers and other kept areas, their backdrops, changed words), and which
 * elements stay when scenes go. Pure; the inputs are never changed.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordOf = (value: unknown): Json => (isRecord(value) ? value : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** A key frame of the base: as the answer wrote it, and as it was assembled. */
export interface BaseFrame {
  written: Json;
  still: Snapshot;
}

/** The ids each filled leaf area of an assembled key frame holds, by the ids the answer uses (a later wording by its text). */
function filledAreas(still: Snapshot): Map<string, string[]> {
  const filled = (still.areas ?? []).filter((area) => (area.ids ?? []).length > 0);
  return new Map(filled.map((area) => [area.name, (area.ids ?? []).map((id) => textVersionBase(id) ?? id)]));
}

/** Whether the area is filled by the key frame's own `walkthrough` (whose items are all in it). */
function isWalked(written: Json, ids: readonly string[]): boolean {
  const items = listOf(recordOf(written.walkthrough).ids);
  return items.length > 0 && items.every((id) => ids.some((one) => one === id));
}

/** The base's frames before `index` through which an area was taken over, the nearest first: the chain ends at a frame that does not fill it. */
function chainBefore(frames: readonly BaseFrame[], index: number, area: string): BaseFrame[] {
  const before = frames.slice(0, index).reverse();
  const end = before.findIndex((frame) => !filledAreas(frame.still).has(area));
  return end === -1 ? before : before.slice(0, end);
}

/** The entry of `contents` an area was taken over from; `{ ids }` when a pin filled it. */
function sourceEntry(chain: readonly BaseFrame[], area: string, ids: readonly string[]): Json {
  for (const { written, still } of chain) {
    const entry = recordOf(written.contents)[area];
    if (isRecord(entry)) return entry;
    if (isWalked(written, filledAreas(still).get(area) ?? [])) return { ...walkthroughEntry(ids) };
  }
  return { ids: [...ids] };
}

/** An entry with the elements the area holds now; null when it cannot be written so (`center` holds one element, a pin may have added more). */
function entryWith(entry: Json, ids: readonly string[]): Json | null {
  if (isRecord(entry.free)) return { free: Object.fromEntries(Object.entries(entry.free).filter(([id]) => ids.includes(id))) };
  if ('diagram' in entry) return entry;
  if (entry.arrange === 'center' && ids.length > 1) return null;
  return { ...entry, ids: [...ids] };
}

/** The backdrop an area was taken over with, or undefined: the nearest one written; a frame that fills the area itself takes none over. */
function sourceShow(chain: readonly BaseFrame[], area: string): unknown {
  for (const { written, still } of chain) {
    const show = recordOf(recordOf(written.areas).show)[area];
    if (show !== undefined) return show === false ? undefined : show;
    if (recordOf(written.contents)[area] !== undefined || isWalked(written, filledAreas(still).get(area) ?? [])) return undefined;
  }
  return undefined;
}

/** The later wordings a key frame shows in its areas and does not set itself: the words by the text's id. */
function takenOverWords(frame: BaseFrame, project: Project): Json {
  const own = recordOf(frame.written.texts);
  const shown = (frame.still.areas ?? []).flatMap((area) => area.ids ?? []);
  return Object.fromEntries(
    shown.flatMap((id): Array<[string, string]> => {
      const base = textVersionBase(id);
      const content = project.story.elements.find((element) => element.id === id)?.content;
      return base === null || base in own || content?.kind !== 'text' ? [] : [[base, content.text]];
    }),
  );
}

const hasEntries = (value: Json): boolean => Object.keys(value).length > 0;

/**
 * The key frame `frames[index]` of the base with everything written in it that it took over from the frames before it:
 * the entries of the areas it fills without writing them, their backdrops, and the words changed earlier. The same
 * object when it took nothing over. `frames`: the base's, in story order.
 */
export function withTakenOver(frames: readonly BaseFrame[], index: number, project: Project): Json {
  const frame = frames[index];
  const { written, still } = frame;
  if (!isRecord(written.areas)) return written;
  const own = recordOf(written.contents);
  const contents: Json = {};
  const show: Json = {};
  for (const [area, ids] of filledAreas(still)) {
    if (own[area] !== undefined || isWalked(written, ids)) continue;
    const chain = chainBefore(frames, index, area);
    const entry = entryWith(sourceEntry(chain, area, ids), ids);
    if (entry === null) continue;
    contents[area] = entry;
    const backdrop = sourceShow(chain, area);
    if (backdrop !== undefined && !(area in recordOf(written.areas.show))) show[area] = backdrop;
  }
  const texts = takenOverWords(frame, project);
  return {
    ...written,
    ...(hasEntries(show) ? { areas: { ...written.areas, show: { ...recordOf(written.areas.show), ...show } } } : {}),
    ...(hasEntries(contents) ? { contents: { ...own, ...contents } } : {}),
    ...(hasEntries(texts) ? { texts: { ...recordOf(written.texts), ...texts } } : {}),
  };
}

/**
 * A frame whose "reveal" is "one by one" with its steps written out: they are what the picture before it did not hold,
 * and that picture is another one now. The same object without such a reveal. `frames`: in the order they are written in.
 */
export function withWrittenSteps(frame: Json, frames: readonly BaseFrame[], index: number): Json {
  const areas = frames[index]?.still.areas;
  if (areas === undefined || typeof frame.reveal !== 'string' || !isOneByOne(frame.reveal)) return frame;
  const earlier = new Set((frames[index - 1]?.still.areas ?? []).flatMap((area) => area.ids ?? []));
  return { ...frame, reveal: { steps: newLeavesIn(areas, (id) => earlier.has(id)) } };
}

/** Every key and every string of a value, at any depth. */
function wordsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(wordsIn);
  return isRecord(value) ? Object.entries(value).flatMap(([key, inner]) => [key, ...wordsIn(inner)]) : [];
}

/** Each word, and the ids it can be a part of: `card` for `card--name`, a part of a template's copy or a later wording. */
const namedBy = (word: string): string[] => word.split('--').map((_, index, parts) => parts.slice(0, index + 1).join('--'));

/** The ids of an element and of the parts written inside it. */
const idsOf = (element: unknown): string[] => withInner(element).flatMap((part) => (isRecord(part) && typeof part.id === 'string' ? [part.id] : []));

export interface StayingInput {
  /** The kept key frames as they are written in the reduced storyboard. */
  snapshots: readonly unknown[];
  /** The ids kept key frames show, as assembled. */
  shown: readonly string[];
  /** The elements of the base's key visuals. */
  keyVisualElements: readonly string[];
}

/** The elements that stay, in their order: a kept key frame shows them, a key visual of the base is one, or a kept snapshot or a staying element names them. */
export function stayingElements(elements: readonly unknown[], { snapshots, shown, keyVisualElements }: StayingInput): unknown[] {
  const named = new Set([...shown.filter((id) => !isBackdropId(id)), ...keyVisualElements, ...wordsIn(snapshots)].flatMap(namedBy));
  const staying = new Set<unknown>();
  for (let isGrowing = true; isGrowing; ) {
    const added = elements.filter((element) => !staying.has(element) && idsOf(element).some((id) => named.has(id)));
    for (const element of added) {
      staying.add(element);
      wordsIn(element).flatMap(namedBy).forEach((id) => named.add(id));
    }
    isGrowing = added.length > 0;
  }
  return elements.filter((element) => staying.has(element));
}

/** An element without a `focusSnapshotId` that names a frame that goes, its parts too; the same object when none does. */
export function withKeptFocus(element: unknown, kept: ReadonlySet<string>): unknown {
  if (!isRecord(element)) return element;
  const { focusSnapshotId, content } = element;
  const isLost = typeof focusSnapshotId === 'string' && !kept.has(focusSnapshotId);
  const own = isLost ? Object.fromEntries(Object.entries(element).filter(([field]) => field !== 'focusSnapshotId')) : element;
  if (!isRecord(content) || !Array.isArray(content.children)) return own;
  const children = content.children.map((child: unknown) => withKeptFocus(child, kept));
  return children.every((child, index) => child === listOf(content.children)[index]) ? own : { ...own, content: { ...content, children } };
}
