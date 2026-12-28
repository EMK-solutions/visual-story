import { drawingContrast, sameStaging, withThemePreset, type FontId, type FreeSegment, type KeyFramesSheet, type LeftOutScene, type Project, type SceneNote, type ThemePresetId } from '@visual-flow/story-core';
import { guideRequestOf, MAX_VERSIONS, type AgentMode, type NewVersion, type StoryboardDoc, type StoryboardMode, type StoryboardScene } from '@/lib/storyboard-doc';
import { RUN_LIMITS, STORY_LIMITS } from '@/lib/run-limits';
import { oneLine, storyboardPlan } from '@/lib/storyboard-scenes';
import { layoutFitsSegments, stagingOfScene, storyLayout, type StoryLayout } from '@/lib/story-format';
import { fitsSegments, type VersionScene } from '@/lib/version-record';
import type { Built, Checked, RoundReport } from './agent-rounds';
import { v3Input } from './generation-input';
import { guideVersion } from './guide';
import { isKnownIcon } from './icons';
import { keyFramesRequest, loadKeyFramesGuide } from './key-frames-guide';
import { checkKeyFramesValue } from './key-frames-story';
import { drawnScenes, layoutRequest } from './layout-request';
import { DEFAULT_GUIDE_SETTINGS, type GuideSettings } from './mixed-guide';
import { isProviderId, type ProviderId } from './models';
import { loadV3Guide, v3ScriptRequest } from './v3-guide';
import { checkCorrected } from './storyboard-corrections';
import { checkV3Value } from './v3-story';
import { v3ModelName } from './v3-run';

/**
 * One run of the Storyboard studio's create actions (SB P3.5, ADR-010): *Create storyboard* (`key-frames`) and
 * *Animated draft* (`animated`, today's one-pass v3 story), from a storyboard document or from settings given inline.
 * The route `/api/storyboard-agent` stays thin; everything it decides is here.
 */

export { STORYBOARD_MODES, type StoryboardMode } from '@/lib/storyboard-doc';
export const AGENT_RUNS = ['model', 'prompt', 'answers'] as const;
export { RUN_LIMITS, STORY_LIMITS };

export interface StoryboardRun {
  mode: StoryboardMode;
  segments: string[];
  /** Spoken seconds of each segment; null: estimated. Omitted: no voice, all are estimated. */
  seconds?: readonly (number | null)[];
  scenes: SceneNote[];
  /** The document's scene of each of `scenes`, for the version record; omitted for a run given inline. */
  sceneIds?: string[];
  /** The scenes of the document this first run leaves out; the model is told not to draw them. */
  leftOut?: LeftOutScene[];
  /** The author's expected style, in a few words. */
  style?: string;
  /** `{ ...DEFAULT_GUIDE_SETTINGS, ...request }`. */
  guide: GuideSettings;
  font: FontId;
  /** `guide.theme ?? null`: null, the model's palette stays. */
  theme: ThemePresetId | null;
  /** The shape and the layout of each scene; omitted: 16:9 without a speaker. */
  layout?: StoryLayout;
  /** The key frames of another variant to adapt, as the request says it (`adapted-story.ts`); omitted: the pictures are made from the script alone. */
  adapted?: string;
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
  /** The whole answer as it is kept: its forms put right, the corrections of the run merged in. */
  answerText: string;
}

/** Story ids of the projects, per mode. */
const STORY_IDS: Readonly<Record<StoryboardMode, string>> = { 'key-frames': 'key-frames', animated: 'v3-story' };

/** Entries by name. Open, as any name may stand in them. */
const OPEN_MAP = { type: 'object', additionalProperties: true } as const;
const ID_LIST = { type: 'array', items: { type: 'string' } } as const;

/** `scenes`: the answer of a run that keeps scenes (SS P5); `draft-scenes`: of one on an animated draft. `draft-update`: an update of an animated draft, which has moves too (ADR-022). */
export type AnswerSchemaId = AgentMode | 'scenes' | 'draft-scenes' | 'draft-update';

