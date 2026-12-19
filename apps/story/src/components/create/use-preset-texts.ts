'use client';

import { useEffect, useState } from 'react';
import { fetchPresetTexts, type PresetTexts } from './studio-api';

export interface PresetTextsState {
  texts: PresetTexts | null;
  error: string | null;
}

/** The presets with their instruction texts, fetched once per mount. */
export function usePresetTexts(): PresetTextsState {
  const [state, setState] = useState<PresetTextsState>({ texts: null, error: null });
  useEffect(() => {
    let isCurrent = true;
    fetchPresetTexts()
      .then((texts) => isCurrent && setState({ texts, error: null }))
      .catch((failure: unknown) => isCurrent && setState({ texts: null, error: failure instanceof Error ? failure.message : String(failure) }));
    return () => {
      isCurrent = false;
    };
  }, []);
  return state;
}
