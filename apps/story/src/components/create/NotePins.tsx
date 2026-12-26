'use client';

import type { MouseEvent } from 'react';
import type { NotePin } from './note-list';
import { listed } from './reach-words';
import { partKey } from './selection';
import type { OpenNote } from './use-open-note';

export interface NotePinsProps {
  pins: readonly NotePin[];
  /** The note in the field. */
  note: OpenNote;
}

const percent = (share: number): string => `${share * 100}%`;

/** The numbers of the notes at the parts they were written on. A click opens a pin's first note, then the next one. */
export function NotePins({ pins, note }: NotePinsProps) {
  const onClick = (event: MouseEvent, { notes }: NotePin) => {
    // Else the layer would select what lies under the pin.
    event.stopPropagation();
    const at = notes.findIndex((one) => one.note.id === note.draft.id);
    const next = notes[(at + 1) % notes.length];
    if (next) note.open(next.note);
  };
  return pins.map((pin) => {
    const numbers = pin.notes.map(({ number }) => String(number));
    return (
      <button
        key={partKey(pin.part)}
        type="button"
        aria-label={`${numbers.length === 1 ? 'Note' : 'Notes'} ${listed(numbers)} on ${pin.part.name}`}
        onClick={(event) => onClick(event, pin)}
        style={{ left: percent(pin.x), top: percent(pin.y), transform: `translate(${-50 - pin.shift * 100}%, -50%)` }}
        className="absolute z-20 h-5 min-w-5 whitespace-nowrap rounded-full bg-teal-400 px-1 text-xs font-semibold leading-5 text-slate-950 ring-1 ring-slate-900/60 focus-visible:outline-2 focus-visible:outline-slate-900"
      >
        {numbers.join(', ')}
      </button>
    );
  });
}
