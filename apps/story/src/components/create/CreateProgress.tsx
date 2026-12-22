'use client';

import type { StoryboardNote } from '@/lib/storyboard-doc';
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
  /** The doc's notes: a stopped update names each note it lists by its text. */
  notes?: readonly StoryboardNote[];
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

/** The notes of an update that stopped with nothing kept, each with the model's reason. */
function Unapplied({ outcome, notes }: { outcome: CreateOutcome; notes: readonly StoryboardNote[] }) {
  return (
    <ul aria-label="Notes not applied" className="space-y-0.5 text-slate-700">
      {outcome.unapplied.map((entry) => {
        const text = notes.find((note) => note.id === entry.noteId)?.text;
        return (
          <li key={entry.noteId}>
            {text === undefined ? 'A note' : `“${text}”`}: {entry.partly ? 'Partly applied' : 'Not applied'}: {entry.reason}
          </li>
        );
      })}
    </ul>
  );
}

function Result({ outcome, notes = [] }: { outcome: CreateOutcome; notes?: readonly StoryboardNote[] }) {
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
      {outcome.unapplied.length > 0 && <Unapplied outcome={outcome} notes={notes} />}
      {outcome.versionId !== null && outcome.notApplied > 0 && (
        <p className="text-amber-800">{plural(outcome.notApplied, 'note', 'notes')} not applied: see the notes of this update in the version menu.</p>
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

function Failure({ message, outcome, notes }: { message: string; outcome: CreateOutcome | null; notes?: readonly StoryboardNote[] }) {
  return (
    <>
      {outcome !== null && <Result outcome={outcome} notes={notes} />}
      <p role="alert" className="whitespace-pre-line text-amber-800">
        {message}
      </p>
    </>
  );
}

function body(props: CreateProgressProps): React.ReactNode {
  const { state, sceneTitles, estimateSeconds, notes } = props;
  if (state.kind === 'saving') return <p>Saving your changes…</p>;
  if (state.kind === 'asking') return <Asking mode={state.mode} startedAt={state.startedAt} sceneTitles={sceneTitles} estimateSeconds={estimateSeconds} />;
  if (state.kind === 'done') return <Result outcome={state.outcome} notes={notes} />;
  if (state.kind === 'failed') return <Failure message={state.message} outcome={state.outcome} notes={notes} />;
  return null;
}

/** The run as it goes: saving, the wait with its clock and scenes, then the answers and what was kept. */
export function CreateProgress(props: CreateProgressProps) {
  const { state, onHide } = props;
  if (state.kind === 'idle') return null;
  const isOver = state.kind === 'done' || state.kind === 'failed';
  return (
    <div role="status" aria-label="Progress" className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
      {isOver && onHide && (
        <button type="button" onClick={onHide} className="sticky top-0 float-right rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 hover:bg-white">
          Hide
        </button>
      )}
      {body(props)}
    </div>
  );
}
