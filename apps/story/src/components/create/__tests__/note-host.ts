import { useState } from 'react';
import type { FramePartRef } from '@visual-flow/story-core';
import { boardReview } from '../board-review';
import type { SelectionTarget } from '../selection';
import { storyboardView } from '../storyboard-view';
import { useFrameParts } from '../use-frame-parts';
import { useOpenNote } from '../use-open-note';
import { useSelection } from '../use-selection';
import { useNoteState, type NoteStateStart } from './note-state';
import { STEPS_PROJECT, STEPS_SHEET } from './steps-parts';

export const STEPS_VIEW = storyboardView(STEPS_PROJECT, STEPS_SHEET);
export const STEPS_SCENE_ID = STEPS_VIEW.scenes[0]?.sceneId ?? '';

export const partTarget = (part: FramePartRef): SelectionTarget => ({ kind: 'part', part });

/** The selection and the open note of the steps storyboard (`k1`, `k2`, `k3` in one scene), as `ReviewBoard` joins them. */
export function useNoteHost(start: NoteStateStart = {}) {
  const [frameId, setFrameId] = useState('k2');
  const actions = useNoteState(start);
  const review = boardReview(actions, 'v1');
  const partsOf = useFrameParts(STEPS_PROJECT, STEPS_SHEET);
  const selection = useSelection({ place: { frameId, sceneId: STEPS_SCENE_ID }, parts: partsOf(frameId), isStill: true, openFrame: setFrameId, onSelect: () => {} });
  const note = useOpenNote(selection, review, STEPS_VIEW, partsOf);
  if (!note) throw new Error('No open note');
  return { actions, review, selection, note };
}
