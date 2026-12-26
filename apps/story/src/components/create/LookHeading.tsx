'use client';

import { useRef, type ReactNode } from 'react';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { dropQuestion, isDefaultLook } from './brief-look';
import { TEXT_BUTTON } from './option-card';
import { useSeveralVariants } from './ScopeMark';

export interface LookHeadingProps {
  settings: StoryboardSettings;
  /** Which variants it counts for; null for a story with one. */
  share: ReactNode;
  onReset: () => void;
}

/** The heading *Look*: whether it is the default look, and the way back to it. */
export function LookHeading({ settings, share, onReset }: LookHeadingProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const hasSeveral = useSeveralVariants();
  const isDefault = isDefaultLook(settings);
  const reset = () => {
    const question = dropQuestion(settings);
    if (question !== null && !window.confirm(question)) return;
    onReset();
    // The button goes away with the change.
    heading.current?.focus();
  };
  return (
    <div className="flex min-h-9 flex-wrap items-baseline gap-x-3 pt-1">
      <h2 ref={heading} tabIndex={-1} className="rounded text-xl font-bold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
        Look
      </h2>
      <span className="text-sm text-slate-600">{isDefault ? 'Your default look' : hasSeveral ? 'Changed' : 'Changed for this storyboard'}</span>
      {isDefault ? null : (
        <button type="button" onClick={reset} className={TEXT_BUTTON}>
          Back to default
        </button>
      )}
      {share}
    </div>
  );
}
