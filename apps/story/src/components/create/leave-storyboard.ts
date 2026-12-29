import type { StoryboardState } from './use-storyboard';

export const LEAVE_UNSAVED_QUESTION = 'Your last changes are not saved. Leave and lose them?';

/**
 * Saves, then says whether the open storyboard can be left for the list. When the last changes do not get to the server, it stays,
 * so that the author sees why above the page; an author who has seen it already is asked. A storyboard that is gone holds nobody.
 * `mayLeave`: the question about sound that is not saved.
 */
export async function mayLeaveStoryboard({ save, conflict, retry, flush, hasUnsaved }: Pick<StoryboardState, 'save' | 'conflict' | 'retry' | 'flush' | 'hasUnsaved'>, mayLeave: () => boolean): Promise<boolean> {
  const wasSaid = conflict !== null || save.kind === 'conflict' || save.kind === 'refused' || save.kind === 'failed';
  // Once more before the question: the connection can be back, or the storyboard gone.
  if (wasSaid) retry();
  await flush();
  if (hasUnsaved() && !(wasSaid && window.confirm(LEAVE_UNSAVED_QUESTION))) return false;
  return mayLeave();
}
