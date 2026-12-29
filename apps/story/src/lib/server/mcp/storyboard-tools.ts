import { z } from 'zod';
import { versionModeText, type StudioStep } from '@/components/create/studio-steps';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc, StoryboardScene, StoryboardSummary } from '@/lib/storyboard-doc';
import { listStoryboards } from '@/lib/server/storyboards';
import type { SceneStatus } from '@/lib/version-scenes';
import { briefAnswer, sceneLine, studioLink } from './answers';
import { editionId, storyboardId } from './fields';
import { openForTool } from './open-storyboard';
import { scenePage, sceneStanding } from './scene-page';
import { studioTool, ToolError, type StudioTool } from './tool';

const MAX_LISTED = 100;
const MAX_VERSIONS_SHOWN = 10;

const listEntry = ({ id, name, updatedAt, scenes, versions, editions }: StoryboardSummary): object => ({
  id,
  name,
  updatedAt,
  scenes,
  versions,
  ...(editions.length > 1 ? { variants: editions } : {}),
});

async function list(): Promise<object> {
  const all = await listStoryboards();
  return { total: all.length, storyboards: all.slice(0, MAX_LISTED).map(listEntry) };
}

function sceneAnswer(scene: StoryboardScene, index: number, standing: readonly SceneStatus[] | null): object {
  const { id, position, title, layout, warnings } = sceneLine(scene, index);
  const status = standing?.find((one) => one.sceneId === scene.id);
  return {
    id,
    position,
    title,
    shows: scene.shows,
    speech: scene.speech,
    layout,
    warnings,
    state: status === undefined ? 'unknown' : status.state.replaceAll('-', ' '),
    ...(status === undefined || status.changes.length === 0 ? {} : { changed: status.changes }),
  };
}

const variantAnswer = ({ id, name, shape, isArchived }: EditionSummary, openId: string): object => ({
  id,
  name,
  shape,
  isArchived,
  ...(id === openId ? { isOpen: true } : {}),
});

/** The 10 newest, the last one first. */
const versionsAnswer = ({ versions }: StoryboardDoc): object => ({
  total: versions.length,
  newest: versions
    .slice(-MAX_VERSIONS_SHOWN)
    .reverse()
    .map((version) => ({ id: version.id, made: versionModeText(version), createdAt: version.createdAt })),
});

/** Review once there is a version, else the script once there is one. */
const stepOf = ({ versions, scenes }: StoryboardDoc): StudioStep => (versions.length > 0 ? 4 : scenes.length > 0 ? 2 : 1);

async function get(args: { storyboardId: string; editionId?: string; fromScene?: number }, origin: string): Promise<object> {
  const { doc, editionId: openId, editions } = await openForTool(args.storyboardId, args.editionId);
  const from = args.fromScene ?? 1;
  const total = doc.scenes.length;
  if (from > Math.max(total, 1)) throw new ToolError(`The script has ${total} ${total === 1 ? 'scene' : 'scenes'}.`);
  const page = scenePage(doc.scenes, from);
  const standing = await sceneStanding(doc);
  return {
    storyboardId: doc.id,
    updatedAt: doc.updatedAt,
    link: studioLink(origin, doc.id, stepOf(doc), args.editionId),
    ...(editions.length > 1 ? { variants: editions.map((edition) => variantAnswer(edition, openId)) } : {}),
    brief: briefAnswer(doc),
    scenes: page.scenes.map((scene, index) => sceneAnswer(scene, from - 1 + index, standing)),
    ...(page.next === null ? {} : { nextScene: page.next }),
    versions: versionsAnswer(doc),
    currentVersionId: doc.currentVersionId,
  };
}

export const STORYBOARD_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'list_storyboards',
    title: 'List the storyboards',
    description:
      'The storyboards of the person, newest change first: id, name, last change, number of scenes and versions. At most 100; "total" says how many there are.',
    access: 'read',
    input: z.strictObject({}),
    run: list,
  }),
  studioTool({
    name: 'get_storyboard',
    title: 'Read a storyboard',
    description:
      'One storyboard: brief, scenes with their full texts, how each scene stands, versions, and the link to the studio. "needs review" means that a scene has pictures that are not approved yet, "script changed" that its script is newer than its pictures. A very long script comes in parts: call again with fromScene set to nextScene.',
    access: 'read',
    input: z.strictObject({
      storyboardId,
      editionId,
      fromScene: z.number().int().min(1).optional().describe('Goes on with a long script: the nextScene of the answer before'),
    }),
    run: (args, { origin }) => get(args, origin),
  }),
];
