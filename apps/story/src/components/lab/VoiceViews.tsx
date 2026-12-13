import { useRef } from 'react';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './VoiceControls';
import { VoiceTranscript } from './VoiceTranscript';
import type { RecordedSound } from './recording';
import type { SavedVoice } from './use-saved-voice';

const PRIVACY = 'Sends the recording to Google. With a free key, Google may use it to improve its products.';
const SILENT = 'The recording is almost silent. Check the microphone.';

interface TakeViewProps {
  url: string | null;
  sound: RecordedSound;
  canRecord: boolean;
  onTranscribe: () => void;
  onRecord: () => void;
  onDiscard: () => void;
}

/** A fresh recording that lives in the browser only. */
export function TakeView({ url, sound, canRecord, onTranscribe, onRecord, onDiscard }: TakeViewProps) {
  return (
    <>
      {url ? <audio controls src={url} className="w-full" /> : null}
      {sound.isSilent ? <p className="text-xs text-amber-700">{SILENT}</p> : null}
      <p className="text-xs text-slate-600">This recording is not saved yet. Transcribe saves it beside the story.</p>
      <div className="flex gap-2">
        <button type="button" onClick={onTranscribe} className={PRIMARY_BUTTON}>
          Transcribe
        </button>
        <button type="button" disabled={!canRecord} onClick={onRecord} className={SECONDARY_BUTTON}>
          Record again
        </button>
        <button type="button" onClick={onDiscard} className={SECONDARY_BUTTON}>
          Discard
        </button>
      </div>
      <p className="text-[11px] text-slate-500">{PRIVACY}</p>
    </>
  );
}

interface SavedViewProps {
  url: string;
  record: SavedVoice['record'];
  busy: boolean;
  canRecord: boolean;
  onTranscribe: () => void;
  onRecord: () => void;
  onRemove: () => void;
}

/** The recording saved beside the story, with its words when it is transcribed. */
export function SavedView({ url, record, busy, canRecord, onTranscribe, onRecord, onRemove }: SavedViewProps) {
  const playerRef = useRef<HTMLAudioElement>(null);

  function playFrom(seconds: number) {
    const player = playerRef.current;
    if (!player) return;
    player.currentTime = seconds;
    // A refused play (the browser blocks it, or a new click interrupts it) needs no message.
    player.play().catch(() => undefined);
  }

  return (
    <>
      <audio ref={playerRef} controls src={url} className="w-full" />
      {record ? (
        <VoiceTranscript words={record.transcript.words} onPlayFrom={playFrom} />
      ) : (
        <>
          <button type="button" onClick={onTranscribe} className={`${PRIMARY_BUTTON} self-start`}>
            Transcribe
          </button>
          <p className="text-[11px] text-slate-500">{PRIVACY}</p>
        </>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={busy || !canRecord} onClick={onRecord} className={SECONDARY_BUTTON}>
          Record again
        </button>
        <button type="button" disabled={busy} onClick={onRemove} className={SECONDARY_BUTTON}>
          Delete
        </button>
      </div>
    </>
  );
}
