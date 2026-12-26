import { FONT_CATALOGUE, THEME_PRESETS, type ThemePresetId } from '@visual-flow/story-core';
import { PACE_PRESETS, STYLE_PRESETS } from '@/lib/guide-presets';
import { EDITION_ID } from '@/lib/story-editions';
import { STORYBOARD_ID, THEME_CHOICE_MODEL, type StoryboardDoc, type StoryboardSettings, type StoryboardVersion, type VersionMode } from '@/lib/storyboard-doc';
import { firstSpokenLine } from '@/lib/storyboard-scenes';
import { versionKind } from '@/lib/version-kind';
import type { VersionLook } from '@/lib/version-look';
import { presetHeading, titleOfPreset } from './preset-words';

/** The steps of the Storyboard studio, the page's address and the grey line under each step. No React: tests read it. */

export type StudioStep = 1 | 2 | 3 | 4;
export interface StudioStepInfo {
  step: StudioStep;
  title: string;
}

export const STUDIO_STEPS: readonly StudioStepInfo[] = [
  { step: 1, title: 'Brief' },
  { step: 2, title: 'Script' },
  { step: 3, title: 'Create' },
  { step: 4, title: 'Review' },
];

/** The root of a step that scrolls as a whole. In a smaller window the page scrolls. `relative` keeps its hidden radios inside, else the window scrolls to them; the gutter keeps the page still when the scrollbar comes and goes. */
export const STEP_SCROLL = 'relative review-wide:min-h-0 review-wide:flex-1 review-wide:overflow-y-auto review-wide:[scrollbar-gutter:stable_both-edges]';

/** The narrow column of the list and of the loading and error messages. */
export const NARROW_PAGE = 'mx-auto max-w-5xl p-6';

export const VERSION_MODE_LABELS: Record<VersionMode, string> = { storyboard: 'Storyboard', animated: 'Animated draft', update: 'Update', scenes: 'New scenes', look: 'New look', copy: 'Copy' };
const BASED_WORDS: Partial<Record<VersionMode, string>> = { update: 'Update of', scenes: 'New scenes on', look: 'New look of' };

/** `words` say how a version was made; one that holds an animated draft says that first: `Animated draft · update of v2`. */
function withKind({ mode, input }: Pick<StoryboardVersion, 'mode' | 'input'>, words: string): string {
  if (mode === 'animated' || versionKind({ input }) === 'storyboard') return words;
  return `${VERSION_MODE_LABELS.animated} · ${words.charAt(0).toLowerCase()}${words.slice(1)}`;
}

/** `Storyboard`, `Animated draft`, `Update`, `Animated draft · update`: without the version it was made from. */
export const versionLabel = (version: Pick<StoryboardVersion, 'mode' | 'input'>): string => withKind(version, VERSION_MODE_LABELS[version.mode]);

/** `Storyboard`, `Animated draft`, `Update of v1`, `New scenes on v1`, `New look of v1`, `Copy of v1` (of another variant); of a draft `Animated draft · update of v1`. */
export function versionModeText({ mode, basedOn, copiedFrom, input }: Pick<StoryboardVersion, 'mode' | 'basedOn' | 'copiedFrom' | 'input'>): string {
  if (copiedFrom !== undefined) return withKind({ mode, input }, `Copy of ${copiedFrom}`);
  const words = BASED_WORDS[mode];
  return withKind({ mode, input }, words !== undefined && basedOn !== undefined ? `${words} ${basedOn}` : VERSION_MODE_LABELS[mode]);
}

/** Steps 1 to 3 are always open; step 4 once a version exists. */
export function isStepOpen(step: StudioStep, doc: Pick<StoryboardDoc, 'versions'>): boolean {
  return step !== 4 || doc.versions.length > 0;
}

/** The way on from steps 1 and 2, in the top row; null: the step has its action on its page. */
export function nextStep(step: StudioStep): { label: string; to: StudioStep } | null {
  const next = step <= 2 ? STUDIO_STEPS.find((info) => info.step === step + 1) : undefined;
  return next === undefined ? null : { label: `Next: ${next.title}`, to: next.step };
}

const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

const STEP_PARAMS: Record<string, StudioStep> = { '2': 2, '3': 3, '4': 4 };

