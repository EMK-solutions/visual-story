import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { SceneNote } from '@visual-flow/story-core';
import { goalLines, type StoryGoal } from '@/lib/guide-presets';
import { generationInputSchema, INPUT_SCHEMA, promptRecordSchema, type GenerationInput, type GuideNote, type PromptRecord } from '@/lib/generation-input';
import type { GalleryVersionFile } from '@/lib/gallery-types';
import type { StoryLayout } from '@/lib/story-format';
import { DEFAULT_GUIDE_SETTINGS, type GuideSettings } from './mixed-guide';

/** The always-included core of the spec v3 guide, as a path from `apps/story`. */
export const V3_CORE = 'mixed/v3/core.md';

/** The core of the storyboard guide (an overlay of `V3_CORE`), as a path from `apps/story`. */
export const KEY_FRAMES_CORE = 'mixed/v3/key-frames.md';

/** The two files kept beside a gallery version: what it was made from, and the prompt the model read. */
export const inputFiles = (versionId: string): { input: string; prompt: string } => ({ input: `${versionId}.input.json`, prompt: `${versionId}.prompt.json` });

/** The author's notes of a run: their notes for every story, the goal and expected style of this story, the scenes they described. */
export function authorNotes(args: { author?: string; goal?: StoryGoal; style?: string; scenes?: readonly SceneNote[] }): GuideNote[] {
  const range = (scene: SceneNote): number[] => Array.from({ length: scene.last - scene.first + 1 }, (_, index) => scene.first + index);
  return [
    ...(args.author?.trim() ? [{ scope: 'author' as const, text: args.author.trim() }] : []),
    ...(goalLines(args.goal).length > 0 ? [{ scope: 'story' as const, text: goalLines(args.goal).join('\n') }] : []),
    ...(args.style?.trim() ? [{ scope: 'story' as const, text: args.style.trim() }] : []),
    ...(args.scenes ?? []).flatMap((scene) => sceneNote(scene, range(scene))),
  ];
}

/** A described scene's note, its title as the target; none when the scene says nothing (both fields are optional for the author). */
function sceneNote(scene: SceneNote, segments: number[]): GuideNote[] {
  const text = scene.description.trim();
  if (text === '') return [];
  const target = scene.title.trim();
  return [{ scope: 'scene', ...(target !== '' ? { target } : {}), segments, text }];
}

export interface V3InputArgs {
  segments: readonly string[];
  scenes: readonly SceneNote[];
  style?: string;
  /** The guide settings of the run; what it leaves out is the route's default. */
  guide: Partial<Omit<GuideSettings, 'goal' | 'style' | 'pace' | 'colours'>> & { style?: string; pace?: string; colours?: string; goal?: StoryGoal };
  guideVersion: string;
  provider: string;
  model: { id: string; label: string };
  isAgent: boolean;
  attempts: number;
  /** What the checks found in each answer; kept when there was anything. */
  answers?: readonly { faults: readonly string[] }[];
  faults: number;
  costUsd: number | null;
  seconds: number;
  at: string;
  runFile?: string;
  /** Warnings for the author's review (contrast of words in a meaning tone); omitted or empty: none. */
  warnings?: readonly string[];
  /** `key-frames`: a storyboard of the studio (its guide is `KEY_FRAMES_CORE`); omitted: `v3`. */
  format?: 'v3' | 'key-frames';
  /** The shape and the layouts of the story; omitted: 16:9 without a speaker. */
  layout?: StoryLayout;
}

/** The record of a spec v3 draft or a storyboard: the script, the guide with its parameters and the author's notes, the model and the run. */
export function v3Input(args: V3InputArgs): GenerationInput {
  const settings: Omit<GuideSettings, 'style' | 'pace' | 'colours'> & { style: string; pace: string; colours: string } = { ...DEFAULT_GUIDE_SETTINGS, ...args.guide };
  return {
    schema: INPUT_SCHEMA,
    made: args.isAgent ? 'agent' : 'model',
    format: args.format ?? 'v3',
    script: { segments: [...args.segments] },
    ...(args.layout === undefined ? {} : { layout: args.layout }),
    guide: {
      core: args.format === 'key-frames' ? KEY_FRAMES_CORE : V3_CORE,
      version: args.guideVersion,
      params: [
        { name: 'style', preset: settings.style, ...(settings.styleText ? { text: settings.styleText } : {}) },
        { name: 'pace', preset: settings.pace, ...(settings.paceText ? { text: settings.paceText } : {}) },
        { name: 'colours', preset: settings.colours },
        ...(settings.theme ? [{ name: 'theme', preset: settings.theme }] : []),
      ],
      notes: authorNotes({ author: settings.author, goal: settings.goal, style: args.style, scenes: args.scenes }),
    },
    model: { provider: args.provider, id: args.model.id, label: args.model.label },
    run: { at: args.at, attempts: args.attempts, faults: args.faults, costUsd: args.costUsd, seconds: args.seconds, ...(args.runFile ? { file: args.runFile } : {}), ...(args.answers?.some(({ faults }) => faults.length > 0) ? { answers: args.answers.map(({ faults }) => ({ faults: [...faults] })) } : {}), ...(args.warnings?.length ? { warnings: [...args.warnings] } : {}) },
  };
}

/** The record of a version written by hand from the same words. */
export function handInput(format: GenerationInput['format'], segments: readonly string[], note: string): GenerationInput {
  return { schema: INPUT_SCHEMA, made: 'hand', format, script: { segments: [...segments] }, note };
}

/** A version's record, or null when it has none or it does not read: an old version shows "no record". */
export async function readVersionInput(dir: string, version: GalleryVersionFile): Promise<GenerationInput | null> {
  if (version.input === undefined) return null;
  try {
    const parsed = generationInputSchema.safeParse(JSON.parse(await readFile(path.join(dir, version.input), 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The prompt a version's model read, or null. */
export async function readVersionPrompt(dir: string, version: GalleryVersionFile): Promise<PromptRecord | null> {
  if (version.prompt === undefined) return null;
  try {
    const parsed = promptRecordSchema.safeParse(JSON.parse(await readFile(path.join(dir, version.prompt), 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
