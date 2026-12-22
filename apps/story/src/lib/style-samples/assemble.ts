import { DEFAULT_THEME_PRESET, assembleKeyFrames, withFont, withThemePreset, type FontId, type KeyFramesAssembly, type Project } from '@visual-flow/story-core';
import { THEME_CHOICE_MODEL, type ThemeChoice } from '@/lib/storyboard-doc';
import type { SampleSource } from './types';

const SEGMENT_ID = 's1';
const assembled = new WeakMap<SampleSource, KeyFramesAssembly>();

/** The sample written as a storyboard answer: one scene with one key frame. */
export function sampleAnswer({ title, elements, states }: SampleSource) {
  return {
    title,
    keyVisuals: [],
    elements,
    snapshots: [{ id: 'still', title, states }],
    scenes: [{ id: 'scene', title, beats: [{ id: 'beat', snapshotId: 'still', speechSegmentId: SEGMENT_ID }] }],
  };
}

/** The speech of the one key frame: its title. */
export const sampleSegments = ({ title }: SampleSource) => [{ id: SEGMENT_ID, text: title }];

/** The sample as one key frame; made once per source. */
export function assembleSample(source: SampleSource): KeyFramesAssembly {
  const known = assembled.get(source);
  if (known) return known;
  const assembly = assembleKeyFrames(sampleAnswer(source), sampleSegments(source), source.id);
  assembled.set(source, assembly);
  return assembly;
}

/** The sample drawn in a theme and font; `model` (the model picks the colours) shows the default theme. Throws when the source gives no project. */
export function sampleProject(source: SampleSource, theme: ThemeChoice, font: FontId): Project {
  const { project, faults } = assembleSample(source);
  if (!project) throw new Error(`The sample "${source.id}" gives no project: ${faults.join('; ')}`);
  return withFont(withThemePreset(project, theme === THEME_CHOICE_MODEL ? DEFAULT_THEME_PRESET : theme), font);
}
