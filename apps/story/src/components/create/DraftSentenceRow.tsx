import { memo } from 'react';
import type { DraftSentence } from '@/lib/scene-draft';
import { formatElapsed } from './create-outcome';
import { heardWords, START_SCENE } from './draft-words';
import { TEXT_BUTTON } from './option-card';
import { SentenceEditor } from './SentenceEditor';
import type { DraftActions } from './use-draft-actions';
import { draftTarget } from './use-draft-focus';

export interface DraftSentenceRowProps {
  sentence: DraftSentence;
  /** Its words as they are now. */
  text: string;
  /** 'Recording 2 · Microphone' above the first sentence of a recording; null: nothing. */
  recording: string | null;
  /** Its scene starts with it already. */
  isFirst: boolean;
  isPlaying: boolean;
  /** Its words are in a field. */
  isEditing: boolean;
  isLocked: boolean;
  /** Always the same object. */
  actions: DraftActions;
}

const GRID = 'group grid items-start gap-x-3 rounded-md hover:bg-slate-50';
/** ▶, the time, the words, and *Start a scene here*, which goes under the words on a narrow page. */
const SPOKEN_GRID = `${GRID} grid-cols-[2.125rem_2.75rem_minmax(0,1fr)] sm:grid-cols-[2.125rem_2.75rem_minmax(0,1fr)_auto]`;
/** The same without a sound. */
const WRITTEN_GRID = `${GRID} grid-cols-[minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_auto]`;

/** One sentence: hear it, its time in the recording, its words, which a click opens in a field, and a scene that starts with it. Remembered: there can be 250. */
export const DraftSentenceRow = memo(function DraftSentenceRow({ sentence, text, recording, isFirst, isPlaying, isEditing, isLocked, actions }: DraftSentenceRowProps) {
  const { id, part } = sentence;
  const isWritten = part === null;
  return (
    <li>
      {recording === null ? null : <p className="pt-1 pl-[2.875rem] text-[13px] break-all text-slate-600">{recording}</p>}
      <div className={isWritten ? WRITTEN_GRID : SPOKEN_GRID}>
        {part === null ? null : (
          <>
            <button type="button" aria-label={`${isPlaying ? 'Stop' : 'Play'}: ${text}`} onClick={() => actions.playSentence(sentence)} className="size-[34px] rounded-md text-sm text-slate-700 hover:bg-slate-100">
              <span aria-hidden>{isPlaying ? '■' : '▶'}</span>
            </button>
            <span className="py-2 text-[13px] text-slate-600 tabular-nums">{formatElapsed(part.fromSeconds)}</span>
          </>
        )}
        {isEditing ? (
          <SentenceEditor text={text} heard={sentence.heard} isWritten={isWritten} onType={(next) => actions.type(sentence, next)} onKeep={(next, isLeft) => actions.keepText(sentence, next, isLeft)} onCancel={() => actions.cancelEdit(id)} />
        ) : (
          <div className="min-w-0">
            <button type="button" data-draft={draftTarget.words(id)} title="Correct the words" disabled={isLocked} onClick={() => actions.edit(id)} className="w-full cursor-text rounded-md border border-transparent px-2 py-1 text-left text-[15px] break-words text-slate-900 hover:border-slate-300 disabled:cursor-default disabled:border-transparent">
              {text}
            </button>
            {text === sentence.heard ? null : <p className="px-2 pb-1 text-[13px] text-slate-600">{heardWords(sentence.heard, isWritten)}</p>}
          </div>
        )}
        {isFirst ? null : (
          // Seen with the pointer or the focus in the row; a touch screen has no pointer over it.
          <button
            type="button"
            data-draft={draftTarget.start(id)}
            aria-label={`${START_SCENE}: ${text}`}
            disabled={isLocked}
            onClick={() => actions.start(id)}
            className={`${TEXT_BUTTON} opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 disabled:invisible ${isWritten ? '' : 'max-sm:col-start-3'} pointer-coarse:opacity-100`}
          >
            {START_SCENE}
          </button>
        )}
      </div>
    </li>
  );
});
