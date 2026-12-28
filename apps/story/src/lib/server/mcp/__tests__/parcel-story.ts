import { NextRequest } from 'next/server';
import { KEY_FRAMES_FIXTURES } from '@visual-flow/story-core';
import { POST } from '@/app/api/storyboard-agent/route';
import { createStoryboard } from '@/lib/server/storyboards';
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
