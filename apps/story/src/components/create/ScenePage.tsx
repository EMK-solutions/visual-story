'use client';

import { useMemo, type KeyboardEvent, type ReactNode } from 'react';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { sceneProblems, sceneStats } from '@/lib/storyboard-scenes';
import type { StoryFormat } from '@/lib/story-format';
import { LimitedField } from './LimitedField';
import { PAGE_FIELD } from './page-field';
import { SceneColumn } from './SceneColumn';
import { SceneLayout } from './SceneLayout';
import { ScenePageMenu } from './ScenePageMenu';
import { NO_WORDS, formatDuration, plural, sceneMoveOf } from './scene-list';
import { WordsToCheck } from './WordsToCheck';

export interface ScenePageProps {
  scene: StoryboardScene;
  position: number;
  count: number;
  format: StoryFormat;
  canAdd: boolean;
  /** How long its voice is, in place of the estimate. */
  voiceSeconds?: number;
  /** The voice it has, above its words. */
  voiceBar?: ReactNode;
  onChange: (patch: Partial<Omit<StoryboardScene, 'id'>>) => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

/** The open scene: its title, its layout, and what is said beside what the picture shows. Alt+↑ / Alt+↓ move it. */
export function ScenePage({ scene, position, count, format, canAdd, voiceSeconds, voiceBar, onChange, onMove, onDuplicate, onDelete }: ScenePageProps) {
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
    <section aria-label={`Scene ${n}`} onKeyDown={onKeyDown} className="flex flex-col gap-3 review-wide:min-h-0 review-wide:flex-1">
      <div className="flex shrink-0 items-start gap-3">
        <div className="relative flex min-w-0 flex-1 flex-col">
          <LimitedField kind="input" label="Title" data-field="title" className={`${PAGE_FIELD} -ml-2 min-h-11 w-full text-2xl font-semibold`} limit={SCENE_LIMITS.title} placeholder={`Scene ${n}`} value={scene.title} onChange={(title) => onChange({ title })} />
        </div>
        <span className="flex min-h-11 items-center text-[13px] text-slate-600">{stats.words === 0 ? NO_WORDS : formatDuration(voiceSeconds ?? stats.seconds)}</span>
        <ScenePageMenu isFirst={position === 0} isLast={position === count - 1} canAdd={canAdd} onMove={onMove} onDuplicate={onDuplicate} onDelete={onDelete} />
      </div>
      <SceneLayout scene={scene} format={format} onChange={(staging) => onChange({ staging })} />
      <div className="grid gap-x-8 gap-y-6 min-[56.25rem]:grid-cols-2 review-wide:min-h-0 review-wide:flex-1 review-wide:grid-rows-1">
        <SceneColumn title="What is said" placeholder="Write what the voice says." limit={SCENE_LIMITS.speech} value={scene.speech} onChange={(speech) => onChange({ speech })} note={
          <>
            {voiceBar}
            <WordsToCheck problems={problems} />
          </>
        }>
          {stats.words === 0 ? null : (
            <details className="shrink-0 text-[13px] text-slate-600">
              <summary className="w-fit cursor-pointer">{`${plural(stats.words, 'word')} · ${plural(stats.segments.length, 'segment')}`}</summary>
              <ol className="mt-1 max-h-40 list-decimal overflow-y-auto pl-8">
                {stats.segments.map((segment, index) => (
                  <li key={`${index}-${segment}`}>{segment}</li>
                ))}
              </ol>
            </details>
          )}
        </SceneColumn>
        <SceneColumn title="What the scene shows" hint="optional, never spoken" placeholder="Describe the picture, or leave it to the model." limit={SCENE_LIMITS.shows} value={scene.shows} onChange={(shows) => onChange({ shows })} />
      </div>
    </section>
  );
}
