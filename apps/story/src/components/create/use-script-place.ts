'use client';

import { useMemo, useState } from 'react';

/** Where the author is in step 2. Lives in the workspace, so it survives a change of step; not stored. */
export interface ScriptPlace {
  /** The scene the author is at, in Script and in Review; null: none yet, so the first one shows. */
  sceneId: string | null;
  select(sceneId: string | null): void;
  isListOpen: boolean;
  setListOpen(isOpen: boolean): void;
  /** The script in the box of *Paste or open a script*, until it is read into scenes. */
  importText: string;
  setImportText(text: string): void;
  /** What the last import changed, until *Hide*. */
  notices: readonly string[];
  setNotices(notices: readonly string[]): void;
}

/** `startId`: the scene to begin with; null: none. */
export function useScriptPlace(startId: string | null = null): ScriptPlace {
  const [sceneId, select] = useState(startId);
  const [isListOpen, setListOpen] = useState(true);
  const [importText, setImportText] = useState('');
  const [notices, setNotices] = useState<readonly string[]>([]);
  return useMemo(
    () => ({ sceneId, select, isListOpen, setListOpen, importText, setImportText, notices, setNotices }),
    [sceneId, isListOpen, importText, notices],
  );
}
