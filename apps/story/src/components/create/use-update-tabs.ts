'use client';

import { useCallback, useMemo, useState } from 'react';

/** Which versions have the *Update* tab open; in memory only. */
export interface UpdateTabs {
  /** 0: closed. Else a number that is new each time the tab is asked for. */
  asksOf(versionId: string): number;
  open(versionId: string): void;
  close(versionId: string): void;
}

interface Asked {
  count: number;
  asks: ReadonlyMap<string, number>;
}

export function useUpdateTabs(): UpdateTabs {
  const [{ asks }, setAsked] = useState<Asked>({ count: 0, asks: new Map() });
  const open = useCallback((versionId: string) => {
    setAsked((now) => ({ count: now.count + 1, asks: new Map([...now.asks, [versionId, now.count + 1]]) }));
  }, []);
  const close = useCallback((versionId: string) => {
    setAsked((now) => ({ count: now.count, asks: new Map([...now.asks].filter(([id]) => id !== versionId)) }));
  }, []);
  return useMemo(() => ({ asksOf: (versionId: string) => asks.get(versionId) ?? 0, open, close }), [asks, open, close]);
}
