'use client';

import { PACE_PRESETS } from '@/lib/guide-presets';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { ModelPicker } from '@/components/lab/ModelPicker';
import { PresetTextEditor } from './PresetTextEditor';
import type { SettingsUpdate } from './BriefStep';
import type { PresetTextsState } from './use-preset-texts';
import { useStudioModel } from './use-studio-model';

export interface StudioAdvancedProps {
  settings: StoryboardSettings;
  update: SettingsUpdate;
  presets: PresetTextsState;
}

export function StudioAdvanced({ settings, update, presets }: StudioAdvancedProps) {
  const model = useStudioModel(settings.model, (next) => update((current) => ({ ...current, model: next })));
  const pace = settings.pace;
  const title = PACE_PRESETS.find((preset) => preset.id === pace.presetId)?.title ?? pace.presetId;
  const presetText = presets.texts?.paces.find((preset) => preset.id === pace.presetId)?.text ?? null;

  return (
    <details className="rounded-md border border-slate-200 p-2">
      <summary className="cursor-pointer text-sm font-semibold text-slate-900">Advanced</summary>
      <div className="mt-2 flex flex-col gap-3">
        <PresetTextEditor
          key={pace.presetId}
          label="Pace instructions"
          presetTitle={title}
          presetText={presetText}
          ownText={pace.text}
          loadError={presets.error}
          onChange={(text) => update((current) => ({ ...current, pace: text === undefined ? { presetId: current.pace.presetId } : { presetId: current.pace.presetId, text } }))}
        />
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-700">Model</span>
          <ModelPicker models={model} />
          {model.isDefault && model.choice ? <p className="text-xs text-slate-500">{`Default: ${model.choice.provider} · ${model.choice.model}`}</p> : null}
          {model.unavailable ? <p className="text-xs text-amber-800">{`${model.unavailable} is not available; the default is used.`}</p> : null}
          {settings.model !== null ? (
            <button type="button" onClick={model.useDefault} className="w-fit rounded-md border border-slate-300 px-2 py-1 text-xs">
              Use the default model
            </button>
          ) : null}
        </div>
      </div>
    </details>
  );
}
