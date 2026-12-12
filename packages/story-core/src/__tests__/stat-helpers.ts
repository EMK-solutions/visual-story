import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import type { Element, Project, Snapshot } from '../types';
import { compileStoryboardSpec, type SpecCompileResult } from '../verbs/from-spec';

/** One key snapshot: its fields, one per line or after " / ", then its say lines. */
export type Picture = [fields: string, ...say: string[]];

export function specOf(...pictures: Picture[]): StoryboardSpec {
  const body = pictures.map(([fields, ...say]) => `### Key snapshot\n${fields.split(' / ').map((line) => `- ${line}`).join('\n')}\n- say:\n${say.map((line) => `  - ${line}`).join('\n')}`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

export const resultOf = (...pictures: Picture[]): SpecCompileResult => compileStoryboardSpec(specOf(...pictures));

export function projectOf(...pictures: Picture[]): Project {
  const result = resultOf(...pictures);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.project;
}

export const statsOf = (project: Project): Element[] => project.story.elements.filter(({ content }) => content.kind === 'stat');

/** The stats a still shows, by id. */
export const statStates = (project: Project, snapshot: Snapshot) => Object.fromEntries(statsOf(project).flatMap(({ id }) => (snapshot.states[id] ? [[id, snapshot.states[id]]] : [])));
