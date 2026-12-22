'use client';

import { useMemo, useState } from 'react';

/** Where the author is in step 2. Lives in the workspace, so it survives a change of step; not stored. */
export interface ScriptPlace {
  /** The scene last opened; null: none yet, so the first one shows. */
  sceneId: string | null;
  select(sceneId: string | null): void;
  isListOpen: boolean;
  setListOpen(isOpen: boolean): void;
}

export function useScriptPlace(): ScriptPlace {
  const [sceneId, select] = useState<string | null>(null);
  const [isListOpen, setListOpen] = useState(true);
  return useMemo(() => ({ sceneId, select, isListOpen, setListOpen }), [sceneId, isListOpen]);
}
