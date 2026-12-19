import { FONT_CATALOGUE } from '@visual-flow/story-core';
import type { MeasuredLayout } from '@/lib/measure/measured-layout';
import type { LayoutChoice } from './use-layout-choice';

export interface LayoutSwitchProps {
  choice: LayoutChoice;
  /** Never `none` here (the switch is shown only with a source). */
  measured: MeasuredLayout;
  onChange: (choice: LayoutChoice) => void;
  /** How many local text edits the story has (TM P7). */
  edits?: number;
  /** New letters are loading: the last layout stays drawn. */
  isRefreshing?: boolean;
}

const CHOICES = [
  { value: 'stored', label: 'Stored' },
  { value: 'measured', label: 'Measured here' },
] as const;

/** Why *Measured here* cannot be chosen. */
const DISABLED_TITLE = 'The answer could not be laid out here; see the checks beside the switch';

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The status line: what the layout made here is, or why it is not drawn. */
function statusOf(measured: MeasuredLayout, isRefreshing: boolean): string {
  if (measured.status === 'none') return '';
  const label = FONT_CATALOGUE[measured.font].label;
  if (measured.status === 'waiting') return `Measuring in ${label}…`;
  if (measured.status === 'failed') return `Not laid out here (${counted(measured.faults.length, 'fault', 'faults')}); stored shown`;
  const { changed, texts } = measured.boxes;
  const checks = measured.faults.length > 0 ? `, ${counted(measured.faults.length, 'check', 'checks')}` : '';
  const suffix = isRefreshing ? ' · measuring new letters…' : '';
  return `Measured here in ${label}: ${changed} of ${texts} text boxes differ, ${measured.ms.toFixed(1)} ms${checks}${suffix}`;
}

/** Which layout the viewer draws: the stored one (made on the server with the estimate) or the one measured here. */
export function LayoutSwitch({ choice, measured, onChange, edits = 0, isRefreshing = false }: LayoutSwitchProps) {
  const isFailed = measured.status === 'failed';
  const pressed: LayoutChoice = isFailed ? 'stored' : choice;
  const shown: LayoutChoice = choice === 'measured' && measured.status === 'ready' ? 'measured' : 'stored';
  const faults = measured.status === 'ready' || measured.status === 'failed' ? measured.faults : [];
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <div role="group" aria-label="Layout" data-shown={shown} className="flex rounded-md bg-white p-0.5">
        <span className="px-2 text-slate-500">Layout</span>
        {CHOICES.map(({ value, label }) => {
          const isDisabled = value === 'measured' && isFailed;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={pressed === value}
              disabled={isDisabled}
              title={isDisabled ? DISABLED_TITLE : undefined}
              onClick={() => onChange(value)}
              className={`rounded px-2.5 py-1 ${pressed === value ? 'bg-slate-900 text-white' : 'text-slate-700'} ${isDisabled ? 'cursor-not-allowed opacity-40' : pressed === value ? '' : 'hover:bg-slate-100'}`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <span data-testid="layout-status" className="text-slate-600">
        {statusOf(measured, isRefreshing)}
      </span>
      {edits > 0 ? (
        <span data-testid="layout-edits" className="rounded bg-amber-100 px-1.5 text-amber-900">
          {`${edits} local text ${edits === 1 ? 'edit' : 'edits'}: only in Measured here; the story's files are unchanged`}
        </span>
      ) : null}
      {faults.length > 0 ? (
        <details data-testid="layout-faults">
          <summary className="cursor-pointer">Checks of the layout made here</summary>
          <ul className="ml-4 list-disc">
            {faults.map((fault, index) => (
              <li key={index}>{fault}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
