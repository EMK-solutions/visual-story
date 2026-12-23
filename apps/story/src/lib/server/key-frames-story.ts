import { assembleKeyFrames, parseAnswer, type FontId, type FreeSegment, type ThemePresetId, type KeyFramesSheet, type Project, type SceneNote } from '@visual-flow/story-core';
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
}

/** Parsed (`parseAnswer`), then `checkKeyFramesValue`. */
export function checkKeyFramesAnswer(text: string, segments: readonly FreeSegment[], id: string, options: KeyFramesCheckOptions = {}): KeyFramesCheck {
  const answer = parseAnswer(text);
  if (answer === null) return { project: null, sheet: null, faults: ['The answer is not valid JSON.'] };
  return checkKeyFramesValue(answer, segments, id, options);
}

/** An answer already parsed: the author's scenes kept (a fault there stops before assembly), `assembleKeyFrames`, then `iconFaults`. */
export function checkKeyFramesValue(answer: unknown, segments: readonly FreeSegment[], id: string, options: KeyFramesCheckOptions = {}): KeyFramesCheck {
  const sceneFaults = answerSceneFaults(answer, options.scenes);
  if (sceneFaults.length > 0) return { project: null, sheet: null, faults: sceneFaults };
  const { project, sheet, faults } = assembleKeyFrames(answer, segments, id, { ...(options.font === undefined ? {} : { font: options.font }), ...(options.theme === undefined ? {} : { theme: options.theme }), ...(options.isUncapped === undefined ? {} : { isUncapped: options.isUncapped }) });
  if (project === null || options.isKnownIcon === undefined) return { project, sheet, faults };
  return { project, sheet, faults: [...faults, ...iconFaults(project, options.isKnownIcon)] };
}
