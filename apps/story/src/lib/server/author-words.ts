import { fontOf, withTextStepsInAnswer, type FreeSegment, type Project, type TextStep } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import { checkKeyFramesValue } from './key-frames-story';
import { checkV3Value } from './v3-story';

/** The words an author wrote by hand (TE, ADR-024) in the answer that a run starts from. Pure. */

const CHECK_ID = 'words';
/** Texts tried one by one, each a check of the whole answer; those after them stay steps. */
const MAX_TRIED = 24;

export interface WordedStory {
  project: Project;
  answer: unknown;
}

/** Every fault of an answer of this version. */
function faultsOf({ input, ...version }: StoryboardVersion, project: Project, answer: unknown): string[] {
  const segments: FreeSegment[] = input.script.segments.map((text, index) => ({ id: `s${index + 1}`, text }));
  const options = { font: fontOf(project.theme).id, isUncapped: true, ...(input.layout === undefined ? {} : { layout: input.layout }) };
  if (versionKind({ input, ...version }) === 'storyboard') return checkKeyFramesValue(answer, segments, CHECK_ID, options).faults;
  return checkV3Value(answer, segments, CHECK_ID, { ...options, requirePanelTypes: false }).faults;
}

/**
 * The version with the author's words, as far as they pass the checks an answer has to pass. Words that need a look of the
 * author too, such as smaller letters, would be a fault in every answer made from this one, and no model could mend it in a
 * frame that must not change. They stay steps, which `addVersion` lays over the new version.
 */
export function withAuthorWords(version: StoryboardVersion, project: Project, answer: unknown, steps: readonly TextStep[]): WordedStory {
  const all = withTextStepsInAnswer(project, answer, steps);
  if (all.answer === answer) return all;
  const known = new Set(faultsOf(version, project, answer));
  const passes = (story: WordedStory): boolean => faultsOf(version, project, story.answer).every((fault) => known.has(fault));
  if (passes(all)) return all;
  const texts = [...new Set(steps.filter(({ change }) => change.kind === 'words').map(({ elementId }) => elementId))].slice(0, MAX_TRIED);
  const wordsOf = (ids: readonly string[]) => withTextStepsInAnswer(project, answer, steps.filter(({ elementId }) => ids.includes(elementId)));
  const kept = texts.reduce<readonly string[]>((held, id) => (passes(wordsOf([...held, id])) ? [...held, id] : held), []);
  return wordsOf(kept);
}
