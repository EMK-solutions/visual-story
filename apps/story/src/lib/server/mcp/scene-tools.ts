import { z } from 'zod';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { sceneLine, studioLink, type SceneLine } from './answers';
import { editionId, sceneId, storyboardId } from './fields';
import { editForTool } from './open-storyboard';
import { changeScene, insertScenes, newScenesSchema, removeScenes, sceneFieldsSchema, sceneLayoutSchema, scenesOf, type SceneChange, type SceneFields } from './script-change';
import { studioTool, ToolError, type StudioTool } from './tool';

interface Which {
  storyboardId: string;
  editionId?: string;
}

/** The step *Script* of the studio. */
const scriptLink = (origin: string, args: Which): string => studioLink(origin, args.storyboardId, 2, args.editionId);

const sceneLines = (scenes: readonly StoryboardScene[]): SceneLine[] => scenes.map(sceneLine);

async function add(args: Which & { scenes: SceneFields[]; position?: number }, origin: string): Promise<object> {
  let added: string[] = [];
  const doc = await editForTool(args.storyboardId, args.editionId, ({ scenes }) => {
    const fresh = scenesOf(args.scenes, new Set(scenes.map((scene) => scene.id)));
    added = fresh.map((scene) => scene.id);
    return { scenes: insertScenes(scenes, fresh, args.position) };
  });
  return { storyboardId: doc.id, added, scenes: sceneLines(doc.scenes), link: scriptLink(origin, args) };
}

async function update(args: Which & SceneChange & { sceneId: string }, origin: string): Promise<object> {
  const change: SceneChange = { title: args.title, shows: args.shows, speech: args.speech, layout: args.layout, position: args.position };
  if (Object.values(change).every((value) => value === undefined)) {
    throw new ToolError('Give at least one field to change: title, shows, speech, layout or position.');
  }
  const doc = await editForTool(args.storyboardId, args.editionId, ({ scenes }) => ({ scenes: changeScene(scenes, args.sceneId, change) }));
  return { storyboardId: doc.id, scene: sceneLines(doc.scenes).find((line) => line.id === args.sceneId), link: scriptLink(origin, args) };
}

async function remove(args: Which & { sceneIds: string[] }, origin: string): Promise<object> {
  const doc = await editForTool(args.storyboardId, args.editionId, ({ scenes }) => ({ scenes: removeScenes(scenes, args.sceneIds) }));
  return { storyboardId: doc.id, scenes: sceneLines(doc.scenes), link: scriptLink(origin, args) };
}

export const SCENE_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'add_scenes',
    title: 'Add scenes',
    description:
      'Adds scenes to the script, at the end or from a position on. A scene has a title, what it shows (never spoken) and its speech (the exact spoken words). A layout is only for a scene that differs from the story.',
    access: 'change',
    input: z.strictObject({
      storyboardId,
      editionId,
      scenes: newScenesSchema.describe('The new scenes, in order'),
      position: z.number().int().min(1).optional().describe('Where the first new scene stands. Left out: at the end'),
    }),
    run: (args, { origin }) => add(args, origin),
  }),
  studioTool({
    name: 'update_scene',
    title: 'Change a scene',
    description:
      'Changes one scene. A field you leave out keeps its value; layout null means: as the story. position moves the scene. Key frames made before stay. When the words, what it shows or the layout change, the scene then shows as "script changed".',
    access: 'change',
    input: z.strictObject({
      storyboardId,
      editionId,
      sceneId,
      title: sceneFieldsSchema.shape.title,
      shows: sceneFieldsSchema.shape.shows,
      speech: sceneFieldsSchema.shape.speech,
      layout: sceneLayoutSchema.nullable().optional().describe('The own layout of the scene; null: as the story'),
      position: z.number().int().min(1).optional().describe('Moves the scene to this place'),
    }),
    run: (args, { origin }) => update(args, origin),
  }),
  studioTool({
    name: 'delete_scenes',
    title: 'Delete scenes',
    description:
      'Deletes scenes with their words, in all variants of the storyboard. This cannot be undone: ask the person first. If one id is wrong, nothing is deleted.',
    access: 'change',
    isDestructive: true,
    input: z.strictObject({
      storyboardId,
      editionId,
      sceneIds: z
        .array(sceneId)
        .min(1)
        .max(SCENE_LIMITS.scenes)
        .refine((ids) => new Set(ids).size === ids.length, 'Each scene id once.')
        .describe('The scenes to delete, from get_storyboard'),
    }),
    run: (args, { origin }) => remove(args, origin),
  }),
];
