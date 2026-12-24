'use client';

import type { SceneVoiceChange } from '@/lib/story-voice';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { MENU_ITEM } from './page-field';
import { TopBarMenu } from './TopBarMenu';

export interface SceneVoiceMenuProps {
  row: SceneVoiceRow;
  /** The scene's number, from 1. */
  number: number;
  /** Recordings are being added, or wait for an answer. */
  isRecordLocked: boolean;
  onRecord: () => void;
  onChange: (change: SceneVoiceChange) => void;
}

/** The other voice the scene has: what to say, and the change that uses it. */
function otherVoice({ isOwn, kept }: SceneVoiceRow): { words: string; change: SceneVoiceChange } | null {
  if (isOwn && kept === 'generated') return { words: 'Use the generated voice', change: { use: 'generated' } };
  return !isOwn && kept === 'own' ? { words: 'Use my voice', change: { use: 'own' } } : null;
}

/** What can be done with the voice of a scene. Nothing for a scene without words and without the author's voice. */
export function SceneVoiceMenu({ row, number, isRecordLocked, onRecord, onChange }: SceneVoiceMenuProps) {
  const other = otherVoice(row);
  const hasOwn = row.isOwn || row.kept === 'own';
  if (!row.hasWords && !hasOwn) return null;
  return (
    <TopBarMenu label="⋯" name={`Voice of scene ${number}`} isNarrow>
      {(close) => {
        // Closing puts the focus on the menu's button; the action comes after it and has the last word.
        const closeAnd = (act: () => void) => () => {
          close();
          act();
        };
        return (
          <div className="flex flex-col">
            {row.hasWords ? (
              <button type="button" disabled={isRecordLocked} onClick={closeAnd(onRecord)} className={MENU_ITEM}>
                {row.isOwn ? 'Record again' : 'Record'}
              </button>
            ) : null}
            {other === null ? null : (
              <button type="button" onClick={closeAnd(() => onChange(other.change))} className={MENU_ITEM}>
                {other.words}
              </button>
            )}
            {hasOwn ? (
              <button type="button" onClick={closeAnd(() => onChange({ own: null }))} className={MENU_ITEM}>
                Remove my voice
              </button>
            ) : null}
          </div>
        );
      }}
    </TopBarMenu>
  );
}
