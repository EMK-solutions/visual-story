import { markKey } from '@/lib/key-frame-types';
import { SECTIONS, sectionInfo } from '@/lib/sections';
import type { FrameFamily, FrameMark, FrameMarkState, FrameSource, KeyFrame } from '@/lib/key-frame-types';

/** Pure helpers of the key-frame page: a frame's values per family, filters, sections and counts. */

export type MarksByKey = ReadonlyMap<string, FrameMark>;
export type SourcesByKey = ReadonlyMap<string, FrameSource>;
export type FrameFilterSet = Partial<Record<FrameFamily, string[]>>;
export interface FrameSection {
  title: string;
  frames: KeyFrame[];
}

export const FAMILY_LABELS: Record<FrameFamily, string> = {
  arrangement: 'Arrangement',
  countBucket: 'Count',
  types: 'Element types',
  moveIn: 'Move in',
  role: 'Role',
  section: 'Section',
  group: 'Group',
  origin: 'Origin',
  mark: 'My mark',
};

const ARRANGEMENT_ORDER = ['one', 'pair', 'row', 'column', 'grid', 'hub', 'flow', 'stack', 'chart', 'map', 'scene', 'free'];
const COUNT_ORDER = ['1', '2', '3', '4', '5', '6', '7+'];

export function markStateOf(frame: KeyFrame, marksByKey: MarksByKey): FrameMarkState {
  const mark = marksByKey.get(markKey(frame.sourceKey, frame.snapshotId));
  if (!mark) return 'unmarked';
  return mark.hash === frame.hash ? mark.verdict : 'changed';
}

export function valuesOf(frame: KeyFrame, family: FrameFamily, sources: SourcesByKey, marks: MarksByKey): string[] {
  switch (family) {
    case 'types':
      return frame.types.map(String);
    case 'section': {
      const source = sources.get(frame.sourceKey);
      return [source ? sectionInfo(source.section).title : 'unknown'];
    }
    case 'group':
      return [sources.get(frame.sourceKey)?.group ?? 'unknown'];
    case 'origin':
      return [sources.get(frame.sourceKey)?.origin ?? 'unknown'];
    case 'mark':
      return [markStateOf(frame, marks)];
    default:
      return [String(frame[family])];
  }
}

export function filterFrames(frames: readonly KeyFrame[], filters: FrameFilterSet, sources: SourcesByKey, marks: MarksByKey): KeyFrame[] {
  const active = (Object.entries(filters) as [FrameFamily, string[] | undefined][]).filter(([, list]) => list && list.length > 0);
  return frames.filter((frame) => active.every(([family, list]) => valuesOf(frame, family, sources, marks).some((value) => list?.includes(value))));
}

const SECTION_TITLES = SECTIONS.map((section) => section.title);

/** Where a title sorts among the six sections; a title that is no section title goes after them. */
const sectionIndex = (title: string): number => {
  const at = SECTION_TITLES.indexOf(title);
  return at === -1 ? SECTION_TITLES.length : at;
};

const orderOf = (family: FrameFamily, title: string): number => {
  if (family === 'section') return sectionIndex(title);
  if (family === 'group') return sectionIndex(title.split(' / ')[0] ?? title);
  const order = family === 'arrangement' ? ARRANGEMENT_ORDER : family === 'countBucket' ? COUNT_ORDER : null;
  if (!order) return 0;
  const at = order.indexOf(title);
  return at === -1 ? order.length : at;
};

const compareTitles = (family: FrameFamily) => (a: string, b: string): number => orderOf(family, a) - orderOf(family, b) || a.localeCompare(b);

export function groupFrames(frames: readonly KeyFrame[], family: FrameFamily, sources: SourcesByKey, marks: MarksByKey): FrameSection[] {
  const sections = new Map<string, KeyFrame[]>();
  for (const frame of frames) {
    const title = valuesOf(frame, family, sources, marks)[0] ?? 'none';
    sections.set(title, [...(sections.get(title) ?? []), frame]);
  }
  return [...sections.keys()].sort(compareTitles(family)).map((title) => ({ title, frames: sections.get(title) ?? [] }));
}

export function facetCounts(frames: readonly KeyFrame[], family: FrameFamily, sources: SourcesByKey, marks: MarksByKey): Map<string, number> {
  const counts = new Map<string, number>();
  for (const frame of frames) {
    for (const value of new Set(valuesOf(frame, family, sources, marks))) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return new Map([...counts.entries()].sort(([a], [b]) => compareTitles(family)(a, b)));
}

/** The id one step on in the flat visible order, staying inside the list. With nothing selected: the first. */
export function stepSelection(orderedIds: readonly string[], currentId: string | null, step: number): string | null {
  if (orderedIds.length === 0) return null;
  const at = currentId === null ? -1 : orderedIds.indexOf(currentId);
  if (at === -1) return orderedIds[step < 0 ? orderedIds.length - 1 : 0] ?? null;
  return orderedIds[Math.min(orderedIds.length - 1, Math.max(0, at + step))] ?? null;
}
