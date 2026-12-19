import { KEY_FRAMES_FIXTURES, assembleKeyFrames } from '@visual-flow/story-core';
import type { StoryboardDoc, StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { storedDoc } from './fake-api';

/** The parcel storyboard as the studio's tests keep it: the answer, its project and a doc with v1. */

const { parcel } = KEY_FRAMES_FIXTURES;

/** The parcel answer as stored text. */
export const PARCEL_ANSWER = JSON.stringify(parcel.answer);

/** The parcel answer assembled, as the version route sends it (through JSON). */
export const PARCEL_PROJECT = JSON.parse(JSON.stringify(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project)) as unknown;

export const PARCEL_SEGMENTS = parcel.segments.map((segment) => segment.text);

export const PARCEL_SCENES: StoryboardScene[] = [
  { id: 'scene-aaaa1111', title: 'In the warehouse', shows: '', speech: `${PARCEL_SEGMENTS[0]}\n${PARCEL_SEGMENTS[1]}` },
  { id: 'scene-bbbb2222', title: 'On the road', shows: '', speech: `${PARCEL_SEGMENTS[2]}\n${PARCEL_SEGMENTS[3]}` },
];

/** v1: the parcel storyboard, made by GPT-6.2 Sol. */
export const PARCEL_V1: StoryboardVersion = {
  id: 'v1',
  createdAt: '2026-12-01T11:00:00.000Z',
  mode: 'storyboard',
  input: {
    schema: 1,
    made: 'model',
    format: 'key-frames',
    script: { segments: PARCEL_SEGMENTS },
    model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
    run: { at: '2026-12-01T11:00:00.000Z', attempts: 1, faults: 0, costUsd: 0.04, seconds: 41 },
  },
  answerFile: 'v1.answer.json',
  projectFile: 'v1.project.json',
  promptFile: null,
  costUsd: 0.04,
  seconds: 41,
};

/** A stored doc with the parcel scenes and v1, current v1. */
export function parcelDoc(over: Partial<StoryboardDoc> = {}): StoryboardDoc {
  return storedDoc({ name: 'Parcel', scenes: PARCEL_SCENES, versions: [PARCEL_V1], currentVersionId: 'v1', ...over });
}
