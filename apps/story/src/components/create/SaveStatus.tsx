'use client';

import type { SaveState } from './autosave';

export interface SaveStatusProps {
  save: SaveState;
  onRetry: () => void;
}

/** The save state in words. */
export function SaveStatus({ save, onRetry }: SaveStatusProps) {
  const isProblem = save.kind === 'failed' || save.kind === 'refused' || save.kind === 'conflict' || save.kind === 'gone';
  return (
    <div role="status" className={`flex items-center gap-2 text-xs ${isProblem ? 'text-amber-700' : 'text-slate-500'}`}>
      <span>{statusText(save)}</span>
      {save.kind === 'failed' && (
        <button type="button" onClick={onRetry} className="rounded-md border border-slate-300 px-2 py-0.5 text-slate-700 hover:bg-slate-50">
          Retry
        </button>
      )}
    </div>
  );
}

function statusText(save: SaveState): string {
  switch (save.kind) {
    case 'saved':
      return 'Saved';
    case 'waiting':
    case 'saving':
      return 'Saving…';
    case 'failed':
      return `Not saved: ${save.message}`;
    case 'refused':
      return save.message;
    case 'conflict':
      return 'Not saved';
    case 'gone':
      return 'This storyboard no longer exists. Changes here are not saved.';
  }
}
