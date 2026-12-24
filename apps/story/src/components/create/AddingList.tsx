import type { AddItem } from './adding';
import { TEXT_BUTTON } from './option-card';
import { DROP_TAKE_QUESTION, isUnsavedTake, itemWords } from './recording-words';

export interface AddingListProps {
  items: readonly AddItem[];
  /** Something else is under way, or waits for an answer. */
  isLocked: boolean;
  onRetry: (key: number) => void;
  onHide: (key: number) => void;
}

/** The sounds on their way to recordings with words, each with how far it is or why it failed. */
export function AddingList({ items, isLocked, onRetry, onHide }: AddingListProps) {
  if (items.length === 0) return null;
  const hide = (item: AddItem) => {
    if (!isUnsavedTake(item) || window.confirm(DROP_TAKE_QUESTION)) onHide(item.key);
  };
  return (
    <ul aria-label="Being added" className="flex flex-col gap-1.5 text-sm">
      {items.map((item) => (
        <li key={item.key} className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-semibold break-all text-slate-900">{item.name}</span>
          {item.stage === 'failed' ? (
            <>
              <span role="alert" className="min-w-0 text-amber-800">
                {itemWords(item)}
              </span>
              {item.canRetry ? (
                <button type="button" aria-label={`Try again: ${item.name}`} disabled={isLocked} onClick={() => onRetry(item.key)} className={`${TEXT_BUTTON} disabled:cursor-not-allowed disabled:opacity-40`}>
                  Try again
                </button>
              ) : null}
              <button type="button" aria-label={`Hide: ${item.name}`} onClick={() => hide(item)} className={TEXT_BUTTON}>
                Hide
              </button>
            </>
          ) : (
            <span className="text-slate-600 tabular-nums">{itemWords(item)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
