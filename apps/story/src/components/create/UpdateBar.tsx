'use client';

import { fixedInputOf, type KeyFramesSheet } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { updateRequestOf, wordsChanged } from '@/lib/storyboard-notes';
import type { ReviewActions } from './review-actions';
import type { StoryboardView } from './storyboard-view';

export interface UpdateBarProps {
  /** The version shown, the one an update starts from. */
  version: StoryboardVersion;
  sheet: KeyFramesSheet;
  view: StoryboardView;
  /** The doc's notes, approvals and scenes. */
  actions: Pick<ReviewActions, 'notes' | 'approvals' | 'scenes'>;
  /** A run is under way. */
  isLocked: boolean;
  onUpdate: () => void;
}

const NO_NOTES = 'Write a note on a frame, a scene, a building block or the story first.';
const WORDS_CHANGED = 'The words changed since this version, and an update keeps them. Make a new storyboard in step 3.';

const listOrNone = (items: readonly string[]): string => (items.length === 0 ? 'none' : items.join(', '));

/** `Sends 2 notes on v1. Stays as it is: frames 1.1, 1.2 · key visuals The warehouse`. */
function sendsLine({ version, sheet, view, actions }: Omit<UpdateBarProps, 'isLocked' | 'onUpdate'>, noteCount: number): string {
  const { request } = updateRequestOf(actions.notes, actions.approvals, version.id, sheet);
  const fixed = fixedInputOf(sheet, request);
  const labelOf = new Map(view.scenes.flatMap((scene) => scene.frames.map((frame) => [frame.snapshotId, frame.label] as const)));
  const nameOf = new Map(sheet.keyVisuals.map((visual) => [visual.id, visual.name] as const));
  const frames = fixed.frames.map((id) => labelOf.get(id) ?? id);
  const visuals = fixed.keyVisuals.map((id) => nameOf.get(id) ?? id);
  const notes = `${noteCount} ${noteCount === 1 ? 'note' : 'notes'}`;
  return `Sends ${notes} on ${version.id}. Stays as it is: frames ${listOrNone(frames)} · key visuals ${listOrNone(visuals)}`;
}

/** *Update storyboard*: what it sends and what stays, or why it cannot run; *Animate* waits for the next plan. */
export function UpdateBar(props: UpdateBarProps) {
  const { version, sheet, actions, isLocked, onUpdate } = props;
  const noteCount = updateRequestOf(actions.notes, actions.approvals, version.id, sheet).request.notes.length;
  const reason = wordsChanged(actions.scenes, version) ? WORDS_CHANGED : noteCount === 0 ? NO_NOTES : null;
  return (
    <section aria-label="Update" className="space-y-2 rounded-md border border-slate-200 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={reason !== null || isLocked}
          onClick={onUpdate}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Update storyboard
        </button>
        <span className="flex items-center gap-1 text-xs text-slate-500">
          <button type="button" disabled className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-500 disabled:cursor-not-allowed disabled:opacity-50">
            Animate
          </button>
          (next plan)
        </span>
      </div>
      <p className={`text-sm ${reason === null ? 'text-slate-700' : 'text-amber-800'}`}>{reason ?? sendsLine(props, noteCount)}</p>
    </section>
  );
}
