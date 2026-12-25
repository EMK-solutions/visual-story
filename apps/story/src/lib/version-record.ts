import { z } from 'zod';

/**
 * What a stored version of a storyboard says about itself: how it was made (its mode and the version it is based
 * on), which scenes of the document it was made from, and what a run of scenes kept (SS P5, ADR-014). A file of its
 * own, imported and exported again by `storyboard-doc.ts`; it imports nothing of the document. Client-safe.
 */

export const VERSION_MODES = ['storyboard', 'animated', 'update', 'scenes', 'look', 'copy'] as const;
export type VersionMode = (typeof VERSION_MODES)[number];
/** `copy` (SV, ADR-016): the first version of a variant that starts with the key frames of another; its source is in `copiedFrom`, never in `basedOn`. */
/** The modes of versions that start from an earlier one: `basedOn` is always there, and only there. */
export const BASED_MODES: readonly VersionMode[] = ['update', 'scenes', 'look'];

export const VERSION_ID = /^v[1-9][0-9]{0,3}$/;
/** The highest number `VERSION_ID` allows. */
export const MAX_VERSION_NUMBER = 9999;
export const SCENE_ID = /^scene-[a-z0-9]{1,32}$/;
/** Limits of the scene list; inputs and imports in the studio use the same numbers as the schema. */
export const SCENE_LIMITS = { scenes: 40, title: 200, shows: 3000, speech: 20000 } as const;
/** The longest id of a key frame, element or scene of an answer. */
export const FIXED_ID_LIMIT = 120;
/** Limits of an update record; the first is also the most notes one update takes. */
export const MAX_UPDATE_ITEMS = 200;

/** One scene of a version: which scene of the document it is, and what it was made from. */
export interface VersionScene {
  /** The document's scene. Null: worked out for an old version, and no scene of the document fits. */
  sceneId: string | null;
  /** On one line; 'Scene 3' for a blank title. */
  title: string;
  /** `sceneShows(scene.shows)`. */
  shows: string;
  /** Its segments in `input.script.segments`, from 1, both included. */
  first: number;
  last: number;
  /** Its scene in the answer and the project. */
  answerSceneId: string;
}

/** What a run of scenes took over from its base, by the ids of the answer. */
export interface VersionKept {
  scenes: string[];
  frames: string[];
}

const answerId = z.string().min(1).max(FIXED_ID_LIMIT);

const versionSceneSchema = z.strictObject({
  sceneId: z.string().regex(SCENE_ID).nullable(),
  title: z.string().max(SCENE_LIMITS.title),
  shows: z.string().max(SCENE_LIMITS.shows),
  first: z.number().int().min(1),
  last: z.number().int().min(1),
  answerSceneId: answerId,
});

const isUnique = (ids: readonly string[]): boolean => new Set(ids).size === ids.length;
/** The ranges follow each other from 1, without a gap or an overlap. */
const isInOrder = (scenes: readonly VersionScene[]): boolean => scenes.every(({ first, last }, index) => first === (scenes[index - 1]?.last ?? 0) + 1 && last >= first);

export const versionScenesSchema: z.ZodType<VersionScene[]> = z
  .array(versionSceneSchema)
  .min(1)
  .max(SCENE_LIMITS.scenes)
  .refine((scenes) => isUnique(scenes.flatMap(({ sceneId }) => sceneId ?? [])), 'A scene of the document is made once')
  .refine((scenes) => isUnique(scenes.map(({ answerSceneId }) => answerSceneId)), 'A scene of the answer is named once')
  .refine(isInOrder, 'The scenes must take the segments in order, without a gap');

export const versionKeptSchema: z.ZodType<VersionKept> = z.strictObject({
  scenes: z.array(answerId).max(SCENE_LIMITS.scenes),
  frames: z.array(answerId).max(MAX_UPDATE_ITEMS),
});

/** Whether the scenes read and take exactly this many segments. */
export const fitsSegments = (scenes: readonly VersionScene[], segments: number): boolean => versionScenesSchema.safeParse(scenes).success && scenes.at(-1)?.last === segments;

interface VersionFields {
  mode: VersionMode;
  basedOn?: string;
  copiedFrom?: string;
  update?: unknown;
  scenes?: VersionScene[];
  kept?: VersionKept;
  input: { script: { segments: readonly string[] } };
}

/** Issues shared by the schemas of a stored and of a new version: which fields go with which mode, and scenes that fit the script. */
export function checkVersionFields(version: VersionFields, ctx: z.RefinementCtx): void {
  const { mode, basedOn, copiedFrom, update, scenes, kept, input } = version;
  const issue = (field: string, message: string): void => ctx.addIssue({ code: 'custom', path: [field], message });
  if (BASED_MODES.includes(mode) !== (basedOn !== undefined)) issue('basedOn', 'This version is based on an earlier version, or must not be');
  if ((mode === 'copy') !== (copiedFrom !== undefined)) issue('copiedFrom', 'A copy says which version it is a copy of, and no other version does');
  if (update !== undefined && mode !== 'update') issue('update', 'Only an update has an update record');
  if ((mode === 'scenes') !== (kept !== undefined)) issue('kept', 'A run of scenes says what it kept, and no other version does');
  if (mode === 'scenes' && scenes === undefined) issue('scenes', 'A run of scenes says which scenes it holds');
  if (scenes !== undefined && scenes.at(-1)?.last !== input.script.segments.length) issue('scenes', 'The scenes must take every segment of the script');
  if (kept !== undefined && !kept.scenes.every((id) => scenes?.some(({ answerSceneId }) => answerSceneId === id))) issue('kept', 'A kept scene is one of the scenes of the version');
}
