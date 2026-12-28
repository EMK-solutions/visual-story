'use client';

import type { ReactNode } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { LoadedBoard } from './loaded-board';
import { versionKind } from '@/lib/version-kind';
import { versionNameIn } from '@/lib/version-names';
import { TopBarMenu } from './TopBarMenu';
import { versionLabel, versionPlace } from './studio-steps';
import { countWords } from './update-report';
import { VersionBar } from './VersionBar';

export interface VersionMenuProps {
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The version shown. */
  version: StoryboardVersion;
  /** Null while it loads and for a version without a board. */
  board: LoadedBoard | null;
  onView: (versionId: string) => void;
  /** Absent: no *Restore*. */
  onRestore?: () => Promise<void>;
  /** *Apply new look*, under the version's data. */
  newLook?: ReactNode;
  /** *Delete all versions*, last. */
  deleteAll?: ReactNode;
  /** Opens the *Update* tab of the version shown. */
  onShowUpdate?: () => void;
}

/** "Version 3 of 3" (`versionPlace`), with the kind of an animated draft, which opens in the player: the picker, the version's data and *Restore*; for an update version also what came of its notes. */
export function VersionMenu({ versions, currentVersionId, version, board, onView, onRestore, newLook, deleteAll, onShowUpdate }: VersionMenuProps) {
  const label = (
    <>
      <span>{versionPlace(versions, version.id)}</span>
      {versionKind(version) === 'animated' && <span> · {versionLabel(version)}</span>}
      {version.id !== currentVersionId && <span className="text-slate-500"> · not current</span>}
    </>
  );
  return (
    <TopBarMenu label={label}>
      {(close) => (
        <div className="space-y-3">
          <VersionBar versions={versions} currentVersionId={currentVersionId} version={version} onView={onView} onRestore={onRestore} />
          {newLook}
          {board !== null && board.version.mode === 'update' && (
            <div className="space-y-1 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
              <p className="font-semibold text-slate-900">Update of {board.version.basedOn === undefined ? '?' : versionNameIn(versions)(board.version.basedOn)}</p>
              <p className="text-slate-600">{board.version.update ? countWords(board.version.update) : 'No record of the notes of this update.'}</p>
              {onShowUpdate && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onShowUpdate();
                  }}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Show this update
                </button>
              )}
            </div>
          )}
          {deleteAll}
        </div>
      )}
    </TopBarMenu>
  );
}
