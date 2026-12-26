'use client';

import { useState } from 'react';
import { plural } from './scene-list';

export interface DeleteVersionsProps {
  /** How many versions the variant has. */
  count: number;
  /** The open variant; null: the story has only one. */
  variantName: string | null;
  /** A run or a new look is under way. */
  isOff: boolean;
  /** Deletes them; throws the route's sentence. */
  onDelete: () => Promise<void>;
}

const NOT_DELETED = 'The versions could not be deleted.';

/** What the author is asked before every version of a variant is deleted. */
export function deleteVersionsWords(count: number, variantName: string | null): string {
  const what = count === 1 ? 'the only version' : `all ${count} versions`;
  const others = variantName === null ? '' : ' The other variants stay as they are.';
  return `Delete ${what}${variantName === null ? '' : ` of the variant "${variantName}"`}, with all key frames, animated drafts, notes and approvals? This cannot be undone.\n\nThe brief, the script and the voice stay.${others}`;
}

/** The way to start over: deletes every version of the open variant, after a question. */
export function DeleteVersions({ count, variantName, isOff, onDelete }: DeleteVersionsProps) {
  const [isDeleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const press = async (): Promise<void> => {
    if (!window.confirm(deleteVersionsWords(count, variantName))) return;
    setDeleting(true);
    setMessage(null);
    try {
      await onDelete();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : NOT_DELETED);
    } finally {
      setDeleting(false);
    }
  };
  return (
    <div className="space-y-2 border-t border-slate-200 pt-3 text-sm text-slate-800">
      <button
        type="button"
        disabled={isDeleting || isOff}
        onClick={() => void press()}
        className="rounded-md border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isDeleting ? 'Deleting…' : 'Delete all versions…'}
      </button>
      {message !== null && (
        <p role="alert" className="text-amber-800">
          {message}
        </p>
      )}
      <p className="text-[13px] text-slate-600">{isOff ? 'Versions can be deleted when nothing is being made.' : `To start over, for example in another style. Deletes ${plural(count, 'version')} for good; the brief, the script and the voice stay.`}</p>
    </div>
  );
}
