import { isSamePart, type NoteOrigin } from '@visual-flow/story-core';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import type { NoteReach } from '@/lib/storyboard-notes';
import type { FramePlace, Selection, SelectionTarget } from './selection';

/** Which note belongs to a selection, and what a note selects. Pure. */

/** What the document does not have while the text is blank. */
export interface NoteDraft {
  id: string;
  on?: NoteOrigin;
  reach: NoteReach;
}

/** Whether a note was written on this selection, whatever its reach. */
function isOn({ on, scope, target }: StoryboardNote, { frameId, sceneId, target: selected }: Selection): boolean {
  switch (selected.kind) {
    case 'part':
      return on?.frameId === frameId && isSamePart(on.part ?? null, selected.part);
    case 'frame':
      return on === undefined ? scope === 'frame' && target === frameId : on.frameId === frameId && on.part === undefined;
    case 'scene':
      return on === undefined && scope === 'scene' && target === sceneId;
    case 'story':
      return on === undefined && scope === 'story';
  }
}

/** The notes written on this selection, in stored order. */
export function notesOn(notes: readonly StoryboardNote[], selection: Selection): StoryboardNote[] {
  return notes.filter((note) => isOn(note, selection));
}

/** For a note on the story, a scene or a frame; notes on blocks and key visuals have their own boxes. */
export function draftOf({ id, on, scope, target = '' }: StoryboardNote): NoteDraft {
  const reach: NoteReach = scope === 'scene' || scope === 'frame' ? { scope, target } : { scope: 'story' };
  return { id, ...(on !== undefined ? { on } : {}), reach };
}

export function reachOf(scope: NoteReach['scope'], { frameId, sceneId }: FramePlace): NoteReach {
  return scope === 'story' ? { scope } : { scope, target: scope === 'scene' ? sceneId : frameId };
}

/** An empty note on a selection: for the frame alone, on a scene for the scene. */
export function newDraft(selection: Selection, id: string): NoteDraft {
  const { frameId, target } = selection;
  if (target.kind === 'scene' || target.kind === 'story') return { id, reach: reachOf(target.kind, selection) };
  return { id, on: { frameId, ...(target.kind === 'part' ? { part: target.part } : {}) }, reach: reachOf('frame', selection) };
}

/** What a note with this origin and scope selects. */
export function targetOf(on: NoteOrigin | undefined, scope: NoteReach['scope']): SelectionTarget {
  if (on === undefined) return { kind: scope };
  return on.part === undefined ? { kind: 'frame' } : { kind: 'part', part: on.part };
}
