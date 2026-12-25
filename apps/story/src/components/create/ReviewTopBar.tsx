'use client';

import type { ReactNode } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { LoadedBoard } from './loaded-board';
import type { ReviewActions } from './review-actions';
import { RunStatus } from './RunStatus';
import { StudioTopBar } from './StudioTopBar';
import { UpdateMenu } from './UpdateMenu';
import { isRunning } from './use-create-run';
import { VersionMenu } from './VersionMenu';

/** The *Compare* toggle: on, off, or disabled when there is no other storyboard or update version. */
interface CompareToggle {
  isOn: boolean;
  canCompare: boolean;
  onToggle: () => void;
}

/** How many scenes of the script are new or changed, and the way to Create with them ticked. */
export interface ScenesToCreate {
  count: number;
  onCreate: () => void;
}

export interface ReviewTopBarProps {
  /** Name, steps and save state. */
  head: ReactNode;
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  shown: StoryboardVersion | null;
  board: LoadedBoard | null;
  compare: CompareToggle;
  onView: (versionId: string) => void;
  actions?: ReviewActions;
  /** *Apply new look* of the version shown, for its menu. */
  newLook?: ReactNode;
  /** *Delete all versions*, last in the version menu. */
  deleteAll?: ReactNode;
  /** A new look is being made: no update starts. */
  isApplyingLook?: boolean;
  /** To Create with the scenes that need key frames; absent: none does. */
  toCreate?: ScenesToCreate;
  /** Opens the *Update* tab of a version; absent: no such button. */
  onShowUpdate?: (versionId: string) => void;
}

const BUTTON = 'rounded-md border border-slate-300 px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50';

interface RunOrUpdateProps extends Pick<ReviewTopBarProps, 'board' | 'versions' | 'isApplyingLook'> {
  actions: ReviewActions;
  isComparing: boolean;
}

/** The run while it saves or asks, also during *Compare* and while a version loads; else *Update storyboard*. */
function RunOrUpdate({ board, versions, actions, isApplyingLook, isComparing }: RunOrUpdateProps) {
  const { state } = actions.run;
  if (state.kind === 'saving' || state.kind === 'asking') return <RunStatus state={state} />;
  return board !== null && !isComparing ? <UpdateMenu board={board} versions={versions} actions={actions} isApplyingLook={isApplyingLook} /> : null;
}

/** The one row on top of step 4: the studio's head, then the version menu, *Compare* and *Update storyboard*. */
export function ReviewTopBar({ head, versions, currentVersionId, shown, board, compare, onView, actions, newLook, deleteAll, isApplyingLook, toCreate, onShowUpdate }: ReviewTopBarProps) {
  const canCreate = board !== null && !compare.isOn && !(actions && isRunning(actions.run));
  return (
    <StudioTopBar head={head}>
      {shown !== null && (
        <VersionMenu versions={versions} currentVersionId={currentVersionId} version={shown} board={board} onView={onView} onRestore={actions ? () => actions.restore(shown.id) : undefined} newLook={newLook} deleteAll={deleteAll} onShowUpdate={onShowUpdate && (() => onShowUpdate(shown.id))} />
      )}
      {board !== null && (
        <button type="button" aria-pressed={compare.isOn} disabled={!compare.canCompare} onClick={compare.onToggle} className={`${BUTTON} ${compare.isOn ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
          Compare
        </button>
      )}
      {canCreate && toCreate && (
        <button type="button" onClick={toCreate.onCreate} className={`${BUTTON} text-slate-700 hover:bg-slate-50`}>
          {toCreate.count === 1 ? '1 scene needs key frames' : `${toCreate.count} scenes need key frames`}
        </button>
      )}
      {actions && <RunOrUpdate board={board} versions={versions} actions={actions} isApplyingLook={isApplyingLook} isComparing={compare.isOn} />}
    </StudioTopBar>
  );
}
