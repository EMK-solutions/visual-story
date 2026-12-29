import { storyOwner, storyRowId, type StoryOwner } from '../story-store';

/** Where the database holds what belongs to one storyboard. */
export interface StoryRow {
  owner: StoryOwner;
  rowId: string;
}

/** Finds the row of a storyboard; null when the person cannot open it. Asks once per storyboard, so keep it only for one call of a tool. */
export function storyRowFinder(): (storyboardId: string) => Promise<StoryRow | null> {
  const found = new Map<string, StoryRow | null>();
  return async (storyboardId) => {
    const known = found.get(storyboardId);
    if (known !== undefined) return known;
    const owner = await storyOwner();
    const rowId = await storyRowId(owner, storyboardId);
    const row = rowId === null ? null : { owner, rowId };
    found.set(storyboardId, row);
    return row;
  };
}
