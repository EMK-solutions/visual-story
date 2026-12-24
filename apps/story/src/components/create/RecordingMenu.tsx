import { MENU_ITEM } from './page-field';
import { TopBarMenu } from './TopBarMenu';

export interface RecordingMenuProps {
  /** Of the recording in the list, from 1. */
  number: number;
  hasWords: boolean;
  isLocked: boolean;
  /** Left out: no *Choose scenes*. */
  onChooseScenes?: () => void;
  onFindWords: () => void;
  onDelete: () => void;
}

/** What else can be done with a recording. */
export function RecordingMenu({ number, hasWords, isLocked, onChooseScenes, onFindWords, onDelete }: RecordingMenuProps) {
  return (
    <TopBarMenu label="⋯" name={`Actions for recording ${number}`} isNarrow>
      {(close) => {
        // Closing puts the focus on the menu's button; the action comes after it and has the last word.
        const closeAnd = (act: () => void) => () => {
          close();
          act();
        };
        return (
          <div className="flex flex-col">
            {hasWords && onChooseScenes !== undefined ? (
              <button type="button" disabled={isLocked} onClick={closeAnd(onChooseScenes)} className={MENU_ITEM}>
                Choose scenes
              </button>
            ) : null}
            {hasWords ? null : (
              <button type="button" disabled={isLocked} onClick={closeAnd(onFindWords)} className={MENU_ITEM}>
                Find the words
              </button>
            )}
            <button type="button" disabled={isLocked} onClick={closeAnd(onDelete)} className={MENU_ITEM}>
              Delete
            </button>
          </div>
        );
      }}
    </TopBarMenu>
  );
}
