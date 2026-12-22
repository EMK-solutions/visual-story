'use client';

import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { STUDIO_STEPS, isStepOpen, stepMeta, type StudioStep } from './studio-steps';

export interface StudioStepperProps {
  step: StudioStep;
  doc: Pick<StoryboardDoc, 'settings' | 'scenes' | 'versions' | 'currentVersionId'>;
  onStep: (step: StudioStep) => void;
  /** One row of short titles; the grey line shows on hover. */
  isCompact?: boolean;
}

/** Steps 1 to 4; step 4 is disabled until a version exists. */
export function StudioStepper({ step, doc, onStep, isCompact = false }: StudioStepperProps) {
  return (
    <nav aria-label="Steps">
      <ol className={isCompact ? 'flex gap-1' : 'grid grid-cols-4 gap-2'}>
        {STUDIO_STEPS.map((info) => {
          const isCurrent = info.step === step;
          return (
            <li key={info.step}>
              <button
                type="button"
                disabled={!isStepOpen(info.step, doc)}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onStep(info.step)}
                title={isCompact ? stepMeta(info.step, doc) : undefined}
                className={`w-full rounded-md border text-left disabled:cursor-not-allowed disabled:opacity-50 ${isCompact ? 'px-2 py-1' : 'px-3 py-2'} ${isCurrent ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:bg-slate-50'}`}
              >
                <span className="block text-sm font-medium text-slate-900">
                  {info.step} {isCompact ? info.short : info.title}
                </span>
                <span className={isCompact ? 'sr-only' : 'block truncate text-xs text-slate-500'}>{stepMeta(info.step, doc)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
