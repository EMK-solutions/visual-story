'use client';

import { useMemo } from 'react';
import { useLoadedBoard, type LoadedBoard } from './loaded-board';
import { compareVersions, type VersionComparison } from './storyboard-compare';
import { sinceUpdate } from './update-report';
import { useStoryboardVersion } from './use-storyboard-version';
import { useVersionName } from './version-name-context';

export type BaseVersion =
  | { status: 'loading'; versionId: string }
  | { status: 'failed'; versionId: string; message: string; retry: () => void }
  | {
      status: 'ready';
      versionId: string;
      board: LoadedBoard;
      /** Every difference, as *Compare* shows them. */
      comparison: VersionComparison;
      /** For the marks and the *Update* tab (`sinceUpdate`). */
      marked: VersionComparison;
    };

/** The version the shown update was made from; null for any other version. */
export function useBaseVersion(storyboardId: string, shown: LoadedBoard | null): BaseVersion | null {
  const versionId = shown?.version.mode === 'update' ? (shown.version.basedOn ?? null) : null;
  const nameOf = useVersionName();
  const view = useStoryboardVersion(storyboardId, versionId);
  const board = useLoadedBoard(view);
  const comparison = useMemo(() => (board && shown ? compareVersions(board, shown) : null), [board, shown]);
  const marked = useMemo(() => comparison && sinceUpdate(comparison, shown?.version.update?.fixed.frames ?? []), [comparison, shown]);
  const { status, retry } = view;
  const failure = view.status === 'failed' ? view.message : null;
  return useMemo((): BaseVersion | null => {
    if (versionId === null) return null;
    if (failure !== null) return { status: 'failed', versionId, message: failure, retry };
    if (status === 'loading') return { status: 'loading', versionId };
    if (board === null || comparison === null || marked === null) return { status: 'failed', versionId, message: `Version ${nameOf(versionId)} has no pictures.`, retry };
    return { status: 'ready', versionId, board, comparison, marked };
  }, [versionId, status, failure, retry, board, comparison, marked, nameOf]);
}
