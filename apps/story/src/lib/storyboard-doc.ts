import { DEFAULT_FONT_ID, FONT_IDS, FRAME_PART_KINDS, THEME_PRESET_IDS, stagingSchema, type FontId, type NoteOrigin, type Staging, type ThemePresetId } from '@visual-flow/story-core';
import { z } from 'zod';
import { generationInputSchema, promptRecordSchema, type GenerationInput, type PromptRecord } from '@/lib/generation-input';
import {
  EMPTY_GOAL,
  GOAL_FIELD_LIMIT,
  PACE_IDS,
  PART_TEXT_LIMIT,
  STYLE_IDS,
  goalLines,
  type GuideRequest,
  type PacePresetId,
  type StoryGoal,
  type StylePresetId,
} from '@/lib/guide-presets';
import { DEFAULT_STORY_FORMAT, storyFormatSchema, type StoryFormat } from '@/lib/story-format';
import { versionTextEditsSchema, type VersionTextEdits } from '@/lib/version-text-edits';
import { FIXED_ID_LIMIT, MAX_UPDATE_ITEMS, SCENE_ID, SCENE_LIMITS, VERSION_ID, VERSION_MODES, checkVersionFields, versionKeptSchema, versionScenesSchema, type VersionKept, type VersionMode, type VersionScene } from '@/lib/version-record';

export { MAX_UPDATE_ITEMS, SCENE_ID, SCENE_LIMITS, VERSION_ID, VERSION_MODES, type VersionKept, type VersionMode, type VersionScene } from '@/lib/version-record';

/**
 * The storyboard document of the Storyboard studio: settings, scenes, versions and notes. A storyboard is a
 * document of its own, kept as files (ADR-010); projects are made from its versions. The file can hold several variants
 * of the story (`story-editions.ts`, ADR-016); `StoryboardDoc` is one of them, with the shared script. Client-safe.
 */

export const STORYBOARD_SCHEMA = 1;
/** A slug of up to 40 characters, a dash, 6 hex digits: `q3-review-1a2b3c`. Never `.`, `/`, `\` or a bare word like `nul`. */
export const STORYBOARD_ID = /^[a-z0-9][a-z0-9-]{0,39}-[0-9a-f]{6}$/;
/** The create actions of the studio: *Create storyboard* (`key-frames`) and *Create animated draft* (`animated`). */
export const STORYBOARD_MODES = ['key-frames', 'animated'] as const;
export type StoryboardMode = (typeof STORYBOARD_MODES)[number];
/** Run modes of `/api/storyboard-agent`: the two create actions and *Update storyboard*. */
export const AGENT_MODES = ['key-frames', 'animated', 'update'] as const;
export type AgentMode = (typeof AGENT_MODES)[number];
export const STORYBOARD_NOTE_SCOPES = ['story', 'scene', 'frame', 'key-visual', 'block'] as const;
export type StoryboardNoteScope = (typeof STORYBOARD_NOTE_SCOPES)[number];
export const THEME_CHOICE_MODEL = 'model';
export type ThemeChoice = ThemePresetId | typeof THEME_CHOICE_MODEL;

export const STORYBOARD_NAME_LIMIT = 120;
export const DEFAULT_STORYBOARD_NAME = 'Untitled storyboard';
export const MAX_VERSIONS = 200;
/** The longest note text. */
export const NOTE_TEXT_LIMIT = 2000;
/** Notes and approvals belong to a version, so they accumulate over versions. These limits, and that of versions, hold for each variant. */
export const MAX_NOTES = 2000;
export const MAX_APPROVALS = 4000;
const NOT_APPLIED_REASON_LIMIT = 300;
/** The longest key of a part in the `base` of a save. */
const PART_KEY_LIMIT = 400;
/** The most values of a part in the `unsure` of a save. */
export const MAX_UNSURE_VALUES = 5;
const MAX_ANSWER_CHARS = 4_000_000;

export interface PresetChoice<Id extends string> {
  presetId: Id;
  /** Present = custom ("Custom (from Business)"); *Reset* removes it. */
  text?: string;
}

