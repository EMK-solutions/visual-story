'use client';

import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { STUDIO_STEPS, stepMeta, type OpenStep } from './studio-steps';

export interface StudioStepperProps {
  step: OpenStep;
  doc: Pick<StoryboardDoc, 'settings' | 'scenes'>;
  onStep: (step: OpenStep) => void;
}

/** Steps 1 to 4; 3 and 4 are shown but disabled until the create actions arrive. */
export function StudioStepper({ step, doc, onStep }: StudioStepperProps) {
  return (
    <nav aria-label="Steps">
      <ol className="grid grid-cols-4 gap-2">
        {STUDIO_STEPS.map((info) => {
          const isCurrent = info.step === step;
          return (
            <li key={info.step}>
              <button
                type="button"
                disabled={!info.isOpen}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => (info.step === 1 || info.step === 2) && onStep(info.step)}
                className={`w-full rounded-md border px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-50 ${isCurrent ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:bg-slate-50'}`}
              >
                <span className="block text-sm font-medium text-slate-900">
                  {info.step} {info.title}
                </span>
                <span className="block truncate text-xs text-slate-500">{stepMeta(info.step, doc)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
