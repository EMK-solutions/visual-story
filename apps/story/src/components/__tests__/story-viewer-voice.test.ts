// @vitest-environment jsdom
import { stillTime, stopTime, storylineOutline, withoutVoice, type Project } from '@visual-flow/story-core';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryViewer } from '../StoryViewer';
import { voiceDemo } from '../voice-demos';

const VOICED = voiceDemo('voice-clean-read');
const voice = storylineOutline(VOICED);
const estimated = storylineOutline(withoutVoice(VOICED));
const SOUND = 'blob:recording';

const show = (project: Project, soundUrl?: string | null, voiceLabel?: string) => render(createElement(StoryViewer, { project, soundUrl, voiceLabel }));
const button = (name: string) => screen.queryByRole('button', { name });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const switchPlayAll = () => fireEvent.click(screen.getByRole('switch', { name: 'Play all' }));
const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Time' });
const goTo = (seconds: number) => fireEvent.change(slider(), { target: { value: String(seconds) } });
const time = () => screen.getByTestId('time').textContent;
const label = (seconds: number, total: number) => `${seconds.toFixed(1)}s / ${total.toFixed(1)}s`;
const sound = () => screen.getByTestId<HTMLAudioElement>('story-sound');
/** The recording plays up to this time. */
const playOn = (seconds: number) => {
  sound().currentTime = seconds;
  act(() => void sound().dispatchEvent(new Event('timeupdate')));
};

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
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the timing switch', () => {
  it('is not there without a voice, also when a sound is given', () => {
    show(withoutVoice(VOICED), SOUND);
    expect(button('Estimated')).toBeNull();
    expect(button('Sound')).toBeNull();
    expect(screen.queryByTestId('story-sound')).toBeNull();
  });

  it('starts on the voice, and says when it cannot be heard', () => {
    show(VOICED);
    expect(button('Voice (no sound)')?.getAttribute('aria-pressed')).toBe('true');
    expect(button('Estimated')?.getAttribute('aria-pressed')).toBe('false');
    expect(time()).toBe(label(0, voice.durationSeconds));
    cleanup();
    show(VOICED, SOUND);
    expect(button('My voice')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('names the voice by the label it is given, "My voice" by default', () => {
    show(VOICED, SOUND, 'Generated voice');
    expect(button('Generated voice')?.getAttribute('aria-pressed')).toBe('true');
    expect(button('My voice')).toBeNull();
    cleanup();
    show(VOICED, null, 'Generated voice');
    expect(button('Voice (no sound)')).not.toBeNull();
  });

  it('pauses and keeps the picture, both ways', () => {
    show(VOICED, SOUND);
    const line = voice.stops[5];
    goTo(line.startSeconds + 0.2);
    press('Play');
    expect(sound().paused).toBe(false);
    press('Estimated');
    const same = estimated.stops.find((stop) => stop.beatId === line.beatId)!;
    expect(sound().paused).toBe(true);
    expect(button('Play')).not.toBeNull();
    expect(time()).toBe(label(stopTime(same), estimated.durationSeconds));
    press('My voice');
    expect(time()).toBe(label(stopTime(line), voice.durationSeconds));
    expect(sound().currentTime).toBe(stopTime(line));
  });

  it('plays estimated time without the recording', () => {
    show(VOICED, SOUND);
    press('Estimated');
    press('Play');
    expect(button('Pause')).not.toBeNull();
    expect(sound().paused).toBe(true);
  });
});

describe('a story with its recording', () => {
  it('opens with Play all on, so Play does not stop at the first line', () => {
    show(VOICED, SOUND);
    expect(screen.getByRole<HTMLInputElement>('switch', { name: 'Play all' }).checked).toBe(true);
    press('Play');
    const end = stopTime(voice.stops[0]);
    playOn(end + 0.02);
    expect(sound().paused).toBe(false);
    press('Pause');
    switchPlayAll();
    goTo(0);
    press('Play');
    playOn(end + 0.02);
    expect(sound().paused).toBe(true);
  });

  it('steps from the end of a line to the end of the next', () => {
    show(VOICED, SOUND);
    press('Next key snapshot');
    expect(sound().paused).toBe(false);
    const end = stopTime(voice.stops[0]);
    playOn(end - 0.1);
    expect(sound().paused).toBe(false);
    playOn(end + 0.02);
    expect(sound().paused).toBe(true);
    expect(sound().currentTime).toBe(end);
    expect(Number(slider().value)).toBeCloseTo(end, 2);
  });

  it('starts again at 0', () => {
    show(VOICED, SOUND);
    goTo(12);
    press('Restart');
    expect(sound().currentTime).toBe(0);
    expect(sound().paused).toBe(false);
    switchPlayAll();
    goTo(12);
    press('Restart');
    expect(time()).toBe(label(0, voice.durationSeconds));
    expect(sound().paused).toBe(true);
  });

  it('goes back line by line, and from the first line to the start', () => {
    show(VOICED, SOUND);
    goTo(voice.stops[1].restSeconds ?? 0);
    press('Previous key snapshot');
    expect(sound().currentTime).toBe(voice.stops[0].restSeconds);
    press('Previous key snapshot');
    expect(sound().currentTime).toBe(0);
  });

  it('jumps to the end of a line, and to its first word when the whole story plays', () => {
    show(VOICED, SOUND);
    const third = screen.getAllByTestId('storyline-stop')[2];
    fireEvent.click(third);
    expect(sound().currentTime).toBe(voice.stops[2].enterSeconds);
    switchPlayAll();
    fireEvent.click(third);
    expect(sound().currentTime).toBe(voice.stops[2].restSeconds);
  });
});

describe('a picture that stays, on estimated time', () => {
  const STAYS = withoutVoice(voiceDemo('voice-across-scenes'));
  const outline = storylineOutline(STAYS);

  it('opens at its start, and the first step moves on at once', () => {
    show(STAYS);
    expect(time()).toBe(label(stillTime(outline.stops[0]), outline.durationSeconds));
    press('Next key snapshot');
    expect(time()).toBe(label(stopTime(outline.stops[0]), outline.durationSeconds));
    expect(button('Pause')).not.toBeNull();
  });

  it('plays from its start with Play all on', () => {
    show(STAYS);
    press('Play');
    expect(Number(slider().value)).toBeLessThan(1);
  });
});

describe('the sound switch', () => {
  it('is there only when the voice can be heard', () => {
    show(VOICED);
    expect(button('Sound')).toBeNull();
    cleanup();
    show(VOICED, SOUND);
    expect(button('Sound')?.getAttribute('aria-pressed')).toBe('true');
    press('Estimated');
    expect(button('Sound')).toBeNull();
  });

  it('turns only the sound off, and keeps the choice for the next story', () => {
    show(VOICED, SOUND);
    press('Play');
    playOn(7);
    const before = { time: time(), caption: screen.getByTestId('speech').innerHTML };
    const seeks = vi.spyOn(sound(), 'currentTime', 'set');
    expect(sound().muted).toBe(false);
    press('Sound');
    expect(sound().muted).toBe(true);
    expect(sound().paused).toBe(false);
    expect(seeks).not.toHaveBeenCalled();
    expect({ time: time(), caption: screen.getByTestId('speech').innerHTML }).toEqual(before);
    expect(button('Pause')).not.toBeNull();

    cleanup();
    show(VOICED, SOUND);
    expect(sound().muted).toBe(true);
    press('Sound');
    expect(sound().muted).toBe(false);
  });
});
