import { NextRequest } from 'next/server';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE } from '@visual-flow/story-core';
import { POST } from '@/app/api/storyboard-agent/route';
import { createStoryboard, editStoryboard } from '@/lib/server/storyboards';
import type { StoryboardDoc } from '@/lib/storyboard-doc';

/** The parcel fixture as a stored storyboard, and answers for it. */

const { parcel } = KEY_FRAMES_FIXTURES;
const wordsOf = (first: number, last: number): string =>
  parcel.segments
    .slice(first - 1, last)
    .map(({ text }) => text)
    .join(' ');

/** The answer of the fixture, without faults. */
export const PARCEL_ANSWER = JSON.stringify(parcel.answer);

const snapshots = parcel.answer.snapshots as Array<Record<string, unknown>>;
/** No hint on p2: it builds, with one fault. */
export const NO_HINT_ANSWER = JSON.stringify({ ...parcel.answer, snapshots: snapshots.map((shot) => (shot.id === 'p2' ? { ...shot, hint: undefined } : shot)) });

/** A storyboard with the two scenes of the fixture and no version. */
export function makeParcelStory(): Promise<StoryboardDoc> {
  const scenes = parcel.scenes.map(({ title, description, first, last }, index) => ({ id: `scene-${index + 1}`, title, shows: description, speech: wordsOf(first, last) }));
  return createStoryboard('Parcel', undefined, undefined, { scenes });
}

/** Keeps `PARCEL_ANSWER` as a version of the storyboard, as another model's answer. */
export async function keepParcel(id: string): Promise<void> {
  const body = JSON.stringify({ mode: 'key-frames', run: 'answers', storyboardId: id, answers: [PARCEL_ANSWER], source: 'Test model' });
  const response = await POST(new NextRequest('http://localhost/api/storyboard-agent', { method: 'POST', body }));
  if (!response.ok) throw new Error(`The parcel answer was not kept: ${await response.text()}`);
}

const { segments: hall, changes } = KEY_FRAMES_SCENES_FIXTURE;
/** The scene that the fixture of chosen scenes adds between the two. */
export const HALL_SCENE = 'scene-h';

/** Adds the scene without key frames. */
export async function addHallScene(id: string): Promise<void> {
  const scene = { id: HALL_SCENE, title: 'At the sorting hall', shows: '', speech: `${hall[2]?.text} ${hall[3]?.text}` };
  await editStoryboard(id, ({ scenes }) => ({ scenes: [...scenes.slice(0, 1), scene, ...scenes.slice(1)] }));
}

/** The answer of a run of this scene alone on `PARCEL_ANSWER`. */
export const HALL_ANSWER = JSON.stringify(changes);
