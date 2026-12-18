'use client';

import { useCallback, useState } from 'react';
import { FONT_CATALOGUE, FONT_IDS, isFontId } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';
import { FRAME_AREA_IDS, FRAME_AREA_STORIES } from '../../frame-area-demos';
import type { FrameAreaId } from '../../frame-area-demos';
import { markdownDriftReport } from './drift-report';
import type { StoryDrift } from './drift-report';
import { DriftStory } from './DriftStory';

interface Run {
  queue: FrameAreaId[];
  stories: StoryDrift[];
}

/** The drift check page: every key still of the twelve v3 reference stories in both layouts, and a Markdown report. */
export function DriftCheck() {
  const [font, setFont] = useState<FontId>('inter');
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const head = run?.queue[0];
  const isBusy = head !== undefined;

  const onDone = useCallback((story: StoryDrift) => {
    setRun((previous) => previous && { queue: previous.queue.slice(1), stories: [...previous.stories, story] });
  }, []);
  const onError = useCallback((message: string) => {
    setError(message);
    setRun((previous) => previous && { ...previous, queue: [] });
  }, []);
  const start = () => {
    setError(null);
    setRun({ queue: [...FRAME_AREA_IDS], stories: [] });
  };
  const status = error ? `Error: ${error}` : head ? `Checking ${FRAME_AREA_STORIES[head].label}…` : run ? 'Done' : 'Not run yet';

  return (
    <main className="space-y-4 p-8 text-sm text-slate-800">
      <h1 className="text-lg font-semibold">Text drift</h1>
      <p className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          Font
          <select
            value={font}
            disabled={isBusy}
            onChange={(event) => {
              if (isFontId(event.target.value)) setFont(event.target.value);
            }}
            className="rounded border px-2 py-1"
          >
            {FONT_IDS.map((id) => (
              <option key={id} value={id}>
                {FONT_CATALOGUE[id].label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={start} disabled={isBusy} className="rounded bg-slate-800 px-3 py-1 text-white disabled:opacity-40">
          Run
        </button>
      </p>
      <p data-testid="drift-status">{status}</p>
      {run && run.stories.length > 0 ? (
        <pre data-testid="drift-report" className="overflow-auto rounded border bg-slate-50 p-3 text-xs">
          {markdownDriftReport(font, run.stories)}
        </pre>
      ) : null}
      {head === undefined ? null : <DriftStory key={head} id={head} font={font} onDone={onDone} onError={onError} />}
    </main>
  );
}
