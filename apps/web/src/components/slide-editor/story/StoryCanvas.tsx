'use client';

import { useMemo } from 'react';
import { Stage } from '../../../../../story/src/components/Stage';
import { allStoryIds } from './story-demos';
import { StoryRuler } from './StoryRuler';
import { buildSequence, scopeStoryIds, sequenceTime, storyMarks, type PlayScope } from './story-sequence';
import type { useStoryPlayback } from './use-story-playback';

type Playback = ReturnType<typeof useStoryPlayback>;

/** Story stage with Play, Pause, a scope, and three timelines. The legacy deck does not use this. */
export function StoryCanvas({ playback }: { playback: Playback }) {
  const { storyId, project, timeSeconds, duration, playing, speech, menu, choiceId, blend, pose, swap, togglePlay, restart, seek, seekSequence, selectChoice, scope, setScope, bridge, stageProject, stagePose } = playback;
  const rulers = useMemo(() => {
    if (!project || !storyId) return null;
    const progress = bridge?.progress ?? null;
    const groupIds = scopeStoryIds('group', storyId);
    const groupSequence = buildSequence(groupIds);
    const allSequence = buildSequence(allStoryIds());
    const storySequence = buildSequence([storyId]);
    return {
      story: storyMarks(project).map((mark) => ({ id: mark.id, label: mark.label, start: mark.start, duration: mark.duration })),
      storyTime: sequenceTime(storySequence, storyId, timeSeconds, null),
      storyTotal: storySequence.total,
      group: groupSequence.spans.map((span) => ({ id: span.storyId, label: span.label, start: span.start, duration: span.duration, bridge: span.bridge })),
      groupTime: sequenceTime(groupSequence, storyId, timeSeconds, progress),
      groupTotal: groupSequence.total,
      all: allSequence.spans.map((span) => ({ id: span.storyId, label: span.label, start: span.start, duration: span.duration, bridge: span.bridge })),
      allTime: sequenceTime(allSequence, storyId, timeSeconds, progress),
      allTotal: allSequence.total,
    };
  }, [bridge?.progress, project, storyId, timeSeconds]);

  if (!project || !stageProject || !rulers) return null;
  const bridging = bridge != null;

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <div className="flex w-full max-w-5xl flex-col gap-2">
          <div className="story-editor-stage">
            <Stage
              project={stageProject}
              timeSeconds={timeSeconds}
              menu={bridging ? undefined : menu}
              menuChoiceId={bridging ? undefined : choiceId}
              menuBlendFromChoiceId={stagePose ? undefined : blend?.from}
              menuBlend={stagePose ? undefined : blend?.progress}
              menuEase={swap?.ease}
              pose={stagePose ?? pose}
              onSelect={selectChoice}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="story-play"
              className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
              onClick={togglePlay}
            >
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              data-testid="story-restart"
              className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
              onClick={restart}
            >
              Restart
            </button>
            {(['story', 'group', 'all'] as const).map((item) => (
              <ScopeButton key={item} scope={item} active={scope === item} onSelect={setScope} />
            ))}
            <span data-testid="story-time" className="ml-auto text-xs tabular-nums text-muted-foreground">
              {timeSeconds.toFixed(1)}s / {duration.toFixed(1)}s
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <StoryRuler label="Story" spans={rulers.story} time={rulers.storyTime} total={rulers.storyTotal} onSeek={seek} />
            <StoryRuler label="Group" spans={rulers.group} time={rulers.groupTime} total={rulers.groupTotal} onSeek={(time) => seekSequence('group', time)} />
            <StoryRuler label="All" spans={rulers.all} time={rulers.allTime} total={rulers.allTotal} onSeek={(time) => seekSequence('all', time)} />
          </div>
        </div>
      </div>
      <p data-testid="story-speech" className="min-h-6 shrink-0 px-4 pb-2 text-sm text-muted-foreground">
        {speech?.text ?? ''}
      </p>
    </div>
  );
}

function ScopeButton({ scope, active, onSelect }: { scope: PlayScope; active: boolean; onSelect: (scope: PlayScope) => void }) {
  const label = scope === 'story' ? 'Story' : scope === 'group' ? 'Group' : 'All';
  return (
    <button
      type="button"
      data-testid={`story-scope-${scope}`}
      aria-pressed={active}
      className={`rounded-md px-2.5 py-1.5 text-sm ${active ? 'bg-primary text-primary-foreground' : 'border border-border bg-background'}`}
      onClick={() => onSelect(scope)}
    >
      {label}
    </button>
  );
}
