import { capFaults, type FreeSegment } from '../free/faults';
import { assembleFreeStory, type FreeStoryOptions } from '../free/story';
import type { Project } from '../types';
import { keyFrameFaults, withHeldKeeps } from './checks';
import { readKeyFramesAnswer } from './read';
import { withRoughTiming } from './rough';
import { keyFramesSheet, type KeyFramesSheet } from './sheet';
import { withElementTones } from './tones';

/**
 * A storyboard answer (ADR-010) as a checked project: read (`readKeyFramesAnswer`), assembled as a
 * spec v3 answer with the still checks only (the model writes no moves), its moves timed by the hint
 * words (`withRoughTiming`), every coloured element given a tone (`withElementTones`), then checked frame by frame (`keyFrameFaults`) and drawn as a sheet. Pure
 * and deterministic.
 */

export interface KeyFramesAssembly {
  project: Project | null;
  sheet: KeyFramesSheet | null;
  faults: string[];
}

/**
 * Assembles a storyboard answer (the value `parseAnswer` gives). `options`: as `assembleFreeStory`'s; the fault scope is always
 * `stills` here, and a panel without a `type` is `generic`. A project with faults is returned, as `assembleFreeStory` does; no project when the answer cannot be assembled.
 */
export function assembleKeyFrames(answer: unknown, segments: readonly FreeSegment[], id: string, options: Omit<FreeStoryOptions, 'faults' | 'requirePanelTypes'> = {}): KeyFramesAssembly {
  const capped = (found: string[]): string[] => (options.isUncapped === true ? found : capFaults(found));
  const read = readKeyFramesAnswer(answer);
  if (read.v3 === null || !read.canAssemble) return { project: null, sheet: null, faults: read.faults };
  // The storyboard studio's guide does not teach panel types yet (TM P8.7, lead decision): a missing type is `generic`.
  const assembled = assembleFreeStory(read.v3, segments, id, { ...options, faults: 'stills', requirePanelTypes: false });
  if (assembled.project === null) return { project: null, sheet: null, faults: capped([...read.faults, ...assembled.faults]) };
  // Every coloured element gets a tone, so its colour never depends on its position in the element list.
  const project = withRoughTiming(withElementTones(assembled.project), read);
  const held = withHeldKeeps(project, read);
  const faults = capped([...held.faults, ...assembled.faults, ...keyFrameFaults(project, held)]);
  return { project, sheet: keyFramesSheet(project, held), faults };
}
