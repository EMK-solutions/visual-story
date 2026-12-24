'use client';

import type { RecordedSound } from '@/components/voice/recording';
import { MAX_RECORDING_SECONDS } from '@/lib/wav';
import { useObjectUrl } from '../lab/use-object-url';
import { TEXT_BUTTON } from './option-card';
import { PRIMARY_BUTTON } from './page-field';

export interface TakeBarProps {
  sound: RecordedSound;
  /** Other sounds are being added, or wait for an answer. */
  isLocked: boolean;
  onUse: () => void;
  onRecordAgain: () => void;
  onThrowAway: () => void;
}

/** The browser needs a moment to start and to stop, so a recording that was ended by the limit can be a little shorter. */
const LIMIT_SLACK_SECONDS = 1;

/** A recording that is only in this page: the author hears it first, and nothing is sent before *Use this recording*. */
export function TakeBar({ sound, isLocked, onUse, onRecordAgain, onThrowAway }: TakeBarProps) {
  const url = useObjectUrl(sound.wav);
  return (
    <div className="flex flex-col gap-2">
      {sound.durationSeconds >= MAX_RECORDING_SECONDS - LIMIT_SLACK_SECONDS ? <p className="text-sm text-slate-700">It stopped at 15 minutes.</p> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {url === null ? null : <audio controls src={url} aria-label="Your recording" className="h-10 w-72 max-w-full" />}
        <button type="button" disabled={sound.isSilent || isLocked} onClick={onUse} className={PRIMARY_BUTTON}>
          Use this recording
        </button>
        <button type="button" onClick={onRecordAgain} className={TEXT_BUTTON}>
          Record again
        </button>
        <button type="button" onClick={onThrowAway} className={TEXT_BUTTON}>
          Throw away
        </button>
      </div>
      {sound.isSilent ? <p className="text-sm text-amber-800">The recording is almost silent. Check the microphone and record again.</p> : null}
      {isLocked ? <p className="text-sm text-slate-700">Finish adding the other recordings first.</p> : null}
    </div>
  );
}
