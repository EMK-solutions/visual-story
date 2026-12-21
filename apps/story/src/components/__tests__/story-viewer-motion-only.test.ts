// @vitest-environment jsdom
import { motionOnly, projectDuration, stopTime, storylineOutline, withoutVoice, type Project } from '@visual-flow/story-core';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryViewer } from '../StoryViewer';
import { voiceDemo } from '../voice-demos';

const VOICED = voiceDemo('voice-clean-read');
const PLAIN = withoutVoice(VOICED);
const voice = storylineOutline(VOICED);
const estimated = storylineOutline(PLAIN);
const short = storylineOutline(motionOnly(VOICED));
const SHORT_SECONDS = projectDuration(motionOnly(VOICED));
const SOUND = 'blob:recording';

const show = (project: Project, soundUrl?: string | null) => render(createElement(StoryViewer, { project, soundUrl }));
const button = (name: string) => screen.queryByRole('button', { name });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const checkbox = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
const toggleMotionOnly = () => fireEvent.click(checkbox('Motion only'));
const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Time' });
const goTo = (seconds: number) => fireEvent.change(slider(), { target: { value: String(seconds) } });
const time = () => screen.getByTestId('time').textContent;
const label = (seconds: number, total: number) => `${seconds.toFixed(1)}s / ${total.toFixed(1)}s`;
const picture = () => screen.getByTestId('frame').textContent;
const sound = () => screen.getByTestId<HTMLAudioElement>('story-sound');
const shortStop = (beatId: string) => stopTime(short.stops.find((stop) => stop.beatId === beatId)!);

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const playing = new WeakSet<HTMLMediaElement>();
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
    return !playing.has(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    playing.add(this);
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    playing.delete(this);
  });
});
afterEach(() => {
  // The choice outlives a viewer: every test ends with it off.
  cleanup();
  show(PLAIN);
  if (checkbox('Motion only').checked) toggleMotionOnly();
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Motion only', () => {
  it('is off at first, and shortens the story when it is on', () => {
    show(PLAIN);
    expect(checkbox('Motion only').checked).toBe(false);
    expect(time()).toBe(label(0, estimated.durationSeconds));
    toggleMotionOnly();
    expect(SHORT_SECONDS).toBeLessThan(estimated.durationSeconds);
    expect(time()).toContain(`/ ${SHORT_SECONDS.toFixed(1)}s`);
  });

  it('keeps the key snapshot in both directions', () => {
    show(PLAIN);
    const stop = estimated.stops[3];
    goTo(stopTime(stop));
    const before = picture();
    toggleMotionOnly();
    expect(picture()).toBe(before);
    expect(time()).toBe(label(shortStop(stop.beatId), SHORT_SECONDS));
    toggleMotionOnly();
    expect(picture()).toBe(before);
    expect(time()).toBe(label(stopTime(stop), estimated.durationSeconds));
  });

  it('pauses the sound, and shows the time asked for by each switch, not the other clock\'s', () => {
    show(VOICED, SOUND);
    const line = voice.stops[5];
    goTo(line.startSeconds + 0.2);
    press('Play');
    expect(sound().paused).toBe(false);
    toggleMotionOnly();
    expect(sound().paused).toBe(true);
    expect(button('Play')).not.toBeNull();
    expect(time()).toBe(label(shortStop(line.beatId), SHORT_SECONDS));
    toggleMotionOnly();
    expect(time()).toBe(label(stopTime(line), voice.durationSeconds));
    expect(sound().currentTime).toBe(stopTime(line));
    expect(sound().paused).toBe(true);
  });

  it('hides the timing and sound switches, which return with their value', () => {
    show(VOICED, SOUND);
    press('Sound');
    toggleMotionOnly();
    expect(screen.queryByRole('group', { name: 'Timing' })).toBeNull();
    expect(button('Sound')).toBeNull();
    expect(screen.queryByTestId('story-sound')).not.toBeNull();
    toggleMotionOnly();
    expect(button('My voice')?.getAttribute('aria-pressed')).toBe('true');
    expect(button('Sound')?.getAttribute('aria-pressed')).toBe('false');
    press('Sound');
  });

  it('returns to estimated time when that was chosen before', () => {
    show(VOICED, SOUND);
    press('Estimated');
    toggleMotionOnly();
    toggleMotionOnly();
    expect(button('Estimated')?.getAttribute('aria-pressed')).toBe('true');
    expect(time()).toContain(`/ ${estimated.durationSeconds.toFixed(1)}s`);
  });

  it('keeps the caption band empty, and the captions return as they were', () => {
    show(VOICED, SOUND);
    expect(screen.queryByTestId('speech')).not.toBeNull();
    toggleMotionOnly();
    expect(screen.getByTestId('speech').textContent).toBe('');
    expect(checkbox('Captions').disabled).toBe(true);
    expect(checkbox('Captions').checked).toBe(true);
    toggleMotionOnly();
    expect(screen.queryByTestId('speech')).not.toBeNull();
    expect(checkbox('Captions').disabled).toBe(false);
  });

  it('steps to the next key snapshot and rests there', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    show(PLAIN);
    toggleMotionOnly();
    goTo(stopTime(short.stops[1]));
    press('Next key snapshot');
    act(() => void vi.advanceTimersByTime((SHORT_SECONDS + 1) * 1000));
    expect(button('Play')).not.toBeNull();
    expect(Number(slider().value)).toBeCloseTo(stopTime(short.stops[2]), 2);
  });

  it('opens the next viewer with the last choice, and leaves other open viewers as they are', () => {
    const first = within(show(PLAIN).container);
    const other = within(show(PLAIN).container);
    fireEvent.click(first.getByRole('checkbox', { name: 'Motion only' }));
    expect(other.getByRole<HTMLInputElement>('checkbox', { name: 'Motion only' }).checked).toBe(false);
    cleanup();
    show(VOICED, SOUND);
    expect(checkbox('Motion only').checked).toBe(true);
    expect(time()).toContain(`/ ${SHORT_SECONDS.toFixed(1)}s`);
    toggleMotionOnly();
    expect(time()).toContain(`/ ${voice.durationSeconds.toFixed(1)}s`);
  });
});
