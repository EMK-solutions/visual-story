'use client';

import type { DraftKind } from './lab-api';
import type { OutlineDraft } from './use-outline-draft';

interface BriefPanelProps {
  brief: string;
  onBriefChange: (text: string) => void;
  /** Draft from the brief with the picked model. */
  onDraft: () => void;
  kind: DraftKind;
  onKindChange: (kind: DraftKind) => void;
  draft: OutlineDraft;
  /** A script is being generated; drafting waits for it. */
  blocked: boolean;
}

export const EXAMPLE_BRIEF =
  'Informal, about 45 seconds. Scene 1: introduce our AI Media Library, then its capabilities: face detection and search on the left, analysis and data extraction on the right. Scene 2: focus on face detection. It finds faces, groups the same person and names them.';

/** Authoring step 2 from free text: describe the story, and the model drafts a storyboard spec (or a v1 outline) to edit. */
export function BriefPanel({ brief, onBriefChange, onDraft, kind, onKindChange, draft, blocked }: BriefPanelProps) {
  const { busy, status } = draft;
  return (
    <>
      <p className="text-xs text-slate-600">
        Say what the story is about, its style and length, and what to show in each of 1 to 3 scenes ("Scene 1: …"). Plain words; no
        format. Each draft is logged as a test run.
      </p>
      <textarea
        aria-label="Brief"
        value={brief}
        onChange={(event) => onBriefChange(event.target.value)}
        rows={5}
        placeholder={EXAMPLE_BRIEF}
        className="rounded-md border border-slate-300 bg-white p-2 text-sm"
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Draft as"
          value={kind}
          onChange={(event) => onKindChange(event.target.value === 'outline' ? 'outline' : 'spec')}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
        >
          <option value="spec">Storyboard spec</option>
          <option value="outline">Outline (v1)</option>
        </select>
        <button
          type="button"
          disabled={busy || blocked || brief.trim().length < 10}
          onClick={onDraft}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
        >
          {busy ? 'Drafting…' : kind === 'spec' ? 'Draft spec' : 'Draft outline'}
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
