/** The numbers of the drift check page and the Markdown report P4.5 pastes into the phase file (TM P4, D6). Pure. */
import { FONT_CATALOGUE } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';
import { DRIFT_KINDS, driftSummary } from '@/lib/measure/drift';
import type { DriftKind, DriftSummary, TextDrift } from '@/lib/measure/drift';
import type { TextBoxChanges } from '@/lib/measure/measured-layout';
import type { DriftStoryId } from './long-texts';

export interface StillDrift {
  label: string;
  stored: readonly TextDrift[];
  measured: readonly TextDrift[] | null;
}

export interface StoryDrift {
  id: DriftStoryId;
  label: string;
  /** What the browser assembly gave; `none`: the answer could not be loaded. */
  layout: 'ready' | 'failed' | 'none';
  ms: number | null;
  checks: number;
  boxes: TextBoxChanges | null;
  /** The faults of the measured layout; `[]` without one. */
  faults: readonly string[];
  stills: readonly StillDrift[];
}

interface Summaries {
  stored: DriftSummary;
  measured: DriftSummary | null;
}

const MISSING = '—';

const measuredOf = (stills: readonly StillDrift[]): TextDrift[] | null => {
  const checked = stills.filter((still) => still.measured !== null);
  return checked.length === 0 ? null : checked.flatMap((still) => still.measured ?? []);
};

/** The drift of all stills of a story, per layout; `measured` null when no still has a measured check. */
export function storySummary(story: StoryDrift): Summaries {
  const measured = measuredOf(story.stills);
  return { stored: driftSummary(story.stills.flatMap((still) => still.stored)), measured: measured === null ? null : driftSummary(measured) };
}

const px = (value: number): string => value.toFixed(1);
const orMissing = <T>(value: T | null, show: (value: T) => string): string => (value === null ? MISSING : show(value));
const row = (cells: readonly string[]): string => `| ${cells.join(' | ')} |`;

