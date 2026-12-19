import { FONT_IDS, THEME_PRESET_IDS, DEFAULT_FONT_ID, type FontId, type ThemePresetId } from '@visual-flow/story-core';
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

/**
 * The storyboard document of the Storyboard studio: settings, scenes, versions and notes. A storyboard is a
 * document of its own, kept as files (ADR-010); projects are made from its versions. Client-safe.
 */

export const STORYBOARD_SCHEMA = 1;
/** A slug of up to 40 characters, a dash, 6 hex digits: `q3-review-1a2b3c`. Never `.`, `/`, `\` or a bare word like `nul`. */
export const STORYBOARD_ID = /^[a-z0-9][a-z0-9-]{0,39}-[0-9a-f]{6}$/;
export const SCENE_ID = /^scene-[a-z0-9]{1,32}$/;
export const VERSION_ID = /^v[1-9][0-9]{0,3}$/;
export const VERSION_MODES = ['storyboard', 'animated', 'update'] as const;
export type VersionMode = (typeof VERSION_MODES)[number];
/** The create actions of the studio: *Create storyboard* (`key-frames`) and *Create animated draft* (`animated`). */
export const STORYBOARD_MODES = ['key-frames', 'animated'] as const;
export type StoryboardMode = (typeof STORYBOARD_MODES)[number];
export const STORYBOARD_NOTE_SCOPES = ['story', 'scene', 'frame', 'key-visual'] as const;
export type StoryboardNoteScope = (typeof STORYBOARD_NOTE_SCOPES)[number];
export const THEME_CHOICE_MODEL = 'model';
export type ThemeChoice = ThemePresetId | typeof THEME_CHOICE_MODEL;

/** Limits of the scene list; inputs and imports in the studio use the same numbers as the schema. */
export const SCENE_LIMITS = { scenes: 40, title: 200, shows: 3000, speech: 20000 } as const;
export const STORYBOARD_NAME_LIMIT = 120;
export const DEFAULT_STORYBOARD_NAME = 'Untitled storyboard';
export const MAX_VERSIONS = 200;
const MAX_NOTES = 500;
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
}

export interface StoryboardScene {
  id: string;
  title: string;
  /** What it shows, never spoken; lines joined by '\n'. */
  shows: string;
  speech: string;
}

export interface StoryboardVersion {
  /** 'v1', 'v2', …, assigned by the server. */
  id: string;
  createdAt: string;
  mode: VersionMode;
  /** Only and always for 'update': the version it started from. */
  basedOn?: string;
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
}

export interface StoryboardNote {
  /** Made by the client. */
  id: string;
  scope: StoryboardNoteScope;
  /** Scene id, frame (snapshot) id or key-visual id; omitted for 'story'. */
  target?: string;
  /** The version it was written on. */
  versionId?: string;
  text: string;
  at: string;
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
}

/**
 * What PUT may change: the rest (id, createdAt, versions, currentVersionId) is the server's. The current version
 * is not here on purpose: a late autosave must never undo it. Adding a version and *Restore* set it.
 */
export type StoryboardEdit = Pick<StoryboardDoc, 'name' | 'settings' | 'scenes' | 'notes'>;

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
}

export interface StoryboardSummary {
  id: string;
  name: string;
  updatedAt: string;
  scenes: number;
  versions: number;
}

const isoTime = z.iso.datetime();
const isNotBlank = (text: string): boolean => text.trim() !== '';

const goalSchema = z.strictObject({
  audience: z.string().max(GOAL_FIELD_LIMIT),
  takeaway: z.string().max(GOAL_FIELD_LIMIT),
  purpose: z.string().max(GOAL_FIELD_LIMIT),
});

const presetChoice = <Id extends string>(ids: readonly [Id, ...Id[]]) =>
  z.strictObject({
    presetId: z.enum(ids),
    text: z.string().min(1).max(PART_TEXT_LIMIT).refine(isNotBlank, 'The text is blank').optional(),
  });

const settingsSchema = z.strictObject({
  goal: goalSchema,
  style: presetChoice(STYLE_IDS),
  pace: presetChoice(PACE_IDS),
  themeId: z.enum([...THEME_PRESET_IDS, THEME_CHOICE_MODEL]),
  font: z.enum(FONT_IDS),
  model: z.strictObject({ provider: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/), model: z.string().trim().min(1).max(120) }).nullable(),
});

