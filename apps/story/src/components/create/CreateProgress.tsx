'use client';

import { roundEstimateSeconds } from '@/lib/storyboard-estimate';
import { attemptLines, formatElapsed, sceneLabel, type CreateOutcome } from './create-outcome';
import type { CreateRunState } from './use-create-run';
import { useElapsed } from './use-elapsed';

export interface CreateProgressProps {
  state: CreateRunState;
  /** The doc's scenes, as `Scene <n> · <title>` labels, listed while the model answers. */
  sceneTitles: string[];
  /** About how long one answer takes, when known. */
  estimateSeconds: number | null;
  onHide?: () => void;
}

const MODE_WORDS = { 'key-frames': 'storyboard', animated: 'animated draft', update: 'updated storyboard' } as const;
const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

function Asking({ mode, startedAt, sceneTitles, estimateSeconds }: { mode: keyof typeof MODE_WORDS; startedAt: number; sceneTitles: string[]; estimateSeconds: number | null }) {
  const elapsed = useElapsed(startedAt);
  return (
    <>
      <p>
        The model writes the whole {MODE_WORDS[mode]} at once · {formatElapsed(elapsed)}
        {estimateSeconds === null ? '' : ` (about ${formatElapsed(roundEstimateSeconds(estimateSeconds))})`}
      </p>
      <ul className="space-y-0.5 text-slate-600">
        {sceneTitles.map((title, index) => (
          <li key={index}>
            … {title}
          </li>
        ))}
      </ul>
      <p className="text-slate-500">Each scene is checked when the answer comes.</p>
    </>
  );
}

function Result({ outcome }: { outcome: CreateOutcome }) {
  const { faultsLeft } = outcome;
  return (
    <>
      <ul className="space-y-0.5">
        {attemptLines(outcome).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {outcome.scenes.length > 0 && (
        <ul className="space-y-0.5 text-slate-700">
          {outcome.scenes.map((scene) => (
            <li key={scene.number}>
              ✓ {sceneLabel(scene.number, scene.title)} · {plural(scene.frames, 'key frame', 'key frames')}
            </li>
          ))}
        </ul>
      )}
      {outcome.versionId !== null && (
        <p className="font-medium text-slate-900">
          Kept as version {outcome.versionId} · {Math.round(outcome.seconds)} s{outcome.costUsd === null ? '' : ` · $${outcome.costUsd.toFixed(2)}`}
        </p>
      )}
      {outcome.versionId !== null && outcome.notApplied > 0 && (
        <p className="text-amber-800">{plural(outcome.notApplied, 'note', 'notes')} not applied: see the notes of this update.</p>
      )}
      {faultsLeft.count > 0 && outcome.problem === null && (
        <div className="text-amber-800">
          <p>{plural(faultsLeft.count, 'fault', 'faults')} left in it:</p>
          <ul className="list-disc pl-5">
            {faultsLeft.shown.map((fault, index) => (
              <li key={index}>{fault}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Failure({ message, outcome }: { message: string; outcome: CreateOutcome | null }) {
  return (
    <>
      {outcome !== null && <Result outcome={outcome} />}
      <p role="alert" className="whitespace-pre-line text-amber-800">
        {message}
      </p>
    </>
  );
}

function body(props: CreateProgressProps): React.ReactNode {
  const { state, sceneTitles, estimateSeconds } = props;
  if (state.kind === 'saving') return <p>Saving your changes…</p>;
  if (state.kind === 'asking') return <Asking mode={state.mode} startedAt={state.startedAt} sceneTitles={sceneTitles} estimateSeconds={estimateSeconds} />;
  if (state.kind === 'done') return <Result outcome={state.outcome} />;
  if (state.kind === 'failed') return <Failure message={state.message} outcome={state.outcome} />;
  return null;
}

/** The run as it goes: saving, the wait with its clock and scenes, then the answers and what was kept. */
export function CreateProgress(props: CreateProgressProps) {
  const { state, onHide } = props;
  if (state.kind === 'idle') return null;
  const isOver = state.kind === 'done' || state.kind === 'failed';
  return (
    <div role="status" aria-label="Progress" className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
      {body(props)}
      {isOver && onHide && (
        <button type="button" onClick={onHide} className="rounded-md border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-white">
          Hide
        </button>
      )}
    </div>
  );
}
