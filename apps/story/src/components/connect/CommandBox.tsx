'use client';

import { useEffect, useRef, useState } from 'react';
import { PAGE_BUTTON } from '../create/page-field';

const COPIED_MS = 2000;

/** What the box says after *Copy*. */
const SAYS = { idle: '', copied: 'Copied', failed: 'Not copied. Select the text and copy it yourself.' } as const;

interface CommandBoxProps {
  /** What the text is, for a screen reader: "command for Codex". */
  label: string;
  text: string;
}

/** A text to type or paste elsewhere, with *Copy*. A long line scrolls inside the box. */
export function CommandBox({ label, text }: CommandBoxProps): React.JSX.Element {
  const [state, setState] = useState<keyof typeof SAYS>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async (): Promise<void> => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
      timer.current = setTimeout(() => setState('idle'), COPIED_MS);
    } catch {
      // The browser does not allow it, for example at an address without https.
      setState('failed');
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-2">
        {/* The focus lets the arrow keys scroll it. */}
        <pre tabIndex={0} role="group" aria-label={label} className="min-w-0 flex-1 overflow-x-auto rounded-md bg-slate-100 px-3 py-2 font-mono text-[13px] leading-5 text-slate-900">
          {text}
        </pre>
        <button type="button" aria-label={`Copy ${label}`} onClick={copy} className={`${PAGE_BUTTON} w-20 shrink-0`}>
          {state === 'copied' ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p role="status" className={state === 'failed' ? 'text-sm text-slate-700' : 'sr-only'}>
        {SAYS[state]}
      </p>
    </div>
  );
}
