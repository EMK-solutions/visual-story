'use client';

import { useEffect, useRef, useState } from 'react';

/** The value, but never a new one while the pointer is down: a line that appears then would move the button under it, and the click would be lost. */
export function useAfterPress<T>(value: T): T {
  const [shown, setShown] = useState(value);
  const isPressed = useRef(false);
  const latest = useRef(value);
  latest.current = value;
  useEffect(() => {
    const press = (): void => void (isPressed.current = true);
    // The click comes after the pointer is up.
    const release = (): void =>
      void setTimeout(() => {
        isPressed.current = false;
        setShown(() => latest.current);
      });
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
    };
  }, []);
  useEffect(() => {
    if (!isPressed.current) setShown(() => value);
  }, [value]);
  return shown;
}
