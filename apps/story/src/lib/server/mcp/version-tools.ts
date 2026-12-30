import { z } from 'zod';
import { keyFramesVersion } from '@/lib/story-editions';
import { linkEdition, studioLink } from './answers';
import { editionId, storyboardId, versionId } from './fields';
import { openForTool } from './open-storyboard';
import { scriptBehind } from './script-behind';
import { studioTool, ToolError, type StudioTool } from './tool';
import { versionHead, versionPage, versionScenes } from './version-page';
import { readVersionView } from './version-view';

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
  const { read, view } = await readVersionView(doc.id, wanted.id);
  const from = args.fromScene ?? 1;
  const total = view.scenes.length;
  if (from > total) throw new ToolError(`The version has ${total} ${total === 1 ? 'scene' : 'scenes'}.`);
  return {
    storyboardId: doc.id,
    versionId: wanted.id,
    isCurrent: wanted.id === doc.currentVersionId,
    ...versionPage({ ...versionHead(read, view, doc), ...scriptBehind(doc, read) }, versionScenes(view, read, doc), from),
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
