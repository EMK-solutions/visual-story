import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc, StoryboardEdit } from '@/lib/storyboard-doc';
import { editStoryboard, openEdition, readEdition, type EditionView } from '@/lib/server/storyboards';
import { ToolError } from './tool';

const NO_STORYBOARD = 'No such storyboard.';
const NO_VERSION = 'No such version.';

const variantWords = ({ id, name, shape, isArchived }: EditionSummary): string => `${id} "${name}" (${shape}${isArchived ? ', archived' : ''})`;

/**
 * The variant a tool works on: the one named, else the one that holds the version, else the only one. Throws a `ToolError`
 * without a storyboard, for a version that the named variant does not have, and when there are several and neither is named.
 */
export async function openForTool(storyboardId: string, editionId?: string, versionId?: string): Promise<EditionView> {
  const isFoundByVersion = editionId === undefined && versionId !== undefined;
  const view = await (isFoundByVersion ? readEdition(storyboardId, { versionId }) : openEdition(storyboardId, editionId));
  if (view === null) throw new ToolError(NO_STORYBOARD);
  if (versionId !== undefined && !view.doc.versions.some(({ id }) => id === versionId)) throw new ToolError(NO_VERSION);
  if (!isFoundByVersion && editionId === undefined && view.editions.length > 1) {
    throw new ToolError(`This storyboard has several variants. Give editionId: ${view.editions.map(variantWords).join(', ')}.`);
  }
  return view;
}

/** Saves what `change` gives back and answers with the document after it. */
export async function editForTool(storyboardId: string, editionId: string | undefined, change: (doc: StoryboardDoc) => Partial<StoryboardEdit>): Promise<StoryboardDoc> {
  // Ids of variants are never used again and variants are never deleted, so the id stays right until the save.
  const view = await openForTool(storyboardId, editionId);
  const result = await editStoryboard(storyboardId, change, new Date(), view.editionId);
  if (result.kind !== 'ok') throw new ToolError(NO_STORYBOARD);
  return result.value;
}
