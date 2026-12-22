'use client';

import { TopBarMenu } from './TopBarMenu';

export interface ScenePageMenuProps {
  isFirst: boolean;
  isLast: boolean;
  canAdd: boolean;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const ITEM = 'min-h-9 rounded px-2 text-left text-sm text-slate-800 hover:bg-slate-100 disabled:opacity-40';

/** What can be done with the open scene as a whole. The moves keep the menu open for the next press. */
export function ScenePageMenu({ isFirst, isLast, canAdd, onMove, onDuplicate, onDelete }: ScenePageMenuProps) {
  return (
    <TopBarMenu label="⋯" name="Move, duplicate or delete this scene" isNarrow>
      {(close) => {
        // Closing puts the focus on the menu's button; the action comes after it and has the last word.
        const closeAnd = (act: () => void) => () => {
          close();
          act();
        };
        return (
          <div className="flex flex-col">
            <button type="button" className={ITEM} disabled={isFirst} onClick={() => onMove(-1)}>
              Move up
            </button>
            <button type="button" className={ITEM} disabled={isLast} onClick={() => onMove(1)}>
              Move down
            </button>
            <button type="button" className={ITEM} disabled={!canAdd} onClick={closeAnd(onDuplicate)}>
              Duplicate
            </button>
            <button type="button" className={ITEM} onClick={closeAnd(onDelete)}>
              Delete
            </button>
          </div>
        );
      }}
    </TopBarMenu>
  );
}
