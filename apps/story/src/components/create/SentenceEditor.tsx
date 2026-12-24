'use client';

import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { spokenLine } from '@/lib/scene-draft';
import { heardWords } from './draft-words';
import { PAGE_FIELD } from './page-field';

export interface SentenceEditorProps {
  text: string;
  /** What was heard: it comes back when the field is blank. */
  heard: string;
  /** It is of a written script. */
  isWritten?: boolean;
  onType: (text: string) => void;
  /** On *Enter*, and when the author leaves the field; `isLeft`: the focus is elsewhere already. */
  onKeep: (text: string, isLeft: boolean) => void;
  /** On *Esc*. */
  onCancel: () => void;
}

/** About one line of the page, where the browser does not fit the field to its words. */
const LINE_CHARS = 70;
/** A sentence is one line: a pasted line break becomes a space. */
const withoutBreaks = (text: string): string => text.replace(/\s*[\r\n]+\s*/g, ' ');

/** Whether these words will stand there instead of the heard ones. */
function isCorrection(value: string, heard: string): boolean {
  const kept = spokenLine(value);
  return kept !== '' && kept !== spokenLine(heard);
}

/** The words of a sentence in a field, in their place in the row. */
export function SentenceEditor({ text, heard, isWritten = false, onType, onKeep, onCancel }: SentenceEditorProps) {
  const [value, setValue] = useState(text);
  const field = useRef<HTMLTextAreaElement>(null);
  /** The field goes away with its focus, and some browsers then say that it was left. */
  const isOver = useRef(false);
  useLayoutEffect(() => {
    field.current?.focus();
    field.current?.setSelectionRange(text.length, text.length);
    // Only when it opens.
  }, []);

  const end = (act: () => void): void => {
    if (isOver.current) return;
    isOver.current = true;
    act();
  };
  const type = (next: string): void => {
    setValue(next);
    onType(next);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    end(event.key === 'Enter' ? () => onKeep(value, false) : onCancel);
  };
  const onBlur = ({ currentTarget }: FocusEvent) => {
    // The author went to another window: the field still has the focus of the page.
    if (document.activeElement === currentTarget) return;
    end(() => onKeep(value, true));
  };
  return (
    <div className="min-w-0">
      <textarea
        ref={field}
        aria-label="Correct the words"
        rows={Math.max(1, Math.ceil((value || heard).length / LINE_CHARS))}
        value={value}
        // What comes back when the field is blank, with its room.
        placeholder={heard}
        onChange={(event) => type(withoutBreaks(event.target.value))}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        className={`${PAGE_FIELD} block field-sizing-content w-full resize-none py-1 text-[15px]`}
      />
      {/* Here already, so that nothing moves under the pointer when the field is left by a click. */}
      {isCorrection(value, heard) ? <p className="px-2 pb-1 text-[13px] text-slate-600">{heardWords(heard, isWritten)}</p> : null}
    </div>
  );
}
