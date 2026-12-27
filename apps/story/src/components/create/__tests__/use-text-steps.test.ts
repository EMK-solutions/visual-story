// @vitest-environment jsdom
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import type { TextChange, TextStep } from '@visual-flow/story-core';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTextSteps, useUndoKeys } from '../use-text-steps';

const old: TextStep = { id: 'old', at: '2026-12-26T10:00:00.000Z', elementId: 'title', frameId: 'p1', change: { kind: 'italic', to: true } };
const size = (from: number, to: number): TextChange => ({ kind: 'size', from, to });
const BOLD: TextChange = { kind: 'weight', to: 'bold' };

function show(first: TextStep[] = [], canWrite = true) {
  return renderHook(() => {
    const [steps, setSteps] = useState<readonly TextStep[]>(first);
    const held = useTextSteps(steps, [], canWrite ? setSteps : null);
    useUndoKeys(held, true);
    return held;
  }).result;
}
const kinds = (steps: readonly TextStep[]) => steps.map(({ change }) => change.kind);

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T10:00:00.000Z') }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useTextSteps', () => {
  it('undoes and redoes step by step, quick presses on one control as one', () => {
    const held = show();
    act(() => void held.current.add('title', 'p1', size(40, 42)));
    act(() => void held.current.add('title', 'p1', size(42, 44)));
    act(() => void held.current.add('title', 'p1', BOLD));
    expect(held.current.steps.map(({ change }) => change)).toEqual([size(40, 44), BOLD]);
    act(() => held.current.undo?.());
    expect(kinds(held.current.steps)).toEqual(['size']);
    act(() => held.current.undo?.());
    expect(held.current.steps).toEqual([]);
    expect(held.current.undo).toBeNull();
    act(() => held.current.redo?.());
    act(() => held.current.redo?.());
    expect(kinds(held.current.steps)).toEqual(['size', 'weight']);
    expect(held.current.redo).toBeNull();
  });

  it('keeps a step that stands apart, as a drag, for itself', () => {
    const held = show();
    act(() => void held.current.add('title', 'p1', size(40, 42)));
    act(() => void held.current.add('title', 'p1', size(42, 44), { isApart: true }));
    expect(held.current.steps).toHaveLength(2);
    act(() => held.current.undo?.());
    expect(held.current.steps.map(({ change }) => change)).toEqual([size(40, 42)]);
  });

  it('undoes stored steps after a reload, and forgets the redo after a new step', () => {
    const held = show([old]);
    act(() => held.current.undo?.());
    expect(held.current.steps).toEqual([]);
    act(() => void held.current.add('title', 'p1', BOLD));
    expect(held.current.redo).toBeNull();
  });

  it('brings back what *Back to the original* took away', () => {
    const held = show([old]);
    act(() => held.current.replace([]));
    act(() => held.current.undo?.());
    expect(held.current.steps).toEqual([old]);
  });

  it('has nothing to undo while it can only be read', () => {
    expect(show([old], false).current.undo).toBeNull();
  });

  it('listens to the keys of undo and redo, but not in a field', () => {
    const held = show([old]);
    const field = document.body.appendChild(document.createElement('textarea'));
    fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
    expect(held.current.steps).toEqual([old]);
    field.remove();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(held.current.steps).toEqual([]);
    fireEvent.keyDown(window, { key: 'Z', ctrlKey: true, shiftKey: true });
    expect(held.current.steps).toEqual([old]);
  });
});
