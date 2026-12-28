import type { EditionSummary } from '@/lib/story-editions';
import { openEdition, type EditionView } from '@/lib/server/storyboards';
import { ToolError } from './tool';

const variantWords = ({ id, name, shape, isArchived }: EditionSummary): string => `${id} "${name}" (${shape}${isArchived ? ', archived' : ''})`;

/** The variant a tool works on. Throws a `ToolError` without a storyboard, and without `editionId` when there are several. */
export async function openForTool(storyboardId: string, editionId?: string): Promise<EditionView> {
  const view = await openEdition(storyboardId, editionId);
  if (view === null) throw new ToolError('No such storyboard.');
  if (editionId === undefined && view.editions.length > 1) {
    throw new ToolError(`This storyboard has several variants. Give editionId: ${view.editions.map(variantWords).join(', ')}.`);
  }
  return view;
}
