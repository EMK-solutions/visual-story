import { draftSheet, drawingContrast, fontOf, keyFramesSheet, newFaults, parseAnswer, readKeyFramesAnswer, THEME_PRESETS, withFont, withThemePreset, type KeyFramesSide, type Project } from '@visual-flow/story-core';
import type { CarryFrom } from '@/lib/carried-marks';
import type { GenerationInput } from '@/lib/generation-input';
import type { NewVersion, StoryboardDoc, StoryboardVersion } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import { versionNameIn } from '@/lib/version-names';
import { hasOwnPalette, lookOfVersion, newLookOf, type VersionLook } from '@/lib/version-look';
import { fitsSegments, type VersionScene } from '@/lib/version-record';
import { isKnownIcon } from './icons';
import { draftSide, type DraftSide } from './draft-side';
import { checkKeyFramesValue } from './key-frames-story';
import type { readVersion } from './storyboards';
import { checkV3Value } from './v3-story';
import { baseInput, baseScenes, baseSide, segmentsOf, STORY_ID } from './storyboard-update';

/**
 * *Apply new look* (SS P5, ADR-014): a storyboard or an animated draft (ADR-022) in the colours and the font of the document's settings now. No model
 * is asked and nothing is laid out again: the stored project is drawn in the new theme and font, and kept as a version
 * of its own. An older engine may have made it, and assembled now its key frames could be others than the approved ones.
 */

type StoredVersion = Pick<NonNullable<Awaited<ReturnType<typeof readVersion>>>, 'version' | 'answer' | 'project'>;
type Side = NonNullable<ReturnType<typeof baseSide>> & Partial<Pick<DraftSide, 'requirePanelTypes'>>;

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

/** The stored project in this look. The model's palette is that of the answer, as a preset replaced it in the project; a look that leaves the colours leaves them as they are. */
function inLook(stored: Project, current: VersionLook, look: VersionLook, { project: { theme: own } }: Side): Project {
  const project = withThemePreset(withFont(stored, look.font), look.theme);
  if (look.theme !== null || current.theme === null) return project;
  const { background: _background, ...theme } = project.theme ?? { palette: {} };
  return { ...project, theme: { ...theme, palette: own?.palette ?? {}, ...(own?.background !== undefined ? { background: own.background } : {}) } };
}

/** A contrast fault without its number and advice, which are others in every set of colours: words that hardly showed before are no new fault. */
const withoutContrast = (fault: string): string => fault.replace(/ \(contrast [\d.]+\).*$/, '');

/**
 * The faults of the answer in its new look, as the checks find them now: words may take more room in another font. A
 * draft adds only those its present look does not have to its own count, which leaves out faults older than the draft.
 */
function faultsOf({ answerText, requirePanelTypes }: Side, version: StoryboardVersion, scenes: readonly VersionScene[], current: VersionLook, look: VersionLook): number {
  const { input } = version;
  const notes = scenes.map(({ title, shows, first, last }) => ({ title, description: shows, first, last }));
  const optionsIn = ({ font, theme }: VersionLook) => ({ ...(notes.length > 0 ? { scenes: notes } : {}), isKnownIcon, font, theme, ...(input.layout === undefined ? {} : { layout: input.layout }) });
  const [answer, segments] = [parseAnswer(answerText), segmentsOf(input.script)];
  if (versionKind(version) === 'storyboard') return checkKeyFramesValue(answer, segments, STORY_ID, optionsIn(look)).faults.length;
  const faultsIn = (one: VersionLook): string[] => checkV3Value(answer, segments, STORY_ID, { ...optionsIn(one), isUncapped: true, ...(requirePanelTypes === undefined ? {} : { requirePanelTypes }) }).faults.map(withoutContrast);
  const standing = faultsIn(current);
  return (input.run?.faults ?? standing.length) + newFaults(standing, faultsIn(look)).length;
}

/** The answer of the version assembled again as what it is; null when it cannot be. */
function sideOfVersion(version: StoryboardVersion, answer: string | null, stored: Project): Side | null {
  const input = baseInput(version, lookOfVersion(version, stored).font);
  if (versionKind(version) === 'storyboard') return baseSide(input, answer);
  const { font, layout } = input;
  return draftSide(answer, segmentsOf(input), stored, { font, ...(layout === undefined ? {} : { layout }) });
}

/** What the page lists of a project drawn from this answer. */
function drawnSide(version: StoryboardVersion, { answerText }: Side, project: Project): KeyFramesSide {
  const answer = parseAnswer(answerText);
  return { project, sheet: versionKind(version) === 'animated' ? draftSheet(project, answer) : keyFramesSheet(project, readKeyFramesAnswer(answer)) };
}

/** The base's record with the new theme, and a run without a model. Style and pace stay: they say how the content was made. */
function inputOf({ id, input }: StoryboardVersion, look: VersionLook, project: Project, faults: number, at: string): GenerationInput {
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
  const isDraft = versionKind(version) === 'animated';
  const name = versionNameIn(doc.versions)(version.id);
  const { segments } = version.input.script;
  const current = stored === null ? null : lookOfVersion(version, stored);
  const read = stored === null ? null : sideOfVersion(version, answer, stored);
  if (answer === null || stored === null || current === null || read === null) return refuse(`Version ${name} can no longer be read as ${isDraft ? 'an animated draft' : 'a storyboard'}, so it cannot have a new look.`);
  const look = newLookOf(doc.settings, current, hasOwnPalette(answer));
  if (look === null) return refuse(`This ${isDraft ? 'draft' : 'storyboard'} has these colours and this font already.`);
  // The theme of a version stands in the record of its guide only; one is not made up, as it says what a model read.
  if (look.theme !== current.theme && version.input.guide === undefined) return refuse(`Version ${name} does not say which guide it was made with, so new colours cannot be recorded for it. Only its font can change.`);
  const project = inLook(stored, current, look, read);
  const scenes = baseScenes(doc, version, project);
  return {
    ok: true,
    sides: { before: drawnSide(version, read, stored), after: drawnSide(version, read, project) },
    version: {
      mode: 'look',
      basedOn: version.id,
      input: inputOf(version, look, project, faultsOf(read, version, scenes, current, look), at),
      answer,
      project,
      costUsd: 0,
      seconds: 0,
      ...(fitsSegments(scenes, segments.length) ? { scenes } : {}),
    },
  };
}
