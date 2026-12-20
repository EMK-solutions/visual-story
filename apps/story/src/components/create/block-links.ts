/** Scrolls to a key frame on the page: the first element with `data-snapshot-id` equal to the id. True when found. No CSS selector is built from the id. */
export function scrollToFrame(snapshotId: string, root: ParentNode = document): boolean {
  const target = [...root.querySelectorAll<HTMLElement>('[data-snapshot-id]')].find((element) => element.dataset.snapshotId === snapshotId);
  if (target === undefined) return false;
  target.scrollIntoView({ behavior: 'auto', block: 'center' });
  return true;
}
