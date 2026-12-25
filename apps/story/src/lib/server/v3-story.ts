import { assembleFreeStory, parseAnswer, withStagings, type FontId, type FreeSegment, type ThemePresetId, type Project, type SceneNote } from '@visual-flow/story-core';
import { frameOfShape, type StoryLayout } from '@/lib/story-format';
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

export interface V3CheckOptions {
  scenes?: readonly SceneNote[];
  isKnownIcon?: (icon: string) => boolean;
  font?: FontId;
  theme?: ThemePresetId | null;
  /** The shape of the story and the layout of each scene, which code writes; omitted: 16:9 without a speaker. */
  layout?: StoryLayout;
  /** Every fault, not the first ones only: to compare two lists (`newFaults`). */
  isUncapped?: boolean;
  /** False for an update of a draft made before panels had types; omitted: true. */
  requirePanelTypes?: boolean;
}

/**
 * One answer of a model as a v3 story: parsed (`parseAnswer`), the author's scenes kept (a fault there stops
 * before assembly), the author's layouts written onto it (`withStagings`, the same), assembled (`assembleFreeStory`, measured in `font` when given), its Lucide icons known (H8).
 */
export function checkV3Answer(
  text: string,
  segments: readonly FreeSegment[],
  id: string,
  options: V3CheckOptions = {},
): V3Check {
  const answer = parseAnswer(text);
  if (answer === null) return { project: null, faults: ['The answer is not valid JSON.'] };
  return checkV3Value(answer, segments, id, options);
}

/** `checkV3Answer` for an answer already parsed. */
export function checkV3Value(answer: unknown, segments: readonly FreeSegment[], id: string, options: V3CheckOptions = {}): V3Check {
  const sceneFaults = answerSceneFaults(answer, options.scenes);
  if (sceneFaults.length > 0) return { project: null, faults: sceneFaults };
  const { font, theme, layout, requirePanelTypes, isUncapped } = options;
  const staged = withStagings(answer, layout?.scenes ?? []);
  if (staged.faults.length > 0) return { project: null, faults: staged.faults };
  const { project, faults } = assembleFreeStory(staged.answer, segments, id, {
    ...(font === undefined ? {} : { font }),
    ...(theme === undefined ? {} : { theme }),
    ...(requirePanelTypes === undefined ? {} : { requirePanelTypes }),
    ...(isUncapped === undefined ? {} : { isUncapped }),
    ...(layout === undefined ? {} : { frame: frameOfShape(layout.shape) }),
  });
  if (project === null || options.isKnownIcon === undefined) return { project, faults };
  return { project, faults: [...faults, ...iconFaults(project, options.isKnownIcon)] };
}
