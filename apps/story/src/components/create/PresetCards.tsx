'use client';

import type { ReactNode } from 'react';
import type { GuidePreset } from '@/lib/guide-presets';
import type { PresetChoice } from '@/lib/storyboard-doc';
import { optionCard } from './option-card';
import { titleOfPreset } from './preset-words';

export interface PresetCardsProps<Id extends string> {
  /** For screen readers: 'Style' */
  legend: string;
  /** The name of the radio group. */
  name: string;
  presets: readonly GuidePreset<Id>[];
  choice: PresetChoice<Id>;
  /** The grid's columns. */
  columns: string;
  /** A picture above the title of each card. */
  picture?: (id: Id) => ReactNode;
  onChange: (choice: PresetChoice<Id>) => void;
}

/** Style or pace presets as radio cards. Asks before own instructions are dropped for another preset. */
export function PresetCards<Id extends string>({ legend, name, presets, choice, columns, picture, onChange }: PresetCardsProps<Id>) {
  const choose = (id: Id) => {
    if (id === choice.presetId) return;
    if (choice.text !== undefined && !window.confirm(`Your own instructions for ${titleOfPreset(presets, choice.presetId)} will be dropped. Switch to ${titleOfPreset(presets, id)}?`)) return;
    onChange({ presetId: id });
  };
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className={`grid gap-3 ${columns}`}>
        {presets.map((preset) => {
          const isChosen = preset.id === choice.presetId;
          return (
            <label key={preset.id} className={optionCard(isChosen)}>
              <input type="radio" name={name} value={preset.id} checked={isChosen} onChange={() => choose(preset.id)} className="sr-only" />
              {picture?.(preset.id)}
              <span className="text-[15px] font-semibold">{preset.title}</span>
              <span className="text-[13px] text-slate-600">{preset.description}</span>
              {isChosen && choice.text !== undefined ? <span className="text-[13px] text-amber-800">{`Custom (from ${preset.title})`}</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
