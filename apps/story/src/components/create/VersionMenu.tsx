'use client';

import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { LoadedBoard } from './loaded-board';
import { TopBarMenu } from './TopBarMenu';
import { UpdateNotesPanel } from './UpdateNotesPanel';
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
}

/** "Version 3 of 3": the picker, the version's data and *Restore*; for an update version also the notes it was sent. */
export function VersionMenu({ versions, currentVersionId, version, board, onView, onRestore }: VersionMenuProps) {
  const position = versions.findIndex((one) => one.id === version.id) + 1;
  const label = (
    <>
      <span>
        Version {position} of {versions.length}
      </span>
      {version.id !== currentVersionId && <span className="text-slate-500"> · not current</span>}
    </>
  );
  return (
    <TopBarMenu label={label}>
      {() => (
        <div className="space-y-3">
          <VersionBar versions={versions} currentVersionId={currentVersionId} version={version} onView={onView} onRestore={onRestore} />
          {board !== null && board.version.mode === 'update' && <UpdateNotesPanel version={board.version} view={board.view} />}
        </div>
      )}
    </TopBarMenu>
  );
}