/** `?id=` that matches STORYBOARD_ID (first value of an array), else null; `?edition=` likewise; `?step=` '2', '3' or '4' gives that step, anything else 1. */
export function parseStudioParams(params: Record<string, string | string[] | undefined>): { id: string | null; editionId: string | null; step: StudioStep } {
  const id = first(params.id);
  const edition = first(params.edition);
  const step = first(params.step);
  return { id: id !== undefined && STORYBOARD_ID.test(id) ? id : null, editionId: edition !== undefined && EDITION_ID.test(edition) ? edition : null, step: (step !== undefined && Object.hasOwn(STEP_PARAMS, step) ? STEP_PARAMS[step] : undefined) ?? 1 };
}

/** '/create' without an id; '/create?id=<id>&step=<n>' with one, and '&edition=<e>' for a variant that was chosen. */
export function studioUrl(id: string | null, step: StudioStep, editionId: string | null = null): string {
  if (id === null) return '/create';
  return `/create?id=${encodeURIComponent(id)}${editionId === null ? '' : `&edition=${encodeURIComponent(editionId)}`}&step=${step}`;
}

/** The title of a preset of colours; null: the model chose them. */
const coloursTitle = (theme: ThemePresetId | null): string => (theme === null ? "Model's colours" : THEME_PRESETS[theme].title);

/** 'Midnight, Inter'; "Model's colours, Lora". */
export function lookWords({ theme, font }: VersionLook): string {
  return `${coloursTitle(theme)}, ${FONT_CATALOGUE[font].label}`;
}

/** Style, pace, colours and font in words; own instructions as '(custom)', colours by the model as "Model's colours". */
export function lookNames({ style, pace, themeId, font }: StoryboardSettings): string[] {
  return [
    presetHeading(titleOfPreset(STYLE_PRESETS, style.presetId), style.text),
    presetHeading(titleOfPreset(PACE_PRESETS, pace.presetId), pace.text),
    coloursTitle(themeId === THEME_CHOICE_MODEL ? null : themeId),
    FONT_CATALOGUE[font].label,
  ];
}

/** The look without its font: the line is narrow. */
const briefMeta = (settings: StoryboardSettings): string => lookNames(settings).slice(0, 3).join(' · ');

function scenesMeta(scenes: StoryboardDoc['scenes']): string {
  if (scenes.length === 0) return 'No scenes yet';
  const words = scenes.reduce((sum, scene) => sum + (scene.speech.match(/\S+/g)?.length ?? 0), 0);
  return `${scenes.length} ${scenes.length === 1 ? 'scene' : 'scenes'} · ${words} ${words === 1 ? 'word' : 'words'}`;
}

/** `Version 2 of 3`; `v5 · 1 of 1` when the versions of other variants stand between, so that the numbers do not match the ids. */
export function versionPlace(versions: readonly Pick<StoryboardVersion, 'id'>[], id: string): string {
  const position = versions.findIndex((version) => version.id === id) + 1;
  const isCounted = versions.every((version, index) => version.id === `v${index + 1}`);
  return `${isCounted ? 'Version ' : `${id} · `}${position} of ${versions.length}`;
}

function reviewMeta(versions: readonly StoryboardVersion[], shownVersionId: string | null): string {
  const total = versions.length;
  if (total === 0) return 'No versions yet';
  const shown = versions.find((version) => version.id === shownVersionId);
  if (shown === undefined) return `${total} ${total === 1 ? 'version' : 'versions'}`;
  return `${versionPlace(versions, shown.id)} · ${versionLabel(shown)}`;
}

/** The grey line under a step's title. `shownVersionId`: the version Review shows, which can be another than the current one. */
export function stepMeta(step: StudioStep, doc: Pick<StoryboardDoc, 'settings' | 'scenes' | 'versions'>, shownVersionId: string | null): string {
  if (step === 1) return briefMeta(doc.settings);
  if (step === 2) return scenesMeta(doc.scenes);
  if (step === 3) return doc.scenes.some((scene) => firstSpokenLine(scene) !== '') ? 'Key frames for your scenes' : 'Add words first';
  return reviewMeta(doc.versions, shownVersionId);
}
