'use client';

import { useCallback, useEffect, useState } from 'react';
import type { StoryboardDoc, StoryboardVersion } from '@/lib/storyboard-doc';
import { keptStoryboard } from './create-scenes';
import type { TickChoice } from './scene-ticks';
import { deleteVersions, restoreStoryboardVersion } from './studio-api';
import type { StudioStep } from './studio-steps';
import { isRunning, useCreateRun, type CreateRun } from './use-create-run';
import { useNewLook, type NewLook } from './use-new-look';
import type { StoryboardState } from './use-storyboard';

export interface StudioVersionsOptions {
  doc: StoryboardDoc;
  editionId: string;
  state: Pick<StoryboardState, 'flush' | 'hasUnsaved' | 'adopt'>;
  step: StudioStep;
  /** A run kept this version, which is shown now. */
  onMade: (version: StoryboardVersion | undefined) => void;
  /** All versions of the variant were deleted. */
  onDeleted: () => void;
}

/** A version that became the current one outside this page while Review stays: made after the one Review follows, or not. */
export type OutsideVersion = 'new' | 'other';

export type SetTickChoice = (change: TickChoice | null | ((choice: TickChoice | null) => TickChoice | null)) => void;

export interface StudioVersions {
  /** The version shown in Review; null: there is none. */
  shownVersionId: string | null;
  /** The version whose stills Create shows and its runs start from; null: there is none. */
  base: StoryboardVersion | null;
  /** The newest version. */
  newestId: string | null;
  view: (versionId: string) => void;
  /** Null: Review follows the current version, or shows it, or another step is open. */
  outside: OutsideVersion | null;
  /** Shows the current version and follows it. */
  showCurrent: () => void;
  /** Makes an earlier version the current one. */
  restore: (versionId: string) => Promise<void>;
  /** Deletes every version of the variant, for good; throws the route's sentence. */
  deleteAll: () => Promise<void>;
  run: CreateRun;
  newLook: NewLook;
  /** What the author ticked in Create on `base`; null: nothing. */
  tickChoice: TickChoice | null;
  setTickChoice: SetTickChoice;
}

/** The ticks of Create. Once another storyboard is the base they are gone, so they are not back when the author returns to the first one. */
function useTickChoice(baseId: string | null): [TickChoice | null, SetTickChoice] {
  const [choice, setChoice] = useState<TickChoice | null>(null);
  const isOld = choice !== null && choice.baseId !== baseId;
  if (isOld) setChoice(null);
  return [isOld ? null : choice, setChoice];
}

/** "New look applied." is about what the author sees now: gone with another step or version, and when a run starts. */
function useLookForgotten({ state, forget }: NewLook, step: StudioStep, shownVersionId: string | null, isRunUnderWay: boolean): void {
  const isElsewhere = state.kind === 'done' && state.versionId !== shownVersionId;
  useEffect(() => forget(), [forget, step]);
  useEffect(() => {
    if (isElsewhere || isRunUnderWay) forget();
  }, [forget, isElsewhere, isRunUnderWay]);
}

interface ShownVersion extends Pick<StudioVersions, 'shownVersionId' | 'outside' | 'showCurrent' | 'view'> {
  /** This page made that version the current one; `isViewKept`: a view of another one stays. */
  follow: (versionId: string | null, isViewKept?: boolean) => void;
}

/** The version shown: the one the author views, else the one the page follows. In Review that stays when another becomes the current one outside this page. */
function useShownVersion({ versions, currentVersionId }: StoryboardDoc, step: StudioStep): ShownVersion {
  const [viewedId, setViewedId] = useState<string | null>(null);
  const [followedId, setFollowedId] = useState(currentVersionId);
  // Any of them can have been deleted in another window.
  const known = (id: string | null): string | null => (versions.some((version) => version.id === id) ? id : null);
  const followed = known(followedId);
  const shownVersionId = known(viewedId) ?? followed ?? currentVersionId ?? versions.at(-1)?.id ?? null;
  const isAtCurrent = currentVersionId !== null && shownVersionId === currentVersionId;
  // Set while drawing, so that no page is seen in between.
  if ((step !== 4 || isAtCurrent) && followedId !== currentVersionId) setFollowedId(currentVersionId);
  if (isAtCurrent && viewedId !== null) setViewedId(null);

  const placeOf = (id: string): number => versions.findIndex((version) => version.id === id);
  const isLeft = step === 4 && currentVersionId !== null && followed !== null && followed !== currentVersionId && !isAtCurrent;
  const outside = !isLeft ? null : placeOf(currentVersionId) > placeOf(followed) ? 'new' : 'other';
  const follow = useCallback((versionId: string | null, isViewKept = false) => {
    if (!isViewKept) setViewedId(null);
    setFollowedId(versionId);
  }, []);
  const showCurrent = useCallback(() => follow(currentVersionId), [follow, currentVersionId]);
  return { shownVersionId, outside, showCurrent, view: setViewedId, follow };
}

/** Which version the studio shows and works on, and what makes a new one: a run, *Apply new look*, *Restore*. */
export function useStudioVersions({ doc, editionId, state, step, onMade, onDeleted }: StudioVersionsOptions): StudioVersions {
  const { flush, hasUnsaved, adopt } = state;
  const { shownVersionId, outside, showCurrent, view, follow } = useShownVersion(doc, step);
  const base = keptStoryboard(doc.versions, shownVersionId);
  const [tickChoice, setTickChoice] = useTickChoice(base?.id ?? null);
  const run = useCreateRun({
    storyboardId: doc.id,
    editionId,
    flush,
    hasUnsaved,
    onKept: (server, versionId) => {
      adopt(server);
      follow(versionId);
      setTickChoice(null);
      onMade(server.versions.find((version) => version.id === versionId));
    },
  });
  const newLook = useNewLook({
    storyboardId: doc.id,
    flush,
    hasUnsaved,
    onKept: (server, versionId) => {
      adopt(server);
      follow(versionId);
      // The scenes are the same in another look, so the ticks go along.
      const basedOn = server.versions.find((version) => version.id === versionId)?.basedOn;
      setTickChoice((choice) => (choice !== null && choice.baseId === basedOn ? { ...choice, baseId: versionId } : choice));
    },
  });
  useLookForgotten(newLook, step, shownVersionId, isRunning(run));
  const restore = useCallback(
    async (versionId: string): Promise<void> => {
      adopt(await restoreStoryboardVersion(doc.id, versionId));
      // The restored version is now the current one; a view of another version stays.
      follow(versionId, true);
    },
    [adopt, doc.id, follow],
  );
  const lastId = doc.versions.at(-1)?.id ?? null;
  const { clear } = run;
  const deleteAll = useCallback(async (): Promise<void> => {
    if (lastId === null) return;
    adopt(await deleteVersions(doc.id, editionId, lastId));
    follow(null);
    clear();
    onDeleted();
  }, [adopt, doc.id, editionId, lastId, clear, follow, onDeleted]);
  // The version a run of this page makes can be seen by a look before the run answers.
  const isMaking = isRunning(run) || newLook.state.kind === 'applying';
  return { shownVersionId, base, newestId: lastId, view, outside: isMaking ? null : outside, showCurrent, restore, deleteAll, run, newLook, tickChoice, setTickChoice };
}
