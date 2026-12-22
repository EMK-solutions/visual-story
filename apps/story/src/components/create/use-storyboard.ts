'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { StoryboardDoc, StoryboardEdit } from '@/lib/storyboard-doc';
import { newestVersionId, withLaterMarks } from '@/lib/storyboard-notes';
import { createAutosave, editOf, type Autosave, type SaveState } from './autosave';
import { readStoryboard, saveStoryboard } from './studio-api';

export interface StoryboardState {
  /** Server fields plus the local edit. */
  doc: StoryboardDoc | null;
  /** 'missing' means there is no such storyboard. */
  loadError: 'missing' | string | null;
  save: SaveState;
  change(update: (edit: StoryboardEdit) => StoryboardEdit): void;
  /** After a failed load: load again; after a failed save: send again. */
  retry(): void;
  flush(): Promise<void>;
  /** Takes a document the server answered (a kept version, a restore): its server fields, under the local edit, as `onSaved` does, and the notes and approvals of versions that are new here. Ignored when its `updatedAt` is earlier than the local document's. */
  adopt(server: StoryboardDoc): void;
  /** The autosave holds an edit that is not on the server (waiting, saving, failed, refused). */
  hasUnsaved(): boolean;
}

/** The open storyboard and its autosave. The screen never waits for the server. */
export function useStoryboard(id: string): StoryboardState {
  const [doc, setDoc] = useState<StoryboardDoc | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: 'saved' });
  const [attempt, setAttempt] = useState(0);
  const docRef = useRef<StoryboardDoc | null>(null);
  const autosaveRef = useRef<Autosave | null>(null);

  const commit = useCallback((next: StoryboardDoc | null) => {
    docRef.current = next;
    setDoc(next);
  }, []);

  const adopt = useCallback(
    (server: StoryboardDoc) => {
      const local = docRef.current;
      if (!local || local.id !== server.id) return;
      // A late answer (an autosave sent before a restore or a kept version) never undoes a newer document.
      if (Date.parse(server.updatedAt) < Date.parse(local.updatedAt)) return;
      commit({ ...server, ...editOf(local), ...withLaterMarks(local, server, newestVersionId(local.versions)) });
    },
    [commit],
  );

  useEffect(() => {
    let isCurrent = true;
    commit(null);
    setLoadError(null);
    setSave({ kind: 'saved' });
    readStoryboard(id)
      .then((loaded) => {
        if (!isCurrent) return;
        if (loaded === null) setLoadError('missing');
        else commit(loaded);
      })
      .catch((error: unknown) => {
        if (isCurrent) setLoadError(error instanceof Error ? error.message : 'The storyboard could not be read.');
      });
    return () => {
      isCurrent = false;
    };
  }, [id, attempt, commit]);

  useEffect(() => {
    const autosave = createAutosave({
      save: (edit, options) => saveStoryboard(id, edit, options),
      onState: setSave,
      onSaved: (server) => adopt(server),
    });
    autosaveRef.current = autosave;
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (autosave.hasUnsaved()) event.preventDefault();
    };
    const onHide = (): void => void autosave.flush({ keepalive: true });
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') onHide();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
      autosave.dispose();
      autosaveRef.current = null;
    };
  }, [id, adopt]);

  const change = useCallback(
    (update: (edit: StoryboardEdit) => StoryboardEdit) => {
      const current = docRef.current;
      if (!current) return;
      const next = editOf(update(editOf(current)));
      commit({ ...current, ...next });
      autosaveRef.current?.push({ ...next, knownVersionId: newestVersionId(current.versions) });
    },
    [commit],
  );

  const retry = useCallback(() => {
    if (docRef.current === null) setAttempt((count) => count + 1);
    else autosaveRef.current?.retry();
  }, []);

  const flush = useCallback(() => autosaveRef.current?.flush() ?? Promise.resolve(), []);

  const hasUnsaved = useCallback(() => autosaveRef.current?.hasUnsaved() ?? false, []);

  return { doc, loadError, save, change, retry, flush, adopt, hasUnsaved };
}
