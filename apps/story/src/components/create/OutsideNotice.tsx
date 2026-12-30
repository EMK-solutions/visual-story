'use client';

import { useRef, useState } from 'react';
import { CONFLICT_ADVICE, RELOAD, SHOW_VERSION, VERSION_WORDS } from './part-words';
import { useLostFocus } from './use-lost-focus';
import type { OutsideVersion } from './use-studio-versions';

export interface OutsideNoticeProps {
  /** What was changed here and outside this page, as a sentence; null: nothing. */
  conflict: string | null;
  /** Takes the text from outside; a sentence why it failed, else null. */
  onReload: () => Promise<string | null>;
  /** Another version became the current one while Review stays on its own; null: no. */
  version: OutsideVersion | null;
  onShow: () => void;
}

const BAR = 'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-1 text-sm';

function ConflictBar({ words, onReload }: { words: string; onReload: () => Promise<string | null> }) {
  const [isReading, setReading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const reload = async (): Promise<void> => {
    setReading(true);
    setFailure(null);
    setFailure(await onReload());
    setReading(false);
  };
  return (
    <div role="alert" className={`${BAR} border-[#b45309] bg-[#fffbeb] text-[#78350f]`}>
      <p className="min-w-0 flex-1">{[words, CONFLICT_ADVICE, ...(failure === null ? [] : [failure])].join(' ')}</p>
      <button type="button" disabled={isReading} onClick={() => void reload()} className="shrink-0 rounded-md border border-[#b45309] bg-white px-3 py-1 hover:bg-amber-50 disabled:opacity-60">
        {RELOAD}
      </button>
    </div>
  );
}

/** Above the page, when something was changed outside it that it does not take over by itself. One bar at a time: unsaved words come first. */
export function OutsideNotice({ conflict, onReload, version, onShow }: OutsideNoticeProps) {
  const box = useRef<HTMLDivElement>(null);
  const onFocus = useLostFocus(box);
  const isEmpty = conflict === null && version === null;
  return (
    // Always there, for the focus when a button goes away. Empty it takes back the gap that follows it.
    <div ref={box} tabIndex={-1} onFocus={onFocus} className={`shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-slate-500 ${isEmpty ? '-mb-3' : ''}`}>
      {conflict !== null && <ConflictBar words={conflict} onReload={onReload} />}
      {conflict === null && version !== null && (
        <div role="status" className={`${BAR} border-slate-300 bg-slate-50 text-slate-800`}>
          <p className="min-w-0 flex-1">{VERSION_WORDS[version]}</p>
          <button type="button" onClick={onShow} className="shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1 hover:bg-slate-100">
            {SHOW_VERSION}
          </button>
        </div>
      )}
    </div>
  );
}
