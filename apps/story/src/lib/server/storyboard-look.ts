import { drawingContrast, fontOf, parseAnswer, THEME_PRESETS, withFont, withThemePreset } from '@visual-flow/story-core';
import type { CarryFrom } from '@/lib/carried-marks';
import type { GenerationInput } from '@/lib/generation-input';
import type { NewVersion, StoryboardDoc, StoryboardVersion } from '@/lib/storyboard-doc';
import { hasOwnPalette, lookOfVersion, newLookOf, type VersionLook } from '@/lib/version-look';
import { fitsSegments, type VersionScene } from '@/lib/version-record';
import { isKnownIcon } from './icons';
import { checkKeyFramesValue } from './key-frames-story';
import type { readVersion } from './storyboards';
import { baseScenes, baseSide, segmentsOf, STORY_ID } from './storyboard-update';

/**
 * *Apply new look* (SS P5, ADR-014): a storyboard in the colours and the font of the document's settings now. No model
 * is asked: the same answer is assembled in the new font and drawn in the new theme, and kept as a version of its own.
 */

type StoredVersion = Pick<NonNullable<Awaited<ReturnType<typeof readVersion>>>, 'version' | 'answer' | 'project'>;
type Side = NonNullable<ReturnType<typeof baseSide>>;

export type NewLookResult = { ok: true; version: NewVersion; sides: Pick<CarryFrom, 'before' | 'after'> } | { ok: false; status: 400; error: string };

const refuse = (error: string): NewLookResult => ({ ok: false, status: 400, error });

/** `New look of v3: Daylight, Lora.` */
function lookNote(basedOn: string, { theme }: VersionLook, fontLabel: string): string {
  return `New look of ${basedOn}: ${theme === null ? "the model's colours" : THEME_PRESETS[theme].title}, ${fontLabel}.`;
}

/** The guide's parameters with this theme: replaced in its place, added, or taken out for the model's palette. */
function withThemeParam({ guide }: GenerationInput, theme: VersionLook['theme']): Pick<GenerationInput, 'guide'> {
  if (guide === undefined) return {};
  if (theme === null) return { guide: { ...guide, params: guide.params.filter(({ name }) => name !== 'theme') } };
  const param = { name: 'theme', preset: theme };
  const isThere = guide.params.some(({ name }) => name === 'theme');
  return { guide: { ...guide, params: isThere ? guide.params.map((old) => (old.name === 'theme' ? param : old)) : [...guide.params, param] } };
}

/** The faults of the storyboard in its new look: words may take more room in another font. */
function faultsOf({ answerText }: Side, { input }: StoryboardVersion, scenes: readonly VersionScene[], look: VersionLook): number {
  const notes = scenes.map(({ title, shows, first, last }) => ({ title, description: shows, first, last }));
  const options = { ...(notes.length > 0 ? { scenes: notes } : {}), isKnownIcon, font: look.font, theme: look.theme };
  return checkKeyFramesValue(parseAnswer(answerText), segmentsOf(input.script), STORY_ID, options).faults.length;
}

/** The base's record with the new theme, and a run without a model. Style and pace stay: they say how the content was made. */
function inputOf({ id, input }: StoryboardVersion, look: VersionLook, project: Side['project'], faults: number, at: string): GenerationInput {
  const warnings = drawingContrast(project).warnings.map(({ line }) => line);
  return {
    ...input,
    ...withThemeParam(input, look.theme),
    run: { at, attempts: 0, faults, costUsd: 0, seconds: 0, ...(warnings.length > 0 ? { warnings } : {}) },
    note: lookNote(id, look, fontOf(project.theme).label),
  };
}

/** Pure. The version `base` (what `readVersion` gave) in the look of the settings, and both sides for the copies of its notes; or why there is none. */
export function newLookVersion(doc: StoryboardDoc, base: StoredVersion, at: string): NewLookResult {
  const { version, answer, project: stored } = base;
  if (version.mode === 'animated') return refuse(`Only a storyboard can have a new look; version ${version.id} is an animated draft.`);
  const { segments } = version.input.script;
  const current = stored === null ? null : lookOfVersion(version, stored);
  const before = current === null ? null : baseSide({ segments, font: current.font }, answer);
  if (answer === null || current === null || before === null) return refuse(`Version ${version.id} can no longer be read as a storyboard, so it cannot have a new look.`);
  const look = newLookOf(doc.settings, current, hasOwnPalette(answer));
  if (look === null) return refuse('This storyboard has these colours and this font already.');
  // Whether an answer assembles does not depend on the font.
  const drawn = baseSide({ segments, font: look.font }, answer) ?? before;
  const project = withThemePreset(withFont(drawn.project, look.font), look.theme);
  const scenes = baseScenes(doc, version, project);
  return {
    ok: true,
    sides: { before, after: { project, sheet: drawn.sheet } },
    version: {
      mode: 'look',
      basedOn: version.id,
      input: inputOf(version, look, project, faultsOf(drawn, version, scenes, look), at),
      answer,
      project,
      costUsd: 0,
      seconds: 0,
      ...(fitsSegments(scenes, segments.length) ? { scenes } : {}),
    },
  };
}
