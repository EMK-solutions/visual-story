'use client';

import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';

export interface SectionToggle {
  isOpen: boolean;
  onToggle: () => void;
}

export interface SectionRefs<Section extends HTMLElement> {
  /** The whole section: in sight once it opens, as far as it fits. */
  section: RefObject<Section | null>;
  /** The row with the heading and the button: always in sight once the section opens. */
  row: RefObject<HTMLDivElement | null>;
  button: RefObject<HTMLButtonElement | null>;
  /** On the whole section: *Esc* closes it and puts the focus on its button. */
  onKeyDown: (event: KeyboardEvent) => void;
}

/** What every section of the Brief does when it opens and on *Esc*. Choices are saved as they are made, so closing loses nothing. */
export function useSectionToggle<Section extends HTMLElement>({ isOpen, onToggle }: SectionToggle): SectionRefs<Section> {
  const section = useRef<Section>(null);
  const row = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Another section closes at the same time, which may move this one out of sight. jsdom has no scrollIntoView.
  useEffect(() => {
    if (!isOpen) return;
    section.current?.scrollIntoView?.({ block: 'nearest' });
    row.current?.scrollIntoView?.({ block: 'nearest' });
  }, [isOpen]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isOpen || event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onToggle();
    button.current?.focus();
  };
  return { section, row, button, onKeyDown };
}
