/** The browser side of the accuracy check: widths and line breaks as the DOM draws them, against the canvas measurer. Not unit-tested: jsdom has no layout. */
import type { FontId, StatTextKind } from '@visual-flow/story-core';
import { browserTextWidth, canvasBackend, collapseSpaces, createCanvasMeasurer } from '@/lib/measure/canvas-measurer';
import type { CanvasBackend } from '@/lib/measure/canvas-measurer';
import { browserFonts, loadFont, sampleChars } from '@/lib/measure/font-loading';
import { domGlyphWidths, readTabularWidths } from '@/lib/measure/tabular-widths';
import { CASE_VARIANTS, STAT_PARTS, caseLabel, caseStyle, statCaseStyle, statPartText, variantLabel } from './measure-probes';
import type { MeasureCase, StatProbe, WrapCase } from './measure-probes';
import { summarizeWidths, summarizeWraps } from './measure-report';
import type { FontReport, WidthResult, WrapResult } from './measure-report';

/** Width of the words in `span`: a `Range` over its contents, `getBoundingClientRect().width`. */
export function domTextWidth(span: Element): number {
  const range = document.createRange();
  range.selectNodeContents(span);
  return range.getBoundingClientRect().width;
}

function halfLineHeight(span: Element): number {
  const style = getComputedStyle(span);
  const lineHeight = parseFloat(style.lineHeight);
  return (Number.isNaN(lineHeight) ? parseFloat(style.fontSize) * 1.2 : lineHeight) / 2;
}

/** The lines the browser broke `span`'s text into, read from where each code point is drawn. */
export function domLines(span: Element): string[] {
  const half = halfLineHeight(span);
  const lines: string[] = [];
  let current = '';
  let top: number | null = null;
  const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? '';
    let offset = 0;
    for (const char of text) {
      const range = document.createRange();
      range.setStart(node, offset);
      range.setEnd(node, offset + char.length);
      offset += char.length;
      const rect = range.getClientRects()[0];
      if (rect !== undefined) {
        if (top !== null && Math.abs(rect.top - top) > half) {
          lines.push(current);
          current = '';
        }
        top = rect.top;
      }
      current += char;
    }
  }
  lines.push(current);
  return lines.map(collapseSpaces).filter((line) => line !== '');
}

/** One animation frame, or 50 ms where the page is hidden and frames do not run. */
const nextFrame = (): Promise<void> => new Promise((resolve) => { requestAnimationFrame(() => resolve()); setTimeout(resolve, 50); });

function firstSpan(root: HTMLElement, attribute: string, index: number): Element {
  const span = root.querySelector(`[${attribute}="${index}"] span`);
  if (!span) throw new Error(`No probe ${attribute}=${index}`);
  return span;
}

interface StatCase {
  probe: StatProbe;
  index: number;
  part: StatTextKind;
  text: string;
}

/** Per stat probe, each part with words. */
function statCases(stats: readonly StatProbe[]): StatCase[] {
  return stats.flatMap((probe, index) => STAT_PARTS.map((part) => ({ probe, index, part, text: statPartText(probe.content, part) })).filter(({ text }) => text !== ''));
}

/** A stat part as `StatFace` draws it in the DOM, against the canvas measurer's words. */
function statResult(root: HTMLElement, measurer: ReturnType<typeof createCanvasMeasurer>, font: FontId, { probe, index, part, text }: StatCase): WidthResult {
  const span = root.querySelector(`[data-stat-case="${index}"] [data-text-kind="${part}"]`);
  if (!span) throw new Error(`No stat probe ${index} ${part}`);
  return {
    label: `${probe.source}/${probe.elementId} · ${part} · "${text.slice(0, 40)}"`,
    variant: part,
    isAsDrawn: true,
    dom: domTextWidth(span),
    canvas: measurer.wordsWidth(text, statCaseStyle(part, font)),
  };
}

/** Loads `font` for every text, waits for it to be drawn, then measures every case and stat part in the DOM and with the canvas measurer. */
export async function measureFont(
  root: HTMLElement,
  font: FontId,
  backend: CanvasBackend,
  cases: readonly MeasureCase[],
  wraps: readonly WrapCase[],
  stats: readonly StatProbe[],
): Promise<FontReport> {
  const fonts = browserFonts();
  if (fonts === null) throw new Error('No document.fonts');
  const parts = statCases(stats);
  await loadFont(fonts, font, sampleChars([...[...cases, ...wraps].map(({ probe }) => probe.text), ...parts.map(({ text }) => text)].join(' ')));
  await document.fonts.ready;
  await nextFrame();
  await nextFrame();

  const measurer = createCanvasMeasurer({ textWidth: browserTextWidth(backend), tabular: readTabularWidths(font, domGlyphWidths()) });
  const started = performance.now();
  const canvasWidths = cases.map(({ probe, variant }) => measurer.wordsWidth(probe.text, caseStyle(probe, variant, font)));
  const canvasLines = wraps.map(({ probe, width }) => measurer.wrap(probe.text, caseStyle(probe, { kind: 'body' }, font), width).lines);
  const canvasMs = performance.now() - started;

  const widths: Array<WidthResult & { isV3: boolean }> = cases.map((c, index) => ({
    label: caseLabel(c),
    variant: variantLabel(c.variant),
    isAsDrawn: c.isAsDrawn,
    isV3: c.probe.source !== 'extra',
    dom: domTextWidth(firstSpan(root, 'data-case', index)),
    canvas: canvasWidths[index] ?? 0,
  }));
  const wrapResults: WrapResult[] = wraps.map(({ probe, width }, index) => ({
    label: `${probe.source}/${probe.elementId} · "${probe.text.slice(0, 40)}"`,
    width,
    dom: domLines(firstSpan(root, 'data-wrap', index)),
    canvas: canvasLines[index] ?? [],
  }));
  const statResults = parts.map((part) => statResult(root, measurer, font, part));
  return {
    font,
    backend: canvasBackend(backend) ?? backend,
    all: summarizeWidths(widths),
    asDrawn: summarizeWidths(widths.filter((result) => result.isAsDrawn && result.isV3)),
    variants: CASE_VARIANTS.map((variant) => ({ variant: variantLabel(variant), summary: summarizeWidths(widths.filter((result) => result.variant === variantLabel(variant))) })),
    wraps: summarizeWraps(wrapResults),
    stats: summarizeWidths(statResults),
    statParts: STAT_PARTS.map((part) => ({ part, summary: summarizeWidths(statResults.filter((result) => result.variant === part)) })),
    canvasMs,
  };
}

