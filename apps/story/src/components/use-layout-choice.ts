'use client';

import { useCallback, useMemo, useState } from 'react';
import { ESTIMATE_MEASURING } from '@visual-flow/story-core';
import type { FontId, Measuring, Project } from '@visual-flow/story-core';
import { layoutSourceOf, type MeasuredLayout } from '@/lib/measure/measured-layout';
import { useMeasuredProject } from '@/lib/measure/use-measured-project';

export type LayoutChoice = 'stored' | 'measured';

export interface LayoutState {
  /** An answer can be laid out here: the switch is shown. */
  hasSource: boolean;
  /** What the viewer asked for; `measured` by default, for this viewer only. */
  choice: LayoutChoice;
  /** What is drawn: `measured` only when chosen and ready. */
  shown: LayoutChoice;
  measured: MeasuredLayout;
  /** What the shown layout was made with: the measured layout's measurer and font, else the estimate. Stats on the stage are fitted with it. */
  measuring: Measuring;
  /** The project of the shown layout, before the voice and font choices. */
  base: Project;
  /** The project a choice would draw now. */
  baseFor(choice: LayoutChoice): Project;
  setChoice(choice: LayoutChoice): void;
  /** New letters are loading after an edit: `measured` is the last ready layout of this project and font, still drawn. */
  isRefreshing: boolean;
}

type ReadyLayout = Extract<MeasuredLayout, { status: 'ready' }>;

/** The last ready layout, with what it was made for. */
interface Held {
  project: Project;
  font: FontId;
  layout: ReadyLayout;
}

/**
 * The stored layout of a project or the one made here from `answer` (TM P4): `measured` is chosen by default and
 * drawn once ready; before that, without an answer, or when the answer does not assemble, the stored one is drawn.
 * While new letters load after an edit (TM P7), the last ready layout of the same project and font stays drawn.
 */
export function useLayoutChoice(project: Project, answer: unknown, font: FontId): LayoutState {
  const source = useMemo(() => layoutSourceOf(project, answer), [project, answer]);
  const fresh = useMeasuredProject(project, source, font);
  const [held, setHeld] = useState<Held | null>(null);
  if (fresh.status === 'ready' && held?.layout !== fresh) setHeld({ project, font, layout: fresh });
  const isRefreshing = fresh.status === 'waiting' && held !== null && held.project === project && held.font === font;
  const measured: MeasuredLayout = isRefreshing ? held.layout : fresh;
  const [choice, setChoice] = useState<LayoutChoice>('measured');
  const baseFor = useCallback(
    (next: LayoutChoice) => (next === 'measured' && measured.status === 'ready' ? measured.project : project),
    [measured, project],
  );
  const base = baseFor(choice);
  const shown: LayoutChoice = base === project ? 'stored' : 'measured';
  const measuring = useMemo<Measuring>(
    () => (shown === 'measured' && measured.status === 'ready' ? { measurer: measured.measurer, font: measured.font } : ESTIMATE_MEASURING),
    [shown, measured],
  );
  return { hasSource: source !== null, choice, shown, measured, measuring, base, baseFor, setChoice, isRefreshing };
}
