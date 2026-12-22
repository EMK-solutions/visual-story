import { drawingContrast, withThemePreset, type FontId, type FreeSegment, type KeyFramesSheet, type Project, type SceneNote, type ThemePresetId } from '@visual-flow/story-core';
import { guideRequestOf, type AgentMode, type NewVersion, type StoryboardDoc, type StoryboardMode } from '@/lib/storyboard-doc';
import { storyboardPlan } from '@/lib/storyboard-scenes';
import { fitsSegments, type VersionScene } from '@/lib/version-record';
import type { Built, Checked, RoundReport } from './agent-rounds';
import { v3Input } from './generation-input';
import { guideVersion } from './guide';
import { isKnownIcon } from './icons';
import { keyFramesRequest, loadKeyFramesGuide } from './key-frames-guide';
import { checkKeyFramesAnswer } from './key-frames-story';
import { DEFAULT_GUIDE_SETTINGS, type GuideSettings } from './mixed-guide';
import { isProviderId, type ProviderId } from './models';
import { loadV3Guide, v3ScriptRequest } from './v3-guide';
import { checkV3Answer } from './v3-story';
import { v3ModelName } from './v3-run';

/**
 * One run of the Storyboard studio's create actions (SB P3.5, ADR-010): *Create storyboard* (`key-frames`) and
 * *Animated draft* (`animated`, today's one-pass v3 story), from a storyboard document or from settings given inline.
 * The route `/api/storyboard-agent` stays thin; everything it decides is here.
 */

export { STORYBOARD_MODES, type StoryboardMode } from '@/lib/storyboard-doc';
export const AGENT_RUNS = ['model', 'prompt', 'answers'] as const;
/** The most one run may make. */
export const RUN_LIMITS = { segments: 80, segmentChars: 600, scenes: 12 } as const;
/** The most a story made scene by scene, or updated, may hold. */
export const STORY_LIMITS = { segments: 200, scenes: 40 } as const;

export interface StoryboardRun {
  mode: StoryboardMode;
  segments: string[];
  scenes: SceneNote[];
  /** The document's scene of each of `scenes`, for the version record; omitted for a run given inline. */
  sceneIds?: string[];
  /** The author's expected style, in a few words. */
  style?: string;
  /** `{ ...DEFAULT_GUIDE_SETTINGS, ...request }`. */
  guide: GuideSettings;
  font: FontId;
  /** `guide.theme ?? null`: null, the model's palette stays. */
  theme: ThemePresetId | null;
  model?: { provider: ProviderId; model?: string };
}

/** What a run takes from the settings of a document. */
export type RunSettings = Pick<StoryboardRun, 'guide' | 'font' | 'theme' | 'model'>;

export interface StoryboardPrompt {
  system: string;
  user: string;
  version: string;
}

export interface StoryboardResult {
  project: Project;
  sheet: KeyFramesSheet | null;
}

/** Story ids of the projects, per mode. */
const STORY_IDS: Readonly<Record<StoryboardMode, string>> = { 'key-frames': 'key-frames', animated: 'v3-story' };

/** Entries by name. Open, as any name may stand in them. */
const OPEN_MAP = { type: 'object', additionalProperties: true } as const;
const ID_LIST = { type: 'array', items: { type: 'string' } } as const;

/** The answer's JSON schema for the provider: loose and open, so providers fall back to JSON mode. An update answers with its changes only (ADR-013), so no list is required of it: Gemini and Ollama are held to the schema. */
export const ANSWER_SCHEMAS: Readonly<Record<AgentMode, Record<string, unknown>>> = {
  'key-frames': {
    type: 'object',
    properties: { title: { type: 'string' }, keyVisuals: { type: 'array' }, elements: { type: 'array' }, snapshots: { type: 'array' }, scenes: { type: 'array' } },
    required: ['keyVisuals', 'elements', 'snapshots', 'scenes'],
    additionalProperties: true,
  },
  animated: {
    type: 'object',
    properties: { title: { type: 'string' }, elements: { type: 'array' }, snapshots: { type: 'array' }, transitions: { type: 'array' }, scenes: { type: 'array' } },
    required: ['elements', 'snapshots', 'scenes'],
    additionalProperties: true,
  },
  update: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      templates: OPEN_MAP,
      icons: OPEN_MAP,
      palette: OPEN_MAP,
      keyVisuals: { type: 'array' },
      elements: { type: 'array' },
      snapshots: { type: 'array' },
      scenes: { type: 'array' },
      remove: { type: 'object', properties: { snapshots: ID_LIST, elements: ID_LIST, keyVisuals: ID_LIST } },
      notApplied: { type: 'array' },
    },
    required: ['notApplied'],
    additionalProperties: true,
  },
};

/** key-frames: `loadKeyFramesGuide` + `keyFramesRequest`; animated: `loadV3Guide` + `v3ScriptRequest`; version = `guideVersion(system)`. */
export async function storyboardPrompt(run: StoryboardRun): Promise<StoryboardPrompt> {
  const isKeyFrames = run.mode === 'key-frames';
  const system = isKeyFrames ? await loadKeyFramesGuide(run.guide) : await loadV3Guide(run.guide);
  const user = isKeyFrames ? keyFramesRequest(run.segments, run.style, run.scenes) : v3ScriptRequest(run.segments, run.style, run.scenes);
  return { system, user, version: guideVersion(system) };
}

const segmentsOf = (run: StoryboardRun): FreeSegment[] => run.segments.map((text, index) => ({ id: `s${index + 1}`, text }));