export interface StoryboardSettings {
  goal: StoryGoal;
  style: PresetChoice<StylePresetId>;
  pace: PresetChoice<PacePresetId>;
  themeId: ThemeChoice;
  font: FontId;
  /** The model picked under *Advanced*; null: the route's default. */
  model: { provider: string; model: string } | null;
  /** The shape of the story and the usual layout of its scenes; no part of the look. */
  format: StoryFormat;
}

export interface StoryboardScene {
  id: string;
  title: string;
  /** What it shows, never spoken; lines joined by '\n'. */
  shows: string;
  speech: string;
  /** Its own layout, as the author chose it (`stagingOfScene` fits it to the shape); omitted: as the story. */
  staging?: Staging;
}

export interface StoryboardVersion {
  /** 'v1', 'v2', …, assigned by the server. */
  id: string;
  createdAt: string;
  mode: VersionMode;
  /** Only and always for `BASED_MODES`: the version it started from. */
  basedOn?: string;
  /** Only and always for 'copy': the version of another variant it is a copy of. */
  copiedFrom?: string;
  /** What it was made from. */
  input: GenerationInput;
  /** `${id}.answer.json` */
  answerFile: string;
  /** `${id}.project.json`, null when no project was assembled. */
  projectFile: string | null;
  /** `${id}.prompt.json`, null when not kept. */
  promptFile: string | null;
  costUsd: number | null;
  seconds: number;
  /** Only on a version of mode 'update': what it was sent and what came of it. */
  update?: VersionUpdate;
  /** The scenes it was made from; versions from before SS P5 have none (`scenesOfVersion` works them out). */
  scenes?: VersionScene[];
  /** Only and always for 'scenes': what the run kept of its base. */
  kept?: VersionKept;
}

export interface StoryboardNote {
  /** Made by the client. */
  id: string;
  scope: StoryboardNoteScope;
  /** Scene id, frame (snapshot) id, key-visual id or building-block id (`template:<name>`, `element:<id>`); omitted for 'story'. */
  target?: string;
  /** Where it was written: a key frame, and a part of it. Only on 'story', 'scene' and 'frame' notes; on a 'frame' note its frame is the target. */
  on?: NoteOrigin;
  /** The version it was written on. */
  versionId?: string;
  text: string;
  at: string;
}

/** An approved key frame of one version. */
export interface StoryboardApproval {
  versionId: string;
  /** A key frame (snapshot id) of that version. */
  frameId: string;
  at: string;
}

export interface VersionNotApplied {
  noteId: string;
  partly: boolean;
  reason: string;
}

/** What an update was sent and what came of it (only on a version of mode 'update'). */
export interface VersionUpdate {
  /** The notes sent, as they were on the base version, in the order of their handles N1, N2, …. */
  notes: StoryboardNote[];
  /** What was fixed: key frames (approved ones also in `approved`) and key visuals, by id. */
  fixed: { frames: string[]; approved: string[]; keyVisuals: string[] };
  notApplied: VersionNotApplied[];
  /** The ids of the notes whose part came back the same, though the model did not list them; omitted when there are none. */
  toCheck?: string[];
}

export interface StoryboardDoc {
  schema: typeof STORYBOARD_SCHEMA;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  settings: StoryboardSettings;
  scenes: StoryboardScene[];
  versions: StoryboardVersion[];
  /** The version shown in step 4 (*Restore* sets it); null before the first. */
  currentVersionId: string | null;
  notes: StoryboardNote[];
  /** Approved key frames, each of one version. */
  approvals: StoryboardApproval[];
  /** What the author changed by hand on the texts of versions; omitted: nothing. */
  textEdits?: VersionTextEdits[];
}

/**
 * What PUT may change: the rest (id, createdAt, versions, currentVersionId) is the server's. The current version
 * is not here on purpose: a late autosave must never undo it. Adding a version and *Restore* set it.
 */
export type StoryboardEdit = Pick<StoryboardDoc, 'name' | 'settings' | 'scenes' | 'notes' | 'approvals' | 'textEdits'>;

