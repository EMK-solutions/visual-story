/**
 * The time of a text edit's layout (TM P7.5): the answer assembled once, then once per edited text with the measurer kept
 * (its width cache warm), the `ms` of each `assembleMeasured`. Pure; doc: `story/text-and-fonts.md`.
 */
import { FONT_CATALOGUE, answerTextFields, withTextEdits } from '@visual-flow/story-core';
import type { AnswerTextField, FontId, Project, TextMeasurer } from '@visual-flow/story-core';
import { assembleMeasured } from './measured-layout';
import type { LayoutSource } from './measured-layout';

export interface EditTimes {
  id: string;
  label: string;
  /** All the story's text fields, of every scope. */
  fields: number;
  edits: number;
  firstMs: number;
  medianMs: number;
  maxMs: number;
  /** How many edits took longer than `EDIT_TARGET_MS`. */
  over: number;
}

/** The time an edit's assembly should stay under (TM P7). */
export const EDIT_TARGET_MS = 50;

/** Edits timed per story. */
export const TIMED_EDITS = 20;

/** The string fields to edit, `count` of them: with `n ≥ count` string fields, field `floor(i × n / count)` for i = 0 … count − 1; with fewer, field `i mod n`. */
export function timedFields(fields: readonly AnswerTextField[], count: number = TIMED_EDITS): AnswerTextField[] {
  const words = fields.filter((field) => typeof field.value === 'string');
  const n = words.length;
  if (n === 0) return [];
  return Array.from({ length: count }, (_, i) => words[n >= count ? Math.floor((i * n) / count) : i % n] as AnswerTextField);
}

/** The words of an edit: `value` + " and more" `round` times (round ≥ 1), so each edit changes the layout's input. */
export function editedWords(value: string, round: number): string {
  return `${value}${' and more'.repeat(Math.max(1, round))}`;
}

/**
 * `assembleMeasured` of `source` once (the first layout), then once per timed field with that field edited (`withTextEdits` from the
 * stored answer; round = 1 + floor(i / n)), the measurer kept. Throws when the first layout fails.
 */
export function timeEdits(source: LayoutSource, stored: Project, measurer: TextMeasurer, font: FontId, label: string, count: number = TIMED_EDITS): EditTimes {
  const first = assembleMeasured(source, stored, measurer, font);
  if (first.status === 'failed') throw new Error(`${label} did not lay out here: ${first.faults[0] ?? 'no reason given'}`);
  const fields = answerTextFields(source.answer);
  const words = fields.filter((field) => typeof field.value === 'string').length;
  const times = timedFields(fields, count).map((field, i) => {
    const edited = withTextEdits(source.answer, { [field.key]: editedWords(String(field.value), 1 + Math.floor(i / words)) });
    return assembleMeasured({ ...source, answer: edited }, stored, measurer, font).ms;
  });
  const sorted = [...times].sort((a, b) => a - b);
  return {
    id: source.id,
    label,
    fields: fields.length,
    edits: times.length,
    firstMs: first.ms,
    medianMs: sorted[Math.floor(sorted.length / 2)] ?? 0,
    maxMs: sorted[sorted.length - 1] ?? 0,
    over: times.filter((ms) => ms > EDIT_TARGET_MS).length,
  };
}

/** `Font: <label>`, a blank line, then the table. */
export function markdownEditTimes(font: FontId, rows: readonly EditTimes[]): string {
  const one = (ms: number) => ms.toFixed(1);
  const lines = [
    `Font: ${FONT_CATALOGUE[font].label}`,
    '',
    `| Story | Text fields | Edits | First layout ms | Median ms | Max ms | Over ${EDIT_TARGET_MS} ms |`,
    '|---|---|---|---|---|---|---|',
    ...rows.map((row) => `| ${row.label} | ${row.fields} | ${row.edits} | ${one(row.firstMs)} | ${one(row.medianMs)} | ${one(row.maxMs)} | ${row.over} |`),
  ];
  return lines.join('\n');
}
