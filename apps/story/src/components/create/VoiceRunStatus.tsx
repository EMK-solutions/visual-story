'use client';

import { useEffect, useRef } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { PAGE_BUTTON } from './page-field';
import { RunNow } from './RunNow';
import { useElapsed } from './use-elapsed';
import type { StoryVoiceState } from './use-story-voice';
import { failedSceneWords, runEndWords, runWords } from './voice-words';

export interface VoiceRunStatusProps {
  scenes: readonly StoryboardScene[];
  voice: Pick<StoryVoiceState, 'run' | 'isStarting' | 'runMessage' | 'stop'>;
}

/** The run that makes the voice: how far it is with *Stop*, then what it made and what went wrong. Nothing without one. */
export function VoiceRunStatus({ scenes, voice: { run, isStarting, runMessage, stop } }: VoiceRunStatusProps) {
  const box = useRef<HTMLDivElement>(null);
  const isUnderWay = run !== null && run.status !== 'done';
  const elapsed = useElapsed(isUnderWay ? run.startedAt : null);
  const phase = isStarting ? 'starting' : (run?.status ?? 'none');
  // The button that was pressed is off or gone now: the focus goes to what it did.
  useEffect(() => {
    const focused = document.activeElement;
    if (focused === null || focused === document.body || focused.matches(':disabled')) box.current?.focus({ preventScroll: true });
  }, [phase]);

  if (!isStarting && run === null && runMessage === null) return null;
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-1.5 rounded text-sm text-slate-800 outline-none">
      {isStarting || isUnderWay ? (
        <div className="flex flex-wrap items-center gap-2">
          <RunNow words={isUnderWay ? runWords(run) : 'Saving…'} seconds={isUnderWay ? elapsed : null} />
          {run?.status === 'running' ? (
            <button type="button" onClick={() => void stop()} className={`${PAGE_BUTTON} ml-2`}>
              Stop
            </button>
          ) : null}
        </div>
      ) : null}
      {run?.status === 'done' ? <p role="status">{runEndWords(run)}</p> : null}
      {run?.status === 'done' && run.message !== null ? <p className="text-amber-800">{run.message}</p> : null}
      {run === null || run.failed.length === 0 ? null : (
        <ul className="flex flex-col gap-1 text-amber-800">
          {run.failed.map((failed) => (
            <li key={failed.sceneId}>{failedSceneWords(scenes, failed)}</li>
          ))}
        </ul>
      )}
      {runMessage === null ? null : (
        <p role="alert" className="text-amber-800">
          {runMessage}
        </p>
      )}
    </div>
  );
}
