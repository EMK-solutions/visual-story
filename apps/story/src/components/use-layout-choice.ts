'use client';

import { useCallback, useMemo, useState } from 'react';
import type { FontId, Project } from '@visual-flow/story-core';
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
  /** The project of the shown layout, before the voice and font choices. */
  base: Project;
  /** The project a choice would draw now. */
  baseFor(choice: LayoutChoice): Project;
  setChoice(choice: LayoutChoice): void;
}

/**
 * The stored layout of a project or the one made here from `answer` (TM P4): `measured` is chosen by default and
 * drawn once ready; before that, without an answer, or when the answer does not assemble, the stored one is drawn.
 */
export function useLayoutChoice(project: Project, answer: unknown, font: FontId): LayoutState {
  const source = useMemo(() => layoutSourceOf(project, answer), [project, answer]);
  const measured = useMeasuredProject(project, source, font);
  const [choice, setChoice] = useState<LayoutChoice>('measured');
  const baseFor = useCallback(
    (next: LayoutChoice) => (next === 'measured' && measured.status === 'ready' ? measured.project : project),
    [measured, project],
  );
  const base = baseFor(choice);
  return { hasSource: source !== null, choice, shown: base === project ? 'stored' : 'measured', measured, base, baseFor, setChoice };
}
