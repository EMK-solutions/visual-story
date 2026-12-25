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

export type SetTickChoice = (change: TickChoice | null | ((choice: TickChoice | null) => TickChoice | null)) => void;

export interface StudioVersions {
  /** The version shown in Review; null: there is none. */
  shownVersionId: string | null;
  /** The storyboard whose stills Create shows and its runs start from; null: there is none. */
  base: StoryboardVersion | null;
  /** The newest version that has key frames. */
  newestId: string | null;
  view: (versionId: string) => void;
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

/** Which version the studio shows and works on, and what makes a new one: a run, *Apply new look*, *Restore*. */
export function useStudioVersions({ doc, editionId, state, step, onMade, onDeleted }: StudioVersionsOptions): StudioVersions {
  const { flush, hasUnsaved, adopt } = state;
  const [viewedVersionId, setViewedVersionId] = useState<string | null>(null);
  // A version viewed here can have been deleted in another window.
  const viewed = doc.versions.some(({ id }) => id === viewedVersionId) ? viewedVersionId : null;
  const shownVersionId = viewed ?? doc.currentVersionId ?? doc.versions.at(-1)?.id ?? null;
  const base = keptStoryboard(doc.versions, shownVersionId);
  const [tickChoice, setTickChoice] = useTickChoice(base?.id ?? null);
  const run = useCreateRun({
    storyboardId: doc.id,
    editionId,
    flush,
    hasUnsaved,
    onKept: (server, versionId) => {
      adopt(server);
      setViewedVersionId(versionId);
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
      setViewedVersionId(versionId);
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
      setViewedVersionId((viewed) => (viewed === versionId ? null : viewed));
    },
    [adopt, doc.id],
  );
  const lastId = doc.versions.at(-1)?.id ?? null;
  const { clear } = run;
  const deleteAll = useCallback(async (): Promise<void> => {
    if (lastId === null) return;
    adopt(await deleteVersions(doc.id, editionId, lastId));
    setViewedVersionId(null);
    clear();
    onDeleted();
  }, [adopt, doc.id, editionId, lastId, clear, onDeleted]);
  return { shownVersionId, base, newestId: keptStoryboard(doc.versions, null)?.id ?? null, view: setViewedVersionId, restore, deleteAll, run, newLook, tickChoice, setTickChoice };
}
