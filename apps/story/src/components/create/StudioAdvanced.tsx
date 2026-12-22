'use client';

import { ModelPicker } from '@/components/lab/ModelPicker';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import type { SettingsUpdate } from './BriefStep';
import { TEXT_BUTTON } from './option-card';
import { useSectionToggle, type SectionToggle } from './use-section-toggle';
import { useStudioModel } from './use-studio-model';

export interface StudioAdvancedProps extends SectionToggle {
  settings: StoryboardSettings;
  update: SettingsUpdate;
}

/** The model that writes the storyboard. Mounted only while *Advanced* is open: it asks for the models. */
function ModelChoice({ settings, update, onReset }: Pick<StudioAdvancedProps, 'settings' | 'update'> & { onReset: () => void }) {
  const model = useStudioModel(settings.model, (next) => update((current) => ({ ...current, model: next })));
  const useDefault = () => {
    model.useDefault();
    onReset();
  };
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-slate-700">Model</span>
      <ModelPicker models={model} />
      {model.isDefault && model.choice ? <p className="text-xs text-slate-500">{`Default: ${model.choice.provider} · ${model.choice.model}`}</p> : null}
      {model.unavailable ? <p className="text-xs text-amber-800">{`${model.unavailable} is not available; the default is used.`}</p> : null}
      {settings.model !== null ? (
        <button type="button" onClick={useDefault} className="w-fit rounded-md border border-slate-300 bg-white px-2 py-1 text-xs">
          Use the default model
        </button>
      ) : null}
    </div>
  );
}

/** What few authors need: the model, and the shape of the frame. */
export function StudioAdvanced({ settings, update, ...toggle }: StudioAdvancedProps) {
  const { section, button, onKeyDown } = useSectionToggle<HTMLDivElement>(toggle);
  return (
    <div ref={section} onKeyDown={onKeyDown} className="flex flex-col gap-2">
      <button ref={button} type="button" aria-expanded={toggle.isOpen} onClick={toggle.onToggle} className={TEXT_BUTTON}>
        Advanced
      </button>
      {toggle.isOpen ? (
        <>
          {/* The button that goes back to the default disappears: the focus stays in this section. */}
          <ModelChoice settings={settings} update={update} onReset={() => button.current?.focus()} />
          <p className="text-xs text-slate-600">Frame: 16:9. Other shapes come later.</p>
        </>
      ) : null}
    </div>
  );
}
