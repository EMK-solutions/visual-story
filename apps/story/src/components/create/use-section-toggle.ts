'use client';

import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';

export interface SectionToggle {
  isOpen: boolean;
  onToggle: () => void;
}

export interface SectionRefs<Row extends HTMLElement> {
  /** The row with the heading and the button: in sight once the section opens. */
  row: RefObject<Row | null>;
  button: RefObject<HTMLButtonElement | null>;
  /** On the whole section: *Esc* closes it and puts the focus on its button. */
  onKeyDown: (event: KeyboardEvent) => void;
}

/** What every section of the Brief does when it opens and on *Esc*. Choices are saved as they are made, so closing loses nothing. */
export function useSectionToggle<Row extends HTMLElement>({ isOpen, onToggle }: SectionToggle): SectionRefs<Row> {
  const row = useRef<Row>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Another section closes at the same time, which may move this one out of sight. jsdom has no scrollIntoView.
  useEffect(() => {
    if (isOpen) row.current?.scrollIntoView?.({ block: 'nearest' });
  }, [isOpen]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isOpen || event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onToggle();
    button.current?.focus();
  };
  return { row, button, onKeyDown };
}
