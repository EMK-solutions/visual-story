// @vitest-environment jsdom
import { motionOnly, type Project } from '@visual-flow/story-core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY_FRAME_STAY_SECONDS } from '../review-config';
import { reviewStops, type ReviewStop } from '../review-time';
import { resetReviewChoices } from '../use-review-choices';
import { useReviewPlayback } from '../use-review-playback';
import { PARCEL_PROJECT } from './parcel-versions';
import { VOICED_PARCEL, withShortHold } from './voiced-parcel';

vi.mock('../../use-map-outlines', () => ({ useMapOutlines: () => ({ status: 'ready', retry: () => {} }) }));

const PROJECT = PARCEL_PROJECT as Project;
type VoicedStop = Required<ReviewStop>;
type FourStops = [VoicedStop, VoicedStop, VoicedStop, VoicedStop];
const [p1, p2, p3, p4] = reviewStops(VOICED_PARCEL) as FourStops;
const END = VOICED_PARCEL.voice?.durationSeconds ?? 0;

/** Stands in for the audio element: while it plays, its time is the (fake) time that passes. */
class FakeSound extends EventTarget {
  paused = true;
  /** Every time it was given. */
  readonly given: number[] = [];
  private time = 0;
  private since = 0;
  constructor(readonly duration: number) {
    super();
  }
  get currentTime(): number {
    return this.paused ? this.time : Math.min(this.duration, this.time + (performance.now() - this.since) / 1000);
  }
  set currentTime(seconds: number) {
    this.given.push(seconds);
    this.time = seconds;
    this.since = performance.now();
  }
  get ended(): boolean {
    return this.currentTime >= this.duration;
  }
  play(): Promise<void> {
    this.since = performance.now();
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.time = this.currentTime;
    this.paused = true;
  }
}

interface Setup {
  voiced?: Project;
  hasSound?: boolean;
  isReady?: boolean;
  frameId?: string;
}

