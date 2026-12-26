import { KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE, KEY_FRAMES_UPDATE_FIXTURE, assembleKeyFrames, splitUpdateAnswer } from '@visual-flow/story-core';
import type { StoryboardApproval, StoryboardDoc, StoryboardNote, StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { withApproval, withNote } from '@/lib/storyboard-notes';
import { storedDoc } from './fake-api';

/** The parcel storyboard as the studio's tests keep it: the answer, its project and a doc with v1; its update v2. */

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

const NOTED_AT = new Date('2026-12-01T12:00:00.000Z');
const [FRAME_NOTE, VISUAL_NOTE] = KEY_FRAMES_UPDATE_FIXTURE.request.notes;

/** The fixture's two notes on v1 (N1 on key frame p3, N2 on key visual parcel), with their doc ids. */
export const PARCEL_NOTES: StoryboardNote[] = withNote(
  withNote([], 'v1', { scope: 'frame', target: 'p3' }, FRAME_NOTE?.text ?? '', NOTED_AT),
  'v1',
  { scope: 'key-visual', target: 'parcel' },
  VISUAL_NOTE?.text ?? '',
  NOTED_AT,
);

/** v1's approvals of the fixture: p1 and p2. */
export const PARCEL_APPROVALS: StoryboardApproval[] = withApproval(withApproval([], 'v1', 'p1', true, NOTED_AT), 'v1', 'p2', true, NOTED_AT);

/** The fixture's update answer as stored text (with its `notApplied`). */
export const UPDATE_ANSWER = JSON.stringify(KEY_FRAMES_UPDATE_FIXTURE.answer);

/** The update answer assembled (after `splitUpdateAnswer`), through JSON. */
export const UPDATE_PROJECT = JSON.parse(
  JSON.stringify(assembleKeyFrames(splitUpdateAnswer(KEY_FRAMES_UPDATE_FIXTURE.answer, KEY_FRAMES_UPDATE_FIXTURE.request).answer, parcel.segments, 'parcel').project),
) as unknown;

export const UPDATE_REASON = 'The parcel is in the approved key frame 1.2, so its colour stays as it is.';

/** v2: the update of v1 with the fixture's record (both notes sent, N2 not applied, p1 and p2 and the warehouse fixed). */
export function updateVersion(over: Partial<StoryboardVersion> = {}): StoryboardVersion {
  return {
    ...PARCEL_V1,
    id: 'v2',
    createdAt: '2026-12-02T11:00:00.000Z',
    mode: 'update',
    basedOn: 'v1',
    answerFile: 'v2.answer.json',
    projectFile: 'v2.project.json',
    update: {
      notes: PARCEL_NOTES,
      fixed: { frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] },
      notApplied: [{ noteId: PARCEL_NOTES[1]?.id ?? '', partly: false, reason: UPDATE_REASON }],
    },
    ...over,
  };
}

/** The parcel script with the scene of `KEY_FRAMES_SCENES_FIXTURE` between its two. */
export const HALL_SCENE: StoryboardScene = {
  id: 'scene-cccc3333',
  title: 'At the sorting hall',
  shows: 'The parcel is sorted and loaded onto a van.',
  speech: `${KEY_FRAMES_SCENES_FIXTURE.segments[2]?.text}\n${KEY_FRAMES_SCENES_FIXTURE.segments[3]?.text}`,
};
export const HALL_SCENES: StoryboardScene[] = [...PARCEL_SCENES.slice(0, 1), HALL_SCENE, ...PARCEL_SCENES.slice(1)];

/** The storyboard with that scene, as stored text and assembled, through JSON. */
export const SCENES_ANSWER = JSON.stringify(KEY_FRAMES_SCENES_FIXTURE.answer);
export const SCENES_PROJECT = JSON.parse(JSON.stringify(assembleKeyFrames(KEY_FRAMES_SCENES_FIXTURE.answer, KEY_FRAMES_SCENES_FIXTURE.segments, 'parcel').project)) as unknown;

/** v2: key frames for the new scene on v1, both others kept (h1 and h2 are new). */
export function scenesVersion(over: Partial<StoryboardVersion> = {}): StoryboardVersion {
  return {
    ...PARCEL_V1,
    id: 'v2',
    createdAt: '2026-12-02T11:00:00.000Z',
    mode: 'scenes',
    basedOn: 'v1',
    input: { ...PARCEL_V1.input, script: { segments: KEY_FRAMES_SCENES_FIXTURE.segments.map((segment) => segment.text) } },
    answerFile: 'v2.answer.json',
    projectFile: 'v2.project.json',
    scenes: HALL_SCENES.map(({ id, title, shows }, index) => ({ sceneId: id, title, shows, first: 2 * index + 1, last: 2 * index + 2, answerSceneId: ['warehouse', 'scene-1', 'delivery'][index] ?? '' })),
    kept: { scenes: ['warehouse', 'delivery'], frames: ['p1', 'p2', 'p3', 'p4'] },
    ...over,
  };
}

/** The same version as an animated draft: every picture and move from the model (ADR-022). */
export const asDraft = <V extends StoryboardVersion>(version: V): V => ({ ...version, mode: 'animated', input: { ...version.input, format: 'v3' } });
