'use client';

import type { OutlineDraft } from './use-outline-draft';

interface BriefPanelProps {
  brief: string;
  onBriefChange: (text: string) => void;
  /** Draft an outline from the brief with the picked model. */
  onDraft: () => void;
  draft: OutlineDraft;
  /** A script is being generated; drafting waits for it. */
  blocked: boolean;
}

export const EXAMPLE_BRIEF =
  'For leadership, about 90 seconds. Our platform has three pillars: payments, search and mobile. Then go deeper into payments: checkout, refunds and fraud, which is the risky part.';

/** Authoring step 2 from free text: describe the story, and the model drafts an outline to edit. */
export function BriefPanel({ brief, onBriefChange, onDraft, draft, blocked }: BriefPanelProps) {
  const { busy, status } = draft;
  return (
    <>
      <p className="text-xs text-slate-600">
        Say what the story is about, for whom, how long, and what to go deeper into. Plain words; no format. Each draft is logged as a
        test run, and its script is generated right after.
      </p>
      <textarea
        aria-label="Brief"
        value={brief}
        onChange={(event) => onBriefChange(event.target.value)}
        rows={5}
        placeholder={EXAMPLE_BRIEF}
        className="rounded-md border border-slate-300 bg-white p-2 text-sm"
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || blocked || brief.trim().length < 10}
          onClick={onDraft}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
        >
          {busy ? 'Drafting…' : 'Draft outline'}
        </button>
        <button type="button" onClick={() => onBriefChange(EXAMPLE_BRIEF)} className="rounded-md bg-white px-3 py-1.5 text-sm">
          Use example
        </button>
      </div>
      {status ? (
        <p role="status" className="whitespace-pre-line text-xs text-slate-600">
          {status}
        </p>
      ) : null}
    </>
  );
}
