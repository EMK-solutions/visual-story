'use client';

import { EDIT_TARGET_MS } from '@/lib/measure/edit-timing';
import { useEditTiming, type EditTimingAt, type EditTimingOptions } from './use-edit-timing';

/**
 * The time of the author's last edit: laid out in, on screen after. Its own component, so recording the time on screen
 * after the paint redraws only this line, not the viewer (TM P7.fix).
 */
export function EditTimingLine({ options, ...at }: EditTimingAt & { options?: EditTimingOptions }) {
  const { assemblyMs, screenMs } = useEditTiming(at, options);
  if (assemblyMs === null) return null;
  return (
    <p data-testid="edit-timing" className={assemblyMs > EDIT_TARGET_MS ? 'text-red-700' : undefined}>
      {`Last edit: laid out in ${assemblyMs.toFixed(1)} ms, on screen after ${screenMs === null ? '—' : `${screenMs.toFixed(0)} ms`}`}
    </p>
  );
}
