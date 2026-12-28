'use client';

import { useState } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { versionNameIn, type VersionName } from '@/lib/version-names';
import { versionModeText } from './studio-steps';
import { AnswerFaults } from './AnswerFaults';
import { ContrastWarnings } from './ContrastWarnings';
import { textEditsWords, useLiveTextSteps } from './live-text-steps';
import { answerFaults, contrastWarnings, versionMeta } from './storyboard-view';

export interface VersionBarProps {
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The version shown. */
  version: StoryboardVersion;
  /** View only: nothing is sent and the current version does not change. */
  onView: (versionId: string) => void;
  /** Makes the shown version current; throws the route's sentence. Absent: no *Restore*. */
  onRestore?: () => Promise<void>;
}

const DATE = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const NOT_RESTORED = 'The version could not be restored.';

/** `v2 · Update of v1 · 2 Dec 2026, 11:00 (current)`; the other modes by their label. */
/** `textEdits`: how many text edits the author made on it. */
export function versionOptionText(version: StoryboardVersion, currentVersionId: string | null, nameOf: VersionName, textEdits = 0): string {
  return `${nameOf(version.id)} · ${versionModeText(version, nameOf)} · ${DATE.format(new Date(version.createdAt))}${textEditsWords(textEdits)}${version.id === currentVersionId ? ' (current)' : ''}`;
}

/** *Restore* as it goes: under way, and why it failed (for the version it was pressed on). */
function useRestore(versionId: string) {
  const [isRestoring, setRestoring] = useState(false);
  const [failure, setFailure] = useState<{ versionId: string; message: string } | null>(null);
  const restore = async (restoring: () => Promise<void>): Promise<void> => {
    setRestoring(true);
    setFailure(null);
    try {
      await restoring();
    } catch (error) {
      setFailure({ versionId, message: error instanceof Error ? error.message : NOT_RESTORED });
    } finally {
      setRestoring(false);
    }
  };
  return { isRestoring, message: failure !== null && failure.versionId === versionId ? failure.message : null, restore };
}

/**
 * A picker of the version shown, where it came from, and *Restore this version* when it is not the
 * current one. No confirm: nothing is lost (the other version stays and can be restored back).
 */
export function VersionBar({ versions, currentVersionId, version, onView, onRestore }: VersionBarProps) {
  const nameOf = versionNameIn(versions);
  const { isRestoring, message, restore } = useRestore(version.id);
  const stepsOf = useLiveTextSteps();
  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-900">
          <select aria-label="Version" value={version.id} onChange={(event) => onView(event.target.value)} className="max-w-full rounded-md border border-slate-300 px-2 py-1 text-sm">
            {[...versions].reverse().map((one) => (
              <option key={one.id} value={one.id}>
                {versionOptionText(one, currentVersionId, nameOf, stepsOf(one.id)?.length)}
              </option>
            ))}
          </select>
          {onRestore && version.id !== currentVersionId && (
            <button
              type="button"
              disabled={isRestoring}
              onClick={() => void restore(onRestore)}
              className="rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRestoring ? 'Restoring…' : 'Restore this version'}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-600">{versionMeta(version)}</p>
        <ContrastWarnings warnings={contrastWarnings(version)} />
        <AnswerFaults answers={answerFaults(version)} />
      </div>
      {message !== null && (
        <p role="alert" className="text-sm text-amber-800">
          {message}
        </p>
      )}
    </div>
  );
}
