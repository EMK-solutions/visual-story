/** The numbers of the accuracy check and the Markdown report P3.4 pastes into the phase file. Pure. */
import { FONT_CATALOGUE } from '@visual-flow/story-core';
import type { FontId, StatTextKind } from '@visual-flow/story-core';
import { collapseSpaces } from '@/lib/measure/canvas-measurer';
import type { CanvasBackend } from '@/lib/measure/canvas-measurer';

export interface WidthResult {
  label: string;
  variant: string;
  isAsDrawn: boolean;
  dom: number;
  canvas: number;
}
export interface WidthSummary {
  count: number;
  maxError: number;
  meanError: number;
  over: number;
  /** The smallest `canvas − dom` in px (negative: the canvas is narrower); 0 for no results. */
  minSigned: number;
  /** Cases where the canvas is narrower than the DOM by more than 1 px. */
  narrower: number;
  worst: WidthResult[];
}
export interface WrapResult {
  label: string;
  width: number;
  dom: string[];
  canvas: string[];
}
export interface WrapSummary {
  count: number;
  mismatches: WrapResult[];
}
export interface FontReport {
  font: FontId;
  backend: CanvasBackend;
  /** Every case. */
  all: WidthSummary;
  /** The as-drawn cases of the v3 texts only (`source` not `extra`). */
  asDrawn: WidthSummary;
  /** Per variant label, in `CASE_VARIANTS` order. */
  variants: ReadonlyArray<{ variant: string; summary: WidthSummary }>;
  wraps: WrapSummary;
  /** Every stat part (number, label) drawn by `StatFace`. */
  stats: WidthSummary;
  /** Per stat part, in `STAT_PARTS` order. */
  statParts: ReadonlyArray<{ part: StatTextKind; summary: WidthSummary }>;
  /** Time of the canvas side of all width and wrap cases, cold cache. */
  canvasMs: number;
}

export const ERROR_LIMIT = 0.01;
export const WORST_SHOWN = 10;
/** How much narrower than the DOM, in px, the canvas may be before it counts as narrower. */
export const NARROWER_PX = 1;

/** `|canvas − dom| / dom`; 0 when both are 0; `Infinity` when only `dom` is 0. */
export function relativeError({ dom, canvas }: Pick<WidthResult, 'dom' | 'canvas'>): number {
  if (dom === 0) return canvas === 0 ? 0 : Infinity;
  return Math.abs(canvas - dom) / dom;
}

export function summarizeWidths(results: readonly WidthResult[], limit: number = ERROR_LIMIT, worst: number = WORST_SHOWN): WidthSummary {
  const errors = results.map((result) => ({ result, error: relativeError(result) }));
  const sorted = [...errors].sort((a, b) => (a.error === b.error ? 0 : a.error > b.error ? -1 : 1));
  return {
    count: results.length,
    maxError: errors.reduce((max, { error }) => Math.max(max, error), 0),
    meanError: errors.length === 0 ? 0 : errors.reduce((sum, { error }) => sum + error, 0) / errors.length,
    over: errors.filter(({ error }) => error > limit).length,
    minSigned: results.reduce((min, { canvas, dom }) => Math.min(min, canvas - dom), results.length === 0 ? 0 : Infinity),
    narrower: results.filter(({ canvas, dom }) => canvas < dom - NARROWER_PX).length,
    worst: sorted.slice(0, worst).map(({ result }) => result),
  };
}

const normalLines = (lines: readonly string[]): string[] => lines.map(collapseSpaces).filter((line) => line !== '');

/** A mismatch is a case whose lines differ after `collapseSpaces` of each line and dropping empty lines. */
export function summarizeWraps(results: readonly WrapResult[]): WrapSummary {
  const mismatches = results.filter(({ dom, canvas }) => normalLines(dom).join('\n') !== normalLines(canvas).join('\n'));
  return { count: results.length, mismatches };
}

const percent = (error: number): string => `${(error * 100).toFixed(3)}%`;
const pixels = (value: number): string => value.toFixed(2);
const cell = (text: string): string => text.replace(/\|/g, '\\|').replace(/\s/g, ' ');

/** A stat column: `—` when no stat was measured. */
const statCell = (stats: WidthSummary, value: string): string => (stats.count === 0 ? '—' : value);

function summaryTable(reports: readonly FontReport[]): string[] {
  return [
    '| Font | Backend | Cases | As drawn (v3): max | All: max | All: mean | Over 1% | Min canvas − DOM px | Canvas narrower by over 1 px | Wrap mismatches | Stats: max error | Stats: narrower | Canvas ms |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...reports.map(
      (r) =>
        `| ${FONT_CATALOGUE[r.font].label} | ${r.backend} | ${r.all.count} | ${percent(r.asDrawn.maxError)} | ${percent(r.all.maxError)} | ${percent(r.all.meanError)} | ${r.all.over} | ${pixels(r.all.minSigned)} | ${r.all.narrower} | ${r.wraps.mismatches.length} | ${statCell(r.stats, percent(r.stats.maxError))} | ${statCell(r.stats, String(r.stats.narrower))} | ${r.canvasMs.toFixed(1)} |`,
    ),
  ];
}

const worstRows = (worst: readonly WidthResult[]): string[] => worst.map((w) => `| ${cell(w.label)} | ${pixels(w.dom)} | ${pixels(w.canvas)} | ${percent(relativeError(w))} |`);

/** Per stat part: count, max and mean error, cases narrower by over 1 px; then the worst stat cases. Nothing when no stat was measured. */
function statsSection({ stats, statParts }: FontReport): string[] {
  if (stats.count === 0) return [];
  return [
    '',
    '#### Stats',
    '',
    '| Part | Cases | Max | Mean | Canvas narrower by over 1 px |',
    '|---|---|---|---|---|',
    ...statParts.map(({ part, summary }) => `| ${part} | ${summary.count} | ${percent(summary.maxError)} | ${percent(summary.meanError)} | ${summary.narrower} |`),
    '',
    '| Stat case | DOM px | Canvas px | Error |',
    '|---|---|---|---|',
    ...worstRows(stats.worst),
  ];
}

function fontSection(report: FontReport): string[] {
  const { mismatches } = report.wraps;
  return [
    '',
    `### ${FONT_CATALOGUE[report.font].label} (${report.backend})`,
    '',
    '| Variant | Cases | Max | Mean | Over 1% |',
    '|---|---|---|---|---|',
    ...report.variants.map(({ variant, summary }) => `| ${variant} | ${summary.count} | ${percent(summary.maxError)} | ${percent(summary.meanError)} | ${summary.over} |`),
    '',
    '| Case | DOM px | Canvas px | Error |',
    '|---|---|---|---|',
    ...worstRows(report.all.worst),
    '',
    ...(mismatches.length === 0
      ? ['Wrap mismatches: none']
      : ['| Case | Width | DOM lines | Canvas lines |', '|---|---|---|---|', ...mismatches.map((m) => `| ${cell(m.label)} | ${m.width} | ${cell(m.dom.join(' / '))} | ${cell(m.canvas.join(' / '))} |`)]),
    ...statsSection(report),
  ];
}

/** The summary table of every report, then per report its variant table, its worst cases, its wrap mismatches and its stats. */
export function markdownReport(reports: readonly FontReport[]): string {
  return [...summaryTable(reports), ...reports.flatMap(fontSection)].join('\n');
}
