import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { StoryboardView } from './storyboard-view';

/** What step 4 shows: one frame or all of them, and the tab of the panel. */

export type ReviewLayout = 'one' | 'all';

export const REVIEW_TABS = [
  { id: 'notes', label: 'Notes' },
  { id: 'script', label: 'Script' },
  { id: 'motion', label: 'Motion' },
  { id: 'blocks', label: 'Blocks' },
  // Only on a version whose update is open to read.
  { id: 'update', label: 'Update' },
] as const;

export type ReviewTab = (typeof REVIEW_TABS)[number]['id'];

/** Where the author is in a version. */
export interface ReviewPlace {
  frameId: string;
  tab: ReviewTab;
  /** What `asksOf` of the *Update* tab gave when it was left. */
  asks: number;
}

/**
 * Where a version opens: where the author left it; else a run of scenes on its first new key frame, and a new look where
 * its storyboard was left; undefined: at its beginning.
 */
export function startPlace({ id, mode, basedOn, kept }: StoryboardVersion, view: StoryboardView, placeOf: (versionId: string) => ReviewPlace | undefined): ReviewPlace | undefined {
  const left = placeOf(id);
  if (left !== undefined) return left;
  if (mode === 'scenes') {
    const first = view.scenes.flatMap(({ frames }) => frames).find(({ snapshotId }) => !kept?.frames.includes(snapshotId));
    return first && { frameId: first.snapshotId, tab: 'notes', asks: 0 };
  }
  const base = mode === 'look' && basedOn !== undefined ? placeOf(basedOn) : undefined;
  return base && { ...base, asks: 0 };
}
