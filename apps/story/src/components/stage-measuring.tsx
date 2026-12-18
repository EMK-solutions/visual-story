'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { ESTIMATE_MEASURING, type Measuring } from '@visual-flow/story-core';

const StageMeasuringContext = createContext<Measuring>(ESTIMATE_MEASURING);

/** The measuring a stage below fits its stats with: the one its shown layout was made with (TM P5, D3). */
export function StageMeasuringProvider({ measuring, children }: { measuring: Measuring; children: ReactNode }) {
  return <StageMeasuringContext.Provider value={measuring}>{children}</StageMeasuringContext.Provider>;
}

/** The measuring a stage's stats are fitted with: the provider's, else the estimate (stored projects). */
export function useStageMeasuring(): Measuring {
  return useContext(StageMeasuringContext);
}
