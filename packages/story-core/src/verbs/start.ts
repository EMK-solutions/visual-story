import type { Arrangement, Size } from './arrange';
import { arrangeInside } from './arrange';
import { commitStill, currentCamera, requireElement, type StoryDraft } from './builder';
import { assertDistinct, canShrink, fitCamera, groupSizes, stageIn, stillTitle, type Area } from './common';
import { EMPTY_HOLD_SECONDS, textIds, typeWords, withoutWords, type WordByWordFields } from './words';

/** The opening still: the first elements the audience sees, laid out in the frame. */
export interface StartStep extends WordByWordFields {
  show: string[];
  /** Omitted means `row`. One element in a row sits in the middle. */
  arrange?: Exclude<Arrangement, 'cycle'>;
  area?: Area;
  /** Size for every shown element. Omitted: the size for its kind. */
  size?: Size;
  line: string;
  title?: string;
  /** The opening snapshot is an interim snapshot. */
  interim?: boolean;
}

export function start(draft: StoryDraft, step: StartStep): StoryDraft {
  if (draft.current) throw new Error('"start" opens the story and can only come first');
  assertDistinct(step.show, 'start');
  for (const id of step.show) requireElement(draft, id);
  const camera = currentCamera(draft);
  const states = arrangeInside(step.show, step.arrange ?? 'row', {
    stage: stageIn(camera, step.area),
    sizes: groupSizes(draft, step.show, camera, step.size),
    shrink: canShrink(draft, step.show),
  });
  const title = stillTitle(draft, step.show, draft.title, step.title);
  const typed = step.wordByWord ? textIds(draft, step.show) : [];
  const opened = commitStill(draft, {
    title,
    line: typed.length > 0 ? '' : step.line,
    states: withoutWords(states, typed),
    camera: fitCamera(camera, Object.values(states), draft.frame, 'start'),
    move: { seconds: 1, ease: 'settle', path: 'straight' },
    ...(typed.length > 0 ? { kind: 'interim' as const, hold: EMPTY_HOLD_SECONDS } : {}),
  });
  return typed.length > 0 ? typeWords(opened, typed, step.line, title) : opened;
}
