'use client';

import { runStatus, type RunRating, type TestRun } from './test-runs';
import type { TestRunsState } from './use-test-runs';

interface TestRunsPanelProps {
  runs: TestRunsState;
  /** Load a run's outline, script and review into the lab. */
  onOpen: (run: TestRun) => void;
}

const RATINGS: { value: RunRating; label: string }[] = [
  { value: 'good', label: 'Good' },
  { value: 'ok', label: 'OK' },
  { value: 'bad', label: 'Bad' },
];

const STATUS_TONE: Record<string, string> = {
  'script ok': 'bg-emerald-100 text-emerald-800',
  baseline: 'bg-amber-100 text-amber-800',
  'no script': 'bg-slate-100 text-slate-600',
};

/** The current test set: its runs, and the active run's rating and feedback. */
export function TestRunsPanel({ runs, onOpen }: TestRunsPanelProps) {
  const { set, active, error } = runs;
  const latestFirst = [...runs.runs].reverse();

  return (
    <>
      <div className="flex items-center gap-2 text-xs text-slate-600">
        <span className="min-w-0 flex-1 truncate font-mono" title={`apps/story/test-runs/${set ?? ''}/`}>
          {set ?? '…'}
        </span>
        <button
          type="button"
          onClick={runs.newSet}
          title="Start a new set of tests. Earlier sets stay in apps/story/test-runs/."
          className="rounded-md bg-white px-2 py-1"
        >
          New test set
        </button>
      </div>
      {active ? <ActiveRun run={active} runs={runs} /> : <p className="text-xs text-slate-500">Draft an outline to start a run, or pick one below.</p>}
      {latestFirst.length > 0 ? (
        <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
          {latestFirst.map((run) => (
            <li key={run.id}>
              <button
                type="button"
                onClick={() => onOpen(run)}
                aria-current={run.id === active?.id}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs ${run.id === active?.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}
              >
                <span className="shrink-0 font-mono opacity-70">{run.createdAt.slice(11, 16)}</span>
                <span className="min-w-0 flex-1 truncate">{run.brief}</span>
                {run.rating ? <span className="shrink-0 uppercase opacity-80">{run.rating}</span> : null}
                {run.feedback.trim() ? <span title="Has feedback">✎</span> : null}
                <span className={`shrink-0 rounded px-1 ${STATUS_TONE[runStatus(run)] ?? 'bg-red-100 text-red-800'}`}>{runStatus(run)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </>
  );
}

function ActiveRun({ run, runs }: { run: TestRun; runs: TestRunsState }) {
  const last = run.scripts.at(-1);
  const verdicts = Object.values(run.review.frames);
  const approved = verdicts.filter((entry) => entry.verdict === 'approved').length;
  const changes = verdicts.length - approved;

  return (
    <div className="flex flex-col gap-2 rounded-md bg-white p-2 text-xs text-slate-600">
      <p data-testid="active-run-summary">
        Outline {run.outline.ok ? `ok (${run.outline.seconds ?? '?'} s)` : run.outline.error ? 'request failed' : 'has issues'}
        {' · '}
        {run.scripts.length} script{run.scripts.length === 1 ? '' : 's'}
        {last ? ` (last: ${runStatus(run)})` : ''}
        {verdicts.length > 0 ? ` · frames: ${approved} approved, ${changes} to change` : ''}
      </p>
      <div role="radiogroup" aria-label="Rating" className="flex gap-1">
        {RATINGS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={run.rating === value}
            onClick={() =>
              runs.update(run.id, (current) => {
                const { rating, ...rest } = current;
                return rating === value ? rest : { ...rest, rating: value };
              })
            }
            className={`rounded-md px-2 py-1 ${run.rating === value ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <textarea
        aria-label="Feedback"
        value={run.feedback}
        onChange={(event) => {
          const feedback = event.target.value;
          runs.update(run.id, (current) => ({ ...current, feedback }), { debounce: true });
        }}
        onBlur={() => runs.flush(run.id)}
        rows={4}
        placeholder="Overall: what to fix or improve. Saved as you type. Notes on one frame go under that frame."
        className="rounded-md border border-slate-300 p-2 text-sm text-slate-800"
      />
    </div>
  );
}
