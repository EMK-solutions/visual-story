'use client';

import { useRef, useState } from 'react';
import type { StoryLine } from '@visual-flow/story-core';
import { PanelSection } from './PanelSection';
import type { RecordedSound } from './recording';
import { LineList, PRIMARY_BUTTON, RecordingBar, SECONDARY_BUTTON } from './VoiceControls';
import { VoiceTranscript } from './VoiceTranscript';
import { useObjectUrl } from './use-object-url';
import { useRecorder } from './use-recorder';
import { useSavedVoice } from './use-saved-voice';
import { voiceMeta } from './voice-text';

interface Take {
  sound: RecordedSound;
  /** The story's lines when Record was pressed. */
  lines: string[];
}

interface VoicePanelProps {
  name: string | null;
  /** `null` when the story does not compile. */
  lines: StoryLine[] | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const PRIVACY = 'Sends the recording to Google. With a free key, Google may use it to improve its products.';
const SILENT = 'The recording is almost silent. Check the microphone.';

/** Step 4 of the lab's side panel: record the story's lines, listen, transcribe. */
export function VoicePanel({ name, lines, open, onOpenChange }: VoicePanelProps) {
  const texts = (lines ?? []).map((line) => line.text);
  const [take, setTake] = useState<Take | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const pressedRef = useRef<string[]>([]);
  const savedPlayerRef = useRef<HTMLAudioElement>(null);
  const recorder = useRecorder((sound) => setTake({ sound, lines: pressedRef.current }));
  const saved = useSavedVoice(name, open);
  const takeUrl = useObjectUrl(take?.sound.wav ?? null);
  const isRecording = recorder.state.kind === 'recording';

  const meta = isRecording ? 'recording' : take ? 'not saved' : voiceMeta(saved.record, saved.hasSound);
  const problem = recorder.problem ?? saved.problem;

  function record() {
    pressedRef.current = texts;
    void recorder.start();
  }

  async function transcribe() {
    setIsTranscribing(true);
    try {
      if (take) {
        if (await saved.transcribe(take.sound.wav, take.lines)) setTake(null);
      } else {
        await saved.transcribe(null, texts);
      }
    } finally {
      setIsTranscribing(false);
    }
  }

  function playFrom(seconds: number) {
    const player = savedPlayerRef.current;
    if (!player) return;
    player.currentTime = seconds;
    // A refused play (the browser blocks it, or a new click interrupts it) needs no message.
    player.play().catch(() => undefined);
  }

  function remove() {
    if (window.confirm('Delete the recording and its words?')) void saved.remove();
  }

  return (
    <PanelSection
      title="4 · Voice"
      meta={meta}
      open={open}
      onOpenChange={(next) => {
        if (!next) recorder.stop();
        onOpenChange(next);
      }}
    >
      {name === null ? (
        <p className="text-xs text-slate-600">Save the story first (3 · Script). The recording is stored beside it.</p>
      ) : lines === null ? (
        <p className="text-xs text-slate-600">Fix the script first.</p>
      ) : recorder.state.kind === 'asking' ? (
        <p role="status" className="text-xs text-slate-600">Allow the microphone in the browser.</p>
      ) : recorder.state.kind === 'recording' ? (
        <>
          <RecordingBar seconds={recorder.state.seconds} level={recorder.state.level} onStop={recorder.stop} />
          <LineList lines={pressedRef.current} isReading />
        </>
      ) : recorder.state.kind === 'converting' ? (
        <p role="status" className="text-xs text-slate-600">Preparing the recording…</p>
      ) : isTranscribing ? (
        <>
          {takeUrl ?? saved.sound?.url ? <audio controls src={takeUrl ?? saved.sound?.url} className="w-full" /> : null}
          <p role="status" className="text-xs text-slate-600">
            Transcribing… A short recording takes a few seconds, 5 minutes can take a minute or two.
          </p>
        </>
      ) : take ? (
        <>
          {takeUrl ? <audio controls src={takeUrl} className="w-full" /> : null}
          {take.sound.isSilent ? <p className="text-xs text-amber-700">{SILENT}</p> : null}
          <p className="text-xs text-slate-600">This recording is not saved yet. Transcribe saves it beside the story.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => void transcribe()} className={PRIMARY_BUTTON}>
              Transcribe
            </button>
            <button type="button" onClick={record} className={SECONDARY_BUTTON}>
              Record again
            </button>
            <button type="button" onClick={() => setTake(null)} className={SECONDARY_BUTTON}>
              Discard
            </button>
          </div>
          <p className="text-[11px] text-slate-500">{PRIVACY}</p>
        </>
      ) : saved.sound ? (
        <>
          <audio ref={savedPlayerRef} controls src={saved.sound.url} className="w-full" />
          {saved.record ? (
            <VoiceTranscript words={saved.record.transcript.words} onPlayFrom={playFrom} />
          ) : (
            <>
              <button type="button" onClick={() => void transcribe()} className={`${PRIMARY_BUTTON} self-start`}>
                Transcribe
              </button>
              <p className="text-[11px] text-slate-500">{PRIVACY}</p>
            </>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={saved.busy} onClick={record} className={SECONDARY_BUTTON}>
              Record again
            </button>
            <button type="button" disabled={saved.busy} onClick={remove} className={SECONDARY_BUTTON}>
              Delete
            </button>
          </div>
        </>
      ) : saved.isLoading ? (
        <p role="status" className="text-xs text-slate-600">Loading the recording…</p>
      ) : (
        <>
          <button type="button" onClick={record} className={`${PRIMARY_BUTTON} self-start`}>
            Record
          </button>
          <LineList lines={texts} />
        </>
      )}
      {problem ? (
        <p role="alert" className="whitespace-pre-line text-xs text-red-700">
          {problem}
        </p>
      ) : null}
    </PanelSection>
  );
}