/** What both answers that hold changes only may have. */
const CHANGES_PROPERTIES = {
  title: { type: 'string' },
  templates: OPEN_MAP,
  icons: OPEN_MAP,
  palette: OPEN_MAP,
  keyVisuals: { type: 'array' },
  elements: { type: 'array' },
  snapshots: { type: 'array' },
  scenes: { type: 'array' },
  remove: { type: 'object', properties: { snapshots: ID_LIST, elements: ID_LIST, keyVisuals: ID_LIST } },
} as const;

/** The answer's JSON schema for the provider: loose and open, so providers fall back to JSON mode. An update answers with its changes only (ADR-013), so no list is required of it: Gemini and Ollama are held to the schema. */
export const ANSWER_SCHEMAS: Readonly<Record<AnswerSchemaId, Record<string, unknown>>> = {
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
    properties: { ...CHANGES_PROPERTIES, notApplied: { type: 'array' } },
    required: ['notApplied'],
    additionalProperties: true,
  },
  'draft-update': {
    type: 'object',
    properties: {
      ...CHANGES_PROPERTIES,
      transitions: { type: 'array' },
      remove: { type: 'object', properties: { ...CHANGES_PROPERTIES.remove.properties, transitions: ID_LIST } },
      notApplied: { type: 'array' },
    },
    required: ['notApplied'],
    additionalProperties: true,
  },
  scenes: {
    type: 'object',
    properties: { ...CHANGES_PROPERTIES, hints: OPEN_MAP },
    required: ['snapshots', 'scenes'],
    additionalProperties: true,
  },
  'draft-scenes': {
    type: 'object',
    properties: { ...CHANGES_PROPERTIES, transitions: { type: 'array' } },
    required: ['snapshots', 'scenes', 'transitions'],
    additionalProperties: true,
  },
};

/** key-frames: `loadKeyFramesGuide` + `keyFramesRequest`; animated: `loadV3Guide` + `v3ScriptRequest`; a run with layouts gets the guide for them and `layoutRequest` after the script; the key frames to adapt come last; version = `guideVersion(system)`. */
export async function storyboardPrompt(run: StoryboardRun): Promise<StoryboardPrompt> {
  const isKeyFrames = run.mode === 'key-frames';
  const system = isKeyFrames ? await loadKeyFramesGuide(run.guide, run.layout) : await loadV3Guide(run.guide, run.layout);
  const scenes = drawnScenes(run.scenes, run.layout);
  const script = isKeyFrames ? keyFramesRequest(run.segments, run.style, scenes, run.leftOut, run.seconds) : v3ScriptRequest(run.segments, run.style, scenes, undefined, run.seconds);
  const user = [script, ...(run.layout === undefined ? [] : [layoutRequest(run.layout, run.scenes, run.mode)]), ...(run.adapted === undefined ? [] : [run.adapted])].join('\n\n');
  return { system, user, version: guideVersion(system) };
}

const segmentsOf = (run: StoryboardRun): FreeSegment[] => run.segments.map((text, index) => ({ id: `s${index + 1}`, text }));

/** One answer checked, or a correction of the answer so far (`before`, `checkCorrected`); the project drawn in the theme (`withThemePreset(project, run.theme)`) and, for key-frames, its sheet. */
export function checkStoryboardAnswer(run: StoryboardRun, answer: string, before: string | null = null): Checked<StoryboardResult> {
  return checkCorrected(run.mode, answer, before, (whole) => checkWholeAnswer(run, whole));
}

function checkWholeAnswer(run: StoryboardRun, answer: Record<string, unknown>): Checked<StoryboardResult> {
  const options = { scenes: run.scenes, isKnownIcon, font: run.font, theme: run.theme, ...(run.layout === undefined ? {} : { layout: run.layout }) };
  const id = STORY_IDS[run.mode];
  const checked =
    run.mode === 'key-frames'
      ? checkKeyFramesValue(answer, segmentsOf(run), id, options)
      : { ...checkV3Value(answer, segmentsOf(run), id, options), sheet: null };
  const value = checked.project === null ? null : { project: withThemePreset(checked.project, run.theme), sheet: checked.sheet, answerText: JSON.stringify(answer) };
  return { value, faults: checked.faults };
}

