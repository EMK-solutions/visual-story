'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchRuns, newRunId, newSetName, saveRun, type OutlineAttempt, type TestRun } from './test-runs';
import { EMPTY_REVIEW } from './review';

const SET_KEY = 'story-lab:test-set';
const SAVE_DELAY_MS = 600;

/** The model picked for a new run, the run it replays, if any, and the script it drafts from. */
export type RunOrigin = Pick<TestRun, 'model' | 'rerunOf' | 'kind' | 'narration'>;

/** A whole run that is written without being started. */
export type ArchivedRun = Omit<TestRun, 'id' | 'set' | 'createdAt' | 'updatedAt' | 'feedback'>;

export interface TestRunsState {
  set: string | null;
  runs: TestRun[];
  active: TestRun | null;
  error: string | null;
  /** Start a run for a brief and its outline attempt; it becomes the active run. */
  start: (brief: string, outline: OutlineAttempt, origin?: RunOrigin) => TestRun | null;
  /** Writes a run into the set and lists it, without making it the active one. Throws when it can't be saved. */
  archive: (run: ArchivedRun) => Promise<void>;
  /**
   * Change a run; saved at once, or after a short pause with `debounce` (typing).
   * A debounced change is also written when the page is hidden or closed.
   */
  update: (id: string, change: (run: TestRun) => TestRun, options?: { debounce?: boolean }) => void;
  select: (id: string | null) => void;
  /** A fresh set; earlier sets stay on disk. */
  newSet: () => void;
  /** Did the last write of this run arrive? Waits for one that is under way. True for a run that was only read. */
  isWritten: (id: string) => Promise<boolean>;
  /** Write a run's pending change now (on leaving the feedback box). */
  flush: (id: string) => void;
}

/** The test log of the current set, remembered across reloads by its name in localStorage. */
export function useTestRuns(): TestRunsState {
  const [set, setSet] = useState<string | null>(null);
  const [runs, setRuns] = useState<TestRun[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** Runs changed but not yet written, by id: sent with a beacon if the page goes away first. */
  const pending = useRef(new Map<string, TestRun>());
  /** The last write of each run, by id: did it arrive? */
  const writes = useRef(new Map<string, Promise<boolean>>());

  useEffect(() => {
    const flush = () => {
      for (const run of pending.current.values()) {
        navigator.sendBeacon('/api/test-runs', new Blob([JSON.stringify({ set: run.set, run })], { type: 'application/json' }));
      }
      pending.current.clear();
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  useEffect(() => {
    const stored = window.localStorage.getItem(SET_KEY);
    const name = stored ?? newSetName(new Date());
    if (!stored) window.localStorage.setItem(SET_KEY, name);
    setSet(name);
  }, []);

  useEffect(() => {
    if (!set) return;
    fetchRuns(set)
      .then((loaded) => {
        setRuns(loaded);
        setError(null);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
  }, [set]);

  const persist = useCallback((run: TestRun, debounce: boolean) => {
    const timer = timers.current.get(run.id);
    if (timer) clearTimeout(timer);
    pending.current.set(run.id, run);
    const write = () => {
      timers.current.delete(run.id);
      pending.current.delete(run.id);
      const writing = saveRun(run).then(
        () => {
          setError(null);
          return true;
        },
        (reason: unknown) => {
          setError(reason instanceof Error ? reason.message : String(reason));
          return false;
        },
      );
      writes.current.set(run.id, writing);
    };
    if (debounce) timers.current.set(run.id, setTimeout(write, SAVE_DELAY_MS));
    else write();
  }, []);

  const start = useCallback(
    (brief: string, outline: OutlineAttempt, origin: RunOrigin = {}): TestRun | null => {
      if (!set) return null;
      const now = new Date();
      const run: TestRun = {
        id: newRunId(now, Math.random().toString(36).slice(2, 5)),
        set,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        brief,
        ...origin,
        outline,
        scripts: [],
        review: EMPTY_REVIEW,
        feedback: '',
      };
      setRuns((list) => [...list, run]);
      setActiveId(run.id);
      persist(run, false);
      return run;
    },
    [set, persist],
  );

  const archive = useCallback(
    async (kept: ArchivedRun): Promise<void> => {
      if (!set) throw new Error('The test runs are not loaded yet.');
      const now = new Date();
      const at = now.toISOString();
      const run: TestRun = { ...kept, id: newRunId(now, Math.random().toString(36).slice(2, 5)), set, createdAt: at, updatedAt: at, feedback: '' };
      await saveRun(run);
      setRuns((list) => [...list, run]);
    },
    [set],
  );

  const update = useCallback(
    (id: string, change: (run: TestRun) => TestRun, options: { debounce?: boolean } = {}) => {
      setRuns((list) =>
        list.map((run) => {
          if (run.id !== id) return run;
          const next = { ...change(run), updatedAt: new Date().toISOString() };
          persist(next, options.debounce ?? false);
          return next;
        }),
      );
    },
    [persist],
  );

  const newSet = useCallback(() => {
    const name = newSetName(new Date());
    window.localStorage.setItem(SET_KEY, name);
    setSet(name);
    setRuns([]);
    setActiveId(null);
  }, []);

  const flush = useCallback(
    (id: string) => {
      const run = pending.current.get(id);
      if (run) persist(run, false);
    },
    [persist],
  );

  const isWritten = useCallback(
    async (id: string): Promise<boolean> => {
      flush(id);
      return (await writes.current.get(id)) ?? true;
    },
    [flush],
  );

  return { flush, isWritten, set, runs, active: runs.find((run) => run.id === activeId) ?? null, error, start, archive, update, select: setActiveId, newSet };
}
