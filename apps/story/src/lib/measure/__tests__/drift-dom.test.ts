// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readDrawnTexts } from '../drift-dom';

type Rect = { left: number; top: number; width: number; height: number };
const domRect = ({ left, top, width, height }: Rect): DOMRect =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

/** An article drawn at `scale` (x and y apart) by a transform: its layout size in CSS, its box on screen scaled; `offsetWidth` rounded as browsers do. */
function drawnArticle(size: { width: number; height: number }, scale: { x: number; y: number }, pad: number, words: Rect): HTMLElement {
  const article = document.createElement('article');
  article.dataset.elementId = 'name';
  const parent = document.createElement('div');
  const span = document.createElement('span');
  span.dataset.textKind = 'title';
  span.textContent = 'Evolution';
  parent.append(span);
  article.append(parent);
  for (const element of [article, parent]) {
    element.style.boxSizing = 'border-box';
    element.style.width = `${size.width}px`;
    element.style.height = `${size.height}px`;
    Object.defineProperty(element, 'offsetWidth', { value: Math.round(size.width) });
    Object.defineProperty(element, 'offsetHeight', { value: Math.round(size.height) });
    element.getBoundingClientRect = () => domRect({ left: 0, top: 0, width: size.width * scale.x, height: size.height * scale.y });
  }
  parent.style.padding = `${pad}px`;
  vi.spyOn(document, 'createRange').mockReturnValue({ selectNodeContents: () => undefined, getClientRects: () => [domRect(words)] } as unknown as Range);
  const root = document.createElement('div');
  root.append(article);
  return root;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('readDrawnTexts', () => {
  it('reads the box and the room unrounded, and scales x and y apart', () => {
    const root = drawnArticle({ width: 200.6, height: 100 }, { x: 0.5, y: 0.25 }, 10, { left: 5, top: 2.5, width: 50, height: 10 });
    const [drawn] = readDrawnTexts(root);
    expect(drawn?.box).toEqual({ width: 200.6, height: 100 });
    expect(drawn?.room.width).toBeCloseTo(180.6, 9);
    expect(drawn?.room.height).toBeCloseTo(80, 9);
    const [rect] = drawn?.rects ?? [];
    expect(rect?.left).toBeCloseTo(0, 9);
    expect(rect?.top).toBeCloseTo(0, 9);
    expect(rect?.width).toBeCloseTo(100, 9);
    expect(rect?.height).toBeCloseTo(40, 9);
  });

  it('leaves out an article that is not laid out', () => {
    const root = drawnArticle({ width: 0, height: 0 }, { x: 1, y: 1 }, 0, { left: 0, top: 0, width: 0, height: 0 });
    expect(readDrawnTexts(root)).toEqual([]);
  });
});
