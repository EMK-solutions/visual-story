'use client';

import type { ListedNote, NoteGroup } from './note-list';
import type { OpenNote } from './use-open-note';

export interface NoteListProps {
  groups: readonly NoteGroup[];
  /** The note in the field. */
  note: OpenNote;
}

function NoteItem({ listed: { number, note, where }, isOpen, onOpen }: { listed: ListedNote; isOpen: boolean; onOpen: OpenNote['open'] }) {
  return (
    <li>
      <button
        type="button"
        aria-current={isOpen ? 'true' : undefined}
        onClick={() => onOpen(note)}
        className={`flex w-full gap-2 rounded-md border px-2 py-1 text-left text-sm hover:bg-slate-50 ${isOpen ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'}`}
      >
        <span className="shrink-0 font-medium tabular-nums text-slate-900">{number}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-slate-500">{where}</span>
          <span className="line-clamp-3 break-words text-slate-800">{note.text}</span>
        </span>
      </button>
    </li>
  );
}

/** The notes that reach the frame shown, by how far they reach. A click opens a note where it was written. */
export function NoteList({ groups, note }: NoteListProps) {
  if (groups.length === 0) {
    return <p className="text-xs text-slate-500">No notes on this frame yet. Click a part of the picture to write one on it, and click it again to go one level in.</p>;
  }
  return (
    <div className="space-y-3">
      {groups.map(({ scope, title, notes }) => (
        <section key={scope} aria-label={title} className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-900">{title}</h3>
          <ol className="space-y-1">
            {notes.map((listed) => (
              <NoteItem key={listed.note.id} listed={listed} isOpen={listed.note.id === note.draft.id} onOpen={note.open} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
