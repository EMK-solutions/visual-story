'use client';

import { useState } from 'react';
import type { GenerateRequest } from './lab-api';
import { OutlineEditor } from './OutlineEditor';
import { OutlineSupport } from './OutlineSupport';
import { PanelSection } from './PanelSection';
import type { GenerateSource, ScriptGeneration } from './use-script-generation';

export type GenerateSectionKey = GenerateSource;

interface GeneratePanelProps {
  outline: string;
  onOutlineChange: (text: string) => void;
  generation: Pick<ScriptGeneration, 'busy' | 'status'>;
  /** Generate a script; `name` is a suggested file name. */
  onGenerate: (request: GenerateRequest, name: string) => void;
  open: Record<GenerateSectionKey, boolean>;
  onOpenChange: (key: GenerateSectionKey, open: boolean) => void;
  /** Shown next to the outline section's title. */
  outlineMeta?: string;
}

/**
 * The local model writes a script from the authoring guide, given an outline
 * (authoring step 2) or, as a shortcut, a one-line intent.
 */
export function GeneratePanel({ outline, onOutlineChange, generation, onGenerate, open, onOpenChange, outlineMeta }: GeneratePanelProps) {
  const [intent, setIntent] = useState('');
  const { busy, status } = generation;

  const statusFor = (key: GenerateSectionKey) =>
    status?.from === key ? (
      <p role="status" className="whitespace-pre-line text-xs text-slate-600">
        {status.text}
      </p>
    ) : null;

  return (
    <>
      <PanelSection title="Outline (v1)" meta={outlineMeta} open={open.outline} onOpenChange={(next) => onOpenChange('outline', next)}>
        <OutlineEditor text={outline} onChange={onOutlineChange} busy={busy} onGenerate={(title) => onGenerate({ outline }, slug(title))} />
        {statusFor('outline')}
        <OutlineSupport />
      </PanelSection>
      <PanelSection title="Quick script from one line" open={open.intent} onOpenChange={(next) => onOpenChange('intent', next)}>
        <textarea
          aria-label="Intent"
          value={intent}
          onChange={(event) => setIntent(event.target.value)}
          rows={3}
          placeholder="Three priorities for Q4, then zoom into the first one"
          className="rounded-md border border-slate-300 bg-white p-2 text-sm"
        />
        <button
          type="button"
          disabled={busy || intent.trim().length < 3}
          onClick={() => onGenerate({ intent }, slug(intent))}
          className="self-start rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
        >
          {busy ? 'Generating…' : 'Generate'}
        </button>
        {statusFor('intent')}
      </PanelSection>
    </>
  );
}

export function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'generated';
}
