'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { SceneActions } from './use-scene-actions';
import type { ScriptPlace } from './use-script-place';

/** *Import or copy the script*, *Voice*, *Scenes from recordings*, and *Scenes from your script*. */
export type ScriptPage = 'script' | 'voice' | 'recordings' | 'split';

export interface ScriptToolsState {
  /** The page that is open in the place of the scene; null: the scene shows. */
  page: ScriptPage | null;
  /** The link of a page, under the scene list; for the recordings the button of an empty storyboard, for a script to divide the one under its box. */
  linkOf(page: ScriptPage): RefObject<HTMLButtonElement | null>;
  toggle(page: ScriptPage): void;
  /** *Done*: back to the scene, focus on the link of the page. *Back* from the recordings: to the Voice panel, or to the start of an empty storyboard; from a script that is divided: to its box. */
  close(): void;
  /** Closes the page and goes to a scene. */
  toScene(act: () => void): void;
  onImported(notices: string[]): void;
  hideNotices(): void;
}

type ButtonRef = RefObject<HTMLButtonElement | null>;

/** Gives a button the focus after the next change of the page: only then is the button that opened a page there again. */
function useFocusAfterPage(page: ScriptPage | null): (button: ButtonRef) => void {
  const wanted = useRef<ButtonRef | null>(null);
  useLayoutEffect(() => {
    wanted.current?.current?.focus();
    wanted.current = null;
  }, [page]);
  return (button) => void (wanted.current = button);
}

/** The button that opened each page. */
function usePageLinks(): ScriptToolsState['linkOf'] {
  const script = useRef<HTMLButtonElement>(null);
  const voice = useRef<HTMLButtonElement>(null);
  const recordings = useRef<HTMLButtonElement>(null);
  const split = useRef<HTMLButtonElement>(null);
  return (of) => ({ script, voice, recordings, split })[of];
}

/** Opens and closes the pages that stand in the place of the scene, one at a time, and keeps what the last import changed. */
export function useScriptTools(actions: SceneActions, place: ScriptPlace, isEmpty: boolean): ScriptToolsState {
  const [page, setPage] = useState<ScriptPage | null>(null);
  const linkOf = usePageLinks();
  const focusAfterPage = useFocusAfterPage(page);
  const { notices, setNotices } = place;

  // They are about scenes that are all gone.
  useEffect(() => {
    if (isEmpty && notices.length > 0) setNotices([]);
  }, [isEmpty, notices, setNotices]);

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
        if (isEmpty) focusAfterPage(linkOf('recordings'));
        // The panel gives its heading the focus.
        return setPage(isEmpty ? null : 'voice');
      }
      if (page === 'split') {
        focusAfterPage(linkOf('split'));
        return setPage(isEmpty ? null : 'script');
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
