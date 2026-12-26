// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readDrawnTexts } from '../drift-dom';
import { textDrift } from '../drift';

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

/** An article `id` of size 100 × 50 on screen at scale 1, its spans each in a div of their own. */
function sizedArticle(id: string, spans: ReadonlyArray<{ kind: string; text: string; data?: string }>): HTMLElement {
  const article = document.createElement('article');
  article.dataset.elementId = id;
  article.style.width = '100px';
  article.style.height = '50px';
  Object.defineProperty(article, 'offsetWidth', { value: 100 });
  Object.defineProperty(article, 'offsetHeight', { value: 50 });
  article.getBoundingClientRect = () => domRect({ left: 0, top: 0, width: 100, height: 50 });
  for (const { kind, text, data } of spans) {
    const parent = document.createElement('div');
    const span = document.createElement('span');
    span.dataset.textKind = kind;
    if (data !== undefined) span.dataset.text = data;
    span.textContent = text;
    parent.append(span);
    article.append(parent);
  }
  return article;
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
    expect(drawn?.roomAt.left).toBeCloseTo(10, 9);
    expect(drawn?.roomAt.top).toBeCloseTo(10, 9);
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

  it('reads every span an article owns, in DOM order, a stat number by its data-text', () => {
    vi.spyOn(document, 'createRange').mockReturnValue({ selectNodeContents: () => undefined, getClientRects: () => [domRect({ left: 0, top: 0, width: 20, height: 10 })] } as unknown as Range);
    const root = document.createElement('div');
    root.append(sizedArticle('stat', [{ kind: 'stat-number', text: '012', data: '12' }, { kind: 'stat-label', text: 'new customers' }]));
    const drawn = readDrawnTexts(root);
    expect(drawn.map((one) => one.kind)).toEqual(['stat-number', 'stat-label']);
    expect(drawn.map((one) => one.text)).toEqual(['12', 'new customers']);
    expect(drawn.every((one) => one.elementId === 'stat')).toBe(true);
  });

  it('reads a span of an inner article for the inner article only', () => {
    vi.spyOn(document, 'createRange').mockReturnValue({ selectNodeContents: () => undefined, getClientRects: () => [domRect({ left: 0, top: 0, width: 20, height: 10 })] } as unknown as Range);
    const outer = sizedArticle('outer', []);
    outer.append(sizedArticle('inner', [{ kind: 'title', text: 'Inside' }]));
    const root = document.createElement('div');
    root.append(outer);
    const drawn = readDrawnTexts(root);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]?.elementId).toBe('inner');
  });

  describe('on a stage with a speaker (RS P2.13)', () => {
    /** A 200 × 100 stage: the animation at the right from `viewLeft`, the speaker's box, and a 100 × 50 text at the top left. */
    function stageWith(viewLeft: number, speaker: Rect | null, opacity = '1'): HTMLElement {
      vi.spyOn(document, 'createRange').mockReturnValue({ selectNodeContents: () => undefined, getClientRects: () => [domRect({ left: 0, top: 0, width: 20, height: 10 })] } as unknown as Range);
      const box = (className: string, rect: Rect): HTMLElement => {
        const element = document.createElement('div');
        element.className = className;
        element.getBoundingClientRect = () => domRect(rect);
        return element;
      };
      const frame = box('stage-frame', { left: 0, top: 0, width: 200, height: 100 });
      const view = box('stage-viewport', { left: viewLeft, top: 0, width: 200 - viewLeft, height: 100 });
      view.append(sizedArticle('words', [{ kind: 'title', text: 'Words' }]));
      frame.append(view);
      if (speaker) {
        const element = box('stage-speaker', speaker);
        element.style.opacity = opacity;
        frame.append(element);
      }
      const root = document.createElement('div');
      root.append(frame);
      return root;
    }

    it('reads no word outside the viewport, though it is inside the frame', () => {
      expect(readDrawnTexts(stageWith(0, null))).toHaveLength(1);
      expect(readDrawnTexts(stageWith(80, { left: 0, top: 0, width: 80, height: 100 }))).toHaveLength(1);
      expect(readDrawnTexts(stageWith(120, { left: 0, top: 0, width: 120, height: 100 }))).toEqual([]);
    });

    it('reads no word under a speaker who fills the picture, but those under one who still fades in', () => {
      const whole = { left: 0, top: 0, width: 200, height: 99.8 };
      expect(readDrawnTexts(stageWith(0, whole))).toEqual([]);
      expect(readDrawnTexts(stageWith(0, whole, '0.5'))).toHaveLength(1);
    });
  });

  describe('overflow: cut, or past the box (TM P5.4)', () => {
    /** A title span in a 100 × 50 article whose words are `words`; the span's scroll and client sizes and its overflow as given. */
    function spanIn(words: Rect, span: { overflow: string; scroll: { width: number; height: number }; client: { width: number; height: number } }): HTMLElement {
      vi.spyOn(document, 'createRange').mockReturnValue({ selectNodeContents: () => undefined, getClientRects: () => [domRect(words)] } as unknown as Range);
      const article = sizedArticle('note', [{ kind: 'title', text: 'Team leads who present' }]);
      const element = article.querySelector<HTMLElement>('[data-text-kind]') as HTMLElement;
      element.style.overflow = span.overflow;
      Object.defineProperty(element, 'scrollWidth', { value: span.scroll.width });
      Object.defineProperty(element, 'scrollHeight', { value: span.scroll.height });
      Object.defineProperty(element, 'clientWidth', { value: span.client.width });
      Object.defineProperty(element, 'clientHeight', { value: span.client.height });
      const root = document.createElement('div');
      root.append(article);
      return root;
    }

    it('counts what a clipping span cuts: a title cut with "…"', () => {
      const root = spanIn({ left: 0, top: 10, width: 100, height: 30 }, { overflow: 'hidden', scroll: { width: 130, height: 30 }, client: { width: 100, height: 30 } });
      const [drawn] = readDrawnTexts(root);
      expect(drawn?.clipped).toEqual({ x: 30, y: 0 });
      expect(drawn && textDrift(drawn)).toMatchObject({ overflowX: 30, fit: 'overflow' });
    });

    it('does not count a visible span whose glyphs are taller than its lines, while its lines stay in the article', () => {
      // Under the P4 rule this was overflow: the span's scroll height 72 against its client height 60 gave 12 px.
      const root = spanIn({ left: 0, top: 4, width: 90, height: 42 }, { overflow: 'visible', scroll: { width: 90, height: 72 }, client: { width: 90, height: 60 } });
      const [drawn] = readDrawnTexts(root);
      expect(drawn?.clipped).toEqual({ x: 0, y: 0 });
      expect(drawn && textDrift(drawn)).toMatchObject({ overflowX: 0, overflowY: 0, fit: 'fits' });
    });

    it('counts a visible span whose lines leave the article', () => {
      const root = spanIn({ left: 0, top: 30, width: 90, height: 30 }, { overflow: 'visible', scroll: { width: 90, height: 30 }, client: { width: 90, height: 30 } });
      const [drawn] = readDrawnTexts(root);
      expect(drawn?.clipped).toEqual({ x: 0, y: 0 });
      expect(drawn && textDrift(drawn)).toMatchObject({ overflowY: 10, fit: 'overflow' });
    });

    it('counts how far the words pass a clipping article', () => {
      vi.spyOn(document, 'createRange').mockReturnValue({ selectNodeContents: () => undefined, getClientRects: () => [domRect({ left: 0, top: 45, width: 20, height: 13 })] } as unknown as Range);
      const article = sizedArticle('note', [{ kind: 'title', text: 'Words' }]);
      article.style.overflow = 'hidden';
      Object.defineProperty(article, 'scrollHeight', { value: 58 });
      Object.defineProperty(article, 'clientHeight', { value: 50 });
      const root = document.createElement('div');
      root.append(article);
      expect(readDrawnTexts(root)[0]?.clipped).toEqual({ x: 0, y: 8 });
    });

    it("does not blame a stat's label for its number cut by the article (TM P5.fix)", () => {
      // The number runs 30 px past the 100 px article, which clips and scrolls; the label lies inside it.
      const rects: Record<string, Rect> = { '1,234,567': { left: -15, top: 5, width: 130, height: 25 }, 'new customers': { left: 20, top: 32, width: 60, height: 12 } };
      let selected = '';
      vi.spyOn(document, 'createRange').mockImplementation(
        () =>
          ({
            selectNodeContents: (node: Node) => {
              selected = node.textContent ?? '';
            },
            getClientRects: () => [domRect(rects[selected] as Rect)],
          }) as unknown as Range,
      );
      const article = sizedArticle('stat', [{ kind: 'stat-number', text: '1,234,567' }, { kind: 'stat-label', text: 'new customers' }]);
      article.style.overflow = 'hidden';
      Object.defineProperty(article, 'scrollWidth', { value: 130 });
      Object.defineProperty(article, 'clientWidth', { value: 100 });
      const root = document.createElement('div');
      root.append(article);
      const [number, label] = readDrawnTexts(root).map(textDrift);
      expect(number).toMatchObject({ kind: 'stat-number', overflowX: 30, fit: 'overflow' });
      expect(label).toMatchObject({ kind: 'stat-label', overflowX: 0, overflowY: 0, fit: 'fits' });
    });
  });
});
