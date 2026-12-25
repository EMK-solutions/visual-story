'use client';

import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { updateRequestOf } from '@/lib/storyboard-notes';
import type { LoadedBoard } from './loaded-board';
import type { ReviewActions } from './review-actions';
import { TopBarMenu } from './TopBarMenu';
import { UpdateMenuBody } from './UpdateMenuBody';

export interface UpdateMenuProps {
  board: LoadedBoard;
  versions: readonly StoryboardVersion[];
  actions: ReviewActions;
  /** A new look is being made: no update starts. */
  isApplyingLook?: boolean;
}

/** "Update storyboard · 2 notes", "Update draft · 2 notes": always opens, so that the reason why an update cannot run can be read. */
export function UpdateMenu({ board, versions, actions, isApplyingLook = false }: UpdateMenuProps) {
  const { version, sheet, kind } = board;
  const count = updateRequestOf(actions.notes, actions.approvals, version.id, sheet).request.notes.length;
  return (
    <TopBarMenu isPrimary label={`Update ${kind === 'animated' ? 'draft' : 'storyboard'} · ${count} ${count === 1 ? 'note' : 'notes'}`}>
      {(close) => (
        <UpdateMenuBody
          board={board}
          versions={versions}
          actions={actions}
          isApplyingLook={isApplyingLook}
          onStart={() => {
            close();
            void actions.run.update(version.id);
          }}
        />
      )}
    </TopBarMenu>
  );
}
