'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FONT_CATALOGUE } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';
import type { CanvasBackend } from '@/lib/measure/canvas-measurer';
import { measureFont } from './dom-measure';
import { MeasureControls } from './MeasureControls';
import { MeasureProbes } from './MeasureProbes';
import { measureCases, referenceProbes, statProbes, wrapCases } from './measure-probes';
import { markdownReport } from './measure-report';
import type { FontReport } from './measure-report';

interface Run {
  queue: FontId[];
  reports: FontReport[];
}

/** The accuracy check: every text and stat of the v3 stories measured in the DOM and on a canvas, and a Markdown report of the differences. */
export function MeasureCheck() {
  const [font, setFont] = useState<FontId>('inter');
  const [backend, setBackend] = useState<CanvasBackend>('offscreen');
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const probesRef = useRef<HTMLDivElement>(null);
  const probes = useMemo(() => referenceProbes(), []);
  const cases = useMemo(() => measureCases(probes), [probes]);
  const wraps = useMemo(() => wrapCases(probes), [probes]);
  const stats = useMemo(() => statProbes(), []);
  const head = run?.queue[0];

  useEffect(() => {
    if (head === undefined) return;
    let isCurrent = true;
    const root = probesRef.current;
    (root ? measureFont(root, head, backend, cases, wraps, stats) : Promise.reject(new Error('No probe area'))).then(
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
  }, [head, backend, cases, wraps, stats]);

  const start = (queue: FontId[]) => {
    setError(null);
    setRun({ queue, reports: [] });
  };
  const isBusy = head !== undefined;
  const status = error ? `Error: ${error}` : head ? `Measuring ${FONT_CATALOGUE[head].label}…` : run ? 'Done' : 'Not measured yet';

  return (
    <main className="space-y-4 p-8 text-sm text-slate-800">
      <h1 className="text-lg font-semibold">Text measure accuracy</h1>
      <MeasureControls font={font} backend={backend} isBusy={isBusy} onFont={setFont} onBackend={setBackend} onStart={start} />
      <p data-testid="measure-status">{status}</p>
      {run && run.reports.length > 0 ? <pre data-testid="measure-report" className="overflow-auto rounded border bg-slate-50 p-3 text-xs">{markdownReport(run.reports)}</pre> : null}
      <div ref={probesRef}>
        <MeasureProbes font={head ?? font} cases={cases} wraps={wraps} stats={stats} />
      </div>
    </main>
  );
}
