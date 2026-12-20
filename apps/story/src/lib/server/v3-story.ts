import { assembleFreeStory, parseAnswer, type FontId, type FreeSegment, type ThemePresetId, type Project, type SceneNote } from '@visual-flow/story-core';
import { authorSceneFaults, sceneNumbers } from './mixed-story';

/** One answer of a model as a spec v3 story (FA P6.2b): parsed, the author's scenes kept, assembled, its icons known. */

export interface V3Check {
  project: Project | null;
  faults: string[];
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const LUCIDE = 'lucide:';

const rangeOf = (numbers: readonly number[]): [number, number] | null => (numbers.length === 0 ? null : [Math.min(...numbers), Math.max(...numbers)]);

/** H8's faults: every element of the project whose content is an icon `lucide:<name>` the check refuses. */
export function iconFaults(project: Project, isKnownIcon: (icon: string) => boolean): string[] {
  return project.story.elements.flatMap((element) => {
    const content: unknown = element.content;
    if (!isRecord(content) || content.kind !== 'icon' || typeof content.icon !== 'string') return [];
    const { icon } = content;
    if (!icon.startsWith(LUCIDE) || isKnownIcon(icon)) return [];
    return [`Element "${element.id}": "${icon}" is no Lucide icon the player knows. Pick another, or draw your own in "icons" and use "custom:<id>".`];
  });
}

/** The faults of the answer's scenes against the author's (`authorSceneFaults`); `[]` without author's scenes. */
export function answerSceneFaults(answer: unknown, scenes?: readonly SceneNote[]): string[] {
  const written = isRecord(answer) && Array.isArray(answer.scenes) ? answer.scenes.filter(isRecord) : [];
  return authorSceneFaults(
    written.map((scene) => rangeOf(sceneNumbers(scene))),
    scenes,
  );
}

/**
 * One answer of a model as a v3 story: parsed (`parseAnswer`), the author's scenes kept (a fault there stops
 * before assembly), assembled (`assembleFreeStory`, measured in `font` when given), its Lucide icons known (H8).
 */
export function checkV3Answer(
  text: string,
  segments: readonly FreeSegment[],
  id: string,
  options: { scenes?: readonly SceneNote[]; isKnownIcon?: (icon: string) => boolean; font?: FontId; theme?: ThemePresetId | null } = {},
): V3Check {
  const answer = parseAnswer(text);
  if (answer === null) return { project: null, faults: ['The answer is not valid JSON.'] };
  const sceneFaults = answerSceneFaults(answer, options.scenes);
  if (sceneFaults.length > 0) return { project: null, faults: sceneFaults };
  const { project, faults } = assembleFreeStory(answer, segments, id, { ...(options.font === undefined ? {} : { font: options.font }), ...(options.theme === undefined ? {} : { theme: options.theme }) });
  if (project === null || options.isKnownIcon === undefined) return { project, faults };
  return { project, faults: [...faults, ...iconFaults(project, options.isKnownIcon)] };
}
