'use client';

import type { ModelChoiceState } from './use-model-choice';

/** Provider and model for the next run. Providers without a key are listed but cannot be picked. */
export function ModelPicker({ models }: { models: ModelChoiceState }) {
  const { providers, choice, setChoice, error } = models;
  if (error) return <p className="text-xs text-red-700">Models: {error}</p>;
  if (!choice) return <p className="text-xs text-slate-500">Loading models…</p>;
  const current = providers.find((provider) => provider.id === choice.provider);
  const options = current?.models ?? [];
  const known = options.some((model) => model.id === choice.model);

  return (
    <div className="flex gap-2 text-xs">
      <select
        aria-label="Model provider"
        value={choice.provider}
        onChange={(event) => {
          const next = providers.find((provider) => provider.id === event.target.value);
          if (next) setChoice({ provider: next.id, model: next.defaultModel });
        }}
        className="rounded-md border border-slate-300 bg-white px-1 py-1"
      >
        {providers.map((provider) => (
          <option key={provider.id} value={provider.id} disabled={!provider.hasKey}>
            {provider.label}
            {provider.hasKey ? '' : ' (no key)'}
          </option>
        ))}
      </select>
      <select
        aria-label="Model"
        value={choice.model}
        onChange={(event) => setChoice({ provider: choice.provider, model: event.target.value })}
        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1 py-1"
      >
        {known ? null : <option value={choice.model}>{choice.model}</option>}
        {options.map((model) => (
          <option key={model.id} value={model.id}>
            {model.label}
          </option>
        ))}
      </select>
    </div>
  );
}
