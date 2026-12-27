'use client';

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { fontOf, fontStack, MAX_STEP_WORDS, type Project, type TextBox } from '@visual-flow/story-core';
import { placeStyle } from './picture-place';
import type { EditableText } from './text-editing';

export interface TextEditFieldProps {
  project: Project;
  text: EditableText;
  /** Where it is, in shares of the view. */
  box: TextBox;
  /** The width of the view in pixels of the output, which the size of the letters is told in. */
  viewWidth: number;
  onKeep: (words: string) => void;
  /** The typing is over; `byKey`: the focus is still in the field. */
  onDone: (byKey: boolean) => void;
}

/** Letters are never typed smaller than this. */
const LEAST_PX = 13;
const DEFAULT_SIZE = 28;

/**
 * The words of a text, typed where they stand. Ctrl+Enter keeps them, as does a click outside; in anything but running
 * text Enter does too. Esc drops them.
 */
export function TextEditField({ project, text, box, viewWidth, onKeep, onDone }: TextEditFieldProps) {
  const { style, words } = text;
  const [typed, setTyped] = useState(String(words[0]?.value ?? ''));
  const field = useRef<HTMLTextAreaElement>(null);
  // Set once the words were kept or dropped by a key: the focus that leaves then says nothing.
  const isOver = useRef(false);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, []);
  useLayoutEffect(() => {
    const area = field.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight}px`;
  }, [typed]);
  const end = (isKept: boolean, byKey: boolean) => {
    if (isOver.current) return;
    isOver.current = true;
    if (isKept) onKeep(typed);
    onDone(byKey);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    // While letters are put together (Japanese, Chinese) these keys belong to them.
    if (event.nativeEvent.isComposing) return;
    const isEnter = event.key === 'Enter' && (event.ctrlKey || event.metaKey || (style?.isBody !== true && !event.shiftKey));
    if (!isEnter && event.key !== 'Escape') return;
    event.preventDefault();
    end(isEnter, true);
  };
  const place = placeStyle({ ...box, width: Math.max(box.width, 0.12) });
  const size = ((style?.size ?? DEFAULT_SIZE) / viewWidth) * 100;
  return (
    <div className="absolute inset-0 z-20" style={{ containerType: 'size', pointerEvents: 'none' }}>
      <textarea
        ref={field}
        aria-label="Words of the text"
        value={typed}
        maxLength={MAX_STEP_WORDS}
        rows={1}
        onChange={(event) => setTyped(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => end(true, false)}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        style={{
          ...place,
          height: undefined,
          // At least the box of the text, whose words stand in its middle.
          minHeight: place.height,
          alignContent: style?.isBody ? 'start' : 'center',
          fontFamily: fontStack(fontOf(project.theme)),
          fontSize: `max(${LEAST_PX}px, ${size}cqw)`,
          fontWeight: style?.isBold ? 700 : 450,
          fontStyle: style?.isItalic ? 'italic' : undefined,
          textAlign: style?.align ?? 'center',
        }}
        className="pointer-events-auto absolute resize-none overflow-hidden rounded-sm border-2 border-teal-500 bg-white p-0 leading-tight text-slate-900 shadow-lg outline-none"
      />
    </div>
  );
}
