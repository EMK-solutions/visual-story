import { z } from 'zod';
import { createStoryboard } from '@/lib/server/storyboards';
import { DEFAULT_STORYBOARD_NAME, DEFAULT_STORYBOARD_SETTINGS } from '@/lib/storyboard-doc';
import { briefAnswer, sceneLine, studioLink } from './answers';
import { briefFields, briefSchema, nameField, withBrief, type BriefChange } from './brief-change';
import { editionId, storyboardId } from './fields';
import { editForTool } from './open-storyboard';
import { scenesOf, scenesSchema, type SceneFields } from './script-change';
import { studioTool, ToolError, type StudioTool } from './tool';

interface NewStoryboard {
  name?: string;
  brief?: BriefChange;
  scenes?: SceneFields[];
}

/** One write, so there is never a storyboard with half of what was given. */
async function create({ name = DEFAULT_STORYBOARD_NAME, brief, scenes }: NewStoryboard, origin: string): Promise<object> {
  const doc = await createStoryboard(name, new Date(), undefined, {
    settings: withBrief(DEFAULT_STORYBOARD_SETTINGS, brief ?? {}),
    // Left out rather than undefined: `content` is spread over the new document.
    ...(scenes === undefined ? {} : { scenes: scenesOf(scenes, new Set()) }),
  });
  return {
    storyboardId: doc.id,
    brief: briefAnswer(doc),
    scenes: doc.scenes.map(sceneLine),
    link: studioLink(origin, doc.id, doc.scenes.length > 0 ? 2 : 1),
  };
}

type BriefEdit = BriefChange & { storyboardId: string; editionId?: string; name?: string };

/** An object without a value in it, like `goal: {}`, changes nothing either. */
const isGiven = (value: unknown): boolean => (typeof value === 'object' && value !== null ? Object.values(value).some(isGiven) : value !== undefined);

async function setBrief({ storyboardId: id, editionId: edition, name, ...change }: BriefEdit, origin: string): Promise<object> {
  if (![name, ...Object.values(change)].some(isGiven)) {
    throw new ToolError('Give at least one field to change: name, goal, style, pace, colours, font or format.');
  }
  const doc = await editForTool(id, edition, ({ settings }) => ({ settings: withBrief(settings, change), ...(name === undefined ? {} : { name }) }));
  return { storyboardId: doc.id, brief: briefAnswer(doc), link: studioLink(origin, doc.id, 1, edition) };
}

export const BRIEF_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'create_storyboard',
    title: 'Create a storyboard',
    description:
      'Makes a new storyboard, best with its brief and all scenes in this one call. It has no pictures yet. What you leave out has the defaults of list_options. Give the person the link.',
    access: 'change',
    input: z.strictObject({
      name: nameField.optional(),
      brief: briefSchema.optional().describe('The brief: the fields of set_brief without name'),
      scenes: scenesSchema.optional().describe('The scenes of the script, in order'),
    }),
    run: (args, { origin }) => create(args, origin),
  }),
  studioTool({
    name: 'set_brief',
    title: 'Change the brief',
    description:
      'Changes the brief: name, goal, style, pace, colours, font, format. A field you leave out keeps its value. Another style or pace drops own instructions (text) written for the one before. The goal counts for all variants of a storyboard, the look for all that have none of their own, the format for one.',
    access: 'change',
    input: z.strictObject({ storyboardId, editionId, name: nameField.optional(), ...briefFields }),
    run: (args, { origin }) => setBrief(args, origin),
  }),
];
