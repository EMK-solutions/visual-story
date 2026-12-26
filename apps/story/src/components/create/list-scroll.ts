export interface ListItemPlace {
  /** From the top of the list's content. */
  top: number;
  height: number;
}

export interface ListView {
  scrollTop: number;
  height: number;
}

/** Room for the item's focus ring. */
const MARGIN = 4;

/** Where a list scrolls to show an item with the least movement; an item higher than the list shows its top. */
export function scrollToShow(item: ListItemPlace, view: ListView): number {
  const start = Math.max(0, item.top - MARGIN);
  const end = item.top + item.height + MARGIN;
  if (start < view.scrollTop || end - start > view.height) return start;
  return end > view.scrollTop + view.height ? end - view.height : view.scrollTop;
}
