'use client';

import { useId, type ReactNode } from 'react';
import { TEXT_BUTTON } from './option-card';
import { ScopeMark } from './ScopeMark';
import { useSectionToggle, type SectionToggle } from './use-section-toggle';

export type BriefSectionId = 'goal' | 'format' | 'colours' | 'font' | 'style' | 'pace' | 'advanced';

export interface BriefSectionProps extends SectionToggle {
  /** 'Colours' */
  title: string;
  /** What is chosen: "Colours: Midnight". */
  value?: string;
  /** Grey words beside the heading. */
  hint?: string;
  /** Whether it counts for all variants or the open one. */
  scope?: 'all' | 'this';
  level: 2 | 3;
  /** The button while closed; default 'Change'. */
  changeLabel?: string;
  className?: string;
  /** Shown while closed; null: nothing under the heading. */
  summary: ReactNode;
  /** All options; mounted only while open. */
  children: ReactNode;
}

const CARD = 'flex min-w-0 flex-col gap-2.5 rounded-lg border border-slate-300 bg-white px-5 pt-3.5 pb-4';
const DONE = 'rounded-md border border-slate-400 bg-white px-3 py-1 text-sm text-slate-700 hover:bg-slate-50';

/** One section of the Brief: what is chosen, and all its options in place after *Change*. */
export function BriefSection({ title, value, hint, scope, level, changeLabel, className = '', summary, children, isOpen, onToggle }: BriefSectionProps) {
  const headingId = useId();
  const { section, row, button, onKeyDown } = useSectionToggle<HTMLElement>({ isOpen, onToggle });
  const Heading = level === 2 ? 'h2' : 'h3';
  const name = title.toLowerCase();
  return (
    <section ref={section} aria-labelledby={headingId} onKeyDown={onKeyDown} className={`${CARD} ${className}`}>
      <div ref={row} className="flex min-h-[34px] items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
          <Heading id={headingId} className="text-base font-semibold text-slate-900">
            {value === undefined ? title : `${title}: ${value}`}
          </Heading>
          {hint === undefined ? null : <span className="text-sm text-slate-600">{hint}</span>}
          {scope === undefined ? null : <ScopeMark of={scope} />}
        </div>
        <button ref={button} type="button" aria-expanded={isOpen} aria-label={isOpen ? `Done with ${name}` : (changeLabel ?? `Change ${name}`)} onClick={onToggle} className={`shrink-0 ${isOpen ? DONE : TEXT_BUTTON}`}>
          {isOpen ? 'Done' : (changeLabel ?? 'Change')}
        </button>
      </div>
      {isOpen ? children : summary}
    </section>
  );
}
