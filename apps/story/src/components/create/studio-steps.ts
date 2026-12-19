import { THEME_PRESETS, type ThemePresetId } from '@visual-flow/story-core';
import { PACE_PRESETS, STYLE_PRESETS } from '@/lib/guide-presets';
import { STORYBOARD_ID, THEME_CHOICE_MODEL, type StoryboardDoc } from '@/lib/storyboard-doc';

/** The steps of the Storyboard studio, the page's address and the grey line under each step. No React: tests read it. */

export type StudioStep = 1 | 2 | 3 | 4;
/** The steps the studio builds so far; 3 and 4 open with the create actions. */
export type OpenStep = 1 | 2;
export interface StudioStepInfo {
  step: StudioStep;
  title: string;
  isOpen: boolean;
}

export const STUDIO_STEPS: readonly StudioStepInfo[] = [
  { step: 1, title: 'Brief and look', isOpen: true },
  { step: 2, title: 'Scenes and script', isOpen: true },
  { step: 3, title: 'Create', isOpen: false },
  { step: 4, title: 'Review', isOpen: false },
];

const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

/** `?id=` that matches STORYBOARD_ID (first value of an array), else null; `?step=` '2' gives 2, anything else 1. */
export function parseStudioParams(params: Record<string, string | string[] | undefined>): { id: string | null; step: OpenStep } {
  const id = first(params.id);
  return { id: id !== undefined && STORYBOARD_ID.test(id) ? id : null, step: first(params.step) === '2' ? 2 : 1 };
}

/** '/create' without an id; '/create?id=<id>&step=<n>' with one. */
export function studioUrl(id: string | null, step: OpenStep): string {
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

/** The grey line under a step's title. */
export function stepMeta(step: StudioStep, doc: Pick<StoryboardDoc, 'settings' | 'scenes'>): string {
  if (step === 1) return briefMeta(doc.settings);
  if (step === 2) return scenesMeta(doc.scenes);
  return 'Comes next';
}
