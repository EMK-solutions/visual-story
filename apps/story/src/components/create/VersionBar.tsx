'use client';

import { useState } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { VERSION_MODE_LABELS } from './studio-steps';
import { contrastWarnings, versionMeta } from './storyboard-view';

export interface VersionBarProps {
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The version shown. */
  version: StoryboardVersion;
  /** View only: nothing is sent and the current version does not change. */
  onView: (versionId: string) => void;
  /** Makes the shown version current; throws the route's sentence. Absent: no *Restore*. */
  onRestore?: () => Promise<void>;
  children?: React.ReactNode;
}

/** A small disclosure of the words that show little in their colour: for review, nothing the model saw. */
function ContrastWarnings({ warnings }: { warnings: readonly string[] }) {
  if (warnings.length === 0) return null;
  return (
    <details className="text-xs text-amber-800">
      <summary className="cursor-pointer">{warnings.length === 1 ? '1 contrast warning' : `${warnings.length} contrast warnings`}</summary>
      <ul className="mt-1 list-disc pl-5">
        {warnings.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}

const DATE = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const NOT_RESTORED = 'The version could not be restored.';

/** `v2 · Update of v1 · 2 Dec 2026, 11:00 (current)`; the other modes by their label. */
export function versionOptionText(version: StoryboardVersion, currentVersionId: string | null): string {
  const mode = version.mode === 'update' && version.basedOn !== undefined ? `Update of ${version.basedOn}` : VERSION_MODE_LABELS[version.mode];
  return `${version.id} · ${mode} · ${DATE.format(new Date(version.createdAt))}${version.id === currentVersionId ? ' (current)' : ''}`;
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
 * Which version is shown, a picker for the others, where it came from, and *Restore this version* when it is not the
 * current one. No confirm: nothing is lost (the other version stays and can be restored back).
 */
export function VersionBar({ versions, currentVersionId, version, onView, onRestore, children }: VersionBarProps) {
  const { isRestoring, message, restore } = useRestore(version.id);
  const position = versions.findIndex((one) => one.id === version.id) + 1;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm text-slate-900">
            <span className="font-semibold">
              Version {position} of {versions.length}
            </span>
            <select aria-label="Version" value={version.id} onChange={(event) => onView(event.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-sm">
              {[...versions].reverse().map((one) => (
                <option key={one.id} value={one.id}>
                  {versionOptionText(one, currentVersionId)}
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
        </div>
        {children}
      </div>
      {message !== null && (
        <p role="alert" className="text-sm text-amber-800">
          {message}
        </p>
      )}
    </div>
  );
}
