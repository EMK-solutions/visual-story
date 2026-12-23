import { assembleKeyFrames, parseAnswer, withStagings, type FontId, type FreeSegment, type KeyFramesAssembly, type KeyFramesSheet, type Project, type SceneNote, type ThemePresetId } from '@visual-flow/story-core';
import { frameOfShape, type StoryLayout } from '@/lib/story-format';
import { answerSceneFaults, iconFaults } from './v3-story';

/** One answer of a model as a storyboard (SB P3.4, ADR-010): parsed, the author's scenes kept, assembled as key frames, its icons known. */

export interface KeyFramesCheck {
  project: Project | null;
  sheet: KeyFramesSheet | null;
  faults: string[];
}

export interface KeyFramesCheckOptions {
  scenes?: readonly SceneNote[];
  isKnownIcon?: (icon: string) => boolean;
  font?: FontId;
  /** The theme the story is drawn in: the checks of a drawing's colours see the stage of it. */
  theme?: ThemePresetId | null;
  /** Every fault, not the first ones only (`FreeStoryOptions`). */
  isUncapped?: boolean;
  /** The shape of the story and the layout of each scene, which code writes; omitted: 16:9 without a speaker. */
  layout?: StoryLayout;
}

type AssembleOptions = Omit<NonNullable<Parameters<typeof assembleKeyFrames>[3]>, 'frame'>;

/**
 * `assembleKeyFrames` with the author's layouts written onto the answer (`withStagings`): the one way the studio
 * assembles a storyboard. A snapshot that two layouts ask for is a fault, and nothing is assembled.
 */
export function assembleStoryboard(answer: unknown, segments: readonly FreeSegment[], id: string, options: AssembleOptions & { layout?: StoryLayout }): KeyFramesAssembly {
  const { layout, ...rest } = options;
  const staged = withStagings(answer, layout?.scenes ?? []);
  if (staged.faults.length > 0) return { project: null, sheet: null, faults: staged.faults };
  return assembleKeyFrames(staged.answer, segments, id, { ...rest, ...(layout === undefined ? {} : { frame: frameOfShape(layout.shape) }) });
}

/** Parsed (`parseAnswer`), then `checkKeyFramesValue`. */
export function checkKeyFramesAnswer(text: string, segments: readonly FreeSegment[], id: string, options: KeyFramesCheckOptions = {}): KeyFramesCheck {
  const answer = parseAnswer(text);
  if (answer === null) return { project: null, sheet: null, faults: ['The answer is not valid JSON.'] };
  return checkKeyFramesValue(answer, segments, id, options);
}

/** An answer already parsed: the author's scenes kept (a fault there stops before assembly), `assembleStoryboard`, then `iconFaults`. */
export function checkKeyFramesValue(answer: unknown, segments: readonly FreeSegment[], id: string, options: KeyFramesCheckOptions = {}): KeyFramesCheck {
  const sceneFaults = answerSceneFaults(answer, options.scenes);
  if (sceneFaults.length > 0) return { project: null, sheet: null, faults: sceneFaults };
  const { font, theme, isUncapped, layout } = options;
  const { project, sheet, faults } = assembleStoryboard(answer, segments, id, {
    ...(font === undefined ? {} : { font }),
    ...(theme === undefined ? {} : { theme }),
    ...(isUncapped === undefined ? {} : { isUncapped }),
    ...(layout === undefined ? {} : { layout }),
  });
  if (project === null || options.isKnownIcon === undefined) return { project, sheet, faults };
  return { project, sheet, faults: [...faults, ...iconFaults(project, options.isKnownIcon)] };
}
