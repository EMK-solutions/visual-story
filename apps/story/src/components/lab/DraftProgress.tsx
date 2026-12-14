import type { AnimationDraft, DraftPhase } from './use-animation-draft';

const LABELS: Record<DraftPhase, string> = {
  voice: 'Voice',
  times: 'Time of each segment',
  pictures: 'Scenes and pictures',
  saving: 'Saving',
};

/** What *Draft animation* has done, what it does now, and what went wrong. */
export function DraftProgress({ draft }: { draft: Pick<AnimationDraft, 'phase' | 'done' | 'note' | 'problem'> }) {
  const { phase, done, note, problem } = draft;
  return (
    <>
      {phase !== null || done.length > 0 || note !== null ? (
        <div role="status" className="flex flex-col gap-1 text-xs text-slate-600">
          {done.length > 0 || phase !== null ? (
            <ul aria-label="Steps of the draft">
              {done.map((item) => (
                <li key={item.phase}>
                  ✓ {LABELS[item.phase]}
                  {item.seconds > 0 ? `, ${item.seconds} s` : ''}
                </li>
              ))}
              {phase !== null ? <li>… {LABELS[phase]}</li> : null}
            </ul>
          ) : null}
          {note !== null ? <p className="text-amber-800">{note}</p> : null}
        </div>
      ) : null}
      {problem !== null ? (
        <p role="alert" className="whitespace-pre-line text-xs text-red-700">
          {problem}
        </p>
      ) : null}
    </>
  );
}
