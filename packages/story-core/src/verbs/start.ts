import type { Arrangement, Size } from './arrange';
import { arrangeInside } from './arrange';
import { commitStill, currentCamera, requireElement, type StoryDraft } from './builder';
import { assertDistinct, groupSizes, stageIn, stillTitle, type Area } from './common';

/** The opening still: the first elements the audience sees, laid out in the frame. */
export interface StartStep {
  show: string[];
  /** Omitted means `row`. One element in a row sits in the middle. */
  arrange?: Exclude<Arrangement, 'cycle'>;
  area?: Area;
  /** Size for every shown element. Omitted: the size for its kind. */
  size?: Size;
  line: string;
  title?: string;
}

export function start(draft: StoryDraft, step: StartStep): StoryDraft {
  if (draft.current) throw new Error('"start" opens the story and can only come first');
  assertDistinct(step.show, 'start');
  for (const id of step.show) requireElement(draft, id);
  const camera = currentCamera(draft);
  const states = arrangeInside(step.show, step.arrange ?? 'row', {
    stage: stageIn(camera, step.area),
    sizes: groupSizes(draft, step.show, camera, step.size),
  });
  return commitStill(draft, {
    title: stillTitle(draft, step.show, draft.title, step.title),
    line: step.line,
    states,
    camera,
    move: { seconds: 1, ease: 'settle', path: 'straight' },
  });
}
