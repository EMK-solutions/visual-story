import type { AnswerTextField } from '@visual-flow/story-core';

/** Which text fields a frame shows in the inspector, and how they are grouped (TM P7). Pure. */

const PART_MARK = '--';

/** An answer element is shown when an engine element with its id or an id under it (`<id>--…`) is shown. */
export function isOwnerShown(owner: string, shownIds: readonly string[]): boolean {
  return shownIds.some((id) => id === owner || id.startsWith(`${owner}${PART_MARK}`));
}

/** The ids of an answer's pictures in written order (the order a picture's `texts` hold in: from that picture on). */
export function answerSnapshotIds(answer: unknown): string[] {
  if (typeof answer !== 'object' || answer === null || !('snapshots' in answer) || !Array.isArray(answer.snapshots)) return [];
  return answer.snapshots.flatMap((snapshot: unknown) =>
    typeof snapshot === 'object' && snapshot !== null && 'id' in snapshot && typeof snapshot.id === 'string' ? [snapshot.id] : [],
  );
}

/** The written picture a frame belongs to: the picture itself or one of its steps (`<id>--…`); the longest such id. */
function pictureOf(snapshotId: string, order: readonly string[]): string | undefined {
  return order.filter((id) => snapshotId === id || snapshotId.startsWith(`${id}${PART_MARK}`)).sort((a, b) => b.length - a.length)[0];
}

/**
 * Whether a picture field is in force on the frame: in its own picture and its steps, and with `order` (the answer's
 * pictures in written order) in the pictures after it until the next picture whose `texts` names the same text.
 */
function isPictureInForce(field: AnswerTextField, fields: readonly AnswerTextField[], snapshotId: string, order: readonly string[]): boolean {
  const own = field.snapshotId ?? '';
  if (snapshotId === own || snapshotId.startsWith(`${own}${PART_MARK}`)) return true;
  const from = order.indexOf(own);
  const at = order.indexOf(pictureOf(snapshotId, order) ?? '');
  if (from < 0 || at <= from) return false;
  const text = field.elementIds[0];
  return !fields.some((other) => {
    if (other === field || other.scope !== 'picture' || other.elementIds[0] !== text) return false;
    const index = order.indexOf(other.snapshotId ?? '');
    return index > from && index <= at;
  });
}

/**
 * The fields of the frame: an owner shown, and for a picture field the frame's picture is the one whose `texts` holds it
 * (or one of its steps), or with `order` a later picture before the next `texts` of the same text; every field when `every`.
 */
export function frameFields(fields: readonly AnswerTextField[], shownIds: readonly string[], snapshotId: string, every = false, order: readonly string[] = []): AnswerTextField[] {
  if (every) return [...fields];
  return fields.filter((field) => {
    if (field.scope === 'picture' && field.snapshotId !== undefined && !isPictureInForce(field, fields, snapshotId, order)) return false;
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
