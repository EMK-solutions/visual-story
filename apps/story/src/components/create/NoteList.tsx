'use client';

import type { BoardReview } from './board-review';
import type { ListedNote, NoteGroup } from './note-list';
import type { OpenNote } from './use-open-note';

export interface NoteListProps {
  groups: readonly NoteGroup[];
  /** The note in the field. */
  note: OpenNote;
  review: BoardReview;
}

const ITEM = 'flex w-full gap-2 rounded-md border px-2 py-1 text-left text-sm';

function NoteWords({ number, note, where }: ListedNote) {
  return (
    <>
      <span className="shrink-0 font-medium tabular-nums text-slate-900">{number}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-slate-500">{where}</span>
        <span className="line-clamp-3 break-words text-slate-800">{note.text}</span>
      </span>
    </>
  );
}

/** A note whose place, or the frame it was written on, is not in this version: there is nowhere to open it. */
function LostNote({ listed, note, review }: { listed: ListedNote } & Pick<NoteListProps, 'note' | 'review'>) {
  const onDelete = () => {
    review.removeNote(listed.note.id);
    // The button goes with its row.
    note.askField();
  };
  return (
    <div className={`${ITEM} items-start border-slate-200`}>
      <NoteWords {...listed} />
      <button
        type="button"
        aria-label={`Delete note ${listed.number}`}
        disabled={review.isLocked}
        onClick={onDelete}
        className="shrink-0 rounded-md border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Delete
      </button>
    </div>
  );
}

function OpenButton({ listed, note }: { listed: ListedNote; note: OpenNote }) {
  const isOpen = listed.note.id === note.draft.id;
  return (
    <button
      type="button"
      aria-current={isOpen ? 'true' : undefined}
      onClick={() => note.open(listed.note)}
      className={`${ITEM} hover:bg-slate-50 ${isOpen ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'}`}
    >
      <NoteWords {...listed} />
    </button>
  );
}

/** The notes that reach the frame shown, by how far they reach. A click opens a note where it was written. */
export function NoteList({ groups, note, review }: NoteListProps) {
  if (groups.length === 0) {
    return <p className="text-xs text-slate-500">No notes on this frame yet. Click a part of the picture to write one on it, and click it again to go one level in.</p>;
  }
  return (
    <div className="space-y-3">
      {groups.map(({ title, notes }) => (
        <section key={title} aria-label={title} className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-900">{title}</h3>
          <ol className="space-y-1">
            {notes.map((listed) => (
              <li key={listed.note.id}>{listed.isLost ? <LostNote listed={listed} note={note} review={review} /> : <OpenButton listed={listed} note={note} />}</li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
