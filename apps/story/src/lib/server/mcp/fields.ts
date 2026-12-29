import { z } from 'zod';
import { EDITION_ID } from '@/lib/story-editions';
import { AGENT_MODES, STORYBOARD_ID, storyboardNoteSchema } from '@/lib/storyboard-doc';
import { SCENE_ID, SCENE_LIMITS, VERSION_ID } from '@/lib/version-record';

/** The most ids one call can name. */
export const MAX_LISTED_IDS = 200;

/** The fields that many tools take. */
export const storyboardId = z
  .string()
  .regex(STORYBOARD_ID, 'Not a storyboard id. Take it from list_storyboards or create_storyboard.')
  .describe('The storyboard, from list_storyboards or create_storyboard');

export const editionId = z
  .string()
  .regex(EDITION_ID, 'Not a variant id, like e1.')
  .optional()
  .describe('The variant. Needed when the storyboard has more than one, archived ones counted');

export const sceneId = z.string().regex(SCENE_ID, 'Not a scene id. Take it from get_storyboard.').describe('A scene of the script, from get_storyboard');

export const versionId = z.string().regex(VERSION_ID, 'Not a version id, like v1.').describe('A version, from get_storyboard');

export const sceneIds = z
  .array(sceneId)
  .min(1)
  .max(SCENE_LIMITS.scenes)
  .refine((ids) => new Set(ids).size === ids.length, 'Each scene id once.');

export const noteIds = z
  .array(storyboardNoteSchema.shape.id)
  .min(1)
  .max(MAX_LISTED_IDS)
  .refine((ids) => new Set(ids).size === ids.length, 'Each note id once.');

export const runMode = z
  .enum(AGENT_MODES)
  .describe('key-frames: still pictures of each scene; animated: a draft with all moves; update: changes the pictures of a version by its notes');

const VERSION_ID_MEANT = 'There is no field versionId here: the version a run starts from is baseVersionId, which goes with sceneIds or with mode update.';

/** The input of a tool of a run: a `versionId`, which other tools take, is answered with the field that is meant. */
export const runInput = <Shape extends z.ZodRawShape>(shape: Shape) =>
  z.strictObject(shape, { error: (issue) => (issue.code === 'unrecognized_keys' && issue.keys.includes('versionId') ? VERSION_ID_MEANT : undefined) });

/** What every run and its estimate take; `RunAsk` says what they mean. */
export const RUN_FIELDS = {
  storyboardId,
  editionId,
  sceneIds: sceneIds.optional().describe('Makes only these scenes, from get_storyboard. Left out: the whole script. Not with mode update'),
  baseVersionId: versionId.optional().describe('With sceneIds: the version whose other scenes are kept. With mode update: the version whose notes are carried out. Left out: the current one'),
};
