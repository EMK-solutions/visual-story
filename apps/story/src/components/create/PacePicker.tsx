'use client';

import { PACE_PRESETS, type PacePresetId } from '@/lib/guide-presets';
import type { PresetChoice } from '@/lib/storyboard-doc';

export interface PacePickerProps {
  pace: PresetChoice<PacePresetId>;
  onChange: (pace: PresetChoice<PacePresetId>) => void;
}

const titleOf = (id: PacePresetId): string => PACE_PRESETS.find((preset) => preset.id === id)?.title ?? id;

export function PacePicker({ pace, onChange }: PacePickerProps) {
  const choose = (id: PacePresetId) => {
    if (id === pace.presetId) return;
    if (pace.text !== undefined && !window.confirm(`Your own instructions for ${titleOf(pace.presetId)} will be dropped. Switch to ${titleOf(id)}?`)) return;
    onChange({ presetId: id });
  };
  const chosen = PACE_PRESETS.find((preset) => preset.id === pace.presetId);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold text-slate-900">Pace</legend>
      <div className="flex items-center gap-2">
        <div className="flex overflow-hidden rounded-md border border-slate-300 text-xs">
          {PACE_PRESETS.map((preset) => (
            <label key={preset.id} className={`has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-slate-500 cursor-pointer px-3 py-1 ${preset.id === pace.presetId ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}>
              <input type="radio" name="pace" value={preset.id} checked={preset.id === pace.presetId} onChange={() => choose(preset.id)} className="sr-only" />
              {preset.title}
            </label>
          ))}
        </div>
        {pace.text !== undefined ? <span className="text-xs text-amber-800">(custom)</span> : null}
      </div>
      {chosen ? <p className="text-xs text-slate-600">{chosen.description}</p> : null}
    </fieldset>
  );
}
