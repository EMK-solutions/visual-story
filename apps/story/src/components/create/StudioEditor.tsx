'use client';

import { STORYBOARD_NAME_LIMIT, type StoryboardScene, type StoryboardSettings } from '@/lib/storyboard-doc';
import { BriefStep } from './BriefStep';
import { SaveStatus } from './SaveStatus';
import { ScenesStep } from './ScenesStep';
import { StudioStepper } from './StudioStepper';
import type { OpenStep } from './studio-steps';
import { useStoryboard } from './use-storyboard';

export interface StudioEditorProps {
  id: string;
  step: OpenStep;
  onStep: (step: OpenStep) => void;
  onClose: () => void;
}

const BUTTON = 'rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';

/** One open storyboard: header, stepper and the current step. */
export function StudioEditor({ id, step, onStep, onClose }: StudioEditorProps) {
  const state = useStoryboard(id);
  const { doc, loadError, save, change, retry, flush } = state;

  if (loadError !== null) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-700">{loadError === 'missing' ? 'No such storyboard.' : loadError}</p>
        <div className="flex gap-2">
          {loadError !== 'missing' && (
            <button type="button" className={BUTTON} onClick={retry}>
              Try again
            </button>
          )}
          <button type="button" className={BUTTON} onClick={onClose}>
            All storyboards
          </button>
        </div>
      </div>
    );
  }
  if (doc === null) return <p className="text-sm text-slate-500">Loading the storyboard…</p>;

  const updateSettings = (next: (settings: StoryboardSettings) => StoryboardSettings): void => change((edit) => ({ ...edit, settings: next(edit.settings) }));
  const updateScenes = (next: (scenes: StoryboardScene[]) => StoryboardScene[]): void => change((edit) => ({ ...edit, scenes: next(edit.scenes) }));
  const rename = (name: string): void => change((edit) => ({ ...edit, name }));
  const close = async (): Promise<void> => {
    await flush();
    onClose();
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <button type="button" className={BUTTON} onClick={() => void close()}>
          All storyboards
        </button>
        <input
          aria-label="Storyboard name"
          value={doc.name}
          maxLength={STORYBOARD_NAME_LIMIT}
          onChange={(event) => rename(event.target.value)}
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-base font-semibold text-slate-900"
        />
        <SaveStatus save={save} onRetry={retry} />
      </header>
      <StudioStepper step={step} doc={doc} onStep={onStep} />
      <main className="space-y-4">
        {step === 1 ? <BriefStep settings={doc.settings} update={updateSettings} /> : <ScenesStep scenes={doc.scenes} update={updateScenes} name={doc.name} rename={rename} />}
        {step === 1 ? (
          <button type="button" className={BUTTON} onClick={() => onStep(2)}>
            Next: Scenes and script
          </button>
        ) : (
          <button type="button" className={BUTTON} onClick={() => onStep(1)}>
            Back: Brief and look
          </button>
        )}
      </main>
    </div>
  );
}
