'use client';

import { useEffect, useRef, useState } from 'react';
import { scenesToScript } from '@/lib/storyboard-scenes';
import type { StoryboardScene } from '@/lib/storyboard-doc';

const COPIED_MS = 3000;

export function CopyScript({ scenes }: { scenes: StoryboardScene[] }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const text = scenesToScript(scenes);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  useEffect(() => {
    if (state === 'manual') box.current?.select();
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setState('idle'), COPIED_MS);
    } catch {
      setState('manual');
    }
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" disabled={scenes.length === 0} onClick={copy} className="rounded-md border border-slate-300 px-3 py-1 text-sm disabled:opacity-40">
        Copy as text
      </button>
      {state === 'copied' ? <p className="text-xs text-slate-600">Copied as text.</p> : null}
      {state === 'manual' ? (
        <div className="flex flex-col gap-1 self-stretch">
          <p className="text-xs text-slate-600">Copy it from here.</p>
          <textarea ref={box} readOnly aria-label="Script as text" rows={8} value={text} className="w-full rounded-md border border-slate-300 px-2 py-1 font-mono text-xs" />
        </div>
      ) : null}
    </div>
  );
}
