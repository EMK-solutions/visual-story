'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc, StoryboardEdit, StoryboardSave, StoryboardSettings } from '@/lib/storyboard-doc';
import { LOOK_PARTS, NONE_UNSURE, afterLost, afterSave, afterServer, partsOf, saveBase, type Parts, type Prefer, type Unsure } from '@/lib/storyboard-merge';
import { newestVersionId } from '@/lib/storyboard-notes';
import { createAutosave, editOf, type Autosave, type SaveState } from './autosave';
import { readChanged, readStoryboard, saveStoryboard, type OpenStoryboard, type SaveResult } from './studio-api';
import { useOutsideLook } from './use-outside-look';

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
  /** The parts that were changed here and outside this page (keys as in `storyboard-merge.ts`), so nothing is saved; null: none. It stays while the person types on, until a save goes through or `takeOver`. */
  conflict: readonly string[] | null;
  /** Takes the text from outside for the parts of `conflict`, and saves the other changes of the page. A sentence why it failed, else null. */
  takeOver(): Promise<string | null>;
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
const NOT_READ = 'The storyboard could not be read.';
const GONE = 'This storyboard no longer exists.';

const isOlder = (a: StoryboardDoc, b: StoryboardDoc): boolean => Date.parse(a.updatedAt) < Date.parse(b.updatedAt);

/** The open variant of a storyboard and its autosave. `wanted` null: the first one. The screen never waits for the server. */
export function useStoryboard(id: string, wanted: string | null = null): StoryboardState {
  const [doc, setDoc] = useState<StoryboardDoc | null>(null);
  const [editionId, setEditionId] = useState<string | null>(null);
  const [editions, setEditionList] = useState<readonly EditionSummary[]>([]);
  const editionsRef = useRef<readonly EditionSummary[]>([]);
  const editionRef = useRef<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: 'saved' });
  const [conflict, setConflictState] = useState<readonly string[] | null>(null);
  const conflictRef = useRef<readonly string[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const docRef = useRef<StoryboardDoc | null>(null);
  const marksRef = useRef<Marks>({ base: new Map(), unsure: NONE_UNSURE });
  const autosaveRef = useRef<Autosave | null>(null);
  /** `updatedAt` of the last reading. Not of an answer to a save: that one says nothing about the variants. */
  const readAtRef = useRef('');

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

  const setConflict = useCallback((parts: readonly string[] | null) => {
    conflictRef.current = parts;
    setConflictState(parts);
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

  const take = useCallback(
    (local: StoryboardDoc, server: StoryboardDoc, prefer: Prefer = 'mine') => {
      const { edit, base, unsure = NONE_UNSURE } = afterServer({ edit: editOf(local), ...marksRef.current }, server, prefer);
      marksRef.current = { base, unsure };
      commit({ ...server, ...edit });
    },
    [commit],
  );

  const adopt = useCallback(
    (server: StoryboardDoc) => {
      const local = docRef.current;
      if (!local || local.id !== server.id) return;
      // A late answer (an autosave sent before a restore or a kept version) never undoes a newer document.
      if (!isOlder(server, local)) take(local, server);
    },
    [take],
  );

  /** A reading with its variants. Not `setEditions`: that would replace a look the person changed; as a part of the document it is merged. */
  const takeReading = useCallback(
    (local: StoryboardDoc, { doc: server, editions: all }: OpenStoryboard, prefer?: Prefer) => {
      readAtRef.current = server.updatedAt;
      editionsRef.current = all;
      setEditionList(all);
      take(local, server, prefer);
    },
    [take],
  );

  useEffect(() => {
    let isCurrent = true;
    commit(null);
    setLoadError(null);
    setSave({ kind: 'saved' });
    setConflict(null);
    readStoryboard(id, wanted)
      .then((loaded) => {
        if (!isCurrent) return;
        if (loaded === null) setLoadError('missing');
        else {
          editionRef.current = loaded.editionId;
          setEditionId(loaded.editionId);
          setEditions(loaded.editions);
          readAtRef.current = loaded.doc.updatedAt;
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
  }, [id, wanted, attempt, commit, setEditions, setConflict]);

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
      onState: (state) => {
        setSave(state);
        if (state.kind === 'conflict') setConflict(state.parts);
        if (state.kind === 'gone') setConflict(null);
      },
      onSaved: (server) => {
        setConflict(null);
        adopt(server);
      },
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
  }, [id, adopt, pageNow, setConflict]);

  /** Takes over what was changed outside, while everything of the page is saved: else it comes with the answer to the save. */
  const look = useCallback(async (): Promise<void> => {
    const autosave = autosaveRef.current;
    const local = docRef.current;
    const edition = editionRef.current;
    const known = editionsRef.current;
    if (autosave === null || local === null || edition === null || !autosave.isSaved()) return;
    const answer = await readChanged(id, edition, readAtRef.current).catch(() => null);
    if (answer === null || answer === 'unchanged') return;
    // Something happened on the page meanwhile, and the answer may be from before it: the next look reads again.
    if (docRef.current !== local || editionsRef.current !== known || autosaveRef.current !== autosave) return;
    takeReading(local, answer);
  }, [id, takeReading]);
  useOutsideLook(look);

  const takeOver = useCallback(async (): Promise<string | null> => {
    const autosave = autosaveRef.current;
    const before = docRef.current;
    const edition = editionRef.current;
    // Only what the person was told: a part that is in conflict since then keeps its words, and the next save names it.
    const named = new Set(conflictRef.current ?? []);
    if (autosave === null || before === null || edition === null) return null;
    let answer: OpenStoryboard | null;
    try {
      answer = await readStoryboard(id, edition);
    } catch (error) {
      return error instanceof Error ? error.message : NOT_READ;
    }
    const local = docRef.current;
    if (autosaveRef.current !== autosave || editionRef.current !== edition || local === null) return null;
    if (answer === null) return GONE;
    // A newer document that came during the reading stays; if there is still a conflict, the save below says so.
    if (local.updatedAt === before.updatedAt || !isOlder(answer.doc, local)) {
      takeReading(local, answer, (key) => (named.has(key) ? 'theirs' : 'mine'));
      setConflict(null);
    }
    const page = pageNow();
    if (page !== null) autosave.push(saveOfPage(page));
    return null;
  }, [id, pageNow, setConflict, takeReading]);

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

  return { doc, editionId, editions, setEditions, loadError, save, conflict, takeOver, change, retry, flush, adopt, hasUnsaved, isSaved };
}
