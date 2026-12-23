/** The drift check, browser part: reads every text drawn on a stage (TM P4, D5). jsdom has no layout: tests stub the boxes. */
import { collapseSpaces } from './canvas-measurer';
import { DRIFT_KINDS, textDrift } from './drift';
import type { DrawnText, DriftKind, TextDrift, TextRect } from './drift';

/** Below this computed opacity a text is not seen, so it is not read. */
const SEEN_OPACITY = 0.01;

const isDriftKind = (value: string | undefined): value is DriftKind => DRIFT_KINDS.some((kind) => kind === value);

function lineHeightOf(span: HTMLElement): number {
  const style = getComputedStyle(span);
  const lineHeight = parseFloat(style.lineHeight);
  return Number.isNaN(lineHeight) ? parseFloat(style.fontSize) * 1.2 : lineHeight;
}

function meets(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/** `view`: where the animation shows; what lies outside it is cut off. */
function isSeen(article: HTMLElement, view: DOMRect | null): boolean {
  if (parseFloat(getComputedStyle(article).opacity) <= SEEN_OPACITY) return false;
  return view === null || meets(article.getBoundingClientRect(), view);
}

/** Sub-pixel layout may leave the speaker this much short of the stage, in screen px. */
const COVER_TOLERANCE = 0.5;

/** Whether the speaker fills the picture: nobody reads the words under them. */
function isUnderSpeaker(root: ParentNode, frame: DOMRect | null): boolean {
  const speaker = root.querySelector<HTMLElement>('.stage-speaker');
  if (!speaker || !frame || parseFloat(getComputedStyle(speaker).opacity) < 1) return false;
  const { left, top, right, bottom } = speaker.getBoundingClientRect();
  return left <= frame.left + COVER_TOLERANCE && top <= frame.top + COVER_TOLERANCE && right >= frame.right - COVER_TOLERANCE && bottom >= frame.bottom - COVER_TOLERANCE;
}

/** The stage's scale of an element, apart for x and y: its box on screen against its own layout size. */
interface Scale {
  x: number;
  y: number;
}

const px = (value: string): number => parseFloat(value || '0') || 0;

/**
 * The layout size of an element in CSS px, unrounded (`offsetWidth` and `clientWidth` round to whole pixels): its
 * computed size, as its `box-sizing` gives it, as the border box and as the content box (the room its words have).
 */
function layoutSize(element: HTMLElement): { border: { width: number; height: number }; content: { width: number; height: number } } {
  const style = getComputedStyle(element);
  const width = parseFloat(style.width);
  const height = parseFloat(style.height);
  const padX = px(style.paddingLeft) + px(style.paddingRight);
  const padY = px(style.paddingTop) + px(style.paddingBottom);
  const borderX = px(style.borderLeftWidth) + px(style.borderRightWidth);
  const borderY = px(style.borderTopWidth) + px(style.borderBottomWidth);
  if (Number.isNaN(width) || Number.isNaN(height)) {
    return { border: { width: element.offsetWidth, height: element.offsetHeight }, content: { width: element.clientWidth - padX, height: element.clientHeight - padY } };
  }
  const isBorderBox = style.boxSizing === 'border-box';
  const border = isBorderBox ? { width, height } : { width: width + padX + borderX, height: height + padY + borderY };
  return { border, content: { width: border.width - padX - borderX, height: border.height - padY - borderY } };
}

/** The room's top left on screen: the parent's box inside its border and padding. */
function roomOrigin(parent: HTMLElement, scale: Scale): { left: number; top: number } {
  const style = getComputedStyle(parent);
  const box = parent.getBoundingClientRect();
  return {
    left: box.left + (px(style.borderLeftWidth) + px(style.paddingLeft)) * scale.x,
    top: box.top + (px(style.borderTopWidth) + px(style.paddingTop)) * scale.y,
  };
}

/** The rects of the span's words on screen. */
function screenRects(span: HTMLElement): DOMRect[] {
  const range = document.createRange();
  range.selectNodeContents(span);
  return Array.from(range.getClientRects());
}

function wordRects(rects: readonly DOMRect[], origin: { left: number; top: number }, scale: Scale): TextRect[] {
  return rects.map((r) => ({
    left: (r.left - origin.left) / scale.x,
    top: (r.top - origin.top) / scale.y,
    width: r.width / scale.x,
    height: r.height / scale.y,
  }));
}

/** An axis's computed overflow clips unless it is `visible` (an empty value, as in jsdom, falls back to `overflow`). */
const clips = (axis: string, both: string): boolean => (axis || both || 'visible') !== 'visible';

/** How far `rects` (on screen) reach past `element`'s padding box, design px, both sides together per axis. */
function pastPaddingBox(element: HTMLElement, rects: readonly DOMRect[], scale: Scale): { x: number; y: number } {
  if (rects.length === 0) return { x: 0, y: 0 };
  const style = getComputedStyle(element);
  const box = element.getBoundingClientRect();
  const left = box.left + px(style.borderLeftWidth) * scale.x;
  const right = box.right - px(style.borderRightWidth) * scale.x;
  const top = box.top + px(style.borderTopWidth) * scale.y;
  const bottom = box.bottom - px(style.borderBottomWidth) * scale.y;
  const past = (low: number, high: number, from: number, to: number) => Math.max(0, low - from) + Math.max(0, to - high);
  return {
    x: past(left, right, Math.min(...rects.map((r) => r.left)), Math.max(...rects.map((r) => r.right))) / scale.x,
    y: past(top, bottom, Math.min(...rects.map((r) => r.top)), Math.max(...rects.map((r) => r.bottom))) / scale.y,
  };
}

/**
 * What is cut of the span's words, per axis only where an element clips (TM P5.4): the span's own scroll overflow;
 * for each element above it up to its article, how far the span's words pass that element's padding box (TM P5.fix),
 * not the element's scroll overflow, which another span it holds (a stat's number beside its label) can cause.
 */
function clippedBy(span: HTMLElement, article: HTMLElement, rects: readonly DOMRect[], scale: Scale): DrawnText['clipped'] {
  const clipped = { x: 0, y: 0 };
  const own = getComputedStyle(span);
  if (clips(own.overflowX, own.overflow)) clipped.x = span.scrollWidth - span.clientWidth;
  if (clips(own.overflowY, own.overflow)) clipped.y = span.scrollHeight - span.clientHeight;
  for (let element = span.parentElement; element !== null; element = element === article ? null : element.parentElement) {
    const style = getComputedStyle(element);
    const clipsX = clips(style.overflowX, style.overflow);
    const clipsY = clips(style.overflowY, style.overflow);
    if (!clipsX && !clipsY) continue;
    const past = pastPaddingBox(element, rects, scale);
    if (clipsX) clipped.x = Math.max(clipped.x, past.x);
    if (clipsY) clipped.y = Math.max(clipped.y, past.y);
  }
  return { x: Math.max(0, clipped.x), y: Math.max(0, clipped.y) };
}

/** The marked spans `article` owns: not those of an article inside it. */
const ownSpans = (article: HTMLElement): HTMLElement[] =>
  Array.from(article.querySelectorAll<HTMLElement>('[data-text-kind]')).filter((span) => span.closest('article[data-element-id]') === article);

/** One marked span of `article`; `data-text` (a stat's final number) before the drawn words. */
function readSpan(article: HTMLElement, span: HTMLElement): DrawnText | null {
  const parent = span.parentElement;
  const kind = span.dataset.textKind;
  if (!parent || !isDriftKind(kind)) return null;
  const box = layoutSize(article).border;
  const rect = article.getBoundingClientRect();
  const scale: Scale = { x: rect.width / box.width, y: rect.height / box.height };
  const origin = roomOrigin(parent, scale);
  const rects = screenRects(span);
  return {
    elementId: article.dataset.elementId ?? '',
    kind,
    text: collapseSpaces(span.dataset.text ?? span.textContent ?? ''),
    box,
    room: layoutSize(parent).content,
    roomAt: { left: (origin.left - rect.left) / scale.x, top: (origin.top - rect.top) / scale.y },
    rects: wordRects(rects, origin, scale),
    lineHeight: lineHeightOf(span),
    clipped: clippedBy(span, article, rects, scale),
  };
}

/** Every marked span `article` owns, in DOM order; none when the article has no size. */
function readArticle(article: HTMLElement): DrawnText[] {
  if (article.offsetWidth === 0 || article.offsetHeight === 0) return [];
  return ownSpans(article)
    .map((span) => readSpan(article, span))
    .filter((drawn): drawn is DrawnText => drawn !== null);
}

/** Every text drawn on the stage under `root` (D5 *Finding the text*; TM P5: every span an article owns), read as `DrawnText`. An article with `offsetWidth` or `offsetHeight` 0 is left out, and one outside the viewport; under a speaker who fills the picture there are none. */
export function readDrawnTexts(root: ParentNode): DrawnText[] {
  const frame = root.querySelector('.stage-frame')?.getBoundingClientRect() ?? null;
  if (isUnderSpeaker(root, frame)) return [];
  const view = root.querySelector('.stage-viewport')?.getBoundingClientRect() ?? frame;
  const articles = Array.from(root.querySelectorAll<HTMLElement>('article[data-element-id]'));
  return articles.filter((article) => ownSpans(article).length > 0 && isSeen(article, view)).flatMap(readArticle);
}

/** One animation frame, or 50 ms where the page is hidden and frames do not run. */
const nextFrame = (): Promise<void> => new Promise((resolve) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
  setTimeout(resolve, 50);
});

/** `document.fonts.ready` when there is a font set, then two animation frames (each: `requestAnimationFrame` or 50 ms, whichever first, as P3's `dom-measure.ts`). */
export async function afterPaint(): Promise<void> {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fonts) await fonts.ready;
  await nextFrame();
  await nextFrame();
}

/** `afterPaint()`, then `readDrawnTexts(root).map(textDrift)`. */
export async function checkTextFit(root: ParentNode): Promise<TextDrift[]> {
  await afterPaint();
  return readDrawnTexts(root).map(textDrift);
}
