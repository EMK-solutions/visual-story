import type { AnswerTextField } from '@visual-flow/story-core';

/** Which text fields a frame shows in the inspector, and how they are grouped (TM P7). Pure. */

const PART_MARK = '--';

/** An answer element is shown when an engine element with its id or an id under it (`<id>--…`) is shown. */
export function isOwnerShown(owner: string, shownIds: readonly string[]): boolean {
  return shownIds.some((id) => id === owner || id.startsWith(`${owner}${PART_MARK}`));
}

/** The fields of the frame: an owner shown, and for a picture field the frame's snapshot is its snapshot or one of its steps (`<id>--…`); every field when `every`. */
export function frameFields(fields: readonly AnswerTextField[], shownIds: readonly string[], snapshotId: string, every = false): AnswerTextField[] {
  if (every) return [...fields];
  return fields.filter((field) => {
    if (field.scope === 'picture' && field.snapshotId !== undefined && snapshotId !== field.snapshotId && !snapshotId.startsWith(`${field.snapshotId}${PART_MARK}`)) return false;
    return field.elementIds.some((owner) => isOwnerShown(owner, shownIds));
  });
}

export interface FieldGroup {
  title: string;
  owner: string | null;
  fields: AnswerTextField[];
}

/** Element and picture fields under their element (title: its id, owner: its id), template fields under `template <name> (used by a, b)` (owner null); groups in the order of their first field. */
export function fieldGroups(fields: readonly AnswerTextField[]): FieldGroup[] {
  const groups = new Map<string, FieldGroup>();
  for (const field of fields) {
    const isTemplate = field.scope === 'template';
    const owner = isTemplate ? null : (field.elementIds[0] ?? null);
    const title = isTemplate ? `template ${field.template ?? ''} (used by ${field.elementIds.join(', ')})` : (owner ?? field.label);
    const group = groups.get(title) ?? { title, owner, fields: [] };
    group.fields.push(field);
    groups.set(title, group);
  }
  return [...groups.values()];
}

/** The faults that name the element `owner` or one of its parts (`"<owner>"` or `"<owner>--`). */
export function faultsOf(owner: string, faults: readonly string[]): string[] {
  return faults.filter((fault) => fault.includes(`"${owner}"`) || fault.includes(`"${owner}${PART_MARK}`));
}
