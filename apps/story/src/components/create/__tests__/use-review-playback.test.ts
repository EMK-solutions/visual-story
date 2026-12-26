// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Project } from '@visual-flow/story-core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY_FRAME_STAY_SECONDS } from '../review-config';
import { moveStart, reviewStops } from '../review-time';
import { resetReviewChoices } from '../use-review-choices';
import { useReviewPlayback } from '../use-review-playback';
import { PARCEL_PROJECT } from './parcel-versions';

const maps = vi.hoisted(() => ({ status: 'ready' as 'ready' | 'loading' }));
vi.mock('../../use-map-outlines', () => ({ useMapOutlines: () => ({ status: maps.status, retry: () => {} }) }));

const PROJECT = PARCEL_PROJECT as Project;
const STOPS = reviewStops(PROJECT);
const [p1, p2, p3, p4] = STOPS as [(typeof STOPS)[number], (typeof STOPS)[number], (typeof STOPS)[number], (typeof STOPS)[number]];
const between = (from: typeof p1, to: typeof p1) => (from.endSeconds + to.startSeconds) / 2;

beforeEach(() => {
  resetReviewChoices();
  maps.status = 'ready';
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** With `isAutomatic`, *Play* turns to *Motion only*; else the author chose *Stills* before. */
function start({ isAutomatic = false } = {}) {
  const hook = renderHook(() => useReviewPlayback(PROJECT));
  const now = () => hook.result.current;
  const pass = (seconds: number) => act(() => void vi.advanceTimersByTime(Math.round(seconds * 1000)));
  /** Lets the story play until the given time. */
  const passTo = (seconds: number) => pass(seconds - now().timeSeconds);
  const call = (run: () => void) => act(run);
  if (!isAutomatic) call(() => now().setPlayAs('stills'));
  return { now, pass, passTo, call };
}

describe('useReviewPlayback', () => {
  it('opens still on the first frame', () => {
    const { now } = start();
    expect(now()).toMatchObject({ status: 'still', frameId: 'p1', timeSeconds: p1.stillSeconds, isReady: true });
    expect(now().stops).toEqual(STOPS);
  });

  it('plays through, rests at the end on the last frame, and then plays from the start', () => {
    const { now, pass, call } = start();
    call(() => now().toggle());
    expect(now().status).toBe('playing');
    pass(now().durationSeconds + 1);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p4', timeSeconds: now().durationSeconds });
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p1', timeSeconds: 0 });
  });

  it('pauses in a hold where it is', () => {
    const { now, pass, call } = start();
    call(() => now().toggle());
    pass(1);
    const time = now().timeSeconds;
    call(() => now().toggle());
    pass(1);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p1', timeSeconds: time });
  });

  it.each([
    ['first', p1, p2],
    ['last', p3, p4],
  ])('finishes the %s simulated move on a pause, showing the frame it leads to', (_, from, to) => {
    const { now, pass, passTo, call } = start();
    call(() => now().setPlayAs('speech'));
    call(() => now().pick(from.frameId));
    call(() => now().toggle());
    passTo(between(from, to));
    expect(now().frameId).toBe(from.frameId);
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'moving', frameId: to.frameId });
    pass(5);
    expect(now()).toMatchObject({ status: 'still', frameId: to.frameId, timeSeconds: to.stillSeconds });
  });

  it('plays on past the frame of a move when Play is pressed during it', () => {
    const { now, pass, passTo, call } = start();
    call(() => now().toggle());
    passTo(between(p1, p2));
    call(() => now().toggle());
    call(() => now().toggle());
    expect(now().status).toBe('playing');
    pass(p3.startSeconds - now().timeSeconds + 0.5);
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p3' });
  });

  it('steps from a still, and rests at both ends', () => {
    const { now, call } = start();
    call(() => now().step(-1));
    expect(now()).toMatchObject({ frameId: 'p1', timeSeconds: p1.stillSeconds });
    call(() => now().step(1));
    expect(now()).toMatchObject({ frameId: 'p2', timeSeconds: p2.stillSeconds, status: 'still' });
    call(() => now().pick('p4'));
    call(() => now().step(1));
    expect(now()).toMatchObject({ frameId: 'p4', timeSeconds: p4.stillSeconds });
  });

  it.each([
    [1, 'p3'],
    [-1, 'p2'],
  ] as const)('steps by %i in a move while playing', (by, frameId) => {
    const { now, passTo, call } = start();
    call(() => now().pick('p2'));
    call(() => now().toggle());
    passTo(between(p2, p3));
    call(() => now().step(by));
    expect(now()).toMatchObject({ status: 'still', frameId });
  });

  it.each([
    [1, 'p3', 'moving'],
    [-1, 'p1', 'still'],
  ] as const)('steps by %i while moving, from the frame the move leads to', (by, frameId, status) => {
    const { now, passTo, call } = start();
    call(() => now().setPlayAs('speech'));
    call(() => now().toggle());
    passTo(between(p1, p2));
    call(() => now().toggle());
    call(() => now().step(by));
    expect(now()).toMatchObject({ status, frameId });
  });

  it('picks a frame while playing, and ignores an unknown id', () => {
    const { now, pass, call } = start();
    call(() => now().toggle());
    call(() => now().pick('p3'));
    pass(1);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p3', timeSeconds: p3.stillSeconds });
    call(() => now().pick('nothing'));
    expect(now()).toMatchObject({ frameId: 'p3', timeSeconds: p3.stillSeconds });
  });

  it('plays the move into the frame shown, from the hold before, and rests on it', () => {
    const { now, pass, call } = start();
    call(() => now().pick('p3'));
    call(() => now().playMove());
    expect(now()).toMatchObject({ status: 'moving', frameId: 'p3', timeSeconds: moveStart(STOPS, 2) });
    expect(now().timeSeconds).toBeLessThan(p2.endSeconds);
    pass(0.2);
    expect(now()).toMatchObject({ status: 'moving', frameId: 'p3' });
    pass(5);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p3', timeSeconds: p3.stillSeconds });
  });

  it('has no move to play on the first frame', () => {
    const { now, call } = start();
    call(() => now().playMove());
    expect(now()).toMatchObject({ status: 'still', frameId: 'p1', timeSeconds: p1.stillSeconds });
  });

  it('plays nothing while the maps load', () => {
    maps.status = 'loading';
    const { now, call } = start();
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'still', isReady: false });
    call(() => now().pick('p2'));
    call(() => now().playMove());
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2', timeSeconds: p2.stillSeconds });
  });

  it('keeps its four functions while the time runs', () => {
    const { now, pass, call } = start();
    const { pick, step, toggle, playMove } = now();
    call(() => now().toggle());
    pass(1);
    expect(now().timeSeconds).toBeGreaterThan(p1.stillSeconds);
    expect([now().pick, now().step, now().toggle, now().playMove]).toEqual([pick, step, toggle, playMove]);
  });
});