/** The PUT body: the edit, and what the page knew when it was made. Without `textEdits` the stored ones stay: a page from before them never deletes any. */
export interface StoryboardSave extends StoryboardEdit {
  /** The newest version the page had; null: none. The stored notes and approvals of later ones are kept. Absent: both lists are replaced as they are. */
  knownVersionId?: string | null;
  /** Whether the page took the look for the variant's own or for the shared one. When it is the other kind by now, the look is not written. Absent: it is written where it belongs. */
  hasOwnLook?: boolean;
  /** The parts the page changed, each with its value before that (`storyboard-merge.ts`); null: there was none. The save is merged with what is stored then, and `knownVersionId` does not count. Only compared, never stored. Absent, from a page from before it: the save replaces everything. */
  base?: Record<string, unknown>;
  /** With `base`: per part of it, what earlier saves of the page sent without a clear answer; null: the part was not there. The server may hold one of them, and that is no change of somebody else. */
  unsure?: Record<string, unknown[]>;
}

/** The POST body of a new version; the server gives id, createdAt and file names. */
export interface NewVersion {
  mode: VersionMode;
  basedOn?: string;
  input: GenerationInput;
  answer: string;
  project: unknown | null;
  prompt?: PromptRecord;
  costUsd: number | null;
  seconds: number;
  /** Only for 'update'. */
  update?: VersionUpdate;
  scenes?: VersionScene[];
  /** Only and always for 'scenes'. */
  kept?: VersionKept;
}

export interface StoryboardSummary {
  id: string;
  name: string;
  updatedAt: string;
  scenes: number;
  versions: number;
  /** The names of its variants that are not archived. */
  editions: string[];
}

const isoTime = z.iso.datetime();
const isNotBlank = (text: string): boolean => text.trim() !== '';

export const goalSchema = z.strictObject({
  audience: z.string().max(GOAL_FIELD_LIMIT),
  takeaway: z.string().max(GOAL_FIELD_LIMIT),
  purpose: z.string().max(GOAL_FIELD_LIMIT),
});

const presetChoice = <Id extends string>(ids: readonly [Id, ...Id[]]) =>
  z.strictObject({
    presetId: z.enum(ids),
    text: z.string().min(1).max(PART_TEXT_LIMIT).refine(isNotBlank, 'The text is blank').optional(),
  });

export const settingsSchema = z.strictObject({
  goal: goalSchema,
  style: presetChoice(STYLE_IDS),
  pace: presetChoice(PACE_IDS),
  themeId: z.enum([...THEME_PRESET_IDS, THEME_CHOICE_MODEL]),
  font: z.enum(FONT_IDS),
  model: z.strictObject({ provider: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/), model: z.string().trim().min(1).max(120) }).nullable(),
  // Documents written before layouts existed have none.
  format: storyFormatSchema.default(DEFAULT_STORY_FORMAT),
});

export const sceneSchema = z.strictObject({
  id: z.string().regex(SCENE_ID),
  title: z.string().max(SCENE_LIMITS.title),
  shows: z.string().max(SCENE_LIMITS.shows),
  speech: z.string().max(SCENE_LIMITS.speech),
  staging: stagingSchema.optional(),
});

/** The longest note target. */
export const NOTE_TARGET_LIMIT = 200;

const noteOriginSchema = z.strictObject({
  frameId: z.string().min(1).max(FIXED_ID_LIMIT),
  part: z.strictObject({ kind: z.enum(FRAME_PART_KINDS), id: z.string().min(1).max(NOTE_TARGET_LIMIT) }).optional(),
});

export const storyboardNoteSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9-]{1,64}$/),
    scope: z.enum(STORYBOARD_NOTE_SCOPES),
    target: z.string().min(1).max(NOTE_TARGET_LIMIT).optional(),
    on: noteOriginSchema.optional(),
    versionId: z.string().regex(VERSION_ID).optional(),
    text: z.string().min(1).max(NOTE_TEXT_LIMIT),
    at: isoTime,
  })
  .superRefine((note, ctx) => {
    if (note.on === undefined) return;
    if (note.scope === 'block' || note.scope === 'key-visual') ctx.addIssue({ code: 'custom', path: ['on'], message: 'Only a note on the story, a scene or a key frame says where it was written' });
    if (note.scope === 'frame' && note.on.frameId !== note.target) ctx.addIssue({ code: 'custom', path: ['on', 'frameId'], message: 'A note on a key frame was written on that key frame' });
  });

