'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchProviders, type ModelChoice, type ProviderId, type ProviderStatus } from '@/components/lab/lab-api';
import type { ModelChoiceState } from '@/components/lab/use-model-choice';
import type { StoryboardSettings } from '@/lib/storyboard-doc';

export interface StudioModelState extends ModelChoiceState {
  /** The doc names no model: the route's default is used. */
  isDefault: boolean;
  /** The doc's model is not offered (unknown provider or model, or no key): 'openai · gpt-x'; the picker shows the default. */
  unavailable: string | null;
  useDefault: () => void;
}

type DocModel = StoryboardSettings['model'];

/** The model picker state over the storyboard's own model. Writes no localStorage. */
export function useStudioModel(model: DocModel, onChange: (next: DocModel) => void): StudioModelState {
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [defaultChoice, setDefaultChoice] = useState<ModelChoice | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    fetchProviders()
      .then((data) => {
        if (!isCurrent) return;
        setProviders(data.providers);
        setDefaultChoice(data.defaultChoice);
      })
      .catch((failure: unknown) => isCurrent && setError(failure instanceof Error ? failure.message : String(failure)));
    return () => {
      isCurrent = false;
    };
  }, []);

  const offered = model !== null && providers.some((provider) => provider.hasKey && provider.id === model.provider && provider.models.some(({ id }) => id === model.model));
  const loaded = defaultChoice !== null;
  const choice: ModelChoice | null = model !== null && offered ? { provider: model.provider as ProviderId, model: model.model } : defaultChoice;
  const setChoice = useCallback((next: ModelChoice) => onChange({ provider: next.provider, model: next.model }), [onChange]);
  const useDefault = useCallback(() => onChange(null), [onChange]);

  return {
    providers,
    choice,
    setChoice,
    error,
    isDefault: model === null,
    unavailable: loaded && model !== null && !offered ? `${model.provider} · ${model.model}` : null,
    useDefault,
  };
}
