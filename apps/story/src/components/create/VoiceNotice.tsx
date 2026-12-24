'use client';

import { TEXT_BUTTON } from './option-card';
import type { JoinedSound } from './use-joined-sound';
import { silentWords } from './voice-notice-words';

export interface VoiceNoticeProps {
  sound: JoinedSound;
  /** Scenes without a voice, by their number in the version. */
  silentScenes: readonly number[];
}

/** One line below a player with a voice: its sound is on the way or did not come, else the scenes that are silent. */
export function VoiceNotice({ sound, silentScenes }: VoiceNoticeProps) {
  if (sound.status === 'loading') return <p className="text-[13px] text-slate-600">Loading the voice…</p>;
  if (sound.status === 'failed') {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-x-3 text-[13px] text-amber-800">
        <p>{sound.message} It plays without sound.</p>
        <button type="button" onClick={sound.retry} className={TEXT_BUTTON}>
          Try again
        </button>
      </div>
    );
  }
  const words = silentWords(silentScenes);
  return words === null ? null : <p className="text-[13px] text-slate-600">{words}</p>;
}
