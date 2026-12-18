'use client';

import { DEMO_STORIES, type FixtureId } from './demo-stories';
import type { StoryVersion } from './story-sections';

interface Props {
  id: FixtureId;
  /** The versions this row of the player's list shows (`story-sections.ts`). */
  versions: readonly StoryVersion[];
  hasV2: boolean;
  /** The version the author marked best in the pattern gallery, if any. */
  best?: StoryVersion;
  current: { id: FixtureId; version: StoryVersion };
  onSelect: (id: FixtureId, version: StoryVersion) => void;
}

/** A use case in the player's list: its name, and a switch for each version of its row that is there. */
export function UseCaseRow({ id, versions, hasV2, best, current, onSelect }: Props) {
  const shown = versions.filter((version) => version === 'v1' || hasV2);
  const newest = shown.at(-1);
  if (newest === undefined) return null;
  const isCurrent = current.id === id && shown.includes(current.version);
  const preferred: StoryVersion = isCurrent ? current.version : newest;
  return (
    <div className={`flex items-center gap-1 rounded-md px-2 py-1 text-sm ${isCurrent ? 'bg-slate-900 text-white' : 'text-slate-800 hover:bg-white'}`}>
      <button type="button" aria-current={isCurrent ? 'true' : undefined} onClick={() => onSelect(id, preferred)} className="min-w-0 flex-1 truncate text-left">
        {DEMO_STORIES[id].label}
      </button>
      {shown.map((version) => (
        <button
          key={version}
          type="button"
          aria-label={`${DEMO_STORIES[id].label} ${version}`}
          aria-pressed={isCurrent && current.version === version}
          onClick={() => onSelect(id, version)}
          className={`rounded px-1 text-xs ${isCurrent && current.version === version ? 'bg-white text-slate-900' : isCurrent ? 'text-slate-300' : 'text-slate-500'}`}
        >
          {version}
          {best === version ? ' ★' : ''}
        </button>
      ))}
    </div>
  );
}
