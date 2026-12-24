'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { oneLine } from '@/lib/storyboard-scenes';
import { heardWords } from './draft-words';
import { PAGE_FIELD } from './page-field';

export interface SentenceEditorProps {
  text: string;
  /** What was heard: it comes back when the field is blank. */
  heard: string;
  /** It is of a written script. */
  isWritten?: boolean;
  /** On *Enter*, and when the author leaves the field; `isLeft`: the focus is elsewhere already. */
  onKeep: (text: string, isLeft: boolean) => void;
  /** On *Esc*. */
  onCancel: () => void;
}

/** About one line of the page, where the browser does not fit the field to its words. */
const LINE_CHARS = 70;
/** A sentence is one line: a pasted line break becomes a space. */
const withoutBreaks = (text: string): string => text.replace(/\s*[\r\n]+\s*/g, ' ');

/** The words of a sentence in a field, in their place in the row. */
export function SentenceEditor({ text, heard, isWritten = false, onKeep, onCancel }: SentenceEditorProps) {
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
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    end(event.key === 'Enter' ? () => onKeep(value, false) : onCancel);
  };
  const isCorrected = value.trim() !== '' && oneLine(value) !== oneLine(heard);
  return (
    <div className="min-w-0">
      <textarea
        ref={field}
        aria-label="Correct the words"
        rows={Math.max(1, Math.ceil(value.length / LINE_CHARS))}
        value={value}
        onChange={(event) => setValue(withoutBreaks(event.target.value))}
        onKeyDown={onKeyDown}
        onBlur={() => end(() => onKeep(value, true))}
        className={`${PAGE_FIELD} block field-sizing-content w-full resize-none py-1 text-[15px]`}
      />
      {/* Here already, so that nothing moves under the pointer when the field is left by a click. */}
      {isCorrected ? <p className="px-2 pb-1 text-[13px] text-slate-600">{heardWords(heard, isWritten)}</p> : null}
    </div>
  );
}
