'use client';

import type { SelectionTarget } from './selection';
import type { FrameView, SceneView } from './storyboard-view';
import type { SelectionState } from './use-selection';

export interface NotePathProps {
  scene: SceneView;
  frame: FrameView;
  selection: SelectionState;
}

interface Step {
  key: string;
  words: string;
  target: SelectionTarget;
}

/** From the scene to what is selected. */
function stepsOf({ scene, frame, selection: { selection, path } }: NotePathProps): Step[] {
  const first: Step = { key: 'scene', words: `Scene ${scene.number}`, target: { kind: 'scene' } };
  if (selection.target.kind === 'scene') return [first];
  const parts = path.map(({ kind, id, name }): Step => ({ key: `${kind}:${id}`, words: name, target: { kind: 'part', part: { kind, id } } }));
  return [first, { key: 'frame', words: `Frame ${frame.label}`, target: { kind: 'frame' } }, ...parts];
}

/** Where the note is: *Scene 1 › Frame 1.2 › Rail › Role brief*. Each step selects itself. */
export function NotePath(props: NotePathProps) {
  const { select, selection } = props.selection;
  if (selection.target.kind === 'story') return <p className="text-xs font-medium text-slate-900">Whole story</p>;
  const steps = stepsOf(props);
  return (
    <nav aria-label="Selected">
      <ol className="flex flex-wrap items-center gap-x-1 text-xs text-slate-600">
        {steps.map(({ key, words, target }, index) => {
          const isLast = index === steps.length - 1;
          return (
            <li key={key} className="flex min-w-0 max-w-full items-center gap-1">
              {index > 0 && <span aria-hidden>›</span>}
              <button
                type="button"
                title={words}
                aria-current={isLast ? 'true' : undefined}
                onClick={() => select(target)}
                className={`min-w-0 truncate rounded px-0.5 hover:underline ${isLast ? 'font-medium text-slate-900' : ''}`}
              >
                {words}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
