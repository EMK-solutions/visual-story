import { resolveWorldStates } from '../nesting';
import type { TimingWindow } from '../types';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { stillTitle } from './common';
import { assertCounted } from './count';
import { isInCorner, regionInCorner } from './map-corner';
import type { Corner } from './map-layout';

/**
 * The next country takes the place of the one in the corner, while the numbers beside it
 * count to their new values. Nothing else changes, so the eye can compare.
 */
export interface SwapStep {
  /** The region that stands in a corner. */
  out: string;
  /** The one that takes its place. Of the same map or another, not on screen. */
  in: string;
  /** New values of numbers on screen, as in `count`. Omitted: none change. */
  values?: Record<string, number>;
  line: string;
  title?: string;
  /** Omitted: 2. */
  seconds?: number;
}

const VISIBLE = 0.01;
/** For the still before, on which the new region waits hidden in the corner. Else it would fly in from its map. */
const WAITING_SECONDS = 0.1;
/** Both regions in one window and in place, so together they are always as strong as one. Short, as two outlines over each other look like a ghost. */
const CHANGE: TimingWindow = { start: 0.05, end: 0.35, only: 'opacity' };
/** One name is gone before the other comes: they stand on the same place. */
const OLD_NAME: TimingWindow = { start: 0, end: 0.15, only: 'opacity' };
const NEW_NAME: TimingWindow = { start: 0.3, end: 0.55, only: 'opacity' };

export function swap(draft: StoryDraft, step: SwapStep): StoryDraft {
  const still = requireStill(draft, 'swap');
  const { name: oldName } = labelsOf(draft, step.out);
  const { name: newName, figure } = labelsOf(draft, step.in);
  if (!isVisible(still, step.out) || !isInCorner(draft.elements, fullStates(draft), step.out)) {
    throw new Error(`"swap": "${step.out}" does not stand in a corner; bring it there with "decompose" and "into": "corner"`);
  }
  if ((resolveWorldStates(draft.elements, fullStates(draft))[step.in]?.opacity ?? 0) > VISIBLE) throw new Error(`"swap": "${step.in}" is on screen already`);
  assertCounted(draft, step.values ?? {}, 'swap');
  const { region, labels } = regionInCorner(draft, step.in, cornerOf(draft, step.out));
  const hidden = { opacity: 0 };
  const waiting = commitStill(
    { ...draft, held: new Set([...draft.held, ...newName, ...figure]) },
    {
      title: `${stillTitle(draft, [step.in], draft.title, step.title)} · next`,
      line: '',
      hold: 0,
      kind: 'interim',
      states: { ...still.states, [step.in]: { ...region, ...hidden } },
      inside: Object.fromEntries(Object.entries(labels).map(([id, label]) => [id, { ...label, ...hidden }])),
      looks: { [step.in]: { highlight: 1 } },
      camera: still.camera,
      move: { seconds: WAITING_SECONDS, ease: 'linear', path: 'straight' },
    },
  );
  const now = requireStill(waiting, 'swap');
  const shown = fullStates(waiting);
  return commitStill(
    { ...waiting, held: new Set([...waiting.held, ...oldName].filter((id) => !newName.includes(id))), values: { ...draft.values, ...step.values } },
    {
      title: stillTitle(draft, [step.in], draft.title, step.title),
      line: step.line,
      states: { ...now.states, [step.out]: { ...now.states[step.out]!, ...hidden }, [step.in]: region },
      inside: { ...labels, ...Object.fromEntries(oldName.map((id) => [id, { ...shown[id]!, ...hidden }])) },
      camera: still.camera,
      timing: Object.fromEntries([...[step.out, step.in].map((id) => [id, CHANGE]), ...oldName.map((id) => [id, OLD_NAME]), ...newName.map((id) => [id, NEW_NAME])]),
      move: { seconds: step.seconds ?? 2, ease: 'arrive', path: 'straight' },
    },
  );
}

/** The ids of a region's name and figure, each at most one. */
function labelsOf(draft: StoryDraft, id: string): { name: string[]; figure: string[] } {
  const { content } = requireElement(draft, id);
  if (content.kind !== 'map-region') throw new Error(`"swap": "${id}" is a ${content.kind}; only regions of maps can change places, in a corner`);
  const own = (label: string | undefined): string[] => (label === undefined ? [] : [label]);
  return { name: own(content.nameId), figure: own(content.figureId) };
}

/** The corner of the frame a region stands in: the one nearest to its middle. */
function cornerOf({ frame, ...draft }: StoryDraft, id: string): Corner {
  const { x, y, width, height } = requireStill({ frame, ...draft }, 'swap').states[id]!;
  return `${y + height / 2 < frame.designHeight / 2 ? 'top' : 'bottom'}-${x + width / 2 < frame.designWidth / 2 ? 'left' : 'right'}`;
}
