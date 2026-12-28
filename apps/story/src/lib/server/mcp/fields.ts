import { z } from 'zod';
import { EDITION_ID } from '@/lib/story-editions';
import { STORYBOARD_ID } from '@/lib/storyboard-doc';
import { SCENE_ID, VERSION_ID } from '@/lib/version-record';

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
