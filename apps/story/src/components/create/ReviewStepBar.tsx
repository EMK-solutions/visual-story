'use client';

import { useMemo, type ReactNode } from 'react';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardSettings, StoryboardVersion } from '@/lib/storyboard-doc';
import { ApplyNewLook } from './ApplyNewLook';
import { DeleteVersions } from './DeleteVersions';
import { hasSeveral } from './edition-words';
import type { LoadedBoard } from './loaded-board';
import { newLookOffer } from './new-look';
import type { ReviewActions } from './review-actions';
import type { ReviewScript } from './review-scenes';
import { ReviewTopBar } from './ReviewTopBar';
import type { CompareState } from './use-compare';
import { isRunning } from './use-create-run';
import type { NewLook } from './use-new-look';
import type { UpdateTabs } from './use-update-tabs';

/** What step 4 hands on to its top bar. */
export interface ReviewStepBarInput {
  /** All variants of the storyboard and the open one; absent: *Compare* knows this one only. */
  variants?: { editionId: string; editions: readonly EditionSummary[] };
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The version shown. */
  versionId: string;
  onView: (versionId: string) => void;
  /** Notes, approvals and the run; absent: step 4 is view only. */
  actions?: ReviewActions;
  /** Which versions have the *Update* tab open; absent: none, and no way to open one. */
  updateTabs?: UpdateTabs;
  /** The script as it is now; absent: the version stands alone. */
  script?: ReviewScript;
  /** *Apply new look* in the version menu, with the settings now; shown with `actions` only. */
  look?: { settings: StoryboardSettings; newLook: NewLook };
  /** The studio's name, steps and save state, first in the top bar. */
  head: ReactNode;
}

export interface ReviewStepBarProps extends ReviewStepBarInput {
  shown: StoryboardVersion | null;
  board: LoadedBoard | null;
  /** The scenes that are new or changed. */
  toCreate: readonly string[];
  compare: CompareState;
}

/** The top bar of step 4 with what its menus do; another version, or the *Update* tab of one, ends *Compare*. */
export function ReviewStepBar({ variants, versions, currentVersionId, versionId, onView, actions, updateTabs, script, look, head, shown, board, toCreate, compare }: ReviewStepBarProps) {
  const settings = look?.settings ?? null;
  const offer = useMemo(() => (settings === null || board === null ? null : newLookOffer(settings, board)), [settings, board]);
  const variantName = variants !== undefined && hasSeveral(variants.editions) ? (variants.editions.find(({ id }) => id === variants.editionId)?.name ?? null) : null;
  const isApplyingLook = look?.newLook.state.kind === 'applying';
  const thenLeaveCompare = (act: (id: string) => void) => (id: string) => {
    compare.choose(null);
    act(id);
  };
  return (
    <ReviewTopBar
      head={head}
      versions={versions}
      currentVersionId={currentVersionId}
      shown={shown}
      board={board}
      compare={{ isOn: board !== null && compare.compareWith !== null, canCompare: compare.canCompare, onToggle: compare.toggle }}
      onView={thenLeaveCompare(onView)}
      actions={actions}
      newLook={look && actions && <ApplyNewLook offer={offer} newLook={look.newLook} shownId={versionId} isOff={isRunning(actions.run)} />}
      deleteAll={actions && <DeleteVersions count={versions.length} variantName={variantName} isOff={isRunning(actions.run) || isApplyingLook} onDelete={actions.deleteAll} />}
      isApplyingLook={isApplyingLook}
      toCreate={script && toCreate.length > 0 ? { count: toCreate.length, onCreate: () => script.onCreate(toCreate) } : undefined}
      onShowUpdate={updateTabs && thenLeaveCompare(updateTabs.open)}
    />
  );
}
