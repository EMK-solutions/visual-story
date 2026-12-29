import type { z } from 'zod';
import { MAX_APPROVALS, MAX_NOTES, SCENE_LIMITS, storyboardSaveSchema, type StoryboardDoc, type StoryboardEdit, type StoryboardSave } from '@/lib/storyboard-doc';
import type { SaveResult } from './studio-api';

/** One debounced, one-at-a-time saver of a storyboard's edit. Pure TypeScript, no React. */

export const AUTOSAVE_DELAY_MS = 800;

export type SaveState =
  | { kind: 'saved' }
  | { kind: 'waiting' }
  | { kind: 'saving' }
  | { kind: 'failed'; message: string }
  | { kind: 'refused'; message: string }
  /** Somebody else changed these parts too. */
  | { kind: 'conflict'; parts: string[] }
  | { kind: 'gone' };

/** The fields PUT may change, picked by name; `textEdits` only when there are any or were: never `currentVersionId`, `versions`, `id` or times. */
export function editOf(doc: StoryboardEdit): StoryboardEdit {
  return { name: doc.name, settings: doc.settings, scenes: doc.scenes, notes: doc.notes, approvals: doc.approvals, ...(doc.textEdits === undefined ? {} : { textEdits: doc.textEdits }) };
}

/** What is sent of an edit: those fields, the newest version the page knew when it was made, whose look it took it for, what the changed parts were before, and what lost saves sent of them. */
function saveOf(edit: StoryboardSave): StoryboardSave {
  return {
    ...editOf(edit),
    ...(edit.knownVersionId !== undefined ? { knownVersionId: edit.knownVersionId } : {}),
    ...(edit.hasOwnLook !== undefined ? { hasOwnLook: edit.hasOwnLook } : {}),
    ...(edit.base !== undefined ? { base: edit.base } : {}),
    ...(edit.unsure !== undefined ? { unsure: edit.unsure } : {}),
  };
}

/** Lists that are too long together when each side added to them. All is on the page then, and the person chooses what goes. */
const TOO_MANY: Readonly<Record<string, string>> = {
  scenes: `Not saved: a storyboard can have ${SCENE_LIMITS.scenes} scenes. Delete one.`,
  notes: `Not saved: a storyboard can have ${MAX_NOTES.toLocaleString('en-US')} notes in all its versions. Delete some.`,
  approvals: `Not saved: a storyboard can have ${MAX_APPROVALS.toLocaleString('en-US')} approved frames in all its versions. Take some approvals back.`,
};

/** A plain sentence for the first issue of a refused edit. */
export function refusalOf(error: z.ZodError): string {
  const issue = error.issues[0];
  const path = issue?.path ?? [];
  if (path.length === 1 && path[0] === 'name') return 'Give the storyboard a name to save it.';
  const tooMany = path.length === 1 && issue?.code === 'too_big' ? TOO_MANY[String(path[0])] : undefined;
  if (tooMany !== undefined) return tooMany;
  return `Not saved: ${path.join('.') || 'the storyboard'} is not valid.`;
}

export interface AutosaveOptions {
  /** The edit to send, asked right before it is checked and sent, also on retry and on dispose; default: the one pushed. A page can have taken a document over while the edit waited. */
  prepare?: (edit: StoryboardSave) => StoryboardSave;
  save: (edit: StoryboardSave, options: { keepalive: boolean }) => Promise<SaveResult>;
  onState: (state: SaveState) => void;
  onSaved: (doc: StoryboardDoc) => void;
  delayMs?: number;
}

export interface Autosave {
  /** The latest whole edit; (re)starts the delay. */
  push(edit: StoryboardSave): void;
  /** Sends a waiting edit now; resolves when nothing is in flight. */
  flush(options?: { keepalive?: boolean }): Promise<void>;
  /** Sends the last unsent edit now (after failed, refused or a conflict). */
  retry(): void;
  /** Waiting, saving, failed, refused or in conflict. */
  hasUnsaved(): boolean;
  /** Everything is on the server. False also when the storyboard is gone from it, where nothing is left to send. */
  isSaved(): boolean;
  /** Clears the timer; a waiting edit is sent at once (result ignored); no more onState or onSaved. */
  dispose(): void;
}

export function createAutosave(options: AutosaveOptions): Autosave {
  const { save, prepare = (edit) => edit, onState, onSaved, delayMs = AUTOSAVE_DELAY_MS } = options;
  let state: SaveState = { kind: 'saved' };
  let pending: StoryboardSave | null = null;
  let unsent: StoryboardSave | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> | null = null;
  let isDisposed = false;

  const emit = (next: SaveState): void => {
    state = next;
    if (!isDisposed) onState(next);
  };
  const clearTimer = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  async function sendOne(pushed: StoryboardSave, keepalive: boolean): Promise<void> {
    const edit = prepare(pushed);
    const checked = storyboardSaveSchema.safeParse(edit);
    if (!checked.success) {
      unsent = edit;
      emit({ kind: 'refused', message: refusalOf(checked.error) });
      return;
    }
    emit({ kind: 'saving' });
    const result = await save(edit, { keepalive });
    if (result.kind === 'ok') {
      unsent = null;
      if (!isDisposed) onSaved(result.doc);
      if (pending === null) emit({ kind: 'saved' });
    } else if (result.kind === 'missing') {
      pending = null;
      unsent = null;
      emit({ kind: 'gone' });
    } else {
      unsent = edit;
      emit(result.kind === 'conflict' ? result : { kind: result.kind, message: result.message });
    }
  }

  function drain(keepalive: boolean): Promise<void> {
    clearTimer();
    if (running) return running;
    running = (async () => {
      try {
        while (pending !== null && state.kind !== 'gone') {
          const edit = pending;
          pending = null;
          await sendOne(edit, keepalive);
        }
      } finally {
        running = null;
      }
    })();
    return running;
  }

  return {
    push(edit) {
      if (isDisposed || state.kind === 'gone') return;
      pending = saveOf(edit);
      if (running) return;
      emit({ kind: 'waiting' });
      clearTimer();
      timer = setTimeout(() => void drain(false), delayMs);
    },
    flush(flushOptions) {
      if (pending === null) return running ?? Promise.resolve();
      return drain(flushOptions?.keepalive === true);
    },
    retry() {
      if (running || state.kind === 'gone') return;
      if (pending === null) pending = unsent;
      if (pending !== null) void drain(false);
    },
    hasUnsaved() {
      return state.kind === 'waiting' || state.kind === 'saving' || state.kind === 'failed' || state.kind === 'refused' || state.kind === 'conflict';
    },
    isSaved: () => state.kind === 'saved',
    dispose() {
      clearTimer();
      isDisposed = true;
      if (pending === null || running) return;
      const edit = prepare(pending);
      pending = null;
      if (storyboardSaveSchema.safeParse(edit).success) void save(edit, { keepalive: true }).catch(() => undefined);
    },
  };
}