/** One answer checked; the project drawn in the theme (`withThemePreset(project, run.theme)`) and, for key-frames, its sheet. */
export function checkStoryboardAnswer(run: StoryboardRun, answer: string): Checked<StoryboardResult> {
  const options = { scenes: run.scenes, isKnownIcon, font: run.font, theme: run.theme };
  const id = STORY_IDS[run.mode];
  const checked =
    run.mode === 'key-frames'
      ? checkKeyFramesAnswer(answer, segmentsOf(run), id, options)
      : { ...checkV3Answer(answer, segmentsOf(run), id, options), sheet: null };
  const value = checked.project === null ? null : { project: withThemePreset(checked.project, run.theme), sheet: checked.sheet };
  return { value, faults: checked.faults };
}

const TOO_LONG = `The storyboard is too long for one run: at most ${RUN_LIMITS.segments} speech segments of up to ${RUN_LIMITS.segmentChars} characters, and ${RUN_LIMITS.scenes} scenes.`;

/** The guide, font, theme and model of a document; an error for a model that is not known. */
export function runSettings({ settings }: Pick<StoryboardDoc, 'settings'>): { ok: true; settings: RunSettings } | { ok: false; error: string } {
  const chosen = settings.model;
  if (chosen !== null && !isProviderId(chosen.provider)) return { ok: false, error: 'The model of this storyboard is not known.' };
  const guide: GuideSettings = { ...DEFAULT_GUIDE_SETTINGS, ...guideRequestOf(settings) };
  const model = chosen !== null && isProviderId(chosen.provider) ? { model: { provider: chosen.provider, model: chosen.model } } : {};
  return { ok: true, settings: { guide, font: settings.font, theme: guide.theme ?? null, ...model } };
}

/** Why a story of this size cannot be made; null when it can. */
export function storySizeError(segments: number, scenes: number): string | null {
  if (segments > STORY_LIMITS.segments) return `The story would have ${segments} speech segments; a storyboard holds at most ${STORY_LIMITS.segments}.`;
  if (scenes > STORY_LIMITS.scenes) return `The story would have ${scenes} scenes; a storyboard holds at most ${STORY_LIMITS.scenes}.`;
  return null;
}

/** The run of a document: `storyboardPlan(doc.scenes)`, `runSettings(doc)`. */
export function runFromDoc(doc: StoryboardDoc, mode: StoryboardMode): { ok: true; run: StoryboardRun } | { ok: false; error: string } {
  const plan = storyboardPlan(doc.scenes);
  const problem = plan.problems[0];
  if (problem !== undefined) return { ok: false, error: problem };
  if (plan.segments.length === 0) return { ok: false, error: 'The storyboard has no words yet.' };
  const isTooLong = plan.segments.length > RUN_LIMITS.segments || plan.scenes.length > RUN_LIMITS.scenes || plan.segments.some((text) => text.length > RUN_LIMITS.segmentChars);
  if (isTooLong) return { ok: false, error: TOO_LONG };
  const made = runSettings(doc);
  if (!made.ok) return made;
  return { ok: true, run: { mode, segments: plan.segments, scenes: plan.scenes, sceneIds: doc.scenes.map(({ id }) => id), ...made.settings } };
}

export interface NewVersionArgs {
  run: StoryboardRun;
  prompt: StoryboardPrompt;
  built: Built<StoryboardResult>;
  attempts: readonly RoundReport[];
  provider: string;
  model: string;
  isAgent: boolean;
  costUsd: number | null;
  seconds: number;
  at: string;
}

/** The scenes with their ids in this project, by position. Undefined when they do not fit it: a version that was paid for is kept without them. */
export function scenesInProject(scenes: readonly Omit<VersionScene, 'answerSceneId'>[], project: Project, segments: number): VersionScene[] | undefined {
  const { sceneIds } = project.story;
  if (sceneIds.length !== scenes.length) return undefined;
  const placed = scenes.map(({ sceneId, title, shows, first, last }, index) => ({ sceneId, title, shows, first, last, answerSceneId: sceneIds[index] as string }));
  return fitsSegments(placed, segments) ? placed : undefined;
}

/** The scenes of a run of a document as its version keeps them; undefined for a run given inline. */
function versionScenesOf({ scenes, sceneIds, segments }: StoryboardRun, project: Project): VersionScene[] | undefined {
  if (sceneIds === undefined || sceneIds.length !== scenes.length) return undefined;
  const made = scenes.map(({ title, description, first, last }, index) => ({ sceneId: sceneIds[index] as string, title, shows: description, first, last }));
  return scenesInProject(made, project, segments.length);
}

/** The version to keep: mode `storyboard` for key-frames, `animated` for animated; `v3Input({ …, format })`; the answer and project of the round that built the project; the prompt record; the scenes of a document's run. */
export function newVersionOf(args: NewVersionArgs): NewVersion {
  const { run, prompt, built, attempts } = args;
  const input = v3Input({
    segments: run.segments,
    scenes: run.scenes,
    ...(run.style !== undefined ? { style: run.style } : {}),
    guide: run.guide,
    guideVersion: prompt.version,
    provider: args.provider,
    model: { id: args.model, label: v3ModelName(args.model).label },
    isAgent: args.isAgent,
    attempts: attempts.length,
    faults: attempts[built.round - 1]?.faults.length ?? 0,
    warnings: drawingContrast(built.value.project).warnings.map(({ line }) => line),
    costUsd: args.costUsd,
    seconds: args.seconds,
    at: args.at,
    format: run.mode === 'key-frames' ? 'key-frames' : 'v3',
  });
  const scenes = versionScenesOf(run, built.value.project);
  return {
    mode: run.mode === 'key-frames' ? 'storyboard' : 'animated',
    input,
    answer: built.answer,
    project: built.value.project,
    prompt: { guideVersion: prompt.version, system: prompt.system, user: prompt.user },
    costUsd: args.costUsd,
    seconds: args.seconds,
    ...(scenes !== undefined ? { scenes } : {}),
  };
}
