// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMediaPlayhead } from '../use-media-playhead';
import { useStoryClock } from '../use-story-clock';

/** Stands in for an audio element: the test moves its time. Events come when the test fires them, as late as in a browser. */
class FakeMedia extends EventTarget {
  paused = true;
  ended = false;
  duration = 10;
  refusal: Error | null = null;
  /** What the element makes of a time it is given. */
  round = (seconds: number): number => seconds;
  private time = 0;
  readonly listening = new Map<string, number>();

  get currentTime(): number {
    return this.time;
  }
  set currentTime(seconds: number) {
    this.time = this.round(seconds);
    this.ended = false;
  }
  readonly play = vi.fn((): Promise<void> => {
    if (this.refusal) return Promise.reject(this.refusal);
    this.paused = false;
    return Promise.resolve();
  });
  readonly pause = vi.fn(() => {
    this.paused = true;
  });

  override addEventListener(...args: Parameters<EventTarget['addEventListener']>): void {
    this.listening.set(args[0], (this.listening.get(args[0]) ?? 0) + 1);
    super.addEventListener(...args);
  }
  override removeEventListener(...args: Parameters<EventTarget['removeEventListener']>): void {
    this.listening.set(args[0], (this.listening.get(args[0]) ?? 0) - 1);
    super.removeEventListener(...args);
  }
  fire(name: string): void {
    act(() => void this.dispatchEvent(new Event(name)));
  }
  asElement(): HTMLMediaElement {
    return this as unknown as HTMLMediaElement;
  }
}

let frames: Map<number, FrameRequestCallback>;
let media: FakeMedia;

/** The element plays up to this time, and a frame is drawn. */
function playOn(seconds: number, element = media): void {
  element.currentTime = seconds;
  frame();
}
function frame(now = performance.now()): void {
  const waiting = [...frames.values()];
  frames.clear();
  act(() => waiting.forEach((callback) => callback(now)));
}

const setUp = (element: FakeMedia | null = media, duration = 10, start = 0) =>
  renderHook((props: { element: FakeMedia | null }) => useMediaPlayhead(props.element?.asElement() ?? null, duration, start), { initialProps: { element } });

