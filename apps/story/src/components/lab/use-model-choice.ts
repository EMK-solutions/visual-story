'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchProviders, type ModelChoice, type ProviderStatus } from './lab-api';

const STORAGE_KEY = 'story-lab:model';

export interface ModelChoiceState {
  providers: ProviderStatus[];
  /** The picked model, or null until the providers have loaded. */
  choice: ModelChoice | null;
  setChoice: (next: ModelChoice) => void;
  error: string | null;
}

function stored(): ModelChoice | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as ModelChoice | null;
    return value && typeof value.provider === 'string' && typeof value.model === 'string' ? value : null;
  } catch {
    return null;
  }
}

/** The lab's model picker state: providers from `/api/models`, the last pick kept in localStorage. */
export function useModelChoice(): ModelChoiceState {
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [choice, setChoiceState] = useState<ModelChoice | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchProviders()
      .then((data) => {
        setProviders(data.providers);
        const previous = stored();
        const usable = previous && data.providers.some((provider) => provider.hasKey && provider.id === previous.provider && provider.models.some(({ id }) => id === previous.model));
        setChoiceState(usable ? previous : data.defaultChoice);
      })
      .catch((failure: unknown) => setError(failure instanceof Error ? failure.message : String(failure)));
  }, []);

  const setChoice = useCallback((next: ModelChoice) => {
    setChoiceState(next);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  return { providers, choice, setChoice, error };
}

export function choiceLabel(choice: ModelChoice | null | undefined): string {
  return choice ? `${choice.provider} · ${choice.model}` : 'default model';
}
