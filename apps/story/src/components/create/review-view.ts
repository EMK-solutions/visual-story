import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { scriptIdOf, type BandEntry } from './review-scenes';
import type { StoryboardView } from './storyboard-view';
import type { ReviewPlaces } from './use-review-places';

/** What step 4 shows: one frame or all of them, and the tab of the panel. */

export type ReviewLayout = 'one' | 'all';

export const REVIEW_TABS = [
  { id: 'notes', label: 'Notes' },
  // Only where texts can be changed by hand.
  { id: 'text', label: 'Text' },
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
  /** The scene of the script without key frames whose place is open instead of the frame. */
  placeSceneId?: string;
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

/** The place of a scene of the script: where the author left the version when that is in this scene, else its first frame, or its place without key frames; undefined: the version does not know the scene. */
function placeOfScene(sceneId: string, entries: readonly BandEntry[], view: StoryboardView, left: ReviewPlace | undefined): ReviewPlace | undefined {
  const entry = entries.find((one) => scriptIdOf(one) === sceneId);
  if (entry === undefined) return undefined;
  const { tab, asks } = left ?? { tab: 'notes', asks: 0 };
  if (entry.kind === 'place') {
    const frameId = left?.frameId ?? view.scenes.flatMap(({ frames }) => frames)[0]?.snapshotId;
    return frameId === undefined ? undefined : { frameId, tab, asks, placeSceneId: sceneId };
  }
  const { frames } = entry.scene;
  if (left !== undefined && frames.some(({ snapshotId }) => snapshotId === left.frameId)) return left;
  const first = frames[0];
  return first && { frameId: first.snapshotId, tab, asks };
}

/** Where a version opens: at the scene that was asked for, else as `startPlace` says. */
export function openingPlace(version: StoryboardVersion, view: StoryboardView, entries: readonly BandEntry[], places: ReviewPlaces): ReviewPlace | undefined {
  const asked = places.askedSceneId();
  return (asked === null ? undefined : placeOfScene(asked, entries, view, places.placeOf(version.id))) ?? startPlace(version, view, places.placeOf);
}
