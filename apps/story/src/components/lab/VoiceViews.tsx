import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './VoiceControls';
import { VoiceTranscript } from './VoiceTranscript';
import type { RecordedSound } from '../voice/recording';
import { usePlayFrom } from './use-play-from';
import type { SavedVoice } from './use-saved-voice';
import type { VoiceOrigin } from '@/lib/voice-record';

const PRIVACY = 'Sends the recording to Google. With a free key, Google may use it to improve its products.';
const PRIVACY_GENERATED = 'Sends the voice to Google. With a free key, Google may use it to improve its products.';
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
  /** Who speaks; a generated voice is not called a recording. */
  origin: VoiceOrigin;
  busy: boolean;
  canRecord: boolean;
  onTranscribe: () => void;
  onRecord: () => void;
  onRemove: () => void;
}

/** The recording saved beside the story, with its words when it is transcribed. */
export function SavedView({ url, record, origin, busy, canRecord, onTranscribe, onRecord, onRemove }: SavedViewProps) {
  const { playerRef, playFrom } = usePlayFrom();
  const isGenerated = origin.source === 'generated';

  return (
    <>
      {isGenerated ? <p className="text-xs text-slate-600">Generated voice: {origin.voice}</p> : null}
      <audio ref={playerRef} controls src={url} className="w-full" />
      {record ? (
        <VoiceTranscript words={record.transcript.words} onPlayFrom={playFrom} />
      ) : (
        <>
          <button type="button" onClick={onTranscribe} className={`${PRIMARY_BUTTON} self-start`}>
            Transcribe
          </button>
          <p className="text-[11px] text-slate-500">{isGenerated ? PRIVACY_GENERATED : PRIVACY}</p>
        </>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={busy || !canRecord} onClick={onRecord} className={SECONDARY_BUTTON}>
          {isGenerated ? 'Record my voice' : 'Record again'}
        </button>
        <button type="button" disabled={busy} onClick={onRemove} className={SECONDARY_BUTTON}>
          Delete
        </button>
      </div>
    </>
  );
}
