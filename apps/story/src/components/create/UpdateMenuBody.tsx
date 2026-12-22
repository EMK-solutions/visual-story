'use client';

import { useMemo } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { boardReview } from './board-review';
import type { LoadedBoard } from './loaded-board';
import type { ReviewActions } from './review-actions';
import { updateSummary } from './update-summary';
import { UpdateSummary } from './UpdateSummary';
import { useFrameParts } from './use-frame-parts';

export interface UpdateMenuBodyProps {
  board: LoadedBoard;
  versions: readonly StoryboardVersion[];
  actions: ReviewActions;
  isApplyingLook: boolean;
  onStart: () => void;
}

const LOOK_FIRST = 'A new look is being applied. Wait until it is done.';

/** The content of the update menu. It is mounted only while the menu is open, so no summary is made while the author types notes. */
export function UpdateMenuBody({ board, versions, actions, isApplyingLook, onStart }: UpdateMenuBodyProps) {
  const partsOf = useFrameParts(board.project, board.sheet);
  const summary = useMemo(() => updateSummary(board, versions, actions, partsOf), [board, versions, actions, partsOf]);
  return <UpdateSummary summary={isApplyingLook ? { ...summary, reason: LOOK_FIRST } : summary} versionId={board.version.id} isLocked={boardReview(actions, board.version.id).isLocked} onStart={onStart} />;
}