const TOO_LONG = `The storyboard is too long for one run: at most ${RUN_LIMITS.segments} speech segments of up to ${RUN_LIMITS.segmentChars} characters, and ${RUN_LIMITS.scenes} scenes.`;
const TOO_MUCH = `Too much for one run: at most ${RUN_LIMITS.scenes} scenes and ${RUN_LIMITS.segments} speech segments of up to ${RUN_LIMITS.segmentChars} characters. Tick fewer scenes.`;
/** Said before the model is paid, also when the kept scenes show nothing either. */
export const NOTHING_TO_DRAW = 'The speaker fills every scene of this run, so there is nothing to draw. Give a scene another layout, or tick one that has pictures.';
const UNKNOWN_SCENE = 'One of the scenes is not in the script any more. Reload the page.';

/** The guide, font, theme and model of a document; an error for a model that is not known. */
export function runSettings({ settings }: Pick<StoryboardDoc, 'settings'>): { ok: true; settings: RunSettings } | { ok: false; error: string } {
  const chosen = settings.model;
  if (chosen !== null && !isProviderId(chosen.provider)) return { ok: false, error: 'The model of this storyboard is not known.' };
  const guide: GuideSettings = { ...DEFAULT_GUIDE_SETTINGS, ...guideRequestOf(settings) };
  const model = chosen !== null && isProviderId(chosen.provider) ? { model: { provider: chosen.provider, model: chosen.model } } : {};
  return { ok: true, settings: { guide, font: settings.font, theme: guide.theme ?? null, ...model } };
}

/** Why no version can be added any more; null when one can. Asked before the model is paid: the store says it only when the version is kept. */
export const versionsFullError = ({ versions }: Pick<StoryboardDoc, 'versions'>): string | null =>
  versions.length < MAX_VERSIONS ? null : `This storyboard has ${MAX_VERSIONS} versions, the most it can keep, so no new one can be made. Start a new storyboard.`;

/** Why a story of this size cannot be made; null when it can. */
export function storySizeError(segments: number, scenes: number): string | null {
  if (segments > STORY_LIMITS.segments) return `The story would have ${segments} speech segments; a storyboard holds at most ${STORY_LIMITS.segments}.`;
  if (scenes > STORY_LIMITS.scenes) return `The story would have ${scenes} scenes; a storyboard holds at most ${STORY_LIMITS.scenes}.`;
  return null;
}

/** The scenes of a document with a title each: a blank one is named by its place in the document, also when only some scenes are made. */
export const titledScenes = (scenes: readonly StoryboardScene[]): StoryboardScene[] => scenes.map((scene, index) => ({ ...scene, title: oneLine(scene.title) || `Scene ${index + 1}` }));

/** The scenes a run leaves out, each with the number of scenes of the run before it. */
export function leftOutOf(scenes: readonly StoryboardScene[], isInRun: (scene: StoryboardScene) => boolean): LeftOutScene[] {
  return scenes.flatMap((scene, index) => (isInRun(scene) ? [] : [{ title: scene.title, after: scenes.slice(0, index).filter(isInRun).length }]));
}

/** What a run makes from the script. */
export interface WordsToMake {
  segments: string[];
  scenes: SceneNote[];
  /** The document's scene of each of `scenes`. */
  sceneIds: string[];
}

/** The words and scenes to make: all of a document, or those of `sceneIds`; or why they cannot be made in one run. */
export function wordsToMake(doc: Pick<StoryboardDoc, 'scenes'>, sceneIds?: readonly string[]): { ok: true; words: WordsToMake } | { ok: false; error: string } {
  if (sceneIds?.some((id) => !doc.scenes.some((scene) => scene.id === id))) return { ok: false, error: UNKNOWN_SCENE };
  const chosen = titledScenes(doc.scenes).filter(({ id }) => sceneIds === undefined || sceneIds.includes(id));
  const { problems, segments, scenes } = storyboardPlan(chosen);
  if (problems[0] !== undefined) return { ok: false, error: problems[0] };
  if (segments.length === 0) return { ok: false, error: 'The storyboard has no words yet.' };
  const isTooLong = segments.length > RUN_LIMITS.segments || scenes.length > RUN_LIMITS.scenes || segments.some((text) => text.length > RUN_LIMITS.segmentChars);
  if (isTooLong) return { ok: false, error: sceneIds === undefined ? TOO_LONG : TOO_MUCH };
  return { ok: true, words: { segments, scenes, sceneIds: chosen.map(({ id }) => id) } };
}

