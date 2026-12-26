/** Makes everything of the page outside `element` inert: no focus, no click, no reader. Returns what takes it back. */
export function makeRestInert(element: HTMLElement): () => void {
  const changed: Element[] = [];
  for (let inside: Element = element; inside.parentElement; inside = inside.parentElement) {
    if (inside === document.body) break;
    for (const other of inside.parentElement.children) {
      if (other === inside || other.hasAttribute('inert')) continue;
      other.setAttribute('inert', '');
      changed.push(other);
    }
  }
  return () => changed.forEach((other) => other.removeAttribute('inert'));
}
