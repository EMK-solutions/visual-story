'use client';

import { useEffect, useState } from 'react';

/** Where text is typed; a checkbox, a slider or a button of a form is none. */
const TEXT_FIELD = 'textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="reset"], [type="file"], [type="color"]), [contenteditable]:not([contenteditable="false"])';

/** The buttons of a note belong to writing it: *This frame*, *This scene*, *Whole story* and the others. */
const NOTE_EDITOR = '[data-note-editor]';

const isTyping = (target: EventTarget | null): boolean => target instanceof Element && target.closest(`${TEXT_FIELD}, ${NOTE_EDITOR}`) !== null;

/**
 * True while a text field of the page, or anything in the editor of a note, has the focus. It ends only after the click or the key that took the focus away,
 * so what the author pressed is still there to be pressed.
 */
export function useTextFocus(): boolean {
  const [hasFocus, setHasFocus] = useState(false);
  useEffect(() => {
    let isPressed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lookSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!isPressed) setHasFocus(isTyping(document.activeElement));
      });
    };
    const onFocus = ({ target }: Event) => (isTyping(target) ? setHasFocus(true) : lookSoon());
    const onPress = () => {
      isPressed = true;
    };
    const onRelease = () => {
      isPressed = false;
      lookSoon();
    };
    // A field that is taken off the page does not say that it lost the focus: the release after it does.
    const listeners = [['focusin', onFocus], ['focusout', lookSoon], ['pointerdown', onPress], ['pointerup', onRelease], ['pointercancel', onRelease], ['keyup', lookSoon]] as const;
    for (const [name, listener] of listeners) window.addEventListener(name, listener, true);
    setHasFocus(isTyping(document.activeElement));
    return () => {
      clearTimeout(timer);
      for (const [name, listener] of listeners) window.removeEventListener(name, listener, true);
    };
  }, []);
  return hasFocus;
}