beforeEach(() => {
  resetReviewChoices();
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function start({ voiced = VOICED_PARCEL, hasSound = true, isReady = true, frameId }: Setup = {}) {
  const sound = new FakeSound(voiced.voice?.durationSeconds ?? 0);
  const media = hasSound ? (sound as unknown as HTMLMediaElement) : null;
  const hook = renderHook((props: { isReady: boolean }) => useReviewPlayback(PROJECT, frameId, { project: voiced, media, isReady: props.isReady }), { initialProps: { isReady } });
  const now = () => hook.result.current;
  const pass = (seconds: number) => act(() => void vi.advanceTimersByTime(Math.round(seconds * 1000)));
  const passTo = (seconds: number) => pass(seconds - now().timeSeconds);
  const call = (run: () => void) => act(run);
  return { now, pass, passTo, call, sound, setReady: (value: boolean) => hook.rerender({ isReady: value }) };
}

/** Rests silently on the still of a frame. */
const resting = (stop: VoicedStop) => ({ status: 'still', frameId: stop.frameId, timeSeconds: stop.stillSeconds, isWhole: true });

describe('useReviewPlayback with a voice', () => {
  it('opens on With voice and rests on the frame', () => {
    const { now, sound } = start({ frameId: 'p3' });
    expect(now()).toMatchObject({ ...resting(p3), hasVoice: true, project: VOICED_PARCEL, durationSeconds: END, choices: { playAs: 'voice', isPlayAsChosen: false } });
    expect(sound).toMatchObject({ paused: true, currentTime: p3.stillSeconds });
  });

  it('plays from the first word of the frame to the end, on the time of the sound', () => {
    const { now, pass, call, sound } = start();
    call(() => now().pick('p2'));
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p2', timeSeconds: p2.enterSeconds, choices: { playAs: 'voice' } });
    expect(sound).toMatchObject({ paused: false, currentTime: p2.enterSeconds });
    pass(1);
    expect(now().timeSeconds).toBeGreaterThan(p2.enterSeconds + 0.9);
    // The sound jumps: the pictures follow it.
    sound.currentTime = p3.startSeconds + 0.5;
    pass(0.1);
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p3' });
    expect(now().timeSeconds).toBeGreaterThan(p3.startSeconds + 0.5);
    pass(60);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p4', timeSeconds: END });
    expect(sound.paused).toBe(true);
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p1', timeSeconds: 0 });
    expect(sound).toMatchObject({ paused: false, currentTime: 0 });
  });

  it('pauses where the picture stands, and goes on from there', () => {
    const { now, pass, passTo, call, sound } = start();
    call(() => now().toggle());
    passTo(p2.startSeconds + 1);
    const { timeSeconds } = now();
    call(() => now().toggle());
    pass(1);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2', timeSeconds });
    expect(sound).toMatchObject({ paused: true, currentTime: timeSeconds });
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', timeSeconds });
  });

  it('pauses in a move at once, on the frame that was coming, and says its line again', () => {
    const { now, passTo, call, sound } = start();
    call(() => now().toggle());
    passTo((p3.enterSeconds + p3.startSeconds) / 2);
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p3', isWhole: false });
    call(() => now().toggle());
    expect(now()).toMatchObject(resting(p3));
    expect(sound).toMatchObject({ paused: true, currentTime: p3.stillSeconds });
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', timeSeconds: p3.enterSeconds });
  });

  it('rests on the frame that was coming when a key of the keyboard stops the sound in a move', () => {
    const { now, passTo, call, sound } = start();
    const stopOutside = () => call(() => {
      sound.pause();
      sound.dispatchEvent(new Event('pause'));
    });
    call(() => now().toggle());
    passTo((p3.enterSeconds + p3.startSeconds) / 2);
    stopOutside();
    expect(now()).toMatchObject(resting(p3));
    call(() => now().pick('p2'));
    call(() => now().toggle());
    passTo(p2.startSeconds + 1);
    const { timeSeconds } = now();
    stopOutside();
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2' });
    expect(now().timeSeconds).toBeCloseTo(timeSeconds, 1);
  });

  it('forgets the frame of Play this move once the move has ended', () => {
    const { now, pass, call, sound } = start({ frameId: 'p2' });
    call(() => now().playMove());
    pass(30);
    expect(now()).toMatchObject(resting(p2));
    call(() => {
      void sound.play();
      sound.dispatchEvent(new Event('play'));
    });
    expect(now().status).toBe('playing');
    pass(p3.startSeconds + 0.5 - now().timeSeconds);
    expect(now().frameId).toBe('p3');
  });

  it('rests silently on a pick, on both steps and when the slider is let go', () => {
    const { now, passTo, call, sound } = start();
    const isSilentOn = (stop: VoicedStop) => {
      expect(now()).toMatchObject(resting(stop));
      expect(sound).toMatchObject({ paused: true, currentTime: stop.stillSeconds });
    };
    const inMove = () => {
      call(() => now().pick('p1'));
      call(() => now().toggle());
      passTo((p2.enterSeconds + p2.startSeconds) / 2);
      expect(now()).toMatchObject({ status: 'playing', frameId: 'p2' });
    };
    call(() => now().step(1));
    isSilentOn(p2);
    inMove();
    call(() => now().step(1));
    isSilentOn(p3);
    inMove();
    call(() => now().step(-1));
    isSilentOn(p1);
    inMove();
    call(() => now().pick('p4'));
    isSilentOn(p4);
    call(() => now().scrub(p3.enterSeconds + 0.1));
    expect(now()).toMatchObject({ status: 'scrubbing', frameId: 'p3' });
    call(() => now().settle());
    isSilentOn(p3);
  });

  it('says one frame after another with Play all off, and then rests on the first', () => {
    const { now, pass, call, sound } = start();
    call(() => now().setPlayAll(false));
    for (const [index, stop] of [p1, p2, p3, p4].entries()) {
      call(() => now().toggle());
      expect(now().status).toBe('playing');
      expect(sound.currentTime).toBe(index === 0 ? 0 : [p1, p2, p3][index - 1]?.restSeconds);
      pass(30);
      expect(now()).toMatchObject({ status: 'still', frameId: stop.frameId, timeSeconds: stop.restSeconds });
    }
    call(() => now().toggle());
    expect(now()).toMatchObject(resting(p1));
    expect(sound.paused).toBe(true);
  });

  it('plays the move of a frame with its words, up to its still', () => {
    const { now, pass, call, sound } = start({ frameId: 'p3' });
    call(() => now().playMove());
    expect(now()).toMatchObject({ status: 'moving', frameId: 'p3', timeSeconds: p3.enterSeconds });
    expect(sound.paused).toBe(false);
    pass(30);
    expect(now()).toMatchObject(resting(p3));
    expect(sound).toMatchObject({ paused: true, currentTime: p3.stillSeconds });
  });

  it('plays and restarts only the scene covered', () => {
    const { now, pass, call } = start({ frameId: 'p4' });
    call(() => now().setScope('scene'));
    call(() => now().restart());
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p3', timeSeconds: p3.enterSeconds });
    call(() => now().pick('p1'));
    call(() => now().toggle());
    pass(60);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2', timeSeconds: p2.restSeconds });
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', timeSeconds: 0 });
  });
});

describe('a frame with a voice that stands for 0.05 s', () => {
  const voiced = withShortHold(VOICED_PARCEL);
  const [, short, next] = reviewStops(voiced) as FourStops;

  it('is said once with Play all off, and again after a pick', () => {
    const { now, pass, call } = start({ voiced, frameId: 'p2' });
    call(() => now().setPlayAll(false));
    call(() => now().toggle());
    expect(now().timeSeconds).toBe(short.enterSeconds);
    pass(30);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2', timeSeconds: short.restSeconds });
    call(() => now().pick('p2'));
    call(() => now().toggle());
    expect(now().timeSeconds).toBe(short.enterSeconds);
    pass(30);
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', timeSeconds: short.restSeconds });
    pass(30);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p3', timeSeconds: next.restSeconds });
  });

  it.each([true, false])('starts its scene again as the last frame of it (Play all: %s)', (isPlayAll) => {
    const { now, pass, call } = start({ voiced, frameId: 'p2' });
    call(() => now().setScope('scene'));
    call(() => now().setPlayAll(isPlayAll));
    call(() => now().toggle());
    pass(30);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2', timeSeconds: short.restSeconds });
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: isPlayAll ? 'playing' : 'still', frameId: 'p1' });
  });
});

