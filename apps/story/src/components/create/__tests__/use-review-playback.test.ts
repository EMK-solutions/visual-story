// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moveStart, reviewStops } from '../review-time';
import { useReviewPlayback } from '../use-review-playback';
import { PARCEL_PROJECT } from './parcel-versions';

const maps = vi.hoisted(() => ({ status: 'ready' as 'ready' | 'loading' }));
vi.mock('../../use-map-outlines', () => ({ useMapOutlines: () => ({ status: maps.status, retry: () => {} }) }));

const PROJECT = PARCEL_PROJECT as Project;
const STOPS = reviewStops(PROJECT);
const [p1, p2, p3, p4] = STOPS as [(typeof STOPS)[number], (typeof STOPS)[number], (typeof STOPS)[number], (typeof STOPS)[number]];
const between = (from: typeof p1, to: typeof p1) => (from.endSeconds + to.startSeconds) / 2;

beforeEach(() => {
  maps.status = 'ready';
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function start() {
  const hook = renderHook(() => useReviewPlayback(PROJECT));
  const now = () => hook.result.current;
  const pass = (seconds: number) => act(() => void vi.advanceTimersByTime(Math.round(seconds * 1000)));
  /** Lets the story play until the given time. */
  const passTo = (seconds: number) => pass(seconds - now().timeSeconds);
  const call = (run: () => void) => act(run);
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
  ])('finishes the %s move on a pause, showing the frame it leads to', (_, from, to) => {
    const { now, pass, passTo, call } = start();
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
    [1, 'p3'],
    [-1, 'p1'],
  ] as const)('steps by %i while moving, from the frame the move leads to', (by, frameId) => {
    const { now, passTo, call } = start();
    call(() => now().toggle());
    passTo(between(p1, p2));
    call(() => now().toggle());
    call(() => now().step(by));
    expect(now()).toMatchObject({ status: 'still', frameId });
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
