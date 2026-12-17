/** v3 names of fields of a free snapshot, and the names free answers v1 used for them. */
export const OLD_FIELD_NAMES = { reveal: 'build', slots: 'fill' } as const;
export type RenamedField = keyof typeof OLD_FIELD_NAMES;
export type WrittenName = RenamedField | (typeof OLD_FIELD_NAMES)[RenamedField];

export interface FieldRead<F extends RenamedField = RenamedField> {
  value: unknown;
  /** The name the answer used: fault messages say it, so the model finds what it wrote. */
  written: F | (typeof OLD_FIELD_NAMES)[F];
  faults: string[];
}

/** A v3 name counts as written only with an object (or a list) as its value: before the rename, a stray key of that name was dropped silently. */
const isWritten = (value: unknown): boolean => typeof value === 'object' && value !== null;

/** A renamed field of a snapshot, under its v3 name or its old one. */
export function readRenamedField<F extends RenamedField>(snapshot: Readonly<Record<string, unknown>>, field: F, where: string): FieldRead<F> {
  const old = OLD_FIELD_NAMES[field];
  if (isWritten(snapshot[field])) {
    const faults = snapshot[old] !== undefined ? [`${where}: write "${field}" only; "${old}" is its old name.`] : [];
    return { value: snapshot[field], written: field, faults };
  }
  if (snapshot[old] !== undefined) return { value: snapshot[old], written: old, faults: [] };
  return { value: undefined, written: field, faults: [] };
}
