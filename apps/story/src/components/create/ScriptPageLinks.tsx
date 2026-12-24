'use client';

import { TEXT_BUTTON } from './option-card';
import type { ScriptToolsState } from './use-script-tools';

export interface ScriptPageLinksProps {
  tools: Pick<ScriptToolsState, 'page' | 'linkOf' | 'toggle'>;
  /** What the link to the voice says; null: there is no voice here. */
  voiceWords: string | null;
}

const LINK = `${TEXT_BUTTON} text-left`;

/** Under the scene list: the pages that open in the place of the scene. */
export function ScriptPageLinks({ tools, voiceWords }: ScriptPageLinksProps) {
  return (
    <>
      {voiceWords === null ? null : (
        <button ref={tools.linkOf('voice')} type="button" aria-expanded={tools.page === 'voice'} onClick={() => tools.toggle('voice')} className={LINK}>
          {voiceWords}
        </button>
      )}
      <button ref={tools.linkOf('script')} type="button" aria-expanded={tools.page === 'script'} onClick={() => tools.toggle('script')} className={LINK}>
        Import or copy the script
      </button>
    </>
  );
}
