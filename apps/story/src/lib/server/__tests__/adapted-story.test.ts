import { describe, expect, it } from 'vitest';
import { assembleKeyFrames, KEY_FRAMES_FIXTURES, type Project } from '@visual-flow/story-core';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { adaptedStoryText, withAdaptedStory, type AdaptSource, type MadeScene } from '../adapted-story';
import type { StoryboardRun } from '../storyboard-run';

const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map(({ text }) => text);
const SCENES: StoryboardScene[] = [
  { id: 'scene-a', title: 'In the warehouse', shows: '', speech: TEXTS.slice(0, 2).join('\n') },
  { id: 'scene-b', title: 'On the road', shows: '', speech: TEXTS.slice(2).join('\n') },
];
const VERSION: StoryboardVersion = {
  id: 'v1',
  createdAt: '2026-12-27T10:00:00.000Z',
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: TEXTS } },
  answerFile: 'v1.answer.json',
  projectFile: null,
  promptFile: null,
  costUsd: null,
  seconds: 1,
  scenes: [
    { sceneId: 'scene-a', title: 'In the warehouse', shows: '', first: 1, last: 2, answerSceneId: 'warehouse' },
    { sceneId: 'scene-b', title: 'On the road', shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
  ],
};
const SOURCE: AdaptSource = { name: 'Original', version: VERSION, answer: JSON.stringify(parcel.answer), project: assembleKeyFrames(parcel.answer, parcel.segments, 'key-frames').project as Project };
const FONT = 'inter' as StoryboardRun['font'];
const runOf = (segments: string[]) => ({ segments, font: FONT, layout: { shape: '9:16', stagings: [] } }) as unknown as StoryboardRun;
const textOf = (segments: string[], made: MadeScene[], source = SOURCE): string => {
  const adapted = adaptedStoryText({ scenes: SCENES }, runOf(segments), made, source);
  if (!adapted.ok || adapted.text === null) throw new Error(adapted.ok ? 'nothing to adapt' : adapted.error);
  return adapted.text;
};
type Beat = { snapshotId: string; speechSegmentId?: string };
type Reference = { scenes: { id: string; beats: Beat[] }[]; snapshots: { id: string }[]; transitions?: unknown };
const jsonIn = (text: string): Reference => JSON.parse(text.split('\n\n').find((part) => part.startsWith('{')) ?? '') as Reference;
const ROAD: MadeScene = { sceneId: 'scene-b', title: 'On the road', first: 1, last: 2 };

describe('adaptedStoryText', () => {
  it('sends only the scenes that are made, with the segment ids of the run and without moves', () => {
    const text = textOf(TEXTS.slice(2), [ROAD]);
    const reference = jsonIn(text);
    expect(reference.scenes.map(({ id }) => id)).toEqual(['delivery']);
    const spoken = reference.scenes[0]?.beats.flatMap(({ speechSegmentId }) => speechSegmentId ?? []) ?? [];
    expect(spoken.length).toBeGreaterThan(0);
    expect(spoken.every((id) => ['s1', 's2'].includes(id))).toBe(true);
    // Only the pictures of that scene.
    const shown = new Set(reference.scenes[0]?.beats.map(({ snapshotId }) => snapshotId));
    expect(reference.snapshots.every(({ id }) => shown.has(id))).toBe(true);
    expect(reference.transitions).toBeUndefined();
    expect(text).not.toContain('In the warehouse');
  });

  it('asks for a new layout, not a scaled one, in another shape', () => {
    const text = textOf(TEXTS.slice(2), [ROAD]);
    expect(text).toContain('wide (16:9), for a computer. This story is tall (9:16), for a phone');
    expect(text).toContain('Do not scale');
  });

  it('keeps the pictures but not the segments of a scene whose words have changed', () => {
    const text = textOf(['Other words.'], [{ ...ROAD, last: 1 }]);
    expect(text).toContain('Its words have changed since');
    const beats = jsonIn(text).scenes[0]?.beats ?? [];
    expect(beats.length).toBeGreaterThan(0);
    expect(beats.every((beat) => beat.speechSegmentId === undefined)).toBe(true);
  });

  it('has nothing to say of a scene without key frames there', () => {
    expect(adaptedStoryText({ scenes: SCENES }, runOf(['New.']), [{ sceneId: 'scene-new', title: 'New', first: 1, last: 1 }], SOURCE)).toEqual({ ok: true, text: null });
  });

  it('says that key frames which cannot be read cannot be adapted', () => {
    const adapted = adaptedStoryText({ scenes: SCENES }, runOf(TEXTS.slice(2)), [ROAD], { ...SOURCE, answer: '{', project: null });
    expect(adapted).toMatchObject({ ok: false, error: expect.stringContaining('"Original"') });
  });
});

describe('withAdaptedStory', () => {
  it('leaves a run without a source as it is', () => {
    const run = runOf(TEXTS);
    expect(withAdaptedStory({ scenes: SCENES }, run, [ROAD], null)).toEqual({ ok: true, run });
  });
});
