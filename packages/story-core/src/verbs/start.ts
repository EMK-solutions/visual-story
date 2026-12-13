import type { ElementState } from '../types';
import type { Arrangement, Size } from './arrange';
import { arrangeInside } from './arrange';
import { commitStill, currentCamera, requireElement, type StoryDraft } from './builder';
import { assertDistinct, canShrink, fitCamera, groupSizes, stageIn, stillTitle, type Area } from './common';
import { mapBoxIn } from './map-layout';
import { withTyping, type TypingFields } from './typing';

/** The opening still: the first elements the audience sees, laid out in the frame. A map fills the view, and the others stand over it. */
export interface StartStep extends TypingFields {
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
  const maps = step.show.filter((id) => requireElement(draft, id).content.kind === 'map');
  if (maps.length > 1) throw new Error(`"start" can show one map, not ${maps.map((id) => `"${id}"`).join(' and ')}`);
  const others = step.show.filter((id) => !maps.includes(id));
  const arranged = arrangeInside(others, step.arrange ?? 'row', {
    stage: stageIn(camera, step.area),
    sizes: groupSizes(draft, others, camera, step.size),
    shrink: canShrink(draft, others),
  });
  const backdrop = Object.fromEntries(maps.map((id): [string, ElementState] => [id, { ...mapBoxIn(camera), opacity: 1 }]));
  const states = { ...backdrop, ...arranged };
  return commitStill(draft, {
    title: stillTitle(draft, step.show, draft.title, step.title),
    line: step.line,
    states: withTyping(draft, states, step.show, step.typing),
    camera: fitCamera(camera, Object.values(arranged), draft.frame, 'start'),
    move: { seconds: 1, ease: 'settle', path: 'straight' },
  });
}
