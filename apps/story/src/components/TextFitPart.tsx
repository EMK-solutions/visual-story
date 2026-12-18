import { driftSummary, sortDrifts, type TextDrift } from '@/lib/measure/drift';
import type { TextFitState } from './use-text-fit';
import type { LayoutChoice } from './use-layout-choice';

export interface TextFitView extends TextFitState {
  layout: LayoutChoice;
  /** A measured layout exists, so both layouts are listed. */
  hasMeasured: boolean;
  /** Paused: the check may run. */
  canCheck: boolean;
}

const LAYOUT_NAMES: Record<LayoutChoice, string> = { stored: 'Stored', measured: 'Measured here' };

/** How many characters of a text the table shows. */
const TEXT_SHOWN = 40;

function summaryLine(layout: LayoutChoice, drifts: readonly TextDrift[] | null): string {
  const name = LAYOUT_NAMES[layout];
  if (drifts === null) return `${name}: not checked yet`;
  const { texts, overflowing, maxOverflow, meanSlack } = driftSummary(drifts);
  return `${name}: ${texts} ${texts === 1 ? 'text' : 'texts'}, ${overflowing} overflow (max ${maxOverflow.toFixed(1)} px), mean slack ${meanSlack.toFixed(1)} px`;
}

const shortText = (text: string): string => (text.length > TEXT_SHOWN ? `${text.slice(0, TEXT_SHOWN)}…` : text);

function DriftTable({ drifts }: { drifts: readonly TextDrift[] }) {
  return (
    <table data-testid="text-fit-table" className="text-xs">
      <thead>
        <tr className="text-left text-slate-500">
          <th className="pr-3">Element</th>
          <th className="pr-3">Kind</th>
          <th className="pr-3">Words / room (px)</th>
          <th className="pr-3">Overflow (px)</th>
          <th className="pr-3">Slack (px)</th>
          <th>Text</th>
        </tr>
      </thead>
      <tbody>
        {sortDrifts(drifts).map((drift, index) => (
          <tr key={`${drift.elementId}-${index}`} className={drift.fit === 'overflow' ? 'text-red-700' : undefined}>
            <td className="pr-3">{drift.elementId}</td>
            <td className="pr-3">{drift.kind}</td>
            <td className="pr-3">{`${drift.wordsWidth.toFixed(1)} / ${drift.room.width.toFixed(1)}`}</td>
            <td className="pr-3">{drift.fit === 'overflow' ? `+${drift.overflowX.toFixed(1)} → / +${drift.overflowY.toFixed(1)} ↓` : ''}</td>
            <td className="pr-3">{drift.slack.toFixed(1)}</td>
            <td>{shortText(drift.text)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The text fit of the current key frame: each drawn text against its box, per layout, checked on demand. */
export function TextFitPart({ current, other, isChecking, error, check, layout, hasMeasured, canCheck }: TextFitView) {
  const otherLayout: LayoutChoice = layout === 'stored' ? 'measured' : 'stored';
  return (
    <section data-testid="text-fit" className="text-slate-700">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Text fit:</span>
        <button
          type="button"
          onClick={check}
          disabled={!canCheck || isChecking}
          className="rounded bg-slate-100 px-2 py-0.5 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isChecking ? 'Checking…' : 'Check text fit'}
        </button>
      </p>
      {error !== null ? <p role="alert" className="text-red-700">{error}</p> : null}
      <p data-testid="text-fit-summary">{summaryLine(layout, current)}</p>
      {hasMeasured ? <p data-testid="text-fit-summary">{summaryLine(otherLayout, other)}</p> : null}
      {current !== null && current.length > 0 ? <DriftTable drifts={current} /> : null}
    </section>
  );
}
