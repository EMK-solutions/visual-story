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
