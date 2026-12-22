'use client';

import { useMemo, type KeyboardEvent } from 'react';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { sceneProblems, sceneStats } from '@/lib/storyboard-scenes';
import { LimitedField } from './LimitedField';
import { formatDuration, plural, sceneMoveOf } from './scene-list';
import { WordsToCheck } from './WordsToCheck';

export interface SceneCardProps {
  scene: StoryboardScene;
  position: number;
  count: number;
  canAdd: boolean;
  onChange: (patch: Partial<Omit<StoryboardScene, 'id'>>) => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const BUTTON = 'rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40';
const FIELD = 'w-full rounded-md border border-slate-300 px-2 py-1 text-sm';

export function SceneCard({ scene, position, count, canAdd, onChange, onMove, onDuplicate, onDelete }: SceneCardProps) {
  const stats = useMemo(() => sceneStats(scene), [scene]);
  const problems = useMemo(() => sceneProblems(scene, position), [scene, position]);
  const n = position + 1;
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const delta = sceneMoveOf(event);
    if (delta === null) return;
    event.preventDefault();
    onMove(delta);
  };
  return (
    <section aria-label={`Scene ${n}`} onKeyDown={onKeyDown} className="flex flex-col gap-2 rounded-md border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{`Scene ${n}`}</h3>
        <div className="flex gap-1">
          <button type="button" className={BUTTON} aria-label={`Move scene ${n} up`} disabled={position === 0} onClick={() => onMove(-1)}>
            Up
          </button>
          <button type="button" className={BUTTON} aria-label={`Move scene ${n} down`} disabled={position === count - 1} onClick={() => onMove(1)}>
            Down
          </button>
          <button type="button" className={BUTTON} aria-label={`Duplicate scene ${n}`} disabled={!canAdd} onClick={onDuplicate}>
            Duplicate
          </button>
          <button type="button" className={BUTTON} aria-label={`Delete scene ${n}`} onClick={onDelete}>
            Delete
          </button>
        </div>
      </div>
      <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
        Title
        <LimitedField kind="input" label="Title" data-field="title" className={FIELD} limit={SCENE_LIMITS.title} placeholder={`Scene ${n}`} value={scene.title} onChange={(title) => onChange({ title })} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
        What it shows
        <LimitedField kind="textarea" label="What it shows" className={FIELD} rows={2} limit={SCENE_LIMITS.shows} value={scene.shows} onChange={(shows) => onChange({ shows })} />
        <span className="font-normal text-slate-500">Never spoken.</span>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
        Speech
        <LimitedField kind="textarea" label="Speech" className={FIELD} rows={6} limit={SCENE_LIMITS.speech} value={scene.speech} onChange={(speech) => onChange({ speech })} />
      </label>
      <p className="text-xs text-slate-500">{`${plural(stats.words, 'word')} · ${formatDuration(stats.seconds)} · ${stats.segments.length} ${stats.segments.length === 1 ? 'segment' : 'segments'}`}</p>
      <WordsToCheck problems={problems} />
      <details className="text-xs text-slate-600">
        <summary className="cursor-pointer">Show the segments</summary>
        <ol className="list-decimal pl-5">
          {stats.segments.map((segment, index) => (
            <li key={`${index}-${segment}`}>{segment}</li>
          ))}
        </ol>
      </details>
    </section>
  );
}