describe('useReviewPlayback without simulated moves', () => {
  it('draws the still of the frame shown in the time of the story, also between two frames', () => {
    const { now, passTo, call } = start();
    call(() => now().toggle());
    passTo(between(p1, p2));
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p1', stageSeconds: p1.stillSeconds, isWhole: true });
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'still', frameId: 'p1', timeSeconds: p1.stillSeconds });
  });

  it('still simulates the one move that is asked for', () => {
    const { now, pass, call } = start();
    call(() => now().pick('p3'));
    call(() => now().playMove());
    pass(0.6);
    expect(now()).toMatchObject({ status: 'moving', isWhole: false });
    expect(now().stageSeconds).toBe(now().timeSeconds);
  });
});

describe('the controls of useReviewPlayback', () => {
  it('plays the move on a step forward once moves are simulated', () => {
    const { now, pass, call } = start();
    call(() => now().setPlayAs('speech'));
    call(() => now().step(1));
    expect(now()).toMatchObject({ status: 'moving', frameId: 'p2' });
    pass(5);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2', timeSeconds: p2.stillSeconds });
  });

  it('goes one frame on with Play all off, and from the last one back to the first', () => {
    const { now, call } = start();
    call(() => now().setPlayAll(false));
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2' });
    call(() => now().pick('p4'));
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'still', frameId: 'p1' });
  });

  it('settles on the frame shown when the slider is let go, and does nothing without a slider held', () => {
    const { now, call } = start();
    call(() => now().scrub(p3.startSeconds + 1));
    expect(now()).toMatchObject({ status: 'scrubbing', frameId: 'p3', timeSeconds: p3.startSeconds + 1 });
    call(() => now().settle());
    expect(now()).toMatchObject({ status: 'still', frameId: 'p3', timeSeconds: p3.stillSeconds });
    call(() => now().toggle());
    call(() => now().settle());
    expect(now().status).toBe('playing');
  });

  it('plays only the scene covered, again from its start, and a step can leave it', () => {
    const { now, pass, call } = start();
    call(() => now().setScope('scene'));
    call(() => now().toggle());
    pass(60);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2', timeSeconds: p2.endSeconds });
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p1', timeSeconds: 0 });
    call(() => now().pick('p2'));
    call(() => now().step(1));
    expect(now()).toMatchObject({ frameId: 'p3', range: { startSeconds: p3.startSeconds, firstStop: 2, lastStop: 3 } });
    call(() => now().restart());
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p3', timeSeconds: p3.startSeconds });
  });

  it('covers the scene of the frame shown, also after playback went on to it', () => {
    const { now, passTo, call } = start();
    call(() => now().toggle());
    passTo(p3.startSeconds + 0.5);
    call(() => now().setScope('scene'));
    expect(now()).toMatchObject({ status: 'still', frameId: 'p3', range: { firstStop: 2, lastStop: 3 } });
  });

  it('keeps the frame when another way to play changes its time', () => {
    const { now, call } = start();
    call(() => now().setPlayAs('speech'));
    call(() => now().pick('p3'));
    call(() => now().setPlayAs('motion'));
    expect(now().durationSeconds).toBeLessThan(STOPS.at(-1)!.endSeconds);
    const short = now().stops[2]!;
    expect(short.stillSeconds).toBeLessThan(p3.stillSeconds);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p3', timeSeconds: short.stillSeconds });
    call(() => now().setPlayAs('stills'));
    expect(now()).toMatchObject({ frameId: 'p3', timeSeconds: p3.stillSeconds });
    call(() => now().setPlayAs('speech'));
    expect(now()).toMatchObject({ frameId: 'p3', timeSeconds: p3.stillSeconds });
  });

  it('opens the next version with the same choices', () => {
    const { now, call } = start();
    call(() => now().setScope('near'));
    call(() => now().setCaptions(false));
    cleanup();
    expect(start({ isAutomatic: true }).now().choices).toEqual({ playAs: 'stills', isPlayAsChosen: true, isPlayAll: true, hasCaptions: false, scope: 'near' });
  });
});