const sceneSchema = z.strictObject({
  id: z.string().regex(SCENE_ID),
  title: z.string().max(SCENE_LIMITS.title),
  shows: z.string().max(SCENE_LIMITS.shows),
  speech: z.string().max(SCENE_LIMITS.speech),
});

const noteSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
  scope: z.enum(STORYBOARD_NOTE_SCOPES),
  target: z.string().min(1).max(200).optional(),
  versionId: z.string().regex(VERSION_ID).optional(),
  text: z.string().min(1).max(2000),
  at: isoTime,
});

export const storyboardVersionSchema = z
  .strictObject({
    id: z.string().regex(VERSION_ID),
    createdAt: isoTime,
    mode: z.enum(VERSION_MODES),
    basedOn: z.string().regex(VERSION_ID).optional(),
    input: generationInputSchema,
    answerFile: z.string(),
    projectFile: z.string().nullable(),
    promptFile: z.string().nullable(),
    costUsd: z.number().nullable(),
    seconds: z.number().min(0),
  })
  .superRefine((version, ctx) => {
    if (version.answerFile !== `${version.id}.answer.json`) ctx.addIssue({ code: 'custom', path: ['answerFile'], message: 'The answer file must be named after the version' });
    if (version.projectFile !== null && version.projectFile !== `${version.id}.project.json`) ctx.addIssue({ code: 'custom', path: ['projectFile'], message: 'The project file must be named after the version' });
    if (version.promptFile !== null && version.promptFile !== `${version.id}.prompt.json`) ctx.addIssue({ code: 'custom', path: ['promptFile'], message: 'The prompt file must be named after the version' });
    if ((version.mode === 'update') !== (version.basedOn !== undefined)) ctx.addIssue({ code: 'custom', path: ['basedOn'], message: 'Only an update is based on a version, and it always is' });
  });

const uniqueIds = (items: readonly { id: string }[]): boolean => new Set(items.map((item) => item.id)).size === items.length;

const scenesSchema = z.array(sceneSchema).max(SCENE_LIMITS.scenes).refine(uniqueIds, 'Scene ids must be unique');
const notesSchema = z.array(noteSchema).max(MAX_NOTES);
const nameSchema = z.string().trim().min(1).max(STORYBOARD_NAME_LIMIT);
const currentVersionSchema = z.string().regex(VERSION_ID).nullable();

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
  })
  .superRefine((doc, ctx) => {
    doc.versions.forEach((version, index) => {
      if (version.basedOn !== undefined && !doc.versions.slice(0, index).some((earlier) => earlier.id === version.basedOn)) {
        ctx.addIssue({ code: 'custom', path: ['versions', index, 'basedOn'], message: 'An update is based on an earlier version' });
      }
    });
    if (doc.currentVersionId !== null && !doc.versions.some((version) => version.id === doc.currentVersionId)) {
      ctx.addIssue({ code: 'custom', path: ['currentVersionId'], message: 'The current version is not one of the versions' });
    }
  });

export const storyboardEditSchema: z.ZodType<StoryboardEdit> = z.strictObject({
  name: nameSchema,
  settings: settingsSchema,
  scenes: scenesSchema,
  notes: notesSchema,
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
  })
  .superRefine((version, ctx) => {
    if ((version.mode === 'update') !== (version.basedOn !== undefined)) ctx.addIssue({ code: 'custom', path: ['basedOn'], message: 'Only an update is based on a version, and it always is' });
  });

export const DEFAULT_STORYBOARD_SETTINGS: StoryboardSettings = {
  goal: EMPTY_GOAL,
  style: { presetId: 'business' },
  pace: { presetId: 'by-content' },
  themeId: 'midnight',
  font: DEFAULT_FONT_ID,
  model: null,
};

/** A new, empty storyboard with the default settings. */
export function newStoryboard(id: string, name: string, now: Date): StoryboardDoc {
  const at = now.toISOString();
  const { goal, style, pace } = DEFAULT_STORYBOARD_SETTINGS;
  return {
    schema: STORYBOARD_SCHEMA,
    id,
    name,
    createdAt: at,
    updatedAt: at,
    settings: { ...DEFAULT_STORYBOARD_SETTINGS, goal: { ...goal }, style: { ...style }, pace: { ...pace } },
    scenes: [],
    versions: [],
    currentVersionId: null,
    notes: [],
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
