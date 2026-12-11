'use client';

import { useMemo } from 'react';
import { Q4_PLATFORM_OUTLINE, outlineBeatCounts, parseOutline } from '@visual-flow/story-core';

interface OutlineEditorProps {
  text: string;
  onChange: (text: string) => void;
  busy: boolean;
  /** Called with the outline's title when it parses. */
  onGenerate: (title: string) => void;
}

/**
 * The outline as plain text, checked on every edit. Icons are checked on the
 * server, where the icon set is loaded.
 */
export function OutlineEditor({ text, onChange, busy, onGenerate }: OutlineEditorProps) {
  const parsed = useMemo(() => (text.trim() ? parseOutline(text) : null), [text]);

  return (
    <>
      <textarea
        aria-label="Outline"
        value={text}
        onChange={(event) => onChange(event.target.value)}
        rows={12}
        spellCheck={false}
        placeholder={'# Title\nAudience: … · Length: 90 s\n\n## Section\n- main: …\n- items: …\n- say:\n  - One line per beat.'}
        className="rounded-md border border-slate-300 bg-white p-2 font-mono text-xs"
      />
      {parsed && !parsed.ok ? (
        <ul data-testid="outline-issues" className="flex flex-col gap-0.5 text-xs text-red-700">
          {parsed.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      ) : null}
      {parsed?.ok ? (
        <p data-testid="outline-summary" className="text-xs text-slate-600">
          {parsed.outline.sections.length} sections · {outlineBeatCounts(parsed.outline).reduce((sum, count) => sum + count, 0)} beats
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || !parsed?.ok}
          onClick={() => parsed?.ok && onGenerate(parsed.outline.title)}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
        >
          {busy ? 'Generating…' : 'Generate script'}
        </button>
        <button type="button" onClick={() => onChange(Q4_PLATFORM_OUTLINE)} className="rounded-md bg-white px-3 py-1.5 text-sm">
          Use example
        </button>
      </div>
    </>
  );
}