describe('Play on a storyboard without an animation', () => {
  const MOTION = { playAs: 'motion', isPlayAsChosen: false };

  it('turns to Motion only, from the frame shown', () => {
    const { now, pass, call } = start({ isAutomatic: true });
    call(() => now().pick('p2'));
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p2', choices: MOTION });
    pass(60);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p4', timeSeconds: now().durationSeconds });
  });

  it('keeps each frame for the seconds set', () => {
    const { now, call } = start({ isAutomatic: true });
    call(() => now().toggle());
    for (const { startSeconds, endSeconds } of now().stops) expect(endSeconds - startSeconds).toBeGreaterThanOrEqual(KEY_FRAME_STAY_SECONDS);
  });

  it('does so on Restart too, and in the scene covered', () => {
    const { now, pass, call } = start({ isAutomatic: true });
    call(() => now().pick('p4'));
    call(() => now().setScope('scene'));
    call(() => now().restart());
    expect(now()).toMatchObject({ status: 'playing', frameId: 'p3', choices: MOTION });
    pass(60);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p4' });
  });

  it('plays one move with Play all off', () => {
    const { now, pass, call } = start({ isAutomatic: true });
    call(() => now().setPlayAll(false));
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'moving', frameId: 'p2', choices: MOTION });
    pass(5);
    expect(now()).toMatchObject({ status: 'still', frameId: 'p2' });
  });

  it('leaves alone what the author chose, and does nothing on a pause or a step', () => {
    const { now, call } = start({ isAutomatic: true });
    call(() => now().step(1));
    expect(now().choices.playAs).toBe('stills');
    call(() => now().toggle());
    call(() => now().setPlayAs('speech'));
    call(() => now().toggle());
    expect(now()).toMatchObject({ status: 'playing', choices: { playAs: 'speech' } });
  });
});

describe('useReviewPlayback for a draft with reveals', () => {
  const GENETICS = JSON.parse(readFileSync(path.join(__dirname, '../../../../frame-areas/fa-genetics.project.json'), 'utf8')) as Project;
  const stops = reviewStops(GENETICS);
  const revealed = stops.findIndex((stop, index) => index > 0 && stop.stepHolds !== undefined);

  function open() {
    const hook = renderHook(() => useReviewPlayback(GENETICS, undefined, null, true));
    const now = () => hook.result.current;
    const pass = (seconds: number) => act(() => void vi.advanceTimersByTime(Math.round(seconds * 1000)));
    return { now, pass, call: (run: () => void) => act(run) };
  }

  it('opens on the whole first frame, and plays its own times from its first step to the end', () => {
    const { now, pass, call } = open();
    expect(now()).toMatchObject({ timeSeconds: stops[0]?.stillSeconds, frameId: stops[0]?.frameId });
    call(() => now().toggle());
    expect(now().timeSeconds).toBe(0);
    pass(now().durationSeconds + 1);
    expect(now()).toMatchObject({ status: 'still', timeSeconds: now().durationSeconds, frameId: stops.at(-1)?.frameId });
    expect(now().choices.playAs).toBe('speech');
  });

  it('pauses on a step, which belongs to the frame it leads to', () => {
    const { now, pass, call } = open();
    const step = stops[revealed]?.stepHolds?.[0];
    if (!step) throw new Error('The story has a later frame with steps');
    call(() => now().toggle());
    pass((step.startSeconds + step.endSeconds) / 2 - now().timeSeconds);
    const time = now().timeSeconds;
    call(() => now().toggle());
    pass(2);
    expect(now()).toMatchObject({ status: 'still', timeSeconds: time, frameId: stops[revealed]?.frameId });
  });
});