export const storyboardApprovalSchema = z.strictObject({
  versionId: z.string().regex(VERSION_ID),
  frameId: z.string().min(1).max(FIXED_ID_LIMIT),
  at: isoTime,
});

const fixedIdsSchema = z.array(z.string().min(1).max(FIXED_ID_LIMIT)).max(MAX_UPDATE_ITEMS);

const versionUpdateSchema = z
  .strictObject({
    notes: z.array(storyboardNoteSchema).max(MAX_UPDATE_ITEMS),
    fixed: z.strictObject({ frames: fixedIdsSchema, approved: fixedIdsSchema, keyVisuals: fixedIdsSchema }),
    notApplied: z
      .array(z.strictObject({ noteId: z.string().min(1), partly: z.boolean(), reason: z.string().min(1).max(NOT_APPLIED_REASON_LIMIT) }))
      .max(MAX_UPDATE_ITEMS),
    toCheck: z.array(z.string().min(1)).max(MAX_UPDATE_ITEMS).optional(),
  })
  .refine((update) => update.notApplied.every((entry) => update.notes.some((note) => note.id === entry.noteId)), {
    message: 'A note not applied must be one of the notes sent',
    path: ['notApplied'],
  })
  .refine((update) => (update.toCheck ?? []).every((id) => update.notes.some((note) => note.id === id) && !update.notApplied.some((entry) => entry.noteId === id)), {
    message: 'A note to check must be one of the notes sent, and not one that was not applied',
    path: ['toCheck'],
  });

export const storyboardVersionSchema = z
  .strictObject({
    id: z.string().regex(VERSION_ID),
    createdAt: isoTime,
    mode: z.enum(VERSION_MODES),
    basedOn: z.string().regex(VERSION_ID).optional(),
    copiedFrom: z.string().regex(VERSION_ID).optional(),
    input: generationInputSchema,
    answerFile: z.string(),
    projectFile: z.string().nullable(),
    promptFile: z.string().nullable(),
    costUsd: z.number().nullable(),
    seconds: z.number().min(0),
    update: versionUpdateSchema.optional(),
    scenes: versionScenesSchema.optional(),
    kept: versionKeptSchema.optional(),
  })
  .superRefine((version, ctx) => {
    if (version.answerFile !== `${version.id}.answer.json`) ctx.addIssue({ code: 'custom', path: ['answerFile'], message: 'The answer file must be named after the version' });
    if (version.projectFile !== null && version.projectFile !== `${version.id}.project.json`) ctx.addIssue({ code: 'custom', path: ['projectFile'], message: 'The project file must be named after the version' });
    if (version.promptFile !== null && version.promptFile !== `${version.id}.prompt.json`) ctx.addIssue({ code: 'custom', path: ['promptFile'], message: 'The prompt file must be named after the version' });
    checkVersionFields(version, ctx);
  });

export const uniqueIds = (items: readonly { id: string }[]): boolean => new Set(items.map((item) => item.id)).size === items.length;

const scenesSchema = z.array(sceneSchema).max(SCENE_LIMITS.scenes).refine(uniqueIds, 'Scene ids must be unique');
const notesSchema = z.array(storyboardNoteSchema).max(MAX_NOTES);
const uniqueApprovals = (approvals: readonly StoryboardApproval[]): boolean =>
  new Set(approvals.map((approval) => JSON.stringify([approval.versionId, approval.frameId]))).size === approvals.length;
const approvalsSchema = z.array(storyboardApprovalSchema).max(MAX_APPROVALS).refine(uniqueApprovals, 'A frame of a version is approved once');
export const textEditsSchema = versionTextEditsSchema(z.string().regex(VERSION_ID));
export const nameSchema = z.string().trim().min(1).max(STORYBOARD_NAME_LIMIT);
export const currentVersionSchema = z.string().regex(VERSION_ID).nullable();

