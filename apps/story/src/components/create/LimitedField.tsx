'use client';

import { useId, useLayoutEffect, useRef, useState, type ClipboardEvent } from 'react';
import { counterText, cutNote, fitPaste, normalisePaste, showsCounter } from './paste-fit';

export interface LimitedFieldProps {
  kind: 'input' | 'textarea';
  /** The field's accessible name, so the counter and the note inside its label stay out of it. */
  label: string;
  value: string;
  limit: number;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  className?: string;
  disabled?: boolean;
  'data-field'?: string;
  'data-draft'?: string;
}

type Field = HTMLInputElement | HTMLTextAreaElement;

export function LimitedField({ kind, label, value, limit, onChange, placeholder, rows, className, disabled, 'data-field': dataField, 'data-draft': dataDraft }: LimitedFieldProps) {
  const [note, setNote] = useState<string | null>(null);
  const counterId = useId();
  const ref = useRef<Field | null>(null);
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return;
    ref.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const onPaste = (event: ClipboardEvent<Field>) => {
    const field = event.currentTarget;
    const fit = fitPaste(value, field.selectionStart ?? value.length, field.selectionEnd ?? value.length, normalisePaste(event.clipboardData.getData('text'), kind), limit);
    if (fit.cut === 0) {
      setNote(null);
      return;
    }
    event.preventDefault();
    caret.current = fit.caret;
    setNote(cutNote(limit, fit.cut));
    onChange(fit.value);
  };

  const shared = {
    ref: (element: Field | null) => {
      ref.current = element;
    },
    className,
    'aria-label': label,
    'aria-describedby': showsCounter(value.length, limit) ? counterId : undefined,
    maxLength: limit,
    placeholder,
    disabled,
    value,
    'data-field': dataField,
    'data-draft': dataDraft,
    onPaste,
  };
  const onType = (next: string) => {
    setNote(null);
    onChange(next);
  };
  return (
    <>
      {kind === 'input' ? (
        <input type="text" {...shared} onChange={(event) => onType(event.target.value)} />
      ) : (
        <textarea rows={rows} {...shared} onChange={(event) => onType(event.target.value)} />
      )}
      {showsCounter(value.length, limit) ? <span id={counterId} className="self-end font-normal text-slate-500">{counterText(value.length, limit)}</span> : null}
      <p role="status" aria-live="polite" className={`font-normal text-amber-700${note === null ? ' sr-only' : ''}`}>
        {note ?? ''}
      </p>
    </>
  );
}
