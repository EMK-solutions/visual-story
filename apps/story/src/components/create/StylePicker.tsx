'use client';

import { useState } from 'react';
import { STYLE_PRESETS, type StylePresetId } from '@/lib/guide-presets';
import type { PresetChoice } from '@/lib/storyboard-doc';
import { PresetTextEditor } from './PresetTextEditor';
import type { PresetTextsState } from './use-preset-texts';

export interface StylePickerProps {
  style: PresetChoice<StylePresetId>;
  presets: PresetTextsState;
  onChange: (style: PresetChoice<StylePresetId>) => void;
}

const titleOf = (id: StylePresetId): string => STYLE_PRESETS.find((preset) => preset.id === id)?.title ?? id;

export function StylePicker({ style, presets, onChange }: StylePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const choose = (id: StylePresetId) => {
    if (id === style.presetId) return;
    if (style.text !== undefined && !window.confirm(`Your own instructions for ${titleOf(style.presetId)} will be dropped. Switch to ${titleOf(id)}?`)) return;
    onChange({ presetId: id });
  };
  const presetText = presets.texts?.styles.find((preset) => preset.id === style.presetId)?.text ?? null;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold text-slate-900">Style</legend>
      <div className="grid grid-cols-2 gap-2">
        {STYLE_PRESETS.map((preset) => {
          const isChosen = preset.id === style.presetId;
          return (
            <label key={preset.id} className={`has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-slate-500 flex cursor-pointer flex-col gap-1 rounded-md border p-2 text-xs ${isChosen ? 'border-slate-900' : 'border-slate-200'}`}>
              <input type="radio" name="style" value={preset.id} checked={isChosen} onChange={() => choose(preset.id)} className="sr-only" />
              <span className="text-sm font-medium text-slate-900">{preset.title}</span>
              <span className="text-slate-600">{preset.description}</span>
              {isChosen && style.text !== undefined ? <span className="text-amber-800">{`Custom (from ${preset.title})`}</span> : null}
            </label>
          );
        })}
      </div>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="w-fit rounded-md border border-slate-300 px-2 py-1 text-xs"
      >
        Customise
      </button>
      {isOpen ? (
        <PresetTextEditor
          key={style.presetId}
          label="Style instructions"
          presetTitle={titleOf(style.presetId)}
          presetText={presetText}
          ownText={style.text}
          loadError={presets.error}
          onChange={(text) => onChange(text === undefined ? { presetId: style.presetId } : { presetId: style.presetId, text })}
        />
      ) : null}
    </fieldset>
  );
}
