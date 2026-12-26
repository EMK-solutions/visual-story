'use client';

import type { ReactNode } from 'react';
import { LimitedField } from './LimitedField';
import { PAGE_FIELD } from './page-field';
import { ScopeMark } from './ScopeMark';

export interface SceneColumnProps {
  /** The head and the field's name. */
  title: string;
  /** Grey words beside the head. */
  hint?: string;
  placeholder: string;
  value: string;
  limit: number;
  onChange: (value: string) => void;
  /** Between the head and the field. */
  note?: ReactNode;
  /** Under the field. */
  children?: ReactNode;
}

/** With the window's height the field fills the column and scrolls; else it grows with its text. */
const FIELD = `${PAGE_FIELD} -mx-2 min-h-60 w-[calc(100%+1rem)] field-sizing-content py-1.5 text-base leading-[1.6] review-wide:min-h-24 review-wide:flex-1 review-wide:resize-none review-wide:field-sizing-fixed`;

/** One of the two texts of a scene: its head and a field that looks like text on the page. */
export function SceneColumn({ title, hint, placeholder, value, limit, onChange, note, children }: SceneColumnProps) {
  return (
    <div className="relative flex min-w-0 flex-col gap-2 review-wide:min-h-0">
      <div className="flex shrink-0 flex-wrap items-baseline gap-x-2 border-b border-slate-400 pb-2">
        <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
        {hint === undefined ? null : <span className="text-[13px] text-slate-600">{hint}</span>}
        <ScopeMark of="all" />
      </div>
      {note}
      <LimitedField kind="textarea" label={title} className={FIELD} limit={limit} placeholder={placeholder} value={value} onChange={onChange} />
      {children}
    </div>
  );
}
