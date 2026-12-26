'use client';

import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { STUDIO_STEPS, isStepOpen, stepMeta, type StudioStep } from './studio-steps';

export interface StudioStepperProps {
  step: StudioStep;
  doc: Pick<StoryboardDoc, 'settings' | 'scenes' | 'versions'>;
  /** The version Review shows; null: there is none. */
  shownVersionId: string | null;
  onStep: (step: StudioStep) => void;
}

/** Steps 1 to 4 in one row, what each holds on hover; step 4 is disabled until a version exists. */
export function StudioStepper({ step, doc, shownVersionId, onStep }: StudioStepperProps) {
  return (
    <nav aria-label="Steps">
      <ol className="flex gap-1">
        {STUDIO_STEPS.map((info) => {
          const isCurrent = info.step === step;
          const meta = stepMeta(info.step, doc, shownVersionId);
          return (
            <li key={info.step}>
              <button
                type="button"
                disabled={!isStepOpen(info.step, doc)}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onStep(info.step)}
                title={meta}
                className={`w-full rounded-md border px-2 py-1 text-left disabled:cursor-not-allowed disabled:opacity-50 ${isCurrent ? 'border-slate-900 bg-white' : 'border-transparent hover:bg-white/60'}`}
              >
                <span className="block text-sm font-medium text-slate-900">
                  {info.step} {info.title}
                </span>
                <span className="sr-only">{meta}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
