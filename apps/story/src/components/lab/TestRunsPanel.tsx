'use client';

import { ModelPicker } from './ModelPicker';
import { runCost, runKind, runModel, runStatus, type RunRating, type TestRun } from './test-runs';
import { choiceLabel, type ModelChoiceState } from './use-model-choice';
import type { TestRunsState } from './use-test-runs';

interface TestRunsPanelProps {
  runs: TestRunsState;
  models: ModelChoiceState;
  /** A draft or script request is running. */
  busy: boolean;
  /** Load a run's outline, script and review into the lab. */
  onOpen: (run: TestRun) => void;
  /** Draft the run's brief again with the picked model, as a new run in the same set. */
  onRerun: (run: TestRun) => void;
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
export function TestRunsPanel({ runs, models, busy, onOpen, onRerun }: TestRunsPanelProps) {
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
      <ModelPicker models={models} />
      {active ? (
        <ActiveRun run={active} runs={runs} rerun={{ label: choiceLabel(models.choice), disabled: busy || !models.choice, onRerun }} />
      ) : (
        <p className="text-xs text-slate-500">Draft an outline to start a run, or pick one below.</p>
      )}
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
                <span className="max-w-24 shrink-0 truncate font-mono opacity-70" title={runModel(run)}>
                  {runModel(run)}
                </span>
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

interface RerunControl {
  label: string;
  disabled: boolean;
  onRerun: (run: TestRun) => void;
}

/** The issues of the attempts that failed before the run's answer, folded. */
function EarlierAttempts({ run }: { run: TestRun }) {
  const rounds = [run.outline.attemptIssues, run.scripts.at(-1)?.attemptIssues].flatMap((list) => list ?? []).filter((issues) => issues.length > 0);
  if (rounds.length === 0) return null;
  return (
    <details data-testid="earlier-attempts">
      <summary className="cursor-pointer">Issues of earlier attempts ({rounds.length})</summary>
      <ol className="mt-1 list-decimal pl-5">
        {rounds.map((issues, round) => (
          <li key={round}>{issues.join(' · ')}</li>
        ))}
      </ol>
    </details>
  );
}

function ActiveRun({ run, runs, rerun }: { run: TestRun; runs: TestRunsState; rerun: RerunControl }) {
  const last = run.scripts.at(-1);
  const cost = runCost(run);
  const verdicts = Object.values(run.review.frames);
  const approved = verdicts.filter((entry) => entry.verdict === 'approved').length;
  const changes = verdicts.length - approved;

  return (
    <div className="flex flex-col gap-2 rounded-md bg-white p-2 text-xs text-slate-600">
      <p data-testid="active-run-summary">
        {runKind(run) === 'spec' ? 'Spec' : 'Outline'} {run.outline.ok ? `ok (${run.outline.seconds ?? '?'} s)` : run.outline.error ? 'request failed' : 'has issues'}
        {' · '}
        {run.scripts.length} script{run.scripts.length === 1 ? '' : 's'}
        {last ? ` (last: ${runStatus(run)})` : ''}
        {verdicts.length > 0 ? ` · snapshots: ${approved} approved, ${changes} to change` : ''}
      </p>
      <p className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-mono" title="The run's model">
          {runModel(run) || 'model not recorded'}
          {cost != null ? ` · ~$${cost}` : ''}
          {run.rerunOf ? ' · rerun' : ''}
        </span>
        <button
          type="button"
          disabled={rerun.disabled}
          onClick={() => rerun.onRerun(run)}
          title="Draft this brief again with the picked model, as a new run in this set"
          className="shrink-0 rounded-md bg-slate-100 px-2 py-1 disabled:opacity-40"
        >
          Rerun on {rerun.label}
        </button>
      </p>
      <EarlierAttempts run={run} />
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
        placeholder="Overall: what to fix or improve. Saved as you type. Notes on one snapshot go under that snapshot."
        className="rounded-md border border-slate-300 p-2 text-sm text-slate-800"
      />
    </div>
  );
}
