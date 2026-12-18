'use client';

import { useId } from 'react';
import { FONT_CATALOGUE, FONT_IDS, fontStack, isFontId, type FontCategory, type FontId, type ProjectFont } from '@visual-flow/story-core';

export interface FontChoice {
  /** The project's own font (`fontOf(project.theme)` of the project before any choice). */
  own: ProjectFont;
  /** `fontIssues(project)` of the project before any choice. */
  issues: readonly string[];
  /** The chosen font; `null`: the project's own. */
  chosen: FontId | null;
  onChange: (id: FontId | null) => void;
}

const GROUPS: ReadonlyArray<{ category: FontCategory; label: string }> = [
  { category: 'sans', label: 'Sans' },
  { category: 'display', label: 'Display' },
  { category: 'serif', label: 'Serif' },
  { category: 'mono', label: 'Mono' },
];

const PREVIEW_TEXT = 'Quarterly review 2026 · Квартальный обзор · 0123456789';

/** Chooses the font the stage draws the project in, for this session only. The options are not drawn in their own fonts, so the list loads no font file. */
export function FontPicker({ own, issues, chosen, onChange }: FontChoice) {
  const selectId = useId();
  const shown = chosen === null ? own : FONT_CATALOGUE[chosen];
  return (
    <section data-testid="font-picker" className="flex flex-col gap-1 text-slate-700">
      <label htmlFor={selectId} className="font-medium">
        Project font
      </label>
      <select
        id={selectId}
        value={chosen ?? ''}
        onChange={(event) => onChange(isFontId(event.target.value) ? event.target.value : null)}
        className="w-fit rounded border border-slate-300 bg-white px-2 py-1"
      >
        <option value="">{`As in the project (${own.label})`}</option>
        {GROUPS.map((group) => (
          <optgroup key={group.category} label={group.label}>
            {FONT_IDS.filter((id) => FONT_CATALOGUE[id].category === group.category).map((id) => (
              <option key={id} value={id}>
                {FONT_CATALOGUE[id].label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <p data-testid="font-preview" style={{ fontFamily: fontStack(shown) }}>
        <span style={{ fontWeight: 450 }}>{PREVIEW_TEXT}</span>
        <br />
        <span style={{ fontWeight: 750 }}>{PREVIEW_TEXT}</span>
      </p>
      {issues.length > 0 ? (
        <p role="note" className="text-amber-800">
          {issues.join(' ')}
        </p>
      ) : null}
      <p className="text-xs text-slate-500">For this session only; not saved.</p>
    </section>
  );
}
