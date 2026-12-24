'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { SceneActions } from './use-scene-actions';
import type { ScriptPlace } from './use-script-place';

/** *Import or copy the script*, *Voice*, and *Scenes from recordings*. */
export type ScriptPage = 'script' | 'voice' | 'recordings';

export interface ScriptToolsState {
  /** The page that is open in the place of the scene; null: the scene shows. */
  page: ScriptPage | null;
  /** The link of a page, under the scene list; for the recordings the button of an empty storyboard. */
  linkOf(page: ScriptPage): RefObject<HTMLButtonElement | null>;
  toggle(page: ScriptPage): void;
  /** *Done*: back to the scene, focus on the link of the page. *Back* from the recordings: to the Voice panel, or to the start of an empty storyboard. */
  close(): void;
  /** Closes the page and goes to a scene. */
  toScene(act: () => void): void;
  onImported(notices: string[]): void;
  hideNotices(): void;
}

/** Opens and closes the pages that stand in the place of the scene, one at a time, and keeps what the last import changed. */
export function useScriptTools(actions: SceneActions, place: ScriptPlace, isEmpty: boolean): ScriptToolsState {
  const [page, setPage] = useState<ScriptPage | null>(null);
  const scriptLink = useRef<HTMLButtonElement>(null);
  const voiceLink = useRef<HTMLButtonElement>(null);
  const recordingsButton = useRef<HTMLButtonElement>(null);
  const linkOf = (of: ScriptPage) => ({ script: scriptLink, voice: voiceLink, recordings: recordingsButton })[of];
  const { notices, setNotices } = place;

  // They are about scenes that are all gone.
  useEffect(() => {
    if (isEmpty && notices.length > 0) setNotices([]);
  }, [isEmpty, notices, setNotices]);

  const isBackToStart = useRef(false);
  // The button of the start page is there only after the drawing.
  useLayoutEffect(() => {
    if (isBackToStart.current) recordingsButton.current?.focus();
    isBackToStart.current = false;
  }, [page]);

  const toScene = (act: () => void) => {
    setPage(null);
    act();
  };
  return {
    page,
    linkOf,
    toggle: (next) => setPage(page === next ? null : next),
    close: () => {
      if (page === 'recordings') {
        isBackToStart.current = isEmpty;
        // The panel gives its heading the focus.
        return setPage(isEmpty ? null : 'voice');
      }
      setPage(null);
      const link = page === null ? null : linkOf(page).current;
      // A collapsed list has no links.
      if (link) link.focus();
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
