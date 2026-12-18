'use client';

import { useEffect, useMemo, useRef } from 'react';
import { ESTIMATE_MEASURING, withFont } from '@visual-flow/story-core';
import type { FontId, Measuring, Project } from '@visual-flow/story-core';
import { keyStillsOf } from '@/lib/key-stills';
import { textDrift } from '@/lib/measure/drift';
import type { TextDrift } from '@/lib/measure/drift';
import { afterPaint, readDrawnTexts } from '@/lib/measure/drift-dom';
import { layoutSourceOf } from '@/lib/measure/measured-layout';
import type { MeasuredLayout } from '@/lib/measure/measured-layout';
import { useMeasuredProject } from '@/lib/measure/use-measured-project';
import { FRAME_AREA_STORIES, frameAreaStory } from '../../frame-area-demos';
import type { FrameAreaId } from '../../frame-area-demos';
import { Stage } from '../../Stage';
import { StageMeasuringProvider } from '../../stage-measuring';
import { useFrameAreaAnswer } from '../../use-frame-area-answer';
import { useMapOutlines } from '../../use-map-outlines';
import type { StillDrift, StoryDrift } from './drift-report';
import { driftSettle } from './drift-settle';

interface Props {
  id: FrameAreaId;
  font: FontId;
  onDone: (story: StoryDrift) => void;
  onError: (message: string) => void;
}

type Layout = 'stored' | 'measured';

function readStill(root: HTMLElement, index: number, layout: Layout): TextDrift[] | null {
  const wrapper = root.querySelector<HTMLElement>(`[data-still="${index}"][data-layout="${layout}"]`);
  return wrapper === null ? null : readDrawnTexts(wrapper).map(textDrift);
}

function storyDrift(id: FrameAreaId, measured: MeasuredLayout, stills: StillDrift[]): StoryDrift {
  const laidOut = measured.status === 'ready' || measured.status === 'failed';
  return {
    id,
    label: FRAME_AREA_STORIES[id].label,
    layout: laidOut ? measured.status : 'none',
    ms: laidOut ? measured.ms : null,
    checks: laidOut ? measured.faults.length : 0,
    boxes: measured.status === 'ready' ? measured.boxes : null,
    stills,
  };
}

interface Drawn {
  project: Project;
  measuring: Measuring;
}

/** The stored still fits its stats with the estimate, the measured one with the measurer it was laid out with. */
function StillPair({ index, time, stored, measured }: { index: number; time: number; stored: Drawn; measured: Drawn | null }) {
  const layouts: Array<[Layout, Drawn | null]> = [['stored', stored], ['measured', measured]];
  return (
    <>
      {layouts.map(([layout, drawn]) =>
        drawn === null ? null : (
          <div key={layout} data-still={index} data-layout={layout} className="storyboard-still w-[640px] [&_.stage-frame]:!w-full">
            <StageMeasuringProvider measuring={drawn.measuring}>
              <Stage project={drawn.project} timeSeconds={time} wholeText />
            </StageMeasuringProvider>
          </div>
        ),
      )}
    </>
  );
}

/** The two layouts in the chosen font: the stored one fitted with the estimate, the measured one (once ready) with its measurer. */
function useDrawnLayouts(stored: Project, measured: MeasuredLayout, font: FontId): { storedDrawn: Drawn; measuredDrawn: Drawn | null } {
  const storedDrawn = useMemo<Drawn>(() => ({ project: withFont(stored, font), measuring: ESTIMATE_MEASURING }), [stored, font]);
  const measuredDrawn = useMemo<Drawn | null>(
    () => (measured.status === 'ready' ? { project: withFont(measured.project, font), measuring: { measurer: measured.measurer, font: measured.font } } : null),
    [measured, font],
  );
  return { storedDrawn, measuredDrawn };
}

/** One story of the drift check: every key still drawn in the stored and the measured layout, read once all is drawn. */
export function DriftStory({ id, font, onDone, onError }: Props) {
  const stored = useMemo(() => frameAreaStory(id), [id]);
  const answer = useFrameAreaAnswer(id);
  const source = useMemo(() => layoutSourceOf(stored, answer.status === 'ready' ? answer.answer : undefined), [stored, answer]);
  const measured = useMeasuredProject(stored, source, font);
  const stills = useMemo(() => keyStillsOf(stored), [stored]);
  const { storedDrawn, measuredDrawn } = useDrawnLayouts(stored, measured, font);
  const storedShown = storedDrawn.project;
  const measuredShown = measuredDrawn?.project ?? null;
  const rootRef = useRef<HTMLDivElement>(null);
  const hasRun = useRef(false);
  const callbacks = useRef({ onDone, onError });
  useEffect(() => {
    callbacks.current = { onDone, onError };
  }, [onDone, onError]);
  const storedMaps = useMapOutlines(storedShown).status;
  const measuredMaps = useMapOutlines(measuredShown).status;
  const hasMeasured = measuredShown !== null;
  const settle = useMemo(
    () => driftSettle({ answer: answer.status, measured: measured.status, storedMaps, measuredMaps: hasMeasured ? measuredMaps : null }),
    [answer.status, measured.status, storedMaps, measuredMaps, hasMeasured],
  );

  useEffect(() => {
    if (settle.kind === 'wait' || hasRun.current) return;
    hasRun.current = true;
    if (settle.kind === 'error') {
      callbacks.current.onError(`${FRAME_AREA_STORIES[id].label}: ${settle.message}`);
      return;
    }
    afterPaint()
      .then(() => {
        const root = rootRef.current;
        if (root === null) throw new Error('No stills drawn');
        const drifts = stills.map((still, index) => ({ label: still.label, stored: readStill(root, index, 'stored') ?? [], measured: readStill(root, index, 'measured') }));
        callbacks.current.onDone(storyDrift(id, measured, drifts));
      })
      .catch((caught: unknown) => callbacks.current.onError(caught instanceof Error ? caught.message : String(caught)));
  }, [settle, stills, id, measured]);

  return (
    <div ref={rootRef} className="flex flex-wrap gap-3">
      {stills.map((still, index) => (
        <StillPair key={still.id} index={index} time={still.time} stored={storedDrawn} measured={measuredDrawn} />
      ))}
    </div>
  );
}
