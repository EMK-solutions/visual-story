'use client';

import { useMemo } from 'react';
import { MEDIA_LIBRARY_SPEC, compileStoryboardSpec, parseStoryboardSpec, type StoryScript } from '@visual-flow/story-core';

export type SpecCheck = { ok: true; script: StoryScript; summary: string } | { ok: false; issues: string[] } | { ok: null };

/** The spec text, parsed and compiled as it is typed. `ok: null` for an empty editor. */
export function checkSpecText(text: string): SpecCheck {
  if (!text.trim()) return { ok: null };
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) return { ok: false, issues: parsed.issues };
  const compiled = compileStoryboardSpec(parsed.spec, { id: 'spec' });
  if (!compiled.ok) return { ok: false, issues: compiled.issues };
  const keys = parsed.spec.scenes.reduce((sum, scene) => sum + scene.snapshots.length, 0);
  const scenes = parsed.spec.scenes.length;
  return { ok: true, script: compiled.script, summary: `${scenes} scene${scenes === 1 ? '' : 's'} · ${keys} key snapshots` };
}

interface SpecPanelProps {
  spec: string;
  onSpecChange: (text: string) => void;
  /** Show the compiled storyboard (and log it on the active run). */
  onCompile: (script: StoryScript) => void;
  /** The story is being revised: an edit would be lost. */
  isLocked?: boolean;
  /** *Revise with notes*: the storyboard's notes go to the model, which revises the spec (KS5). */
  revise?: { notes: number; busy: boolean; status: string | null; onRevise: () => void };
}

/**
 * Authoring step 2: the storyboard spec, edited as text. It compiles in code as
 * it is typed: issues show at once, named by key snapshot (`1.2`).
 */
export function SpecPanel({ spec, onSpecChange, onCompile, isLocked = false, revise }: SpecPanelProps) {
  const check = useMemo(() => checkSpecText(spec), [spec]);
  return (
    <>
      <p className="text-xs text-slate-600">
        Scenes (<code>##</code>) and their key snapshots (<code>###</code>), each with a layout, its elements and the lines spoken. Code
        lays it out and animates it; the interim snapshots come from <code>reveal</code>. Layouts:{' '}
        <a href="https://github.com/EMK-solutions/visual-story/blob/dev/docs/product-modules/story/storyboard-spec-guide.md" target="_blank" rel="noreferrer" className="underline">
          spec guide
        </a>
        .
      </p>
      <textarea
        aria-label="Storyboard spec"
        value={spec}
        disabled={isLocked}
        onChange={(event) => onSpecChange(event.target.value)}
        spellCheck={false}
        rows={16}
        placeholder={MEDIA_LIBRARY_SPEC}
        className="rounded-md border border-slate-300 bg-white p-2 font-mono text-xs disabled:opacity-60"
      />
      {check.ok === false ? (
        <ul data-testid="spec-issues" className="flex flex-col gap-1 text-xs text-red-700">
          {check.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={isLocked || check.ok !== true}
          onClick={() => {
            if (check.ok === true) onCompile(check.script);
          }}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
        >
          Show storyboard
        </button>
        <button type="button" disabled={isLocked} onClick={() => onSpecChange(MEDIA_LIBRARY_SPEC)} className="rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-40">
          Use example
        </button>
        {check.ok === true ? <span className="text-xs text-emerald-800">Compiles · {check.summary}</span> : null}
      </div>
      {revise ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            disabled={check.ok !== true || revise.notes === 0 || revise.busy}
            onClick={revise.onRevise}
            title="Send the storyboard's notes to the model. Approved key snapshots and scenes without notes stay as they are."
            className="self-start rounded-md bg-amber-600 px-3 py-1.5 text-sm text-white disabled:opacity-40"
          >
            {revise.busy ? 'Revising…' : `Revise with notes (${revise.notes})`}
          </button>
          {revise.status ? <p className="whitespace-pre-line text-xs text-slate-600">{revise.status}</p> : null}
        </div>
      ) : null}
    </>
  );
}

/** "2 scenes · 5 key snapshots", "has issues", or nothing for an empty spec. */
export function specMeta(text: string): string | undefined {
  const check = checkSpecText(text);
  if (check.ok === null) return undefined;
  return check.ok ? check.summary : 'has issues';
}
