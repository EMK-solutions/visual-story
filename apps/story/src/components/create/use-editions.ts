'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { EditionChange, EditionSummary, NewEdition } from '@/lib/story-editions';
import { activeEditions, type EditionStanding } from './edition-words';
import { changeEdition, createEdition, fetchEditionStates } from './studio-api';
import type { StudioStep } from './studio-steps';

/** How each variant stands, by its id; null: not known (yet). */
export type EditionStandings = ReadonlyMap<string, EditionStanding> | null;

export interface EditionActions {
  isBusy: boolean;
  /** Why the last action did not work; null: it did. */
  message: string | null;
  standings: EditionStandings;
  /** The menu or the Brief shows them: reads the variants again and counts their scenes. The counts are an extra: without them the menu works too, so a failure says nothing. */
  look(): Promise<void>;
  open(editionId: string): Promise<void>;
  create(edition: NewEdition): Promise<void>;
  /** True: it has the new name. */
  rename(editionId: string, name: string): Promise<boolean>;
  /** Archives the open variant and opens the first of the others. */
  archive(editionId: string): Promise<void>;
  bringBack(editionId: string): Promise<void>;
  /** Gives a variant a look of its own, at first the shared one, or the shared look. True: done. */
  setOwnLook(editionId: string, hasOwnLook: boolean): Promise<boolean>;
}

export interface EditionsOptions {
  storyboardId: string;
  step: StudioStep;
  editions: readonly EditionSummary[];
  setEditions: (editions: readonly EditionSummary[]) => void;
  flush: () => Promise<void>;
  hasUnsaved: () => boolean;
  /** Why the open variant cannot be left now; null: it can. */
  blocked: string | null;
  /** Opens a variant; `step`: where, else at the step of now. */
  onOpen: (editionId: string, step?: StudioStep) => void;
}

type OptionsRef = RefObject<EditionsOptions>;

const NOT_SAVED = 'Your last changes are not saved, so this variant stays open. Save them first (see the top of the page).';

/** Saves, then says whether the open variant can be left: throws why not. Another one reads the same script. */
async function savedAndFree(options: OptionsRef): Promise<void> {
  await options.current.flush();
  if (options.current.hasUnsaved()) throw new Error(NOT_SAVED);
  if (options.current.blocked !== null) throw new Error(options.current.blocked);
}

function useMounted(): RefObject<boolean> {
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);
  return isMounted;
}

/** One action at a time, and what went wrong with the last one. */
function useOneAction(isMounted: RefObject<boolean>) {
  const [isBusy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const isUnderWay = useRef(false);
  /** True: `act` ran to its end. */
  const run = useCallback(
    async (act: () => Promise<void>): Promise<boolean> => {
      if (isUnderWay.current) return false;
      isUnderWay.current = true;
      setBusy(true);
      setMessage(null);
      let failure: string | null = null;
      try {
        await act();
      } catch (error) {
        failure = error instanceof Error ? error.message : 'The variant could not be changed.';
      }
      isUnderWay.current = false;
      if (isMounted.current) {
        setBusy(false);
        setMessage(failure);
      }
      return failure === null;
    },
    [isMounted],
  );
  const clear = useCallback(() => setMessage(null), []);
  return { isBusy, message, run, clear };
}

/** The variants as the server has them now, with their counts. Only the last answer counts. */
function useStandings(options: OptionsRef, isMounted: RefObject<boolean>) {
  const [standings, setStandings] = useState<EditionStandings>(null);
  const asked = useRef(0);
  const refresh = useCallback(async (): Promise<void> => {
    asked.current += 1;
    const mine = asked.current;
    try {
      await options.current.flush();
      const states = await fetchEditionStates(options.current.storyboardId);
      if (!isMounted.current || mine !== asked.current) return;
      options.current.setEditions(states);
      setStandings(new Map(states.map(({ id, outdated, isLookNew }) => [id, { outdated, isLookNew }])));
    } catch {
      // See `look` of `EditionActions`.
      if (isMounted.current && mine === asked.current) setStandings(null);
    }
  }, [options, isMounted]);
  /** An answer from before a change must not undo it on the page. */
  const drop = useCallback(() => {
    asked.current += 1;
  }, []);
  return { standings, refresh, drop };
}

/** Opens and changes the variants of a storyboard, one action at a time. The page stays editable meanwhile, so it saves and looks again right before it opens another one. */
export function useEditions(options: EditionsOptions): EditionActions {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const isMounted = useMounted();
  const { isBusy, message, run, clear } = useOneAction(isMounted);
  const { standings, refresh, drop } = useStandings(optionsRef, isMounted);

  const actions = useMemo(() => {
    const leaveFor = async (editionId: string, step?: StudioStep): Promise<void> => {
      await savedAndFree(optionsRef);
      if (isMounted.current) optionsRef.current.onOpen(editionId, step);
    };
    const show = (editions: readonly EditionSummary[]): void => {
      drop();
      if (isMounted.current) optionsRef.current.setEditions(editions);
    };
    const change = async (editionId: string, patch: EditionChange): Promise<EditionSummary[]> => {
      const { editions } = await changeEdition(optionsRef.current.storyboardId, editionId, patch);
      show(editions);
      return editions;
    };
    const changeAndCount = async (editionId: string, patch: EditionChange): Promise<void> => {
      await change(editionId, patch);
      void refresh();
    };
    return {
      look: () => {
        clear();
        return refresh();
      },
      open: async (editionId: string) => {
        const { step, editions } = optionsRef.current;
        // Nothing to review there yet.
        const isEmpty = editions.find(({ id }) => id === editionId)?.versions === 0;
        await run(() => leaveFor(editionId, step === 4 && isEmpty ? 3 : undefined));
      },
      create: async (edition: NewEdition) => {
        await run(async () => {
          await savedAndFree(optionsRef);
          const { editionId, editions } = await createEdition(optionsRef.current.storyboardId, edition);
          show(editions);
          // Its format and look come next.
          await leaveFor(editionId, 1);
        });
      },
      rename: (editionId: string, name: string) => run(() => changeAndCount(editionId, { name })),
      archive: async (editionId: string) => {
        await run(async () => {
          await savedAndFree(optionsRef);
          const next = activeEditions(await change(editionId, { isArchived: true }))[0];
          if (next !== undefined) await leaveFor(next.id);
        });
      },
      bringBack: async (editionId: string) => void (await run(() => changeAndCount(editionId, { isArchived: false }))),
      setOwnLook: (editionId: string, hasOwnLook: boolean) =>
        run(async () => {
          await savedAndFree(optionsRef);
          await changeAndCount(editionId, { hasOwnLook });
        }),
    };
  }, [run, clear, refresh, drop, isMounted]);
  return useMemo(() => ({ isBusy, message, standings, ...actions }), [isBusy, message, standings, actions]);
}
