'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { StudioTopBar } from './StudioTopBar';
import { STUDIO_STEPS, nextStep, type StudioStep } from './studio-steps';

export interface StudioStepPageProps {
  step: StudioStep;
  head: ReactNode;
  onStep: (step: StudioStep) => void;
  /** The author came by a way of Review into this step: it gets the focus. Read when the page mounts. */
  takesFocus?: boolean;
  /** A step with a way on or back of its own calls `goTo`, which moves the focus as *Next* does. */
  children: ReactNode | ((goTo: (step: StudioStep) => void) => ReactNode);
}

const NEXT = 'rounded-md border border-slate-900 bg-slate-900 px-3 py-1 text-sm font-medium text-white hover:bg-slate-700';

/** Steps 1 to 3: the top row with the way on, and the step in the height that is left. After *Next*, or a step's own way, the focus goes to the new step. */
export function StudioStepPage({ step, head, onStep, takesFocus = false, children }: StudioStepPageProps) {
  const section = useRef<HTMLElement>(null);
  const isFocusDue = useRef(takesFocus);
  const next = nextStep(step);

  useEffect(() => {
    if (isFocusDue.current) section.current?.focus();
    isFocusDue.current = false;
  }, [step]);

  const goTo = (to: StudioStep) => {
    isFocusDue.current = true;
    onStep(to);
  };

  return (
    <>
      <StudioTopBar head={head}>
        {/* *Next* of the following step stands in the same place: the second click of a double click must not press it. */}
        {next && (
          <button type="button" className={NEXT} onClick={(event) => event.detail < 2 && goTo(next.to)}>
            {next.label}
          </button>
        )}
      </StudioTopBar>
      {/* The key makes each step start at its top. */}
      <section key={step} ref={section} aria-label={STUDIO_STEPS.find((info) => info.step === step)?.title} tabIndex={-1} className="flex flex-col outline-none review-wide:min-h-0 review-wide:flex-1">
        {typeof children === 'function' ? children(goTo) : children}
      </section>
    </>
  );
}
