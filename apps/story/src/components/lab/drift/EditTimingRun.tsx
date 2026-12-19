'use client';

import { useCallback, useState } from 'react';
import { FONT_CATALOGUE, FONT_IDS, isFontId } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';
import { markdownEditTimes } from '@/lib/measure/edit-timing';
import type { EditTimes } from '@/lib/measure/edit-timing';
import { FRAME_AREA_STORIES } from '../../frame-area-demos';
import type { FrameAreaId } from '../../frame-area-demos';
import { EditTimingStory } from './EditTimingStory';

/** The reference stories whose edits are timed. */
export const EDIT_TIMING_IDS = ['fa-planning-board', 'fa-place-route', 'fa-launch-review'] as const satisfies readonly FrameAreaId[];

interface Run {
  /** The font the run lays out in: its report keeps it when the picker changes afterwards. */
  font: FontId;
  queue: FrameAreaId[];
  rows: EditTimes[];
}

/** The edit timing run of the drift page: first layout and 20 edits of each of three stories, a Markdown report (TM P7.5). */
export function EditTimingRun() {
  const [font, setFont] = useState<FontId>('inter');
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const head = run?.queue[0];
  const onDone = useCallback((row: EditTimes) => setRun((previous) => previous && { ...previous, queue: previous.queue.slice(1), rows: [...previous.rows, row] }), []);
  const onError = useCallback((message: string) => {
    setError(message);
    setRun((previous) => previous && { ...previous, queue: [] });
  }, []);
  const status = error ? `Error: ${error}` : head ? `Timing ${FRAME_AREA_STORIES[head].label}…` : run ? 'Done' : 'Not run yet';
  return (
    <section className="space-y-4 px-8 pb-8 text-sm text-slate-800">
      <h2 className="text-base font-semibold">Text edit timing</h2>
      <p className="flex flex-wrap items-center gap-3">
        <FontSelect font={font} isRunning={head !== undefined} onChange={setFont} />
        <button
          type="button"
          disabled={head !== undefined}
          onClick={() => {
            setError(null);
            setRun({ font, queue: [...EDIT_TIMING_IDS], rows: [] });
          }}
          className="rounded bg-slate-800 px-3 py-1 text-white disabled:opacity-40"
        >
          Time text edits
        </button>
      </p>
      <p data-testid="edit-timing-status">{status}</p>
      {run && run.rows.length > 0 ? (
        <pre data-testid="edit-timing-report" className="overflow-auto rounded border bg-slate-50 p-3 text-xs">
          {markdownEditTimes(run.font, run.rows)}
        </pre>
      ) : null}
      {run && head !== undefined ? <EditTimingStory key={`${head}|${run.font}`} id={head} font={run.font} onDone={onDone} onError={onError} /> : null}
    </section>
  );
}

/** The font of the next run; fixed while a run is going. */
function FontSelect({ font, isRunning, onChange }: { font: FontId; isRunning: boolean; onChange: (font: FontId) => void }) {
  return (
    <label className="flex items-center gap-2">
      Font
      <select
        value={font}
        disabled={isRunning}
        onChange={(event) => {
          if (isFontId(event.target.value)) onChange(event.target.value);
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
  );
}
