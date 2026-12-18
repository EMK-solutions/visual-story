'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FONT_CATALOGUE, FONT_IDS } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';
import type { CanvasBackend } from '@/lib/measure/canvas-measurer';
import { measureFont } from './dom-measure';
import { MeasureProbes } from './MeasureProbes';
import { measureCases, referenceProbes, wrapCases } from './measure-probes';
import { markdownReport } from './measure-report';
import type { FontReport } from './measure-report';

interface Run {
  queue: FontId[];
  reports: FontReport[];
}

const BACKENDS: readonly CanvasBackend[] = ['offscreen', 'element'];

/** The accuracy check: every text of the v3 stories measured in the DOM and on a canvas, and a Markdown report of the differences. */
export function MeasureCheck() {
  const [font, setFont] = useState<FontId>('inter');
  const [backend, setBackend] = useState<CanvasBackend>('offscreen');
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const probesRef = useRef<HTMLDivElement>(null);
  const probes = useMemo(() => referenceProbes(), []);
  const cases = useMemo(() => measureCases(probes), [probes]);
  const wraps = useMemo(() => wrapCases(probes), [probes]);
  const head = run?.queue[0];

  useEffect(() => {
    if (head === undefined) return;
    let isCurrent = true;
    const root = probesRef.current;
    (root ? measureFont(root, head, backend, cases, wraps) : Promise.reject(new Error('No probe area'))).then(
      (report) => {
        if (isCurrent) setRun((previous) => previous && { queue: previous.queue.slice(1), reports: [...previous.reports, report] });
      },
      (caught: unknown) => {
        if (!isCurrent) return;
        setError(caught instanceof Error ? caught.message : String(caught));
        setRun((previous) => previous && { ...previous, queue: [] });
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [head, backend, cases, wraps]);

  const start = (queue: FontId[]) => {
    setError(null);
    setRun({ queue, reports: [] });
  };
  const isBusy = head !== undefined;
  const status = error ? `Error: ${error}` : head ? `Measuring ${FONT_CATALOGUE[head].label}…` : run ? 'Done' : 'Not measured yet';

  return (
    <main className="space-y-4 p-8 text-sm text-slate-800">
      <h1 className="text-lg font-semibold">Text measure accuracy</h1>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          Font
          <select value={font} disabled={isBusy} onChange={(event) => setFont(event.target.value as FontId)} className="rounded border px-2 py-1">
            {FONT_IDS.map((id) => (
              <option key={id} value={id}>{FONT_CATALOGUE[id].label}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Canvas
          <select value={backend} disabled={isBusy} onChange={(event) => setBackend(event.target.value as CanvasBackend)} className="rounded border px-2 py-1">
            {BACKENDS.map((id) => (
              <option key={id} value={id}>{id}</option>
            ))}
          </select>
        </label>
        <button type="button" disabled={isBusy} onClick={() => start([font])} className="rounded border px-3 py-1 disabled:opacity-50">Measure</button>
        <button type="button" disabled={isBusy} onClick={() => start([...FONT_IDS])} className="rounded border px-3 py-1 disabled:opacity-50">All fonts</button>
      </div>
      <p data-testid="measure-status">{status}</p>
      {run && run.reports.length > 0 ? <pre data-testid="measure-report" className="overflow-auto rounded border bg-slate-50 p-3 text-xs">{markdownReport(run.reports)}</pre> : null}
      <div ref={probesRef}>
        <MeasureProbes font={head ?? font} cases={cases} wraps={wraps} />
      </div>
    </main>
  );
}
