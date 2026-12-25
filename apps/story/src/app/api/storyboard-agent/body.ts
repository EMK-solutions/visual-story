import { z } from 'zod';
import { FONT_IDS } from '@visual-flow/story-core';
import { guideSettingsField, sceneIdsField, scenesField, scenesInOrder } from '@/lib/server/agent-fields';
import { modelField } from '@/lib/server/agent-model';
import { MAX_ROUNDS } from '@/lib/server/agent-rounds';
import { AGENT_RUNS, RUN_LIMITS, givenLayoutError } from '@/lib/server/storyboard-run';
import { EDITION_ID } from '@/lib/story-editions';
import { AGENT_MODES, STORYBOARD_ID, VERSION_ID } from '@/lib/storyboard-doc';
import { storyLayoutSchema } from '@/lib/story-format';

/** The body of a request to the storyboard agent, and what its schema cannot say. */

export const body = z.strictObject({
  mode: z.enum(AGENT_MODES),
  run: z.enum(AGENT_RUNS).default('model'),
  storyboardId: z.string().regex(STORYBOARD_ID).optional(),
  /** Only with `storyboardId`: the variant; needed when there are several and no `basedOn` says it. */
  editionId: z.string().regex(EDITION_ID).optional(),
  /** Always with mode `update`: the version whose notes are carried out. Always with `sceneIds`: the version shown, null when there is none. */
  basedOn: z.string().regex(VERSION_ID).nullable().optional(),
  /** Only with a create and a storyboard: the scenes to make; the others of `basedOn` are kept. Mode `animated` when that is an animated draft. */
  sceneIds: sceneIdsField.optional(),
  segments: z.array(z.string().trim().min(1).max(RUN_LIMITS.segmentChars)).min(1).max(RUN_LIMITS.segments).optional(),
  scenes: scenesField,
  style: z.string().trim().min(1).max(400).optional(),
  guide: guideSettingsField,
  font: z.enum(FONT_IDS).optional(),
  /** Only with `segments`: the shape and where a speaker is seen; without scenes, nowhere. */
  layout: storyLayoutSchema.optional(),
  /** Wins over the storyboard's model. */
  model: modelField,
  /** Only and always with run `answers`: the answers of the rounds so far, in order. */
  answers: z.array(z.string().min(2).max(400000)).min(1).max(MAX_ROUNDS).optional(),
  /** Only and always with run `answers`: the model that wrote them. */
  source: z.string().trim().min(1).max(80).optional(),
  /** Only with run `model`: the response comes as lines. An error before the first question is still plain JSON. */
  stream: z.boolean().default(false),
});
export type Body = z.infer<typeof body>;

export const UPDATE_SHAPE = 'Send the storyboardId and the version to update ("basedOn").';
const SCENES_SHAPE = '"sceneIds" goes with a create, a storyboardId and "basedOn": the version shown, or null when there is none (then only with mode "key-frames").';

/** The fault of a body's shape that the schema cannot say, or null. */
export function shapeError(data: Body): string | null {
  const hasId = data.storyboardId !== undefined;
  if (data.mode === 'update' && (!hasId || typeof data.basedOn !== 'string')) return UPDATE_SHAPE;
  if (data.sceneIds !== undefined && (data.mode === 'update' || !hasId || data.basedOn === undefined || (data.mode === 'animated' && data.basedOn === null))) return SCENES_SHAPE;
  if (data.mode !== 'update' && data.sceneIds === undefined && data.basedOn !== undefined) return 'Only an update takes "basedOn".';
  if (hasId === (data.segments !== undefined)) return 'Send a storyboardId or segments, one of the two.';
  const hasSettings = data.scenes !== undefined || data.style !== undefined || data.guide !== undefined || data.font !== undefined || data.layout !== undefined;
  if (hasId && hasSettings) return 'With a storyboardId, the settings and scenes come from the storyboard: send no scenes, style, guide, font or layout.';
  if (!hasId && data.editionId !== undefined) return 'Only a storyboardId goes with "editionId".';
  const isAnswers = data.run === 'answers';
  if (isAnswers !== (data.answers !== undefined) || isAnswers !== (data.source !== undefined)) return 'Run "answers" takes "answers" and "source"; the other runs take neither.';
  if (data.stream && data.run !== 'model') return 'Only run "model" takes "stream".';
  if (data.segments !== undefined && !scenesInOrder(data.scenes ?? [], data.segments.length)) return 'The scenes must take the segments in order, from the first to the last.';
  return data.segments === undefined ? null : givenLayoutError(data.layout, data.segments.length, data.scenes ?? []);
}
