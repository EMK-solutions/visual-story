import { sheetOfVersion, storyboardView, type StoryboardView } from '@/components/create/storyboard-view';
import { readVersion, type VersionRead } from '@/lib/server/storyboards';
import { ToolError } from './tool';

/** A stored version and its pictures; throws a `ToolError` when it is gone or has none. */
export async function readVersionView(storyboardId: string, versionId: string): Promise<{ read: VersionRead; view: StoryboardView }> {
  const read = await readVersion(storyboardId, versionId);
  // Deleted since the storyboard was read.
  if (read === null) throw new ToolError('No such version.');
  const view = read.project === null ? null : storyboardView(read.project, sheetOfVersion(read.project, read.answer));
  if (view === null || view.scenes.length === 0) throw new ToolError(`Version ${versionId} has no pictures.`);
  return { read, view };
}
