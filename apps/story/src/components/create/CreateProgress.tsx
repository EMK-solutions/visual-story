'use client';

import type { Ref } from 'react';
import type { AgentMode, StoryboardNote } from '@/lib/storyboard-doc';
import { attemptLines, sceneLabel, type CreateOutcome } from './create-outcome';
import { RunNow } from './RunNow';
import { RunSteps } from './RunSteps';
import { SAVING_VIEW, isAnswering, runView } from './run-view';
import type { CreateRunState } from './use-create-run';
import { useElapsed } from './use-elapsed';

export interface CreateProgressProps {
  state: CreateRunState;
  /** About how long one answer takes, when known. */
  estimateSeconds: number | null;
  onHide?: () => void;
  /** The box, which can take the focus once the run is over. */
  boxRef?: Ref<HTMLDivElement>;
  /** The doc's notes: a stopped update names each note it lists by its text. */
  notes?: readonly StoryboardNote[];
}

/** The columns of `STEP_ROW`; the last one grows with the estimate beside the clock, so it stays inside a narrow panel. */
const NOW_ROW = 'grid grid-cols-[0.75rem_1fr_minmax(2.5rem,auto)] items-center gap-x-2';

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** Saving and asking, one part for both: the live region stays the same element while its words change. */
function Running({ state, estimateSeconds }: { state: Extract<CreateRunState, { kind: 'saving' | 'asking' }>; estimateSeconds: number | null }) {
  const asking = state.kind === 'asking' ? state : null;
  const elapsed = useElapsed(asking?.startedAt ?? null);
  const view = asking ? runView(asking, elapsed) : SAVING_VIEW;
  return (
    <div className="max-w-md space-y-0.5">
      <RunSteps view={view}>
        <p className={NOW_ROW}>
          <RunNow words={view.now.words} seconds={asking && view.now.seconds} estimateSeconds={asking && isAnswering(asking) ? estimateSeconds : null} />
        </p>
      </RunSteps>
    </div>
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

/** The approvals that stayed with the version before. */
function approvalsLeftWords(count: number): string {
  if (count === 1) return '1 approval was not copied, because this key frame looks a little different now. Please check it.';
  return `${count} approvals were not copied, because these key frames look a little different now. Please check them.`;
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
      {outcome.approvalsLeft > 0 && <p className="text-amber-800">{approvalsLeftWords(outcome.approvalsLeft)}</p>}
      {outcome.unapplied.length > 0 && <Unapplied outcome={outcome} notes={notes} />}
      {outcome.versionId !== null && outcome.notApplied > 0 && (
        <p className="text-amber-800">{plural(outcome.notApplied, 'note', 'notes')} not applied: see the Update tab.</p>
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

/** Which run failed; an update says so itself. */
const NOT_CREATED: Record<AgentMode, string | null> = {
  'key-frames': 'The key frames were not created.',
  animated: 'The animated draft was not created.',
  update: null,
};

function Failure({ mode, message, outcome, notes }: { mode: AgentMode; message: string; outcome: CreateOutcome | null; notes?: readonly StoryboardNote[] }) {
  return (
    <>
      {NOT_CREATED[mode] !== null && <p className="font-medium text-slate-900">{NOT_CREATED[mode]}</p>}
      {outcome !== null && <Result outcome={outcome} notes={notes} />}
      <p role="alert" className="whitespace-pre-line text-amber-800">
        {message}
      </p>
    </>
  );
}

function body(props: CreateProgressProps): React.ReactNode {
  const { state, estimateSeconds, notes } = props;
  if (state.kind === 'saving' || state.kind === 'asking') return <Running state={state} estimateSeconds={estimateSeconds} />;
  if (state.kind === 'done') return <Result outcome={state.outcome} notes={notes} />;
  if (state.kind === 'failed') return <Failure mode={state.mode} message={state.message} outcome={state.outcome} notes={notes} />;
  return null;
}

/** The run as it goes: saving, each step with its time, then the answers and what was kept. */
export function CreateProgress(props: CreateProgressProps) {
  const { state, onHide, boxRef } = props;
  if (state.kind === 'idle') return null;
  const isOver = state.kind === 'done' || state.kind === 'failed';
  return (
    // A live region only for the result: during the run its clocks would be read out each second.
    <div
      ref={boxRef}
      tabIndex={isOver ? -1 : undefined}
      role={isOver ? 'status' : 'group'}
      aria-label="Progress"
      className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
    >
      {isOver && onHide && (
        <button type="button" onClick={onHide} className="sticky top-0 float-right rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 hover:bg-white">
          Hide
        </button>
      )}
      {body(props)}
    </div>
  );
}