describe('other ways to play a version with a voice', () => {
  const plain = reviewStops(PROJECT);
  const motion = reviewStops(motionOnly(PROJECT, { keyStaySeconds: KEY_FRAME_STAY_SECONDS }));

  it.each([
    ['stills', plain],
    ['speech', plain],
    ['motion', motion],
  ] as const)('keeps the frame on the way to %s and back, with the sound paused', (playAs, stops) => {
    const { now, pass, passTo, call, sound } = start();
    call(() => now().toggle());
    passTo(p3.startSeconds + 0.5);
    call(() => now().setPlayAs(playAs));
    expect(now()).toMatchObject({ status: 'still', frameId: 'p3', timeSeconds: stops[2]?.stillSeconds, hasVoice: true, choices: { playAs } });
    expect(now().project.voice).toBeUndefined();
    call(() => now().toggle());
    pass(0.2);
    expect(now().status).toBe('playing');
    expect(sound.paused).toBe(true);
    call(() => now().setPlayAs('voice'));
    expect(now()).toMatchObject({ ...resting(p3), project: VOICED_PARCEL });
    expect(sound).toMatchObject({ paused: true, currentTime: p3.stillSeconds });
  });

  it('plays silently on the times of the voice when the sound will not come', () => {
    const { now, pass, call } = start({ hasSound: false, frameId: 'p2' });
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', timeSeconds: p2.enterSeconds });
    pass(60);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p4', timeSeconds: END });
  });

  it('plays nothing while the sound loads, but shows other frames', () => {
    const { now, call, sound, setReady } = start({ isReady: false });
    call(() => now().toggle());
    call(() => now().restart());
    expect(now()).toMatchObject({ ...resting(p1), isReady: false });
    expect(sound.paused).toBe(true);
    call(() => now().step(1));
    expect(now()).toMatchObject(resting(p2));
    call(() => now().setPlayAs('speech'));
    expect(now().isReady).toBe(true);
    call(() => now().setPlayAs('voice'));
    setReady(true);
    call(() => now().toggle());
    expect(now().status).toBe('playing');
  });

  it('rests on the frame shown when the sound is asked for again', () => {
    const { now, passTo, call, setReady } = start({ hasSound: false });
    call(() => now().toggle());
    passTo((p2.enterSeconds + p2.startSeconds) / 2);
    setReady(false);
    expect(now()).toMatchObject(resting(p2));
  });

  it('keeps what the author chose for the next version', () => {
    const first = start();
    first.call(() => first.now().setPlayAs('motion'));
    cleanup();
    expect(start().now().choices).toMatchObject({ playAs: 'motion', isPlayAsChosen: true });
  });

  it('plays a version without a voice with the speech timing when With voice was chosen', () => {
    const first = start();
    first.call(() => first.now().setPlayAs('voice'));
    cleanup();
    const { result } = renderHook(() => useReviewPlayback(PROJECT));
    expect(result.current).toMatchObject({ hasVoice: false, choices: { playAs: 'speech' }, timeSeconds: plain[0]?.stillSeconds });
    act(() => result.current.toggle());
    expect(result.current.choices.playAs).toBe('speech');
    cleanup();
    expect(start().now().choices.playAs).toBe('voice');
  });

  it('does not play a version without a voice in another way because one before had a voice', () => {
    const first = start();
    first.call(() => first.now().toggle());
    cleanup();
    const { result } = renderHook(() => useReviewPlayback(PROJECT));
    expect(result.current.choices).toMatchObject({ playAs: 'stills', isPlayAsChosen: false });
  });
});
