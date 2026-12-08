import type { Arrangement, Size } from './arrange';
import { arrangeInside } from './arrange';
import { commitStill, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { assertDistinct, entryBoxes, groupSizes, stageIn, stillTitle, type Area, type Entrance } from './common';
import type { TransitionEase } from '../types';

/**
 * Members of a group join one per beat. Earlier members slide over to keep the
 * shape centred, so the group grows instead of being replaced.
 */
export interface GrowStep {
  group: string[];
  /** One line per member, spoken while that member arrives. */
  lines: string[];
  /** One still title per member. Omitted: the member's own title. */
  titles?: string[];
  /** Omitted means `row`. */
  arrange?: Exclude<Arrangement, 'cycle'>;
  area?: Area;
  size?: Size;
  /** Omitted means `rise`. */
  entrance?: Entrance;
  seconds?: number;
  ease?: TransitionEase;
}

export function grow(draft: StoryDraft, step: GrowStep): StoryDraft {
  const still = requireStill(draft, 'grow');
  assertDistinct(step.group, 'grow');
  if (step.lines.length !== step.group.length) {
    throw new Error(`"grow" has ${step.group.length} members and ${step.lines.length} lines; give one line per member`);
  }
  for (const id of step.group) {
    requireElement(draft, id);
    if (isVisible(still, id)) throw new Error(`"grow": "${id}" is already on screen; use "reshape" to move it`);
  }
  const stage = stageIn(still.camera, step.area);
  let next = draft;
  step.group.forEach((id, index) => {
    const current = requireStill(next, 'grow');
    const members = step.group.slice(0, index + 1);
    const placed = arrangeInside(members, step.arrange ?? 'row', {
      stage,
      sizes: groupSizes(next, members, current.camera, step.size),
    });
    const states = { ...current.states, ...placed };
    next = commitStill(next, {
      title: stillTitle(next, [id], next.title, step.titles?.[index]),
      line: step.lines[index] ?? '',
      states,
      camera: current.camera,
      park: entryBoxes([id], states, step.entrance ?? 'rise'),
      move: { seconds: step.seconds ?? 1, ease: step.ease ?? 'settle', path: 'straight' },
    });
  });
  return next;
}
