// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SelectionTarget } from '../selection';
import { useSelection } from '../use-selection';
import { areaRef, elementRef, stepsParts } from './steps-parts';

type FrameId = 'k1' | 'k2' | 'k3';
const PARTS = { k1: stepsParts('k1'), k2: stepsParts('k2'), k3: stepsParts('k3') };
const part = (ref: ReturnType<typeof elementRef>): SelectionTarget => ({ kind: 'part', part: ref });

afterEach(cleanup);

function start() {
  const onSelect = vi.fn();
  const hook = renderHook(
    ({ isStill }: { isStill: boolean }) => {
      const [frameId, setFrameId] = useState<FrameId>('k2');
      const state = useSelection({ place: { frameId, sceneId: 'steps' }, parts: PARTS[frameId], isStill, openFrame: (id) => setFrameId(id as FrameId), onSelect });
      return { state, show: setFrameId };
    },
    { initialProps: { isStill: true } },
  );
  const now = () => hook.result.current.state;
  return {
    now,
    onSelect,
    select: (target: SelectionTarget | null) => act(() => now().select(target)),
    show: (frameId: FrameId) => act(() => hook.result.current.show(frameId)),
    play: (isPlaying: boolean) => hook.rerender({ isStill: !isPlaying }),
    goOut: () => {
      let isOut = false;
      act(() => {
        isOut = now().goOut();
      });
      return isOut;
    },
  };
}

describe('useSelection', () => {
  it('starts with the frame, which nobody chose', () => {
    const { now } = start();
    expect(now().selection).toEqual({ frameId: 'k2', sceneId: 'steps', target: { kind: 'frame' }, isChosen: false });
    expect(now().path).toEqual([]);
  });

  it('selects a part with its path, and tells the panel', () => {
    const { now, select, onSelect } = start();
    select(part(elementRef('brief--label')));
    expect(now().selection).toMatchObject({ target: part(elementRef('brief--label')), isChosen: true });
    expect(now().path.map(({ id }) => id)).toEqual(['rail', 'brief', 'brief--label']);
    expect(onSelect).toHaveBeenCalledTimes(1);
    select(null);
    expect(now().selection).toMatchObject({ target: { kind: 'frame' }, isChosen: false });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('keeps only the kind and id of a part', () => {
    const { now, select } = start();
    const rail = PARTS.k2.find(({ id }) => id === 'rail');
    if (rail) select({ kind: 'part', part: rail });
    expect(now().selection.target).toEqual(part(areaRef('rail')));
  });

  it('stays the same object for the same target again', () => {
    const { now, select } = start();
    select(part(elementRef('brief')));
    const before = now();
    select(part(elementRef('brief')));
    expect(now()).toBe(before);
  });

  it('goes out one level at a time, which is no choice for the panel', () => {
    const { now, select, goOut, onSelect } = start();
    select(part(elementRef('brief--label')));
    expect(goOut()).toBe(true);
    expect(now().selection.target).toEqual(part(elementRef('brief')));
    expect(goOut()).toBe(true);
    expect(now().selection.target).toEqual(part(areaRef('rail')));
    expect(goOut()).toBe(true);
    expect(now().selection.isChosen).toBe(false);
    expect(goOut()).toBe(false);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it.each([{ kind: 'frame' }, { kind: 'scene' }, { kind: 'story' }] as const)('goes from a chosen $kind to nothing', (target) => {
    const { now, select, goOut } = start();
    select(target);
    expect(now().selection).toMatchObject({ target, isChosen: true });
    expect(goOut()).toBe(true);
    expect(now().selection).toMatchObject({ target: { kind: 'frame' }, isChosen: false });
  });

  it('keeps the selection through play and pause on one frame, and does not go out while playing', () => {
    const { now, select, goOut, play } = start();
    select(part(elementRef('brief')));
    play(true);
    expect(goOut()).toBe(false);
    play(false);
    expect(now().selection.target).toEqual(part(elementRef('brief')));
  });

  it('ends with the frame, also when that frame comes back', () => {
    const { now, select, show } = start();
    select(part(elementRef('brief')));
    show('k3');
    expect(now().selection).toMatchObject({ frameId: 'k3', isChosen: false });
    show('k2');
    expect(now().selection).toMatchObject({ frameId: 'k2', isChosen: false });
  });

  it('selects on another frame, which it opens', () => {
    const { now, onSelect } = start();
    act(() => now().selectIn({ frameId: 'k3', sceneId: 'steps' }, part(elementRef('call'))));
    expect(now().selection).toEqual({ frameId: 'k3', sceneId: 'steps', target: part(elementRef('call')), isChosen: true });
    expect(now().path.map(({ id }) => id)).toEqual(['rail', 'call']);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('has no path for a part the frame does not have', () => {
    const { now, select, goOut } = start();
    select(part(elementRef('gone')));
    expect(now().path).toEqual([]);
    expect(goOut()).toBe(true);
    expect(now().selection.isChosen).toBe(false);
  });

  it('keeps its functions', () => {
    const { now, select, show, play } = start();
    const { select: first, selectIn, goOut } = now();
    select(part(elementRef('brief')));
    show('k3');
    play(true);
    expect([now().select, now().selectIn, now().goOut]).toEqual([first, selectIn, goOut]);
  });
});
