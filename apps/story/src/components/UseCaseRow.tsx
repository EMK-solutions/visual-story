'use client';

import { DEMO_STORIES, type FixtureId } from './demo-stories';
import type { StoryVersion } from './story-sections';
import { hasV1 } from './use-case-versions';

export type { StoryVersion } from './story-sections';

interface Props {
  id: FixtureId;
  hasV2: boolean;
  /** The version the author marked best in the pattern gallery, if any. */
  best?: StoryVersion;
  current: { id: FixtureId; version: StoryVersion };
  onSelect: (id: FixtureId, version: StoryVersion) => void;
}

/** A use case in the player's list: its name, and a switch for each version it has. */
export function UseCaseRow({ id, hasV2, best, current, onSelect }: Props) {
  const versions: StoryVersion[] = [...(hasV1(id) ? (['v1'] as const) : []), ...(hasV2 ? (['v2'] as const) : [])];
  if (versions.length === 0) return null;
  const isCurrent = current.id === id;
  const preferred: StoryVersion = isCurrent ? current.version : (versions.at(-1) as StoryVersion);
  return (
    <div className={`flex items-center gap-1 rounded-md px-2 py-1 text-sm ${isCurrent ? 'bg-slate-900 text-white' : 'text-slate-800 hover:bg-white'}`}>
      <button type="button" aria-current={isCurrent ? 'true' : undefined} onClick={() => onSelect(id, preferred)} className="min-w-0 flex-1 truncate text-left">
        {DEMO_STORIES[id].label}
      </button>
      {versions.map((version) => (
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
