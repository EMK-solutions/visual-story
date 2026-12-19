'use client';

import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { VERSION_MODE_LABELS } from './studio-steps';
import { versionMeta } from './storyboard-view';

export interface VersionBarProps {
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The version shown. */
  version: StoryboardVersion;
  /** View only: nothing is sent and the current version does not change. */
  onView: (versionId: string) => void;
  children?: React.ReactNode;
}

const DATE = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/** Which version is shown, a picker for the others, and where it came from. */
export function VersionBar({ versions, currentVersionId, version, onView, children }: VersionBarProps) {
  const position = versions.findIndex((one) => one.id === version.id) + 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-sm text-slate-900">
          <span className="font-semibold">
            Version {position} of {versions.length}
          </span>
          <select aria-label="Version" value={version.id} onChange={(event) => onView(event.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-sm">
            {[...versions].reverse().map((one) => (
              <option key={one.id} value={one.id}>
                {`${one.id} · ${VERSION_MODE_LABELS[one.mode]} · ${DATE.format(new Date(one.createdAt))}${one.id === currentVersionId ? ' (current)' : ''}`}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-slate-600">{versionMeta(version)}</p>
      </div>
      {children}
    </div>
  );
}
