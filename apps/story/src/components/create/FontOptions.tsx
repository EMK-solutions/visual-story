'use client';

import { useState } from 'react';
import { FONT_CATALOGUE, FONT_IDS, fontStack, type FontId } from '@visual-flow/story-core';
import { TEXT_BUTTON, optionCard } from './option-card';

export interface FontOptionsProps {
  font: FontId;
  onChange: (font: FontId) => void;
}

/** Shown first; the browser loads the files of the shown fonts only. */
const FIRST_FONTS: ReadonlySet<FontId> = new Set<FontId>(['inter', 'ibm-plex-sans', 'manrope', 'montserrat', 'source-serif-4', 'lora', 'jetbrains-mono']);

/** The fonts as cards, each in its own font: a first few and the chosen one, or all. */
export function FontOptions({ font, onChange }: FontOptionsProps) {
  const [isAll, setIsAll] = useState(false);
  const shown = FONT_IDS.filter((id) => isAll || FIRST_FONTS.has(id) || id === font);
  return (
    <>
      <fieldset className="min-w-0">
        <legend className="sr-only">Font</legend>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {shown.map((id) => (
            <label key={id} style={{ fontFamily: fontStack(FONT_CATALOGUE[id]) }} className={optionCard(id === font)}>
              <input type="radio" name="font" value={id} checked={id === font} onChange={() => onChange(id)} className="sr-only" />
              <span className="text-2xl leading-tight font-bold wrap-anywhere">{FONT_CATALOGUE[id].label}</span>
              <span aria-hidden="true" className="text-sm">
                Small text, <strong>bold</strong>, 0123
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <button type="button" onClick={() => setIsAll((all) => !all)} className={TEXT_BUTTON}>
        {isAll ? 'Show fewer fonts' : `Show all ${FONT_IDS.length} fonts`}
      </button>
    </>
  );
}
