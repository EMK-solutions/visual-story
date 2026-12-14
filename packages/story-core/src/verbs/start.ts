import type { Camera, ElementState } from '../types';
import type { Arrangement, Box, Size } from './arrange';
import { arrangeInside } from './arrange';
import { commitStill, currentCamera, requireElement, type StoryDraft } from './builder';
import { assertDistinct, canShrink, fitCamera, groupSizes, stageIn, stillTitle, type Area } from './common';
import { mapBoxIn } from './map-layout';
import { mapInHalf, viewOfMap, type MapSide } from './map-side';
import { withTyping, type TypingFields } from './typing';

/** The opening still: the first elements the audience sees, laid out in the frame. A map fills the view, and the others stand over it. */
export interface StartStep extends TypingFields {
  show: string[];
  /** Omitted means `row`. One element in a row sits in the middle. */
  arrange?: Exclude<Arrangement, 'cycle'>;
  area?: Area;
  /** The map stands in this half of the view, and the others in the other one. Not together with `area`. Omitted: it fills the view. */
  mapAt?: MapSide;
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
  if (step.mapAt !== undefined && maps.length === 0) throw new Error('"start": "mapAt" needs a map in "show"');
  if (step.mapAt !== undefined && step.area !== undefined) throw new Error('"start": "mapAt" does not go with "area": the others stand in the other half');
  const arranged = arrangeInside(others, step.arrange ?? 'row', {
    stage: step.mapAt === undefined ? stageIn(camera, step.area) : besideMap(camera, step.mapAt),
    sizes: groupSizes(draft, others, camera, step.size),
    shrink: canShrink(draft, others),
  });
  const backdrop = Object.fromEntries(maps.map((id): [string, ElementState] => [id, { ...(step.mapAt === undefined ? mapBoxIn(camera) : mapInHalf(mapNameOf(draft, id), camera, step.mapAt)), opacity: 1 }]));
  const states = { ...backdrop, ...arranged };
  return commitStill(draft, {
    title: stillTitle(draft, step.show, draft.title, step.title),
    line: step.line,
    states: withTyping(draft, states, step.show, step.typing),
    camera: fitCamera(camera, Object.values(arranged), draft.frame, 'start'),
    move: { seconds: 1, ease: 'settle', path: 'straight' },
  });
}

/** The room beside a map in one half: where `place` puts a picture there, too. */
const BESIDE = { outer: 0.05, inner: 0.028, down: 0.08 } as const;

function besideMap(camera: Camera, mapAt: MapSide): Box {
  const { x, y, width, height } = viewOfMap(camera, mapAt === 'left' ? -1 : 1);
  const [outer, inner] = [BESIDE.outer * camera.width, BESIDE.inner * camera.width];
  return { x: x + (mapAt === 'left' ? inner : outer), y: y + BESIDE.down * height, width: width - outer - inner, height: height * (1 - 2 * BESIDE.down) };
}

/** The built-in map that a map element shows. */
function mapNameOf(draft: StoryDraft, id: string): string {
  const { content } = requireElement(draft, id);
  return content.kind === 'map' ? content.map : id;
}
