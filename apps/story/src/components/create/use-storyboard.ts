'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc, StoryboardEdit, StoryboardSave, StoryboardSettings } from '@/lib/storyboard-doc';
import { LOOK_PARTS, NONE_UNSURE, afterLost, afterSave, afterServer, partsOf, saveBase, type Parts, type Unsure } from '@/lib/storyboard-merge';
import { newestVersionId } from '@/lib/storyboard-notes';
import { createAutosave, editOf, type Autosave, type SaveState } from './autosave';
import { readStoryboard, saveStoryboard, type SaveResult } from './studio-api';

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
  /** Takes a document the server answered (a save, a kept version, a restore): all of it but the parts with a change that is not saved yet. Notes and approvals on versions that are deleted there go. Ignored when its `updatedAt` is earlier than the local document's. */
  adopt(server: StoryboardDoc): void;
  /** The autosave holds an edit that is not on the server (waiting, saving, failed, refused, in conflict). */
  hasUnsaved(): boolean;
  /** Every edit is on the server; false when the storyboard is gone from it. */
  isSaved(): boolean;
}

/** The settings with the look of the open variant, when it is now of the other kind (own, shared); null: nothing to take over. */
function lookTaken(settings: StoryboardSettings, before: EditionSummary | undefined, now: EditionSummary | undefined): StoryboardSettings | null {
  if (before === undefined || now === undefined || before.hasOwnLook === now.hasOwnLook) return null;
  return { ...settings, ...now.look };
}

/** What a save is made of. */
interface Page {
  doc: StoryboardDoc;
  /** What the server last had of each part. */
  base: Parts;
  /** What saves without a clear answer sent since. Never there when nothing is unsaved: a save that is accepted ends it. */
  unsure: Unsure;
  editionId: string;
  /** Undefined with one variant only. */
  hasOwnLook: boolean | undefined;
}

function saveOfPage({ doc, base: before, unsure: lost, hasOwnLook }: Page): StoryboardSave {
  const edit = editOf(doc);
  const base = saveBase(before, edit, lost);
  const unsure = Object.fromEntries(Object.entries(lost).flatMap(([key, values]) => (Object.hasOwn(base, key) ? [[key, [...values]]] : [])));
  return { ...edit, knownVersionId: newestVersionId(doc.versions), ...(hasOwnLook === undefined ? {} : { hasOwnLook }), base, ...(Object.keys(unsure).length === 0 ? {} : { unsure }) };
}

type Marks = Pick<Page, 'base' | 'unsure'>;

/** What the page knows of the server after the answer to a save. */
function afterAnswer(marks: Marks, sent: StoryboardSave, result: SaveResult): Marks {
  const { base = {} } = sent;
  if (result.kind === 'ok') return { base: afterSave(marks.base, sent, base), unsure: NONE_UNSURE };
  return result.kind === 'failed' && result.isNotWritten !== true ? { ...marks, unsure: afterLost(marks.unsure, sent, base) } : marks;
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
  const marksRef = useRef<Marks>({ base: new Map(), unsure: NONE_UNSURE });
  const autosaveRef = useRef<Autosave | null>(null);

  const pageNow = useCallback((): Page | null => {
    const all = editionsRef.current;
    if (docRef.current === null || editionRef.current === null) return null;
    const hasOwnLook = all.length > 1 ? all.find(({ id: each }) => each === editionRef.current)?.hasOwnLook : undefined;
    return { doc: docRef.current, ...marksRef.current, editionId: editionRef.current, hasOwnLook };
  }, []);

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
      if (local === null || settings === null) return;
      // Not an edit: the server has it already.
      const taken = partsOf({ ...local, settings });
      const { base, unsure } = marksRef.current;
      marksRef.current = {
        base: new Map([...base, ...LOOK_PARTS.map((part): [string, unknown] => [part, taken.get(part)])]),
        // A lost save with a look of the other kind does not write it any more.
        unsure: Object.fromEntries(Object.entries(unsure).filter(([part]) => !LOOK_PARTS.includes(part))),
      };
      commit({ ...local, settings });
    },
    [commit],
  );

  const adopt = useCallback(
    (server: StoryboardDoc) => {
      const local = docRef.current;
      if (!local || local.id !== server.id) return;
      // A late answer (an autosave sent before a restore or a kept version) never undoes a newer document.
      if (Date.parse(server.updatedAt) < Date.parse(local.updatedAt)) return;
      const { edit, base } = afterServer({ edit: editOf(local), ...marksRef.current }, server);
      marksRef.current = { ...marksRef.current, base };
      commit({ ...server, ...edit });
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
          marksRef.current = { base: partsOf(loaded.doc), unsure: NONE_UNSURE };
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
    // The page as it was left: a save under way can be followed by a last one, when the hook may already show another storyboard.
    let left: Page | null = null;
    const autosave = createAutosave({
      // From the page of now: a copy from before a document was taken over would bring its old values back.
      prepare: (pushed) => {
        const page = left ?? pageNow();
        return page === null ? pushed : saveOfPage(page);
      },
      save: async (edit, options) => {
        // An edit needs a document, and the variant is known with it.
        const page = left ?? pageNow();
        if (page === null) return { kind: 'failed', message: NOT_LOADED };
        const result = await saveStoryboard(id, page.editionId, edit, options);
        // Always, also when the answer is older than the page or the page is left: else the next save would be refused over this one.
        if (left !== null) left = { ...left, ...afterAnswer(left, edit, result) };
        else marksRef.current = afterAnswer(marksRef.current, edit, result);
        return result;
      },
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
      left = pageNow();
      autosave.dispose();
      autosaveRef.current = null;
    };
  }, [id, adopt, pageNow]);

  const change = useCallback(
    (update: (edit: StoryboardEdit) => StoryboardEdit) => {
      const current = docRef.current;
      if (!current) return;
      commit({ ...current, ...editOf(update(editOf(current))) });
      const page = pageNow();
      if (page !== null) autosaveRef.current?.push(saveOfPage(page));
    },
    [commit, pageNow],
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
