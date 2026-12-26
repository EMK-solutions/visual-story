import { useMemo, useState } from 'react';
import { vi } from 'vitest';
import type { StoryboardApproval, StoryboardNote } from '@/lib/storyboard-doc';
import { removeNote, withApproval, withNote, writeNote } from '@/lib/storyboard-notes';
import type { ReviewActions } from '../review-actions';
import type { CreateRunState } from '../use-create-run';
import { PARCEL_SCENES } from './parcel-versions';

/** When every note and approval of these tests is written. */
export const NOTED_NOW = new Date('2026-12-19T10:00:00.000Z');

export interface NoteStateStart {
  notes?: StoryboardNote[];
  approvals?: StoryboardApproval[];
  runState?: CreateRunState;
}

const IDLE: CreateRunState = { kind: 'idle' };

/** The actions of step 4 on React state, as `StudioWorkspace` gives them on the document. */
export function useNoteState({ notes: firstNotes = [], approvals: firstApprovals = [], runState = IDLE }: NoteStateStart): ReviewActions {
  const [notes, setNotes] = useState<StoryboardNote[]>(firstNotes);
  const [approvals, setApprovals] = useState<StoryboardApproval[]>(firstApprovals);
  return useMemo(
    () => ({
      notes,
      approvals,
      setNote: (version, place, text) => setNotes((list) => withNote(list, version, place, text, NOTED_NOW)),
      writeNote: (note) => setNotes((list) => writeNote(list, note, NOTED_NOW)),
      removeNote: (id) => setNotes((list) => removeNote(list, id)),
      setApproved: (version, frameId, approved) => setApprovals((list) => withApproval(list, version, frameId, approved, NOTED_NOW)),
      run: { state: runState, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() },
      restore: vi.fn(),
      deleteAll: vi.fn(),
    }),
    [notes, approvals, runState],
  );
}
