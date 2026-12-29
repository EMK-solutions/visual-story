import { z } from 'zod';
import { sheetOfVersion, storyboardView } from '@/components/create/storyboard-view';
import { readVersion } from '@/lib/server/storyboards';
import { keyFramesVersion } from '@/lib/story-editions';
import { linkEdition, studioLink } from './answers';
import { editionId, storyboardId, versionId } from './fields';
import { openForTool } from './open-storyboard';
import { studioTool, ToolError, type StudioTool } from './tool';
import { versionHead, versionPage, versionScenes } from './version-page';

interface WhichVersion {
  storyboardId: string;
  editionId?: string;
  versionId?: string;
  fromScene?: number;
}

async function getVersion(args: WhichVersion, origin: string): Promise<object> {
  const opened = await openForTool(args.storyboardId, args.editionId, args.versionId);
  const { doc } = opened;
  const wanted = keyFramesVersion(doc.versions, args.versionId ?? doc.currentVersionId);
  if (wanted === null) throw new ToolError('The storyboard has no version yet. Make key frames first.');
  const read = await readVersion(doc.id, wanted.id);
  // Deleted since the storyboard was read.
  if (read === null) throw new ToolError('No such version.');
  const view = read.project === null ? null : storyboardView(read.project, sheetOfVersion(read.project, read.answer));
  if (view === null || view.scenes.length === 0) throw new ToolError(`Version ${wanted.id} has no pictures.`);
  const from = args.fromScene ?? 1;
  const total = view.scenes.length;
  if (from > total) throw new ToolError(`The version has ${total} ${total === 1 ? 'scene' : 'scenes'}.`);
  return {
    storyboardId: doc.id,
    versionId: wanted.id,
    isCurrent: wanted.id === doc.currentVersionId,
    ...versionPage(versionHead(read, view, doc), versionScenes(view, read, doc), from),
    link: studioLink(origin, doc.id, 4, linkEdition(opened, args.editionId)),
  };
}

export const VERSION_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'get_version',
    title: 'Read a version',
    description:
      'A version in words: each scene with its key frames, the words they cover and the hint into each, the key visuals, warnings, notes and approvals. There are no pictures here: the link opens them in Review. A long version comes in parts: call again with fromScene set to nextScene.',
    access: 'read',
    input: z.strictObject({
      storyboardId,
      editionId,
      versionId: versionId.optional().describe('The version, from get_storyboard. Left out: the current one'),
      fromScene: z.number().int().min(1).optional().describe('Goes on with a long version: the nextScene of the answer before'),
    }),
    run: (args, { origin }) => getVersion(args, origin),
  }),
];
