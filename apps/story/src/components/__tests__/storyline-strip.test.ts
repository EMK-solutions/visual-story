// @vitest-environment jsdom
import { storylineOutline, withoutVoice, type OutlineBeat, type StorylineOutline } from '@visual-flow/story-core';
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorylineStrip } from '../StorylineStrip';
import { voiceDemo } from '../voice-demos';
import { jumpTime } from '../viewer-time';

const VOICED = voiceDemo('voice-clean-read');
const voice = storylineOutline(VOICED);
const estimated = storylineOutline(withoutVoice(VOICED));

const show = (outline: StorylineOutline, timeSeconds = 0) => render(createElement(StorylineStrip, { outline, timeSeconds, onJump: vi.fn() }));
/** Where the marks of a kind stand, in seconds. */
const placesOf = (testId: string, total: number): number[] => screen.queryAllByTestId(testId).map((mark) => (parseFloat(mark.style.left) / 100) * total);
const expectPlaces = (testId: string, total: number, seconds: number[]): void => {
  const places = placesOf(testId, total);
  expect(places).toHaveLength(seconds.length);
  places.forEach((place, index) => expect(place).toBeCloseTo(seconds[index], 6));
};
const isActive = (testId: string): boolean[] => screen.queryAllByTestId(testId).map((mark) => mark.dataset.active === 'true');

afterEach(cleanup);

describe('the dots of the storyline', () => {
  it('stand with a voice where the lines start, and where a jump with Play all goes', () => {
    show(voice);
    expectPlaces('storyline-stop', voice.durationSeconds, voice.stops.map((stop) => stop.enterSeconds!));
    expectPlaces('storyline-stop', voice.durationSeconds, voice.stops.map((stop) => jumpTime(stop, true)));
  });

  it('stand without a voice where the pictures are held, as before', () => {
    show(estimated);
    expectPlaces('storyline-stop', estimated.durationSeconds, estimated.stops.map((stop) => stop.startSeconds));
  });

  it('are marked from there on', () => {
    show(voice, voice.stops[3].enterSeconds! + 0.01);
    expect(isActive('storyline-stop').indexOf(true)).toBe(3);
  });
});

describe('the ticks of the storyline', () => {
  const beat = (beatId: string, startSeconds: number, more: Partial<OutlineBeat> = {}): OutlineBeat => ({
    beatId, sceneId: 's', snapshotId: beatId, title: beatId, kind: 'key', startSeconds, durationSeconds: 1, joined: false, isStop: true, ...more,
  });
  const interim = { kind: 'interim', isStop: false } as const;
  const outlineOf = (beats: OutlineBeat[]): StorylineOutline => ({ durationSeconds: 10, passes: [], stops: beats.filter(({ isStop }) => isStop), scenes: [{ sceneId: 's', title: 's', startSeconds: 0, endSeconds: 10, beats }] });

  it('stand where their line starts, but a still on the way where it is held', () => {
    const outline = outlineOf([
      beat('a', 0, { enterSeconds: 0 }),
      beat('line', 3, { ...interim, enterSeconds: 2 }),
      beat('way', 5, { ...interim, enterSeconds: 4 }),
      beat('b', 7, { enterSeconds: 4, durationSeconds: 3 }),
    ]);
    show(outline, 2.5);
    expectPlaces('storyline-interim', 10, [2, 5]);
    expectPlaces('storyline-stop', 10, [0, 4]);
    expect(isActive('storyline-interim')).toEqual([true, false]);
    expect(isActive('storyline-stop')).toEqual([false, false]);
  });

  it('stand without a voice where the still is held, as before', () => {
    show(outlineOf([beat('a', 0), beat('way', 3, interim), beat('b', 5)]));
    expectPlaces('storyline-interim', 10, [3]);
  });
});
