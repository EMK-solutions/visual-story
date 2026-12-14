/** Whether two saved sounds are the same bytes. Two missing sounds are the same; one missing is not. */
export function isSameSound(a: Uint8Array | null, b: Uint8Array | null): boolean {
  if (a === null || b === null) return a === b;
  return Buffer.compare(a, b) === 0;
}