export const storyboardDocSchema: z.ZodType<StoryboardDoc> = z
  .strictObject({
    schema: z.literal(STORYBOARD_SCHEMA),
    id: z.string().regex(STORYBOARD_ID),
    name: nameSchema,
    createdAt: isoTime,
    updatedAt: isoTime,
    settings: settingsSchema,
    scenes: scenesSchema,
    versions: z.array(storyboardVersionSchema).max(MAX_VERSIONS).refine(uniqueIds, 'Version ids must be unique'),
    currentVersionId: currentVersionSchema,
    notes: notesSchema,
    // Documents written before approvals existed have none.
    approvals: approvalsSchema.default([]),
    textEdits: textEditsSchema.optional(),
  })
  .superRefine((doc, ctx) => {
    doc.versions.forEach((version, index) => {
      if (version.basedOn !== undefined && !doc.versions.slice(0, index).some((earlier) => earlier.id === version.basedOn)) {
        ctx.addIssue({ code: 'custom', path: ['versions', index, 'basedOn'], message: 'A version is based on an earlier one' });
      }
    });
    if (doc.currentVersionId !== null && !doc.versions.some((version) => version.id === doc.currentVersionId)) {
      ctx.addIssue({ code: 'custom', path: ['currentVersionId'], message: 'The current version is not one of the versions' });
    }
  });

export const storyboardSaveSchema: z.ZodType<StoryboardSave> = z.strictObject({
  name: nameSchema,
  settings: settingsSchema,
  scenes: scenesSchema,
  notes: notesSchema,
  approvals: approvalsSchema,
  textEdits: textEditsSchema.optional(),
  knownVersionId: currentVersionSchema.optional(),
  hasOwnLook: z.boolean().optional(),
  base: z.record(z.string().max(PART_KEY_LIMIT), z.unknown()).optional(),
  unsure: z.record(z.string().max(PART_KEY_LIMIT), z.array(z.unknown()).max(MAX_UNSURE_VALUES)).optional(),
});

/** The POST body of *Restore*: which version becomes the current one. */
export interface RestoreRequest {
  versionId: string;
}
export const restoreRequestSchema: z.ZodType<RestoreRequest> = z.strictObject({ versionId: z.string().regex(VERSION_ID) });

export const newVersionSchema: z.ZodType<NewVersion> = z
  .strictObject({
    mode: z.enum(VERSION_MODES),
    basedOn: z.string().regex(VERSION_ID).optional(),
    input: generationInputSchema,
    answer: z.string().min(2).max(MAX_ANSWER_CHARS),
    project: z.record(z.string(), z.unknown()).nullable(),
    prompt: promptRecordSchema.optional(),
    costUsd: z.number().nullable(),
    seconds: z.number().min(0),
    update: versionUpdateSchema.optional(),
    scenes: versionScenesSchema.optional(),
    kept: versionKeptSchema.optional(),
  })
  .superRefine(checkVersionFields);

export const DEFAULT_STORYBOARD_SETTINGS: StoryboardSettings = {
  goal: EMPTY_GOAL,
  style: { presetId: 'business' },
  pace: { presetId: 'by-content' },
  themeId: 'midnight',
  font: DEFAULT_FONT_ID,
  model: null,
  format: DEFAULT_STORY_FORMAT,
};

/** A new, empty storyboard with the default settings. */
export function newStoryboard(id: string, name: string, now: Date): StoryboardDoc {
  const at = now.toISOString();
  const { goal, style, pace, format } = DEFAULT_STORYBOARD_SETTINGS;
  return {
    schema: STORYBOARD_SCHEMA,
    id,
    name,
    createdAt: at,
    updatedAt: at,
    settings: { ...DEFAULT_STORYBOARD_SETTINGS, goal: { ...goal }, style: { ...style }, pace: { ...pace }, format: { ...format, staging: { ...format.staging } } },
    scenes: [],
    versions: [],
    currentVersionId: null,
    notes: [],
    approvals: [],
  };
}

/** The guide part of an agent request: own texts when set, goal only when not blank, no `theme` for 'model'. */
export function guideRequestOf(settings: StoryboardSettings): GuideRequest {
  const { style, pace, goal, themeId } = settings;
  return {
    style: style.presetId,
    pace: pace.presetId,
    ...(style.text !== undefined ? { styleText: style.text } : {}),
    ...(pace.text !== undefined ? { paceText: pace.text } : {}),
    ...(goalLines(goal).length > 0 ? { goal: { ...goal } } : {}),
    ...(themeId !== THEME_CHOICE_MODEL ? { theme: themeId } : {}),
  };
}