/** Whether the speaker fills every scene: there is no picture to draw. */
export const isAllSpeaker = (layout: StoryLayout | undefined): boolean => layout !== undefined && layout.scenes.length > 0 && layout.scenes.every(({ staging }) => staging.kind === 'speaker');

const LAYOUTS_IN_ORDER = 'The layouts must take the segments in order, from the first to the last.';
const ONE_LAYOUT = 'A scene has one layout: give all its segments the same one.';

/** Why a layout given beside the words and scenes of a run cannot be made (RS P4.6); null when it can. */
export function givenLayoutError(layout: StoryLayout | undefined, segments: number, scenes: readonly SceneNote[]): string | null {
  if (layout === undefined) return null;
  if (!layoutFitsSegments(layout, segments)) return LAYOUTS_IN_ORDER;
  const isMixed = scenes.some(({ first, last }) => {
    const [one, ...others] = layout.scenes.filter((range) => range.first <= last && range.last >= first);
    return one !== undefined && others.some(({ staging }) => !sameStaging(staging, one.staging));
  });
  if (isMixed) return ONE_LAYOUT;
  return isAllSpeaker(layout) ? NOTHING_TO_DRAW : null;
}

/** The layouts of the scenes to make, as the document has them now. */
function layoutToMake({ settings: { format }, scenes }: Pick<StoryboardDoc, 'settings' | 'scenes'>, words: WordsToMake): StoryLayout | undefined {
  const staged = words.scenes.map(({ first, last }, index) => ({ first, last, staging: stagingOfScene(scenes.find(({ id }) => id === words.sceneIds[index]) ?? {}, format) }));
  return storyLayout(format.shape, staged);
}

/** The run of a document: `storyboardPlan(doc.scenes)`, `runSettings(doc)`. `sceneIds`: only these scenes, the others are named to the model; omitted: all of them. */
export function runFromDoc(doc: StoryboardDoc, mode: StoryboardMode, sceneIds?: readonly string[]): { ok: true; run: StoryboardRun } | { ok: false; error: string } {
  const made = wordsToMake(doc, sceneIds);
  if (!made.ok) return made;
  const chosen = runSettings(doc);
  if (!chosen.ok) return chosen;
  const layout = layoutToMake(doc, made.words);
  if (isAllSpeaker(layout)) return { ok: false, error: NOTHING_TO_DRAW };
  const leftOut = leftOutOf(titledScenes(doc.scenes), ({ id }) => made.words.sceneIds.includes(id));
  return { ok: true, run: { mode, ...made.words, ...(leftOut.length > 0 ? { leftOut } : {}), ...(layout === undefined ? {} : { layout }), ...chosen.settings } };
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
    // What the model was told; the version's own scenes keep the author's words.
    scenes: drawnScenes(run.scenes, run.layout),
    ...(run.style !== undefined ? { style: run.style } : {}),
    guide: run.guide,
    guideVersion: prompt.version,
    provider: args.provider,
    model: { id: args.model, label: v3ModelName(args.model).label },
    isAgent: args.isAgent,
    attempts: attempts.length,
    answers: attempts.map(({ faults }) => ({ faults })),
    faults: attempts[built.round - 1]?.faults.length ?? 0,
    warnings: [...(attempts[built.round - 1]?.advice ?? []), ...drawingContrast(built.value.project).warnings.map(({ line }) => line)],
    costUsd: args.costUsd,
    seconds: args.seconds,
    at: args.at,
    format: run.mode === 'key-frames' ? 'key-frames' : 'v3',
    ...(run.layout === undefined ? {} : { layout: run.layout }),
  });
  const scenes = versionScenesOf(run, built.value.project);
  return {
    mode: run.mode === 'key-frames' ? 'storyboard' : 'animated',
    input,
    answer: built.value.answerText,
    project: built.value.project,
    prompt: { guideVersion: prompt.version, system: prompt.system, user: prompt.user },
    costUsd: args.costUsd,
    seconds: args.seconds,
    ...(scenes !== undefined ? { scenes } : {}),
  };
}
