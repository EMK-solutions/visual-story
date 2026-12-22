'use client';

import { updateRequestOf } from '@/lib/storyboard-notes';
import { boardReview } from './board-review';
import type { LoadedBoard } from './loaded-board';
import type { ReviewActions } from './review-actions';
import { TopBarMenu } from './TopBarMenu';
import { UpdateBar } from './UpdateBar';

export interface UpdateMenuProps {
  board: LoadedBoard;
  actions: ReviewActions;
}

/** "Update storyboard · 2 notes": always opens, so that the reason why an update cannot run can be read. */
export function UpdateMenu({ board, actions }: UpdateMenuProps) {
  const { version, sheet, view } = board;
  const count = updateRequestOf(actions.notes, actions.approvals, version.id, sheet).request.notes.length;
  const { isLocked } = boardReview(actions, version.id);
  return (
    <TopBarMenu isPrimary label={`Update storyboard · ${count} ${count === 1 ? 'note' : 'notes'}`}>
      {(close) => (
        <UpdateBar
          version={version}
          sheet={sheet}
          view={view}
          actions={actions}
          isLocked={isLocked}
          onUpdate={() => {
            close();
            void actions.run.update(version.id);
          }}
        />
      )}
    </TopBarMenu>
  );
}