function storyRow(story: StoryDrift): string {
  const { stored, measured } = storySummary(story);
  const hasLayout = story.layout !== 'none';
  return row([
    story.label,
    String(story.stills.length),
    String(stored.texts),
    orMissing(story.boxes, (boxes) => `${boxes.changed} of ${boxes.texts}`),
    orMissing(story.ms, px),
    hasLayout ? String(story.checks) : MISSING,
    String(stored.overflowing),
    px(stored.maxOverflow),
    orMissing(measured, (summary) => String(summary.overflowing)),
    orMissing(measured, (summary) => px(summary.maxOverflow)),
    px(stored.meanSlack),
    orMissing(measured, (summary) => px(summary.meanSlack)),
  ]);
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
const most = (values: readonly number[]): number | null => (values.length === 0 ? null : Math.max(...values));

function allRow(stories: readonly StoryDrift[]): string {
  const stored = driftSummary(stories.flatMap((story) => story.stills.flatMap((still) => still.stored)));
  const measuredDrifts = stories.map((story) => measuredOf(story.stills)).filter((drifts): drifts is TextDrift[] => drifts !== null);
  const measured = measuredDrifts.length === 0 ? null : driftSummary(measuredDrifts.flat());
  const boxes = stories.flatMap((story) => (story.boxes === null ? [] : [story.boxes]));
  const ms = most(stories.flatMap((story) => (story.ms === null ? [] : [story.ms])));
  return row([
    'All',
    String(sum(stories.map((story) => story.stills.length))),
    String(stored.texts),
    boxes.length === 0 ? MISSING : `${sum(boxes.map((one) => one.changed))} of ${sum(boxes.map((one) => one.texts))}`,
    orMissing(ms, px),
    String(sum(stories.map((story) => (story.layout === 'none' ? 0 : story.checks)))),
    String(stored.overflowing),
    px(stored.maxOverflow),
    orMissing(measured, (summary) => String(summary.overflowing)),
    orMissing(measured, (summary) => px(summary.maxOverflow)),
    px(stored.meanSlack),
    orMissing(measured, (summary) => px(summary.meanSlack)),
  ]);
}

/** One row per kind that occurs in either layout, in `DRIFT_KINDS` order; measured `—` when no story has a measured check. */
function kindRows(stories: readonly StoryDrift[]): string[] {
  const stored = stories.flatMap((story) => story.stills.flatMap((still) => still.stored));
  const measuredDrifts = stories.map((story) => measuredOf(story.stills)).filter((drifts): drifts is TextDrift[] => drifts !== null);
  const measured = measuredDrifts.length === 0 ? null : measuredDrifts.flat();
  const ofKind = (drifts: readonly TextDrift[], kind: DriftKind): TextDrift[] => drifts.filter((drift) => drift.kind === kind);
  const cells = (summary: DriftSummary | null): string[] =>
    summary === null ? [MISSING, MISSING, MISSING, MISSING] : [String(summary.texts), String(summary.overflowing), px(summary.maxOverflow), px(summary.meanSlack)];
  return DRIFT_KINDS.filter((kind) => [...stored, ...(measured ?? [])].some((drift) => drift.kind === kind)).map((kind) =>
    row([kind, ...cells(driftSummary(ofKind(stored, kind))), ...cells(measured === null ? null : driftSummary(ofKind(measured, kind)))]),
  );
}

const cellText = (text: string): string => text.replace(/\|/g, '\\|');

function overflowRows(stories: readonly StoryDrift[]): string[] {
  return stories.flatMap((story) =>
    story.stills.flatMap((still) =>
      (['stored', 'measured'] as const).flatMap((layout) =>
        (still[layout] ?? [])
          .filter((drift) => drift.fit === 'overflow')
          .map((drift) =>
            row([story.label, still.label, layout, drift.elementId, drift.kind, `+${px(drift.overflowX)} / +${px(drift.overflowY)}`, cellText(drift.text)]),
          ),
      ),
    ),
  );
}

const SUMMARY_HEAD = [
  '| Story | Stills | Texts | Boxes changed | Assembly ms | Checks | Stored: overflow | Stored: max px | Measured: overflow | Measured: max px | Stored: mean slack | Measured: mean slack |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
];
const KIND_HEAD = [
  '| Kind | Stored: texts | Stored: overflow | Stored: max px | Stored: mean slack | Measured: texts | Measured: overflow | Measured: max px | Measured: mean slack |',
  '|---|---|---|---|---|---|---|---|---|',
];
const OVERFLOW_HEAD = ['| Story | Still | Layout | Element | Kind | Overflow px (→ / ↓) | Text |', '|---|---|---|---|---|---|---|'];

/** `- <label>: <fault>` for every fault of a measured layout, story by story; a section only when there is one (TM P6.8). */
function faultLines(stories: readonly StoryDrift[]): string[] {
  const lines = stories.flatMap((story) => story.faults.map((fault) => `- ${story.label}: ${fault}`));
  return lines.length === 0 ? [] : ['', '### Faults of the measured layout', '', ...lines];
}

/** The report: a table per story and over all of them, a table per kind of text, every overflowing text (story, still, stored before measured), then the faults of the measured layouts. */
export function markdownDriftReport(font: FontId, stories: readonly StoryDrift[]): string {
  const overflows = overflowRows(stories);
  return [
    `Font: ${FONT_CATALOGUE[font].label}`,
    '',
    ...SUMMARY_HEAD,
    ...stories.map(storyRow),
    allRow(stories),
    '',
    '### By kind',
    '',
    ...KIND_HEAD,
    ...kindRows(stories),
    '',
    '### Overflowing texts',
    '',
    ...(overflows.length === 0 ? ['none'] : [...OVERFLOW_HEAD, ...overflows]),
    ...faultLines(stories),
  ].join('\n');
}
