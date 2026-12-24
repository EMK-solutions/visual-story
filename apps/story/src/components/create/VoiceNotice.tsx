'use client';

import { useRef, useState } from 'react';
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
  const box = useRef<HTMLDivElement>(null);
  // From then on the box stays, also when it has nothing to say: it has the focus of the button that went away.
  const [hasRetried, setHasRetried] = useState(false);
  const words = silentWords(silentScenes);
  if (sound.status !== 'loading' && sound.status !== 'failed' && words === null && !hasRetried) return null;
  const onRetry = (retry: () => void) => {
    setHasRetried(true);
    box.current?.focus({ preventScroll: true });
    retry();
  };
  return (
    <div ref={box} tabIndex={-1} className="text-[13px] text-slate-600 outline-none">
      {sound.status === 'loading' ? (
        <p role="status">Loading the voice…</p>
      ) : sound.status === 'failed' ? (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 text-amber-800">
          <p>{sound.message} It plays without sound.</p>
          <button type="button" onClick={() => onRetry(sound.retry)} className={TEXT_BUTTON}>
            Try again
          </button>
        </div>
      ) : (
        words !== null && <p>{words}</p>
      )}
    </div>
  );
}
