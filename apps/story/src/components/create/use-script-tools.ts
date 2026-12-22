'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { SceneActions } from './use-scene-actions';
import type { ScriptPlace } from './use-script-place';

export interface ScriptToolsState {
  /** The page *Import or copy the script* is open in the place of the scene. */
  isOpen: boolean;
  /** Its link under the scene list. */
  link: RefObject<HTMLButtonElement | null>;
  toggle(): void;
  /** *Done*: back to the scene, focus on the link. */
  close(): void;
  /** Closes the page and goes to a scene. */
  toScene(act: () => void): void;
  onImported(notices: string[]): void;
  hideNotices(): void;
}

/** Opens and closes the page *Import or copy the script*, and keeps what the last import changed. */
export function useScriptTools(actions: SceneActions, place: ScriptPlace, isEmpty: boolean): ScriptToolsState {
  const [isOpen, setOpen] = useState(false);
  const link = useRef<HTMLButtonElement>(null);
  const { notices, setNotices } = place;

  // They are about scenes that are all gone.
  useEffect(() => {
    if (isEmpty && notices.length > 0) setNotices([]);
  }, [isEmpty, notices, setNotices]);

  const toScene = (act: () => void) => {
    setOpen(false);
    act();
  };
  return {
    isOpen,
    link,
    toggle: () => setOpen(!isOpen),
    close: () => {
      setOpen(false);
      // A collapsed list has no link.
      if (link.current) link.current.focus();
      else actions.focusTitle();
    },
    toScene,
    onImported: (next) => {
      setNotices(next);
      toScene(actions.openFirst);
    },
    hideNotices: () => {
      setNotices([]);
      actions.focusTitle();
    },
  };
}
