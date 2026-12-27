import { parseAnswer, withTemplateLinks, withTextSteps, type Project, type TextStep } from '@visual-flow/story-core';

/** A version with the author's text edits laid over it (TE), as the page shows it. Pure. */

export interface HandEdits {
  /** The version as a run made it. */
  original: { project: Project; answer: string | null };
  steps: readonly TextStep[];
  /** The ids of steps that no longer fit. */
  stale: readonly string[];
}

export interface EditedVersion {
  project: Project | null;
  answer: string | null;
  /** Null: the version has no project. */
  hand: HandEdits | null;
}

/** Without steps the project and the answer are the same objects, but for a story stored before elements named their template. */
export function editedVersion(project: Project | null, answer: string | null, steps: readonly TextStep[]): EditedVersion {
  if (project === null) return { project, answer, hand: null };
  const parsed = answer === null ? null : parseAnswer(answer);
  const original = { project: withTemplateLinks(project, parsed), answer };
  if (steps.length === 0) return { ...original, hand: { original, steps, stale: [] } };
  const edited = withTextSteps(original.project, parsed, steps);
  return { project: edited.project, answer: edited.answer === parsed ? answer : JSON.stringify(edited.answer), hand: { original, steps, stale: edited.stale } };
}
