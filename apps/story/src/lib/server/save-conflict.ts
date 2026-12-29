import { MAX_APPROVALS, MAX_NOTES, SCENE_LIMITS, type StoryboardDoc, type StoryboardEdit, type StoryboardSave } from '@/lib/storyboard-doc';
import { LOOK_PARTS, mergeEdits, partsOf, type SaveBase } from '@/lib/storyboard-merge';

/** A save that changed parts which somebody else changed too, or that does not fit beside what they added; nothing is saved. `parts`: the keys of `storyboard-merge.ts`. */
export class SaveConflict extends Error {
  constructor(readonly parts: readonly string[]) {
    super('The storyboard was changed outside this page.');
    this.name = 'SaveConflict';
  }
}

const withoutLook = (base: SaveBase): SaveBase => Object.fromEntries(Object.entries(base).filter(([key]) => !LOOK_PARTS.includes(key)));

/** The parts that make the merged lists too long; none when they fit. Each side alone does. */
function partsOverLimit(merged: StoryboardEdit, doc: StoryboardDoc): string[] {
  const stored = partsOf(doc);
  const added = (kind: string): string[] => [...partsOf(merged).keys()].filter((key) => key.startsWith(kind) && !stored.has(key));
  return [
    ...(merged.scenes.length > SCENE_LIMITS.scenes ? ['scenes'] : []),
    ...(merged.notes.length > MAX_NOTES ? added('note:') : []),
    ...(merged.approvals.length > MAX_APPROVALS ? added('approval:') : []),
  ];
}

/**
 * What a save writes over `doc`. Without `base` the save as it is. With it the parts the page changed over what is stored; throws a `SaveConflict` when that does not work.
 * `hasOwnLook`: whether the look of `doc` is the variant's own. A look that the page took for the other kind is not written, so it is no conflict either.
 */
export function mergedSave(save: StoryboardSave, doc: StoryboardDoc, hasOwnLook: boolean): StoryboardSave {
  if (save.base === undefined) return save;
  const isOtherLook = save.hasOwnLook !== undefined && save.hasOwnLook !== hasOwnLook;
  const { edit, conflicts } = mergeEdits(isOtherLook ? withoutLook(save.base) : save.base, save, doc, 'mine', save.unsure);
  const parts = conflicts.length > 0 ? conflicts : partsOverLimit(edit, doc);
  if (parts.length > 0) throw new SaveConflict(parts);
  return { ...edit, ...(save.hasOwnLook === undefined ? {} : { hasOwnLook: save.hasOwnLook }) };
}
