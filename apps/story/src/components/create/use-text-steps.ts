'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { withTextStep, type TextChange, type TextStep } from '@visual-flow/story-core';
import { isPanelKey } from '../panel-keys';
import { shortcutKey } from './shortcut-key';

type Steps = readonly TextStep[];

export interface StepOptions {
  /** A step of its own, however soon it follows the one before. */
  isApart?: boolean;
  /** For this copy of a template alone. */
  isOwn?: boolean;
}

/** The author's text edits of the version shown, with undo and redo (TE). */
export interface TextSteps {
  steps: Steps;
  /** The ids of steps that no longer fit. */
  stale: readonly string[];
  /** False when there is no room for another step. Quick presses on one control are one step, unless it stands apart. */
  add(elementId: string, frameId: string, change: TextChange, options?: StepOptions): boolean;
  /** Another list as one step back: *Reset text*, *Back to the original*. */
  replace(steps: Steps): void;
  /** Null: nothing to undo or redo. */
  undo: (() => void) | null;
  redo: (() => void) | null;
}

interface Past {
  before: readonly Steps[];
  after: readonly Steps[];
}
const NO_PAST: Past = { before: [], after: [] };
const MAX_PAST = 100;

/** Whether the new list only goes on with the last step of the old one. */
const isMerged = (old: Steps, next: Steps): boolean => old.length > 0 && next.length === old.length && next.at(-2) === old.at(-2);

/** `stored`: the steps the document has. After a reload *Undo* takes the stored steps off one by one. `write` null: they can only be read. */
export function useTextSteps(stored: Steps, stale: readonly string[], write: ((steps: Steps) => void) | null): TextSteps {
  const [past, setPast] = useState<Past>(NO_PAST);
  // Read when it is called: two presses can come before the next render.
  const now = useRef({ stored, write, past });
  now.current = { stored, write, past };
  const put = useCallback((steps: Steps, next: Past) => {
    now.current.write?.(steps);
    now.current = { ...now.current, stored: steps, past: next };
    setPast(next);
  }, []);
  const add = useCallback(
    (elementId: string, frameId: string, change: TextChange, { isApart = false, isOwn = false }: StepOptions = {}): boolean => {
      const { stored: steps, past: { before } } = now.current;
      const next = withTextStep(steps, { id: crypto.randomUUID(), at: new Date().toISOString(), elementId, frameId, change, ...(isOwn ? { isOwn } : {}) }, isApart);
      if (next === null) return false;
      put(next, { before: isMerged(steps, next) ? before : [...before, steps].slice(-MAX_PAST), after: [] });
      return true;
    },
    [put],
  );
  const replace = useCallback((steps: Steps) => put(steps, { before: [...now.current.past.before, now.current.stored].slice(-MAX_PAST), after: [] }), [put]);
  const undo = useCallback(() => {
    const { stored: steps, past: { before, after } } = now.current;
    const to = before.at(-1) ?? (steps.length > 0 ? steps.slice(0, -1) : null);
    if (to !== null) put(to, { before: before.slice(0, -1), after: [...after, steps] });
  }, [put]);
  const redo = useCallback(() => {
    const { stored: steps, past: { before, after } } = now.current;
    const to = after.at(-1);
    if (to !== undefined) put(to, { before: [...before, steps], after: after.slice(0, -1) });
  }, [put]);
  const canWrite = write !== null;
  const canUndo = canWrite && (past.before.length > 0 || stored.length > 0);
  const canRedo = canWrite && past.after.length > 0;
  return useMemo(() => ({ steps: stored, stale, add, replace, undo: canUndo ? undo : null, redo: canRedo ? redo : null }), [stored, stale, add, replace, undo, redo, canUndo, canRedo]);
}

/** Fields undo what is typed in them themselves. */
const TYPING = 'input:not([type="checkbox"], [type="range"]), textarea, select, [contenteditable="true"]';

/** Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y (Cmd on a Mac) on the window, while `isOn`. */
export function useUndoKeys({ undo, redo }: Pick<TextSteps, 'undo' | 'redo'>, isOn: boolean): void {
  const now = useRef({ undo, redo });
  now.current = { undo, redo };
  useEffect(() => {
    if (!isOn) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented || isPanelKey(event)) return;
      if (event.target instanceof Element && event.target.closest(TYPING)) return;
      const key = shortcutKey(event);
      const act = key === 'y' || (key === 'z' && event.shiftKey) ? now.current.redo : key === 'z' ? now.current.undo : null;
      if (act === null) return;
      event.preventDefault();
      act();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOn]);
}
