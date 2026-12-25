'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc, StoryboardEdit, StoryboardSettings } from '@/lib/storyboard-doc';
import { newestVersionId, withLaterMarks, withoutGoneMarks } from '@/lib/storyboard-notes';
import { createAutosave, editOf, type Autosave, type SaveState } from './autosave';
import { readStoryboard, saveStoryboard } from './studio-api';

export interface StoryboardState {
  /** Server fields plus the local edit. */
  doc: StoryboardDoc | null;
  /** The variant that is open; null while there is no document. */
  editionId: string | null;
  /** All variants of the storyboard. */
  editions: readonly EditionSummary[];
  /** Takes the variants as the server has them. When the open one went from the shared look to its own or back, the page takes that look too. */
  setEditions(editions: readonly EditionSummary[]): void;
  /** 'missing' means there is no such storyboard. */
  loadError: 'missing' | string | null;
  save: SaveState;
  change(update: (edit: StoryboardEdit) => StoryboardEdit): void;
  /** After a failed load: load again; after a failed save: send again. */
  retry(): void;
  flush(): Promise<void>;
  /** Takes a document the server answered (a kept version, a restore): its server fields, under the local edit, as `onSaved` does, and the notes and approvals of versions that are new here; those of versions that are deleted there go. Ignored when its `updatedAt` is earlier than the local document's. */
  adopt(server: StoryboardDoc): void;
  /** The autosave holds an edit that is not on the server (waiting, saving, failed, refused). */
  hasUnsaved(): boolean;
  /** Every edit is on the server; false when the storyboard is gone from it. */
  isSaved(): boolean;
}

/** The settings with the look of the open variant, when it is now of the other kind (own, shared); null: nothing to take over. */
function lookTaken(settings: StoryboardSettings, before: EditionSummary | undefined, now: EditionSummary | undefined): StoryboardSettings | null {
  if (before === undefined || now === undefined || before.hasOwnLook === now.hasOwnLook) return null;
  return { ...settings, ...now.look };
}

const NOT_LOADED = 'The storyboard is not loaded.';

/** The open variant of a storyboard and its autosave. `wanted` null: the first one. The screen never waits for the server. */
export function useStoryboard(id: string, wanted: string | null = null): StoryboardState {
  const [doc, setDoc] = useState<StoryboardDoc | null>(null);
  const [editionId, setEditionId] = useState<string | null>(null);
  const [editions, setEditionList] = useState<readonly EditionSummary[]>([]);
  const editionsRef = useRef<readonly EditionSummary[]>([]);
  const editionRef = useRef<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: 'saved' });
  const [attempt, setAttempt] = useState(0);
  const docRef = useRef<StoryboardDoc | null>(null);
  const autosaveRef = useRef<Autosave | null>(null);

  const commit = useCallback((next: StoryboardDoc | null) => {
    docRef.current = next;
    setDoc(next);
  }, []);

  const setEditions = useCallback(
    (next: readonly EditionSummary[]) => {
      const openOf = (all: readonly EditionSummary[]) => all.find(({ id: each }) => each === editionRef.current);
      const local = docRef.current;
      const settings = local === null ? null : lookTaken(local.settings, openOf(editionsRef.current), openOf(next));
      editionsRef.current = next;
      setEditionList(next);
      // Not an edit: the server has it already.
      if (local !== null && settings !== null) commit({ ...local, settings });
    },
    [commit],
  );

  const adopt = useCallback(
    (server: StoryboardDoc) => {
      const local = docRef.current;
      if (!local || local.id !== server.id) return;
      // A late answer (an autosave sent before a restore or a kept version) never undoes a newer document.
      if (Date.parse(server.updatedAt) < Date.parse(local.updatedAt)) return;
      commit({ ...server, ...editOf(local), ...withLaterMarks(withoutGoneMarks(local, local.versions, server.versions), server, newestVersionId(local.versions)) });
    },
    [commit],
  );

  useEffect(() => {
    let isCurrent = true;
    commit(null);
    setLoadError(null);
    setSave({ kind: 'saved' });
    readStoryboard(id, wanted)
      .then((loaded) => {
        if (!isCurrent) return;
        if (loaded === null) setLoadError('missing');
        else {
          editionRef.current = loaded.editionId;
          setEditionId(loaded.editionId);
          setEditions(loaded.editions);
          commit(loaded.doc);
        }
      })
      .catch((error: unknown) => {
        if (isCurrent) setLoadError(error instanceof Error ? error.message : 'The storyboard could not be read.');
      });
    return () => {
      isCurrent = false;
    };
  }, [id, wanted, attempt, commit, setEditions]);

  useEffect(() => {
    const autosave = createAutosave({
      // An edit needs a document, and the variant is known with it.
      save: (edit, options) => (editionRef.current === null ? Promise.resolve({ kind: 'failed', message: NOT_LOADED }) : saveStoryboard(id, editionRef.current, edit, options)),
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
      const all = editionsRef.current;
      const hasOwnLook = all.length > 1 ? all.find(({ id: each }) => each === editionRef.current)?.hasOwnLook : undefined;
      autosaveRef.current?.push({ ...next, knownVersionId: newestVersionId(current.versions), ...(hasOwnLook === undefined ? {} : { hasOwnLook }) });
    },
    [commit],
  );

  const retry = useCallback(() => {
    if (docRef.current === null) setAttempt((count) => count + 1);
    else autosaveRef.current?.retry();
  }, []);

  const flush = useCallback(() => autosaveRef.current?.flush() ?? Promise.resolve(), []);

  const hasUnsaved = useCallback(() => autosaveRef.current?.hasUnsaved() ?? false, []);
  const isSaved = useCallback(() => autosaveRef.current?.isSaved() ?? false, []);

  return { doc, editionId, editions, setEditions, loadError, save, change, retry, flush, adopt, hasUnsaved, isSaved };
}
