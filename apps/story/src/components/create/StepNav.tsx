'use client';

import type { StudioStep } from './studio-steps';

export interface StepNavProps {
  step: StudioStep;
  /** A version exists: step 3 may go on to step 4. */
  canReview: boolean;
  onStep: (step: StudioStep) => void;
}

const BUTTON = 'rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';

interface NavButton {
  label: string;
  to: StudioStep;
}

function buttonsOf(step: StudioStep, canReview: boolean): NavButton[] {
  if (step === 1) return [{ label: 'Next: Scenes and script', to: 2 }];
  if (step === 2) return [{ label: 'Back: Brief and look', to: 1 }, { label: 'Next: Create', to: 3 }];
  if (step === 3) return [{ label: 'Back: Scenes and script', to: 2 }, ...(canReview ? [{ label: 'Next: Review', to: 4 as const }] : [])];
  return [{ label: 'Back: Create', to: 3 }];
}

/** The Back and Next buttons under a step. */
export function StepNav({ step, canReview, onStep }: StepNavProps) {
  return (
    <div className="flex gap-2">
      {buttonsOf(step, canReview).map((button) => (
        <button key={button.label} type="button" className={BUTTON} onClick={() => onStep(button.to)}>
          {button.label}
        </button>
      ))}
    </div>
  );
}