beforeEach(() => {
  frames = new Map();
  let next = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    next += 1;
    frames.set(next, callback);
    return next;
  });
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => frames.delete(handle));
  media = new FakeMedia();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useMediaPlayhead', () => {
  it('starts paused at its start time, and follows the element while it plays', () => {
    const { result } = setUp(media, 10, 2);
    expect(result.current).toMatchObject({ timeSeconds: 2, playing: false });
    act(() => result.current.setPlaying(true));
    expect(media.currentTime).toBe(2);
    playOn(2.5);
    expect(result.current).toMatchObject({ timeSeconds: 2.5, playing: true });
    act(() => result.current.setPlaying((current) => !current));
    expect(result.current).toMatchObject({ timeSeconds: 2.5, playing: false });
    expect(media.paused).toBe(true);
  });

  it('plays to a time and stops exactly there, also when the element rounds', () => {
    const { result } = setUp();
    media.round = (seconds) => Math.round(seconds * 1000) / 1000;
    act(() => result.current.playTo(3.45678));
    playOn(3.4);
    expect(result.current.playing).toBe(true);
    playOn(3.48);
    expect(result.current).toMatchObject({ timeSeconds: 3.45678, playing: false });
    expect(media).toMatchObject({ paused: true, currentTime: 3.457 });
    // The next step starts from there, and never shows an earlier time.
    media.round = (seconds) => Math.floor(seconds * 1000) / 1000;
    media.currentTime = 3.45678;
    act(() => result.current.playTo(5));
    frame();
    expect(result.current).toMatchObject({ timeSeconds: 3.45678, playing: true });
  });

  it('stops without animation frames, as in a hidden tab', () => {
    const { result } = setUp();
    act(() => result.current.playTo(3));
    media.currentTime = 3.2;
    media.fire('timeupdate');
    expect(result.current).toMatchObject({ timeSeconds: 3, playing: false });
    expect(media.currentTime).toBe(3);
  });

  it('jumps while playing, goes on, and forgets where it should stop', () => {
    const { result } = setUp();
    act(() => result.current.playTo(3));
    act(() => result.current.setTimeSeconds(2));
    expect(media.currentTime).toBe(2);
    playOn(4);
    expect(result.current).toMatchObject({ timeSeconds: 4, playing: true });
  });

  it('moves and plays in one call', () => {
    const { result } = setUp();
    media.play.mockImplementationOnce(() => {
      expect(media.currentTime).toBe(6);
      media.paused = false;
      return Promise.resolve();
    });
    act(() => {
      result.current.setTimeSeconds(6);
      result.current.setPlaying(true);
    });
    expect(result.current).toMatchObject({ timeSeconds: 6, playing: true });
  });

  it('ends at the duration, with a longer and with a shorter sound', () => {
    const { result } = setUp();
    act(() => result.current.setPlaying(true));
    playOn(10.2);
    expect(result.current).toMatchObject({ timeSeconds: 10, playing: false });

    act(() => {
      result.current.setTimeSeconds(8);
      result.current.setPlaying(true);
    });
    media.currentTime = 9.8;
    media.ended = true;
    media.paused = true;
    media.fire('ended');
    expect(result.current).toMatchObject({ timeSeconds: 10, playing: false });
  });

  it('does not start a shorter sound again from its end', () => {
    media.duration = 9.8;
    const { result } = setUp();
    act(() => {
      result.current.setTimeSeconds(9.9);
      result.current.setPlaying(true);
    });
    expect(media.play).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ timeSeconds: 10, playing: false });
  });

  it('keeps the time asked for when a paused element says it has ended', () => {
    const { result } = setUp();
    act(() => result.current.setTimeSeconds(9.9));
    media.ended = true;
    media.fire('ended');
    expect(result.current).toMatchObject({ timeSeconds: 9.9, playing: false });
  });

  it('is not playing when the browser refuses', async () => {
    const { result } = setUp();
    media.refusal = new DOMException('Not allowed.', 'NotAllowedError');
    await act(async () => result.current.setPlaying(true));
    expect(result.current).toMatchObject({ timeSeconds: 0, playing: false });
  });

  it('plays on when an interrupted request answers late', async () => {
    const { result } = setUp();
    let interrupt: (error: Error) => void = () => undefined;
    media.play.mockImplementationOnce(() => {
      media.paused = false;
      return new Promise((_, reject) => (interrupt = reject));
    });
    act(() => result.current.setPlaying(true));
    act(() => result.current.setPlaying(false));
    act(() => result.current.setPlaying(true));
    await act(async () => interrupt(new DOMException('Interrupted.', 'AbortError')));
    expect(result.current.playing).toBe(true);
    expect(media.paused).toBe(false);
  });

  it('follows a pause and a start from outside, and then plays past the old stop', () => {
    const { result } = setUp();
    act(() => result.current.playTo(3));
    media.currentTime = 2;
    media.paused = true;
    media.fire('pause');
    expect(result.current).toMatchObject({ timeSeconds: 2, playing: false });
    media.paused = false;
    media.fire('play');
    expect(result.current.playing).toBe(true);
    playOn(4);
    expect(result.current).toMatchObject({ timeSeconds: 4, playing: true });
  });

  it('is not misled by events that come after it started again', () => {
    const { result } = setUp();
    act(() => result.current.setPlaying(true));
    act(() => result.current.setPlaying(false));
    act(() => result.current.playTo(3));
    media.fire('play');
    media.fire('pause');
    media.fire('play');
    expect(result.current.playing).toBe(true);
    playOn(3.1);
    expect(result.current).toMatchObject({ timeSeconds: 3, playing: false });
  });

  it('can move and play before the length of the sound is known', () => {
    media.duration = NaN;
    const { result } = setUp();
    act(() => result.current.setTimeSeconds(4));
    act(() => result.current.setPlaying(true));
    expect(media.currentTime).toBe(4);
    playOn(4.5);
    expect(result.current).toMatchObject({ timeSeconds: 4.5, playing: true });
  });

  it('can be moved, not played, without an element', () => {
    const { result } = setUp(null);
    act(() => result.current.setTimeSeconds(4));
    act(() => result.current.setPlaying(true));
    act(() => result.current.playTo(6));
    expect(result.current).toMatchObject({ timeSeconds: 4, playing: false });
  });

  it('pauses the old element when it gets another, and keeps the time', () => {
    const { result, rerender } = setUp();
    act(() => result.current.setPlaying(true));
    playOn(4);
    const other = new FakeMedia();
    rerender({ element: other });
    expect(media.paused).toBe(true);
    expect(result.current).toMatchObject({ timeSeconds: 4, playing: false });
    expect(other.currentTime).toBe(4);
  });

  it('leaves nothing behind when it goes away', () => {
    const { result, unmount } = setUp();
    act(() => result.current.setPlaying(true));
    expect(frames.size).toBe(1);
    unmount();
    expect(media.paused).toBe(true);
    expect(frames.size).toBe(0);
    expect([...media.listening.values()]).toEqual([0, 0, 0, 0]);
  });
});

describe('useStoryClock', () => {
  const clock = (element: FakeMedia | null) =>
    renderHook((props: { element: FakeMedia | null }) => useStoryClock(props.element?.asElement() ?? null, 10, 1), { initialProps: { element } });

  it('runs on passing time without a sound', () => {
    const { result } = clock(null);
    const start = performance.now();
    act(() => result.current.setPlaying(true));
    frame(start + 1000);
    expect(result.current.playing).toBe(true);
    expect(result.current.timeSeconds).toBeGreaterThan(1.5);
    expect(media.play).not.toHaveBeenCalled();
  });

  it('runs on the sound when there is one', () => {
    const { result } = clock(media);
    act(() => result.current.setPlaying(true));
    frame(performance.now() + 5000);
    expect(result.current).toMatchObject({ timeSeconds: 1, playing: true });
    playOn(3);
    expect(result.current.timeSeconds).toBe(3);
  });

  it('goes on from the same time, paused, when the sound comes later or goes away', () => {
    const { result, rerender } = clock(null);
    act(() => result.current.setPlaying(true));
    frame(performance.now() + 2000);
    const reached = result.current.timeSeconds;
    expect(reached).toBeGreaterThan(2);
    rerender({ element: media });
    expect(result.current).toMatchObject({ timeSeconds: reached, playing: false });
    expect(media.currentTime).toBe(reached);

    act(() => result.current.setPlaying(true));
    playOn(6);
    rerender({ element: null });
    expect(result.current).toMatchObject({ timeSeconds: 6, playing: false });
    expect(media.paused).toBe(true);
    expect(frames.size).toBe(0);
  });
});
