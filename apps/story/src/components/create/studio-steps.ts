import { THEME_PRESETS, type ThemePresetId } from '@visual-flow/story-core';
import { PACE_PRESETS, STYLE_PRESETS } from '@/lib/guide-presets';
import { STORYBOARD_ID, THEME_CHOICE_MODEL, type StoryboardDoc, type StoryboardVersion, type VersionMode } from '@/lib/storyboard-doc';

/** The steps of the Storyboard studio, the page's address and the grey line under each step. No React: tests read it. */

export type StudioStep = 1 | 2 | 3 | 4;
export interface StudioStepInfo {
  step: StudioStep;
  title: string;
  /** The title in the one-row stepper of step 4. */
  short: string;
}

export const STUDIO_STEPS: readonly StudioStepInfo[] = [
  { step: 1, title: 'Brief and look', short: 'Brief' },
  { step: 2, title: 'Scenes and script', short: 'Scenes' },
  { step: 3, title: 'Create', short: 'Create' },
  { step: 4, title: 'Review', short: 'Review' },
];

/** The narrow column of the list, of steps 1 to 3 and of the loading and error messages. */
export const NARROW_PAGE = 'mx-auto max-w-5xl p-6';

export const VERSION_MODE_LABELS: Record<VersionMode, string> = { storyboard: 'Storyboard', animated: 'Animated draft', update: 'Update', scenes: 'New scenes', look: 'New look' };
const BASED_WORDS: Partial<Record<VersionMode, string>> = { update: 'Update of', scenes: 'New scenes on', look: 'New look of' };

/** `Storyboard`, `Animated draft`, `Update of v1`, `New scenes on v1`, `New look of v1`. */
export function versionModeText({ mode, basedOn }: Pick<StoryboardVersion, 'mode' | 'basedOn'>): string {
  const words = BASED_WORDS[mode];
  return words !== undefined && basedOn !== undefined ? `${words} ${basedOn}` : VERSION_MODE_LABELS[mode];
}

/** Steps 1 to 3 are always open; step 4 once a version exists. */
export function isStepOpen(step: StudioStep, doc: Pick<StoryboardDoc, 'versions'>): boolean {
  return step !== 4 || doc.versions.length > 0;
}

const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

const STEP_PARAMS: Record<string, StudioStep> = { '2': 2, '3': 3, '4': 4 };

/** `?id=` that matches STORYBOARD_ID (first value of an array), else null; `?step=` '2', '3' or '4' gives that step, anything else 1. */
export function parseStudioParams(params: Record<string, string | string[] | undefined>): { id: string | null; step: StudioStep } {
  const id = first(params.id);
  const step = first(params.step);
  return { id: id !== undefined && STORYBOARD_ID.test(id) ? id : null, step: (step !== undefined && Object.hasOwn(STEP_PARAMS, step) ? STEP_PARAMS[step] : undefined) ?? 1 };
}

/** '/create' without an id; '/create?id=<id>&step=<n>' with one. */
export function studioUrl(id: string | null, step: StudioStep): string {
  return id === null ? '/create' : `/create?id=${encodeURIComponent(id)}&step=${step}`;
}

const withCustom = (title: string, hasOwnText: boolean): string => (hasOwnText ? `${title} (custom)` : title);

function briefMeta(settings: StoryboardDoc['settings']): string {
  const style = STYLE_PRESETS.find((preset) => preset.id === settings.style.presetId)?.title ?? settings.style.presetId;
  const pace = PACE_PRESETS.find((preset) => preset.id === settings.pace.presetId)?.title ?? settings.pace.presetId;
  const theme = settings.themeId === THEME_CHOICE_MODEL ? "Model's colours" : THEME_PRESETS[settings.themeId as ThemePresetId].title;
  return [withCustom(style, settings.style.text !== undefined), withCustom(pace, settings.pace.text !== undefined), theme].join(' · ');
}

function scenesMeta(scenes: StoryboardDoc['scenes']): string {
  if (scenes.length === 0) return 'No scenes yet';
  const words = scenes.reduce((sum, scene) => sum + (scene.speech.match(/\S+/g)?.length ?? 0), 0);
  return `${scenes.length} ${scenes.length === 1 ? 'scene' : 'scenes'} · ${words} ${words === 1 ? 'word' : 'words'}`;
}

function reviewMeta({ versions, currentVersionId }: Pick<StoryboardDoc, 'versions' | 'currentVersionId'>): string {
  const total = versions.length;
  if (total === 0) return 'No versions yet';
  const index = versions.findIndex((version) => version.id === currentVersionId);
  const current = versions[index];
  if (current === undefined) return `${total} ${total === 1 ? 'version' : 'versions'}`;
  return `Version ${index + 1} of ${total} · ${VERSION_MODE_LABELS[current.mode]}`;
}

/** The grey line under a step's title. */
export function stepMeta(step: StudioStep, doc: Pick<StoryboardDoc, 'settings' | 'scenes' | 'versions' | 'currentVersionId'>): string {
  if (step === 1) return briefMeta(doc.settings);
  if (step === 2) return scenesMeta(doc.scenes);
  if (step === 3) return doc.scenes.some((scene) => scene.speech.trim() !== '') ? 'Storyboard or animated draft' : 'Add words first';
  return reviewMeta(doc);
}
